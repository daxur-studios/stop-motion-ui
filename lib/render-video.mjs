import { readFile, writeFile, mkdir, copyFile, stat } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { localFile } from './server.mjs';
import { command, encodeVideo, mediaBinary, probe, removeWork } from './system.mjs';
import { createProgressReporter } from './progress.mjs';

// Pick actual output frames by integer index. A one-frame segment still gets
// a preview, and time compression cannot crowd a short event out of the sheet.
async function reviewFrames(work, runDir, segments, fps, signal) {
  const reviewDir = path.join(runDir, 'review');
  await mkdir(reviewDir);
  let first = 0;
  const samples = segments.map((segment, i) => {
    const frame = first + Math.floor(segment.outputFrames / 2);
    first += segment.outputFrames;
    return { id: segment.id, frame, seconds: frame / fps, file: path.join(reviewDir, (i + 1) + '.jpg') };
  });
  const select = samples.map(s => 'eq(n,' + s.frame + ')').join('+');
  await command(mediaBinary('ffmpeg'), ['-v', 'error', '-threads', '2', '-i', 'demo.mp4',
    '-vf', "select='" + select + "'", '-fps_mode', 'vfr', '-q:v', '2', '../review/%d.jpg'],
    { cwd: work, signal });
  const tiles = [];
  const columns = Math.min(3, samples.length);
  for (const [i, sample] of samples.entries()) {
    const left = (i % columns) * 320, top = Math.floor(i / columns) * 208;
    const input = await sharp(sample.file).resize(320, 180, { fit: 'contain', background: '#111' }).toBuffer();
    const id = sample.id.length > 28 ? sample.id.slice(0, 27) + '…' : sample.id;
    // IDs are validated as ASCII letters, numbers, underscores and hyphens.
    const label = Buffer.from(`<svg width="320" height="28" xmlns="http://www.w3.org/2000/svg"><text x="8" y="18" font-size="13" font-family="monospace" fill="white">${sample.seconds.toFixed(2)}s  ${id}</text></svg>`);
    tiles.push({ input, left, top }, { input: label, left, top: top + 180 });
  }
  const contactSheet = path.join(runDir, 'contact-sheet.jpg');
  await sharp({ create: { width: 320 * columns, height: 208 * Math.ceil(samples.length / columns), channels: 3, background: '#171820' } })
    .composite(tiles).jpeg({ quality: 88 }).toFile(contactSheet);
  return { contactSheet, reviewFrames: samples };
}

