import { mkdir, mkdtemp, appendFile, link, rm } from 'node:fs/promises';
import path from 'node:path';
import { command, mediaBinary } from './system.mjs';

const active = new WeakSet();

// Runs inside Chromium. Keep the driver, frame data and encoder in the same realm.
// Drain compressed bytes to Node in batches, never a full movie or a queue of raw frames.
async function openEncoder({ driver, fps, frames, maxSpeed, bitrate, probeOnly, viewport }) {
  const host = window[driver];
  const canvas = host?.canvas;
  if (probeOnly && (host?.completeFrame !== true || !(canvas instanceof HTMLCanvasElement) ||
      canvas.width !== viewport.width || canvas.height !== viewport.height || typeof host.step !== 'function')) return false;
  if (!(canvas instanceof HTMLCanvasElement) || typeof host.step !== 'function') {
    throw new Error('Expected a page driver with canvas and step()');
  }
  const { width, height } = canvas;
  if (!width || !height || width % 2 || height % 2) throw new Error('Expected positive even canvas dimensions');
  const config = {
    codec: 'avc1.42002a', width, height, framerate: fps, bitrate,
    avc: { format: 'annexb' }, latencyMode: 'realtime',
  };
  if (!window.VideoEncoder || !(await VideoEncoder.isConfigSupported(config)).supported) {
    if (probeOnly) return false;
    throw new Error('ASAP needs WebCodecs H.264 in a secure context');
  }
  if (probeOnly) return true;
  const stamp = i => Math.round(i * 1_000_000 / fps);
  let sent = 0, received = 0, start, stepMs = 0, waitMs = 0, failure;
  let chunks = [], unblock;
  const encoder = new VideoEncoder({
    output(chunk) {
      if (chunk.timestamp !== stamp(received++)) failure ??= new Error('Dropped or reordered ASAP frame');
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      chunks.push(bytes);
    },
    error(error) { failure ??= error; unblock?.(); },
  });
  encoder.configure(config);
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  return {
    close() { if (encoder.state !== 'closed') encoder.close(); },
    async batch(count) {
      start ??= performance.now();
      const end = Math.min(frames, sent + count);
      for (; sent < end; sent++) {
        if (failure) throw failure;
        const before = performance.now();
        await host.step({ index: sent, fps, timeMs: (sent + 1) * 1000 / fps, dtMs: 1000 / fps });
        stepMs += performance.now() - before;
        if (canvas !== host.canvas || canvas.width !== width || canvas.height !== height) {
          throw new Error('ASAP canvas changed during recording');
        }
        const frame = new VideoFrame(canvas, { timestamp: stamp(sent), duration: stamp(sent + 1) - stamp(sent) });
        try { encoder.encode(frame, { keyFrame: sent % (4 * fps) === 0 }); }
        finally { frame.close(); }
        // Let a slow encoder catch up without changing the simulation timestep.
        while (encoder.encodeQueueSize > 5 && !failure) {
          await new Promise(resolve => {
            unblock = resolve;
            encoder.addEventListener('dequeue', resolve, { once: true });
          });
          unblock = undefined;
        }
        if (maxSpeed) {
          const now = performance.now();
          const remaining = (sent + 1) * 1000 / (fps * maxSpeed) - (now - start);
          if (remaining > 0) {
            await sleep(remaining);
            waitMs += performance.now() - now;
          }
        }
      }
      if (sent === frames) await encoder.flush();
      if (failure) throw failure;
      if (sent === frames && received !== frames) throw new Error('Incomplete ASAP recording');
      // Detach before awaiting the copy. Encoder callbacks can deliver more frames during it.
      const batch = chunks;
      chunks = [];
      const data = await new Blob(batch).arrayBuffer();
      return { sent, stepMs, waitMs, bytes: new Uint8Array(data).toBase64() };
    },
  };
}

/** Check the same codec and dimensions before committing a stepped shot to the driver. */
export function supportsCanvasShot(page, driver, viewport, fps) {
  return page.evaluate(openEncoder, { driver, viewport, fps, bitrate: 4_000_000, probeOnly: true });
}

/** Opt-in ASAP mode for a prepared page. Its driver owns simulation and UI compositing. */
export async function recordCanvas(page, {
  driver, video, frames, fps = 24, maxSpeed, bitrate = 4_000_000, audio, signal,
}) {
  if (!driver || typeof driver !== 'string' || typeof video !== 'string' || !video.endsWith('.mp4')) {
    throw new Error('ASAP requires a driver name and .mp4 video path');
  }
  if (!Number.isSafeInteger(frames) || frames < 1 || !Number.isInteger(fps) || fps < 1 || fps > 60 ||
      !Number.isSafeInteger(bitrate) || bitrate < 1 ||
      (maxSpeed !== undefined && (!Number.isFinite(maxSpeed) || maxSpeed <= 0))) {
    throw new Error('Expected positive integer frames, fps (1–60), bitrate and a positive optional maxSpeed');
  }
  signal?.throwIfAborted();
  if (active.has(page)) throw new Error('ASAP already recording this page');
  active.add(page);
  let dir, session;
  try {
    video = path.resolve(video);
    await mkdir(path.dirname(video), { recursive: true });
    dir = await mkdtemp(path.join(path.dirname(video), '.asap-'));
    const stream = path.join(dir, 'frames.h264');
    const movie = path.join(dir, 'movie.mp4');
    const start = performance.now();
    session = await page.evaluateHandle(openEncoder, { driver, fps, frames, maxSpeed, bitrate });
    let result;
    do {
      signal?.throwIfAborted();
      // With a cap, check cancellation at least once per second of requested pacing.
      const size = maxSpeed ? Math.max(1, Math.min(48, Math.floor(fps * maxSpeed))) : 48;
      result = await session.evaluate((recorder, size) => recorder.batch(size), size);
      await appendFile(stream, Buffer.from(result.bytes, 'base64'));
    } while (result.sent < frames);
    const captureMs = performance.now() - start;
    signal?.throwIfAborted();
    await command(mediaBinary('ffmpeg'), [
      '-v', 'error', '-r', String(fps), '-i', stream,
      ...(audio ? ['-t', String(frames / fps), '-i', path.resolve(audio), '-map', '0:v', '-map', '1:a:0', '-c:a', 'aac'] : []),
      '-c:v', 'copy', '-movflags', '+faststart', movie,
    ], { signal });
    const { stdout } = await command(mediaBinary('ffprobe'), [
      '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames,duration', '-of', 'json', movie,
    ], { signal });
    const [track] = JSON.parse(stdout).streams;
    if (Number(track?.nb_frames) !== frames || !(Math.abs(Number(track.duration) - frames / fps) <= 0.00001)) {
      throw new Error('Incomplete ASAP MP4 or incorrect playback duration');
    }
    signal?.throwIfAborted();
    // Publish only a complete file and never overwrite an existing take.
    await link(movie, video);
    const totalMs = performance.now() - start;
    const durationMs = frames * 1000 / fps;
    return { video, frames, fps, durationMs, captureMs, totalMs, captureSpeed: durationMs / captureMs,
      speed: durationMs / totalMs, stepMs: result.stepMs, waitMs: result.waitMs };
  } finally {
    active.delete(page);
    if (session) {
      await session.evaluate(recorder => recorder.close()).catch(() => {});
      await session.dispose().catch(() => {});
    }
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
