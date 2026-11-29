import { chromium } from 'playwright';
import { mkdir, mkdtemp, readFile, stat, writeFile, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { within } from './server.mjs';
import { prepareAudio } from './audio.mjs';
import { createPacedMouse } from './paced-mouse.mjs';
import { createVideoOverlay } from './video-overlay.mjs';

const PRESENTER_SIZES = new Set(['hidden', 'pill', 'avatar', 'card']);
const PRESENTER_SLOTS = new Set(['top-right', 'bottom-right', 'top-left', 'bottom-left']);
const DEFAULT_SPEAKER_ACCENTS = ['#38bdf8', '#fb923c', '#a78bfa', '#34d399', '#f472b6'];
const IMAGE_MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
};
const MAX_PRESENTER_IMAGE_BYTES = 5 * 1024 * 1024;
const DEFAULT_TURN_PAUSE_MS = 350;
const MAX_TURN_PAUSE_MS = 5000;
const MAX_DIALOGUE_TURNS = 50;

export const defineVideo = definition => ({ ...definition, mode: 'continuous-browser-page' });

async function resolveSpeakerImage(imageRef, recipeDir, speakerId) {
  if (!imageRef) return undefined;
  if (typeof imageRef !== 'string' || !imageRef.trim()) {
    throw new Error(`Speaker "${speakerId}" visual.image must be a nonempty path or URL`);
  }
  if (/^(?:data:|https?:\/\/)/i.test(imageRef)) return imageRef;
  const resolved = path.resolve(recipeDir, imageRef);
  let info;
  try {
    info = await stat(resolved);
  } catch {
    throw new Error(`Speaker "${speakerId}" visual.image not found: ${imageRef}`);
  }
  if (!info.isFile()) throw new Error(`Speaker "${speakerId}" visual.image must be a file: ${imageRef}`);
  if (info.size > MAX_PRESENTER_IMAGE_BYTES) {
    throw new Error(`Speaker "${speakerId}" visual.image exceeds 5 MiB limit: ${imageRef}`);
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = IMAGE_MIME_TYPES[ext];
  if (!mime) throw new Error(`Speaker "${speakerId}" visual.image has unsupported extension "${ext}"`);
  const bytes = await readFile(resolved);
  return `data:${mime};base64,${bytes.toString('base64')}`;
}

async function validateSpeakers(rawSpeakers, recipeDir) {
  if (rawSpeakers === undefined) return { speakers: undefined, metadata: undefined, visuals: {} };
  if (!rawSpeakers || typeof rawSpeakers !== 'object' || Array.isArray(rawSpeakers)) {
    throw new Error('speakers must be an object keyed by speaker ID');
  }
  const speakers = {};
  const metadata = {};
  const visuals = {};
  let index = 0;
  for (const [id, spec] of Object.entries(rawSpeakers)) {
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error(`Invalid speaker ID "${id}": use letters, digits, _ or -`);
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw new Error(`Speaker "${id}" must be an object`);
    if (typeof spec.name !== 'string' || !spec.name.trim()) throw new Error(`Speaker "${id}" requires a nonempty name`);
    if (spec.defaultSize !== undefined && !PRESENTER_SIZES.has(spec.defaultSize)) {
      throw new Error(`Speaker "${id}" has invalid defaultSize "${spec.defaultSize}"`);
    }
    if (spec.slot !== undefined && !PRESENTER_SLOTS.has(spec.slot)) {
      throw new Error(`Speaker "${id}" has invalid slot "${spec.slot}"`);
    }
    if (spec.audioOptions !== undefined && (!spec.audioOptions || typeof spec.audioOptions !== 'object' || Array.isArray(spec.audioOptions))) {
      throw new Error(`Speaker "${id}" audioOptions must be an object`);
    }
    const accent = spec.accent || DEFAULT_SPEAKER_ACCENTS[index % DEFAULT_SPEAKER_ACCENTS.length];
    const resolvedImage = spec.visual?.image ? await resolveSpeakerImage(spec.visual.image, recipeDir, id) : undefined;
    speakers[id] = { ...spec, accent };
    visuals[id] = { ...(resolvedImage ? { image: resolvedImage } : {}) };
    metadata[id] = {
      name: spec.name,
      ...(spec.role ? { role: spec.role } : {}),
      accent,
      ...(spec.slot ? { slot: spec.slot } : {}),
      ...(spec.defaultSize ? { defaultSize: spec.defaultSize } : {}),
      ...(spec.visual ? { visual: spec.visual } : {}),
    };
    index++;
  }
  return { speakers, metadata, visuals };
}

function buildStageState(visibleEntries, activeSpeakerId, speakers, visuals) {
  if (!speakers || !visibleEntries.length) return { side: 'right', presenters: [] };
  const presenters = [];
  let leftVotes = 0;
  for (const entry of visibleEntries) {
    const spec = speakers[entry.id];
    if (!spec || entry.size === 'hidden') continue;
    if (spec.slot === 'top-left' || spec.slot === 'bottom-left') leftVotes++;
    presenters.push({
      id: entry.id,
      name: spec.name,
      ...(spec.role ? { role: spec.role } : {}),
      accent: spec.accent,
      ...(visuals[entry.id]?.image ? { image: visuals[entry.id].image } : {}),
      size: entry.size,
      active: entry.id === activeSpeakerId,
    });
  }
  const side = presenters.length > 0 && leftVotes === presenters.length ? 'left' : 'right';
  return { side, presenters };
}

function formatSpeakerCaption(caption, speakerName, multiSpeaker) {
  if (!caption) return '';
  if (multiSpeaker && speakerName) return `${speakerName}: ${caption}`;
  return caption;
}

export async function captureVideo(definition, scenarioDir, options) {
  const staging = await mkdtemp(path.join(tmpdir(), 'stop-motion-video-'));
  try { await captureInto(definition, staging, options); }
  finally {
    try { await cp(staging, scenarioDir, { recursive: true }); }
    finally {
      if (!within(path.resolve(tmpdir()), path.resolve(staging))) throw new Error('Unexpected video staging directory');
      await rm(staging, { recursive: true, force: true });
    }
  }
  return scenarioDir;
}

async function captureInto(definition, dir, { recipeDir, cacheDir, narration, signal, log = () => {} }) {
  const viewport = definition.viewport || { width: 1280, height: 800 };
  if (![viewport.width, viewport.height].every(n => Number.isInteger(n) && n >= 64 && n <= 4096 && n % 2 === 0)) throw new Error('Viewport dimensions must be even integers from 64 to 4096');
  const captureFps = definition.captureFps ?? 24;
  if (!Number.isInteger(captureFps) || captureFps < 1 || captureFps > 30) throw new Error('captureFps must be an integer from 1 to 30');
  const pointer = definition.pointer || { x: 80, y: 80 };
  if (![pointer.x, pointer.y].every(Number.isFinite) || pointer.x < 0 || pointer.x >= viewport.width || pointer.y < 0 || pointer.y >= viewport.height) throw new Error('Initial pointer must be inside the viewport');
  const turnPauseMs = definition.turnPauseMs ?? DEFAULT_TURN_PAUSE_MS;
  if (!Number.isFinite(turnPauseMs) || turnPauseMs < 0 || turnPauseMs > MAX_TURN_PAUSE_MS) {
    throw new Error(`turnPauseMs must be between 0 and ${MAX_TURN_PAUSE_MS}`);
  }
  const { speakers, metadata: speakerMetadata, visuals: speakerVisuals } = await validateSpeakers(definition.speakers, recipeDir);
  const multiSpeaker = Boolean(speakers && Object.keys(speakers).length > 1);
  const declared = definition.segments;
  if (typeof definition.ready !== 'function') throw new Error('defineVideo requires ready(page) to navigate and prepare the app before capture');
  if (!Array.isArray(declared) || !declared.length || declared.length > 100) throw new Error('defineVideo requires 1–100 declared segments');
  const ids = new Set(), prepared = [];
  let browser, page, cdp, overlay, active, step = 'setup', recording = false, origin, captureError, lastTime = -Infinity, bytes = 0;
  const frames = [], pointerTrack = [], segments = [], writes = new Set();
  const errors = [];
  const abort = () => { void browser?.close().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  const clock = () => Date.now() / 1000 - origin;
  async function saveFrame(buffer, sourceTime, capturedAt) {
    if (frames.length >= 18000 || bytes + buffer.length > 512 * 1024 * 1024) throw new Error('Continuous capture exceeded 18000 frames / 512 MiB; split the recipe');
    bytes += buffer.length;
    const file = `frames/${String(frames.length).padStart(5, '0')}.jpg`;
    frames.push({ file, sourceTime, capturedAt });
    lastTime = sourceTime;
    const pending = writeFile(path.join(dir, file), buffer).catch(error => { captureError ??= error; });
    writes.add(pending); void pending.then(() => writes.delete(pending));
  }
  async function boundaryFrame() {
    await overlay?.ensure().catch(() => {});
    const buffer = await page.screenshot({ type: 'jpeg', quality: 85 });
    await saveFrame(buffer, frames.length ? Math.max(lastTime + 0.000001, clock()) : 0, Date.now() / 1000);
  }
  function check() { signal.throwIfAborted(); if (captureError) throw captureError; }
  try {
    await mkdir(path.join(dir, 'frames'), { recursive: true });
    for (const item of declared) {
      step = item.id || 'segments';
      if (!/^[a-zA-Z0-9_-]+$/.test(item.id || '') || ids.has(item.id)) throw new Error('Every segment needs a unique id containing letters, digits, _ or -');
      ids.add(item.id);
      const fit = item.fitSeconds;
      if (fit !== undefined) {
        if (!Number.isFinite(fit) || fit <= 0) throw new Error('Segment fitSeconds must be a positive number');
        if (item.speed !== undefined) throw new Error('Use either speed or fitSeconds on a segment, not both');
      }
      const speed = item.speed ?? 1;
      if (!Number.isFinite(speed) || speed < 1 || speed > 20) throw new Error('Segment speed must be between 1 and 20');
      const hasDialogue = item.dialogue !== undefined;
      if (hasDialogue && (item.narration || item.audio)) {
        throw new Error('Use either dialogue or narration/audio on a segment, not both');
      }
      if ((speed !== 1 || fit !== undefined) && (item.narration || item.audio || hasDialogue)) {
        throw new Error('Narrated segments must be 1x; separate accelerated waits from speech');
      }
      if (item.speaker !== undefined && (!speakers || !speakers[item.speaker])) {
        throw new Error(`Unknown speaker "${item.speaker}" in segment "${item.id}"`);
      }
      if (item.presenterSize !== undefined && !PRESENTER_SIZES.has(item.presenterSize)) {
        throw new Error(`Invalid presenterSize "${item.presenterSize}" in segment "${item.id}"`);
      }
      check();
      if (hasDialogue) {
        if (!Array.isArray(item.dialogue) || !item.dialogue.length || item.dialogue.length > MAX_DIALOGUE_TURNS) {
          throw new Error(`Segment "${item.id}" dialogue must contain 1–${MAX_DIALOGUE_TURNS} turns`);
        }
        const turns = [];
        for (const [turnIndex, turn] of item.dialogue.entries()) {
          if (!turn || typeof turn !== 'object' || Array.isArray(turn)) {
            throw new Error(`Segment "${item.id}" dialogue turn ${turnIndex} must be an object`);
          }
          if ((!turn.text || typeof turn.text !== 'string' || !turn.text.trim()) && !turn.audio) {
            throw new Error(`Segment "${item.id}" dialogue turn ${turnIndex} requires text or audio`);
          }
          const speakerId = turn.speaker ?? item.speaker;
          if (speakerId !== undefined && (!speakers || !speakers[speakerId])) {
            throw new Error(`Unknown speaker "${speakerId}" in segment "${item.id}" turn ${turnIndex}`);
          }
          if (turn.size !== undefined && !PRESENTER_SIZES.has(turn.size)) {
            throw new Error(`Invalid presenter size "${turn.size}" in segment "${item.id}" turn ${turnIndex}`);
          }
          const pauseMs = turn.pauseAfterMs ?? (turnIndex < item.dialogue.length - 1 ? turnPauseMs : 0);
          if (!Number.isFinite(pauseMs) || pauseMs < 0 || pauseMs > MAX_TURN_PAUSE_MS) {
            throw new Error(`Segment "${item.id}" turn ${turnIndex} pauseAfterMs must be between 0 and ${MAX_TURN_PAUSE_MS}`);
          }
          check();
          const speaker = speakerId ? speakers[speakerId] : undefined;
          const preparedAudio = await prepareAudio(
            { id: `${item.id}-turn-${turnIndex}`, narration: turn.text, audio: turn.audio },
            { definition, scenarioDir: dir, recipeDir, cacheDir, narration, signal, speaker },
          );
          const rawCaption = turn.caption ?? turn.text ?? '';
          turns.push({
            index: turnIndex,
            ...(speakerId ? { speaker: speakerId, speakerName: speaker.name } : {}),
            ...(turn.text ? { text: turn.text } : {}),
            caption: formatSpeakerCaption(rawCaption, speaker?.name, multiSpeaker),
            ...(turn.size ?? speaker?.defaultSize ? { size: turn.size ?? speaker?.defaultSize } : {}),
            pauseAfterMs: pauseMs,
            ...(preparedAudio ? { audio: preparedAudio.ref, audioDuration: preparedAudio.duration } : { audioDuration: 0 }),
          });
        }
        prepared.push({ ...item, speed, dialogue: turns, audioDuration: turns.reduce((sum, t) => sum + t.audioDuration, 0) });
      } else {
        const speaker = item.speaker ? speakers[item.speaker] : undefined;
        const audio = await prepareAudio(item, { definition, scenarioDir: dir, recipeDir, cacheDir, narration, signal, speaker });
        const displayCaption = formatSpeakerCaption(item.caption, speaker?.name, multiSpeaker);
        prepared.push({
          ...item,
          ...(speaker ? { speakerName: speaker.name } : {}),
          ...(displayCaption ? { caption: displayCaption } : {}),
          speed,
          audio: audio?.ref,
          audioDuration: audio?.duration || 0,
        });
      }
    }
    step = 'setup';
    check();
    browser = await chromium.launch({ ...definition.browser, headless: true });
    check();
    page = await browser.newPage({ viewport, baseURL: definition.baseURL, deviceScaleFactor: 1 });
    page.setDefaultTimeout(definition.actionTimeoutMs ?? 30_000);
    page.on('pageerror', error => errors.push(error.message));
    await definition.ready?.(page);
    overlay = createVideoOverlay(page, pointer);
    await overlay.install();
    const mouse = await createPacedMouse(page, {
      ...pointer,
      signal,
      onSample: sample => {
        pointerTrack.push(sample);
        overlay.setPointer(sample);
      },
    });
    let stageEntries = [];
    function applySingleSpeakerStage(item) {
      if (!item.speaker || !speakers?.[item.speaker]) {
        stageEntries = [];
        return {
          caption: item.caption || '',
          captionSpeaker: '',
          captionAccent: '',
          speed: item.speed,
          fitSeconds: item.fitSeconds,
          stage: { side: 'right', presenters: [] },
        };
      }
      const spec = speakers[item.speaker];
      const size = item.presenterSize ?? spec.defaultSize ?? 'pill';
      stageEntries = size === 'hidden' ? [] : [{ id: item.speaker, size }];
      const activeId = size === 'hidden' ? null : item.speaker;
      return {
        caption: item.caption || '',
        captionSpeaker: multiSpeaker ? spec.name : '',
        captionAccent: spec.accent,
        speed: item.speed,
        fitSeconds: item.fitSeconds,
        stage: buildStageState(stageEntries, activeId, speakers, speakerVisuals),
      };
    }
    function applyDialogueTurnStage(item, turn, turnIndex) {
      if (turnIndex === 0 && item.clearStage) stageEntries = [];
      let nextEntries = stageEntries.map(entry => ({ ...entry }));
      const spec = turn.speaker ? speakers?.[turn.speaker] : undefined;
      if (turn.speaker && spec) {
        const size = turn.size ?? item.presenterSize ?? spec.defaultSize ?? 'card';
        const existingIndex = nextEntries.findIndex(entry => entry.id === turn.speaker);
        if (size === 'hidden') {
          if (existingIndex >= 0) nextEntries.splice(existingIndex, 1);
        } else if (existingIndex >= 0) {
          nextEntries[existingIndex].size = size;
        } else {
          nextEntries.push({ id: turn.speaker, size });
        }
      }
      stageEntries = nextEntries;
      return {
        caption: turn.caption || '',
        captionSpeaker: multiSpeaker && spec ? spec.name : '',
        captionAccent: spec?.accent || '',
        speed: item.speed,
        fitSeconds: item.fitSeconds,
        stage: buildStageState(stageEntries, turn.speaker || null, speakers, speakerVisuals),
      };
    }

    origin = Date.now() / 1000;
    await boundaryFrame();
    cdp = await page.context().newCDPSession(page);
    const minFrameGap = Math.max(0.012, (1 / captureFps) - 0.006);
    cdp.on('Page.screencastFrame', frame => {
      void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
      const sourceTime = frame.metadata.timestamp - origin;
      if (!recording || sourceTime - lastTime < minFrameGap) return;
      void saveFrame(Buffer.from(frame.data, 'base64'), sourceTime, frame.metadata.timestamp).catch(error => { captureError ??= error; });
    });
    recording = true;
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });
    let next = 0;
    function requireSegment(input = false) {
      check();
      if (!active) throw new Error('Video helpers must be awaited inside video.segment()');
      if (input && (active.speed !== 1 || active.fitSeconds !== undefined)) throw new Error('Pointer interactions must be 1x; park the pointer during accelerated waits');
    }
    const video = {
      async segment(id, run) {
        check();
        if (active || prepared[next]?.id !== id) throw new Error('Run each declared segment once, in order, without nesting');
        step = id; log(`Video: ${id}`);
        const item = prepared[next++];
        const start = segments.length ? segments.at(-1).end : 0;
        active = item;
        try {
          if (item.dialogue?.length) {
            const recordedTurns = [];
            let turnStart = start;
            for (const [turnIndex, turn] of item.dialogue.entries()) {
              if (turnIndex > 0) {
                turnStart = Math.max(turnStart, clock());
              }
              await overlay.setPresentation(applyDialogueTurnStage(item, turn, turnIndex));
              if (turnIndex === 0) {
                await run();
              }
              const tailSeconds = turnIndex < item.dialogue.length - 1 ? turn.pauseAfterMs / 1000 : Math.max(0.2, turn.pauseAfterMs / 1000);
              const targetDuration = turn.audio ? turn.audioDuration + tailSeconds : (turnIndex < item.dialogue.length - 1 ? turn.pauseAfterMs / 1000 : 0);
              const remaining = targetDuration - (clock() - turnStart);
              if (remaining > 0) await page.waitForTimeout(remaining * 1000);
              await overlay.ensure().catch(() => {});
              check();
              const turnEnd = Math.max(clock(), turnStart + 0.01);
              recordedTurns.push({ ...turn, start: turnStart, end: turnEnd });
              turnStart = turnEnd;
            }
            const end = recordedTurns.at(-1).end;
            segments.push({ ...item, dialogue: recordedTurns, start, end });
          } else {
            await overlay.setPresentation(applySingleSpeakerStage(item));
            await run();
            // Speech is never time-stretched. Let its normal-rate cue finish.
            const remaining = item.audioDuration + 0.2 - (clock() - start);
            if (item.audio && remaining > 0) await page.waitForTimeout(remaining * 1000);
            await overlay.ensure().catch(() => {});
            check();
            const end = Math.max(clock(), start + 0.01);
            segments.push({ ...item, start, end });
          }
        } finally { active = undefined; }
      },
      async click(locator) { requireSegment(true); await mouse.click(locator); },
      async clickAt(x, y) { requireSegment(true); await mouse.clickAt(x, y); },
      async moveTo(x, y) { requireSegment(true); await mouse.moveTo(x, y); },
      async hold(milliseconds) {
        requireSegment();
        if (!Number.isFinite(milliseconds) || milliseconds < 0 || milliseconds > 120_000) throw new Error('hold must be 0–120000 ms');
        await page.waitForTimeout(milliseconds);
      },
    };
    await definition.run({ page, video, signal });
    if (active || next !== prepared.length) throw new Error('Recipe must await every declared segment');
    check();
    if (errors.length) throw new Error(`Browser errors: ${errors.join('; ')}`);
    recording = false;
    await cdp.send('Page.stopScreencast');
    await boundaryFrame();
    await Promise.all(writes);
    check();
    // Browser timestamps can lead the wall clock by a few milliseconds. The
    // final declared interval must include every frame actually recorded.
    const finalEnd = Math.max(segments.at(-1).end, lastTime);
    segments.at(-1).end = finalEnd;
    if (segments.at(-1).dialogue?.length) {
      segments.at(-1).dialogue.at(-1).end = Math.max(segments.at(-1).dialogue.at(-1).end, finalEnd);
    }
    let output = 0;
    for (const entry of segments) {
      // fitSeconds: pick the speed that makes this footage last that long, never slower than 1x and never past the 20x cap.
      if (entry.fitSeconds !== undefined) {
        const needed = (entry.end - entry.start) / entry.fitSeconds;
        entry.speed = Math.min(20, Math.max(1, Math.round(needed * 100) / 100));
        entry.fitMet = needed <= 20;
        if (!entry.fitMet) log(`Video: ${entry.id} needs ${needed.toFixed(1)}x to fit ${entry.fitSeconds}s; capped at 20x`);
      }
      entry.outputStart = output; entry.outputDuration = (entry.end - entry.start) / entry.speed;
      if (entry.dialogue?.length) {
        for (const turn of entry.dialogue) {
          turn.outputStart = entry.outputStart + (turn.start - entry.start) / entry.speed;
          turn.outputDuration = (turn.end - turn.start) / entry.speed;
        }
      }
      output += entry.outputDuration;
    }
    if (output > 120) throw new Error('Edited video exceeds 120 seconds; split the recipe');
    const duration = segments.at(-1).end;
    const track = pointerTrack.map(p => ({ ...p, sourceTime: Math.max(0, p.at - origin) }));
    await writeFile(path.join(dir, 'recording.json'), JSON.stringify({
      schema: 1,
      mode: 'continuous-browser-page',
      viewport,
      captureFps,
      sourceDuration: duration,
      outputDuration: output,
      ...(speakerMetadata ? { speakers: speakerMetadata } : {}),
      frames,
      pointerTrack: track,
      segments,
      errors,
      audioCapture: 'narration-only',
    }, null, 2));
  } catch (error) {
    error.step = step;
    await page?.screenshot({ path: path.join(dir, 'failure.png') }).catch(() => {});
    await writeFile(path.join(dir, 'failure.json'), JSON.stringify({ error: error.message, step, frames, segments, errors }, null, 2));
    throw error;
  } finally {
    recording = false;
    overlay?.dispose();
    await cdp?.send('Page.stopScreencast').catch(() => {});
    await Promise.allSettled(writes);
    signal.removeEventListener('abort', abort);
    await browser?.close().catch(() => {});
  }
}