export async function validateRecording(dir, narration = 'short', signal) {
  const data = JSON.parse(await readFile(path.join(dir, 'recording.json'), 'utf8'));
  const { width, height } = data.viewport || {};
  const canvas = data.schema === 2 && data.captureMode === 'asap' && data.canvas;
  if ((!canvas && (data.schema !== 1 || data.canvas !== undefined)) || data.mode !== 'continuous-browser-page') throw new Error('Unsupported continuous recording');
  if (![width, height].every(n => Number.isInteger(n) && n >= 64 && n <= 4096 && n % 2 === 0)) throw new Error('Viewport dimensions must be even integers from 64 to 4096');
  if (!Number.isFinite(data.sourceDuration) || data.sourceDuration <= 0 || data.sourceDuration > 3600) throw new Error('Invalid continuous source duration');
  if (canvas) {
    const { frames, file } = canvas;
    const fps = data.captureFps;
    if (file !== 'frames/canvas.mp4' || !Number.isInteger(fps) || fps < 1 || fps > 30 ||
        !Number.isInteger(frames) || frames < 1 || frames > 3600 || frames / fps !== data.sourceDuration ||
        data.segments?.length !== 1 || data.segments[0].speed !== 1 || data.frames !== undefined) {
      throw new Error('Invalid ASAP source timing');
    }
    const source = await localFile(dir, file);
    if ((await stat(source)).size > 512 * 1024 * 1024) throw new Error('ASAP source exceeds 512 MiB');
    const { streams } = await probe(source, signal);
    const [track] = streams;
    if (streams.length !== 1 || track.codec_name !== 'h264' || track.width !== width || track.height !== height ||
        Number(track.nb_frames) !== frames || !(Math.abs(Number(track.duration) - data.sourceDuration) < 0.00001)) {
      throw new Error('ASAP source does not match the recording');
    }
  } else if (!Array.isArray(data.frames) || !data.frames.length || data.frames.length > 18000) throw new Error('Invalid continuous frames');
  let last = -1, bytes = 0;
  for (const frame of data.frames ?? []) {
    signal?.throwIfAborted();
    if (!Number.isFinite(frame.sourceTime) || frame.sourceTime < 0 || frame.sourceTime <= last || frame.sourceTime > data.sourceDuration) throw new Error('Invalid source frame timestamps');
    last = frame.sourceTime;
    const file = await localFile(dir, frame.file);
    const { size } = await stat(file);
    bytes += size;
    if (bytes > 512 * 1024 * 1024) throw new Error('Source frames exceed 512 MiB');
  }
  if (!Array.isArray(data.segments) || !data.segments.length || data.segments.length > 100) throw new Error('Invalid continuous segments');
  const ids = new Set(); let end = 0, duration = 0;
  for (const segment of data.segments) {
    if (!/^[a-zA-Z0-9_-]+$/.test(segment.id || '') || ids.has(segment.id)) throw new Error('Invalid or duplicate segment ID');
    ids.add(segment.id);
    if (![segment.start, segment.end, segment.speed].every(Number.isFinite) || Math.abs(segment.start - end) > 0.000001 || segment.end <= segment.start || segment.end > data.sourceDuration || segment.speed < 1 || segment.speed > 20) throw new Error(`Invalid segment timing: ${segment.id}`);
    if (narration !== 'off' && segment.narration && !segment.audio) throw new Error(`Step ${segment.id} needs audio or --narration off`);
    const offset = segment.audioOffset ?? 0;
    if (!Number.isFinite(offset) || offset < 0 || offset > segment.end - segment.start) throw new Error(`Invalid audio offset: ${segment.id}`);
    if (segment.audio && narration !== 'off') {
      if (segment.speed !== 1) throw new Error('Narrated segments must be 1x');
      const media = await probe(await localFile(dir, segment.audio), signal);
      if (!media.streams.some(s => s.codec_type === 'audio') || !(Number(media.format.duration) > 0) || Number(media.format.duration) > segment.end - segment.start - offset + 0.05) throw new Error(`Narration exceeds or is invalid for segment ${segment.id}`);
    }
    if (segment.dialogue !== undefined) {
      if (!Array.isArray(segment.dialogue) || !segment.dialogue.length) throw new Error(`Invalid dialogue turns in segment ${segment.id}`);
      if (segment.speed !== 1) throw new Error('Narrated segments must be 1x');
      let turnCursor = segment.start;
      for (const [turnIndex, turn] of segment.dialogue.entries()) {
        if (![turn.start, turn.end].every(Number.isFinite) || turn.start < turnCursor - 0.000001 || turn.end <= turn.start || turn.end > segment.end + 0.000001) {
          throw new Error(`Invalid dialogue turn timing: ${segment.id}[${turnIndex}]`);
        }
        if (narration !== 'off' && turn.text && !turn.audio) {
          throw new Error(`Step ${segment.id} turn ${turnIndex} needs audio or --narration off`);
        }
        if (turn.audio && narration !== 'off') {
          const media = await probe(await localFile(dir, turn.audio), signal);
          if (!media.streams.some(s => s.codec_type === 'audio') || !(Number(media.format.duration) > 0) || Number(media.format.duration) > turn.end - turn.start + 0.05) {
            throw new Error(`Narration exceeds or is invalid for segment ${segment.id} turn ${turnIndex}`);
          }
        }
        turnCursor = turn.end;
      }
    }
    end = segment.end; duration += (segment.end - segment.start) / segment.speed;
  }
  if (Math.abs(end - data.sourceDuration) > 0.000001 || duration > 120) throw new Error('Invalid edited duration; must cover source and be at most 120 seconds');
  return data;
}

/** Render retained page JPEGs or an ASAP stream. Copy matching H.264 video without re-encoding. */
export async function renderVideo(scenarioDir, runDir, { fps = 30, codec = 'hevc', narration = 'short', signal, log = () => {}, onProgress } = {}) {
  const reporter = createProgressReporter({ emit: onProgress });
  if (!Number.isInteger(fps) || fps < 1 || fps > 60) throw new Error('fps must be an integer from 1 to 60');
  if (!['hevc', 'h264'].includes(codec)) throw new Error('codec must be h264 or hevc');
  if (!['off', 'short', 'long'].includes(narration)) throw new Error('narration must be off, short or long');
  const data = await validateRecording(scenarioDir, narration, signal);
  const canvas = data.canvas;
  const copyVideo = canvas && fps === data.captureFps && codec === 'h264';
  const work = path.join(runDir, 'render-work');
  await mkdir(work, { recursive: true });
  try {
    // Use controlled numeric names: neither concat syntax nor filter expressions
    // interpolate recipe paths, captions or other authored text.
    const filenames = [];
    for (const [i, frame] of (data.frames ?? []).entries()) {
      signal?.throwIfAborted();
      const file = `${String(i).padStart(5, '0')}.jpg`;
      await copyFile(await localFile(scenarioDir, frame.file), path.join(work, file));
      filenames.push(file);
    }
    const inputs = [];
    if (canvas) {
      await copyFile(await localFile(scenarioDir, canvas.file), path.join(work, 'canvas.mp4'));
      inputs.push('-f', 'mov', '-i', 'canvas.mp4');
    }
    // Clip frame *intervals*, not just frame timestamps. A static frame can
    // span a segment boundary; FFmpeg trim would otherwise discard its hold
    // when there is no new packet at the segment's starting timestamp.
    for (const [i, segment] of (canvas ? [] : data.segments).entries()) {
      let first = data.frames.findLastIndex(f => f.sourceTime <= segment.start);
      first = Math.max(0, first);
      const selected = [{ index: first, time: segment.start }];
      for (let j = first + 1; j < data.frames.length && data.frames[j].sourceTime < segment.end; j++) selected.push({ index: j, time: data.frames[j].sourceTime });
      const lines = [];
      selected.forEach((frame, j) => lines.push(`file '${filenames[frame.index]}'`, 'option framerate 1000', `duration ${Math.max(0.001, (selected[j + 1]?.time ?? segment.end) - frame.time)}`));
      lines.push(`file '${filenames[selected.at(-1).index]}'`, 'option framerate 1000');
      const list = `segment-${i}.txt`;
      await writeFile(path.join(work, list), lines.join('\n') + '\n');
      inputs.push('-threads', '1', '-f', 'concat', '-safe', '0', '-i', list);
    }
    const filters = [], audio = [], segments = [];
    let output = 0, totalFrames = 0;
    for (const [i, segment] of data.segments.entries()) {
      const frameCount = canvas ? Math.ceil(canvas.frames * fps / data.captureFps) : Math.max(1, Math.ceil((segment.end - segment.start) / segment.speed * fps));
      const duration = frameCount / fps;
      const mappedDialogue = Array.isArray(segment.dialogue)
        ? segment.dialogue.map(turn => ({
          ...turn,
          outputStart: output + (turn.start - segment.start) / segment.speed,
          outputDuration: (turn.end - turn.start) / segment.speed,
        }))
        : undefined;
      const mappedSegment = {
        ...segment,
        ...(mappedDialogue ? { dialogue: mappedDialogue } : {}),
        outputStart: output,
        outputDuration: duration,
        outputFrames: frameCount,
      };
      segments.push(mappedSegment);
      output += duration; totalFrames += frameCount;
      if (canvas) {
        if (!copyVideo) filters.push(`[0:v]tpad=stop_mode=clone:stop_duration=1,fps=${fps},trim=end_frame=${frameCount},setpts=PTS-STARTPTS,format=yuv420p[v]`);
      } else filters.push(`[${i}:v]setpts=(PTS-STARTPTS)/${segment.speed},tpad=stop_mode=clone:stop_duration=1,fps=${fps},trim=end_frame=${frameCount},setpts=PTS-STARTPTS,scale=in_range=pc:out_range=tv,format=yuv420p[v${i}]`);
      if (narration !== 'off' && segment.audio) {
        const filename = `audio-${audio.length}${path.extname(segment.audio)}`;
        await copyFile(await localFile(scenarioDir, segment.audio), path.join(work, filename));
        inputs.push('-i', filename);
        audio.push({ filename, outputStart: mappedSegment.outputStart + (segment.audioOffset ?? 0) });
      }
      if (narration !== 'off' && mappedDialogue) {
        for (const turn of mappedDialogue) {
          if (!turn.audio) continue;
          const filename = `audio-${audio.length}${path.extname(turn.audio)}`;
          await copyFile(await localFile(scenarioDir, turn.audio), path.join(work, filename));
          inputs.push('-i', filename);
          audio.push({ filename, outputStart: turn.outputStart });
        }
      }
    }
    if (output > 120 || totalFrames > 3600) throw new Error('Video exceeds 120 seconds / 3600 output frames; split the recipe');
    if (!canvas) filters.push(`${segments.map((_, i) => `[v${i}]`).join('')}concat=n=${segments.length}:v=1:a=0[v]`);
    audio.forEach((segment, i) => filters.push(`[${i + segments.length}:a]adelay=${Math.round(segment.outputStart * 1000)}:all=1[a${i}]`));
    if (audio.length) {
      // Mix over a silent track of the exact output length. Padding with apad instead makes FFmpeg 8.1 intermittently
      // hang (endless) or skip the final silence (bounded). Match the first clip so channel conversion cannot change its level.
      const { sample_rate: rate, channels } = (await probe(path.join(work, audio[0].filename), signal)).streams.find(s => s.codec_type === 'audio');
      filters.push(`anullsrc=r=${rate}:cl=${channels === 1 ? 'mono' : 'stereo'}:d=${output}[silence]`);
      filters.push(`[silence]${audio.map((_, i) => `[a${i}]`).join('')}amix=inputs=${audio.length + 1}:duration=first:normalize=0[a]`);
    }
    // Load the graph from disk to keep long recordings within Windows command-line limits.
    await writeFile(path.join(work, 'filters.txt'), filters.join(';\n'));
    log(`Encoding continuous video: ${segments.length} segments, ${output.toFixed(2)}s`);
    reporter.progress(0, totalFrames, 'frames', 'encoding');
    await encodeVideo([...inputs,
      ...(filters.length ? ['-/filter_complex', 'filters.txt'] : []), '-map', copyVideo ? '0:v:0' : '[v]',
      ...(audio.length ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '128k'] : []),
      ...(copyVideo ? ['-c:v', 'copy'] : ['-c:v', codec === 'hevc' ? 'libx265' : 'libx264', '-preset', 'medium', '-crf', codec === 'hevc' ? '28' : '23',
      ...(codec === 'hevc' ? ['-tag:v', 'hvc1'] : []), '-pix_fmt', 'yuv420p', '-color_range', 'tv']), '-movflags', '+faststart', 'demo.mp4'], {
      cwd: work,
      signal,
      onFrame: encoded => reporter.throttledProgress(Math.min(encoded, totalFrames), totalFrames, 'frames', 'encoding'),
    });
    reporter.progress(totalFrames, totalFrames, 'frames', 'encoded');
    const video = path.join(runDir, 'demo.mp4');
    const media = await probe(path.join(work, 'demo.mp4'), signal);
    if (!media.streams.some(s => s.codec_type === 'video') || (audio.length && !media.streams.some(s => s.codec_type === 'audio'))) throw new Error('Encoded media is missing an expected stream');
    if (Math.abs(Number(media.format.duration) - output) > 0.1) throw new Error('Encoded duration differs from source/output mapping');
    await copyFile(path.join(work, 'demo.mp4'), video, constants.COPYFILE_EXCL);
    const review = await reviewFrames(work, runDir, segments, fps, signal);
    if (canvas) {
      await command(mediaBinary('ffmpeg'), ['-v', 'error', '-i', 'demo.mp4', '-frames:v', '1', '../first-frame.jpg'], { cwd: work, signal });
    } else await copyFile(await localFile(scenarioDir, data.frames[0].file), path.join(runDir, 'first-frame.jpg'));
    const transcript = path.join(runDir, 'transcript.txt'), mapping = path.join(runDir, 'timeline.json');
    const transcriptLines = segments.flatMap(s => {
      if (Array.isArray(s.dialogue) && s.dialogue.length) {
        return s.dialogue.map(t => `${s.id}[${t.index}] (${s.speed}x)${t.speakerName ? ` ${t.speakerName}:` : ':'} ${t.text || t.caption || ''}`);
      }
      return [`${s.id} (${s.speed}x): ${s.narration || s.caption || ''}`];
    });
    await writeFile(transcript, transcriptLines.join('\n') + '\n');
    const pointerTrack = (data.pointerTrack || []).map(p => {
      const segment = segments.find(s => p.sourceTime >= s.start && p.sourceTime <= s.end);
      return { ...p, outputTime: segment ? segment.outputStart + Math.min(segment.outputDuration, (p.sourceTime - segment.start) / segment.speed) : null };
    });
    await writeFile(mapping, JSON.stringify({
      sourceDuration: data.sourceDuration,
      outputDuration: output,
      fps,
      ...(data.speakers ? { speakers: data.speakers } : {}),
      segments,
      pointerTrack,
    }, null, 2));
    media.format.filename = video;
    return { video, durationSeconds: Number(media.format.duration), viewport: data.viewport, codec, fps, narration, audioClips: audio.length, ...(canvas ? { canvas } : {}), sourceFrames: canvas?.frames ?? data.frames.length, captureFps: data.captureFps, media, ...review, transcript, mapping };
  } finally { await removeWork(work, log); }
}
