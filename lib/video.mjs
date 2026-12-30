import { chromium } from 'playwright';
import { mkdir, mkdtemp, readFile, stat, writeFile, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { recordingBrowser } from './browser.mjs';
import { within } from './server.mjs';
import { recordCanvas, supportsCanvasShot } from './record-canvas.mjs';
import { prepareAudio } from './audio.mjs';
import { extractAudioEnvelope } from './audio-envelope.mjs';
import { createPacedMouse } from './paced-mouse.mjs';
import { createPointerPop, readPointerPop } from './pointer-pop.mjs';
import { withFocus } from './focus.mjs';
import { checkContinuity, guided, prepareSteps } from './guided.mjs';
import { createVideoOverlay, isNavigationContextError } from './video-overlay.mjs';
import { holdPageFrames, installPageFrames, stepPageFrame } from './page-frames.mjs';
import { createProgressReporter } from './progress.mjs';

const PRESENTER_SIZES = new Set(['hidden', 'pill', 'avatar', 'card']);
const PRESENTER_SLOTS = new Set(['top-right', 'bottom-right', 'top-left', 'bottom-left']);
const PRESENTER_VISUALIZERS = new Set(['orb', 'bars', 'wave']);
const PRESENTER_ANCHORS = new Set(['corner', 'cursor']);
export const defaultCaptureMode = 'stepped';
const CAPTURE_MODES = new Set(['realtime', 'stepped']);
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
const VIDEO_MIME_TYPES = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};
const MAX_PRESENTER_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_PRESENTER_VIDEO_BYTES = 10 * 1024 * 1024;
const DEFAULT_TURN_PAUSE_MS = 350;
const MAX_TURN_PAUSE_MS = 5000;
const DEFAULT_CURSOR_DWELL_MS = 400;
const MAX_CURSOR_DWELL_MS = 5000;
const MAX_DIALOGUE_TURNS = 50;

/** A timed shot has no arbitrary actions to lose when a complete canvas replaces the page. */
export function defineVideo(definition) {
  const recipe = { ...prepareSteps(definition), mode: 'continuous-browser-page' };
  if (recipe.canvasShot === undefined) return recipe;
  const { driver, durationMs, maxSpeed } = recipe.canvasShot ?? {};
  if (recipe.run !== undefined || recipe.segments?.length !== 1 || (recipe.captureMode ?? defaultCaptureMode) !== 'stepped' ||
      !driver || typeof driver !== 'string' || !(durationMs > 0 && durationMs <= 120000) ||
      !Number.isFinite(durationMs) || (maxSpeed !== undefined && (!Number.isFinite(maxSpeed) || maxSpeed <= 0))) {
    throw new Error('canvasShot requires a driver, durationMs (0–120000], optional positive maxSpeed and one stepped segment without run');
  }
  recipe.run = ({ video }) => video.segment(recipe.segments[0].id, () => video.hold(durationMs));
  return recipe;
}
export const defaultCaptureFps = 24;

function serializeRenderer(fn, speakerId) {
  const src = fn.toString().trim();
  const normalized = /^(?:async\s+)?[a-zA-Z_$][\w$]*\s*\(/.test(src) && !/^(?:async\s+)?function\b/.test(src)
    ? (/^async\s+/.test(src) ? `async function ${src.slice(src.indexOf(' ') + 1).trimStart()}` : `function ${src}`)
    : src;
  try {
    // Parse syntax early so native/unserializable functions fail loudly before browser capture.
    new Function(`return (${normalized})`);
  } catch (error) {
    throw new Error(`Speaker "${speakerId}" visual.renderer must be a self-contained serializable function: ${error.message}`);
  }
  return normalized;
}

async function resolveSpeakerMedia(ref, recipeDir, speakerId, field, mimeTypes, maxBytes) {
  if (!ref) return undefined;
  if (typeof ref !== 'string' || !ref.trim()) {
    throw new Error(`Speaker "${speakerId}" ${field} must be a nonempty path or URL`);
  }
  if (/^(?:data:|https?:\/\/)/i.test(ref)) return ref;
  const resolved = path.resolve(recipeDir, ref);
  let info;
  try {
    info = await stat(resolved);
  } catch {
    throw new Error(`Speaker "${speakerId}" ${field} not found: ${ref}`);
  }
  if (!info.isFile()) throw new Error(`Speaker "${speakerId}" ${field} must be a file: ${ref}`);
  if (info.size > maxBytes) {
    const mib = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`Speaker "${speakerId}" ${field} exceeds ${mib} MiB limit: ${ref}`);
  }
  const ext = path.extname(resolved).toLowerCase();
  const mime = mimeTypes[ext];
  if (!mime) throw new Error(`Speaker "${speakerId}" ${field} has unsupported extension "${ext}"`);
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
    if (spec.anchor !== undefined && !PRESENTER_ANCHORS.has(spec.anchor)) {
      throw new Error(`Speaker "${id}" has invalid anchor "${spec.anchor}"`);
    }
    if (spec.visual !== undefined && (!spec.visual || typeof spec.visual !== 'object' || Array.isArray(spec.visual))) {
      throw new Error(`Speaker "${id}" visual must be an object`);
    }
    if (spec.visual?.visualizer !== undefined && !PRESENTER_VISUALIZERS.has(spec.visual.visualizer)) {
      throw new Error(`Speaker "${id}" has invalid visual.visualizer "${spec.visual.visualizer}"`);
    }
    if (spec.visual?.renderer !== undefined && typeof spec.visual.renderer !== 'function') {
      throw new Error(`Speaker "${id}" visual.renderer must be a function`);
    }
    if (spec.audioOptions !== undefined && (!spec.audioOptions || typeof spec.audioOptions !== 'object' || Array.isArray(spec.audioOptions))) {
      throw new Error(`Speaker "${id}" audioOptions must be an object`);
    }
    const accent = spec.accent || DEFAULT_SPEAKER_ACCENTS[index % DEFAULT_SPEAKER_ACCENTS.length];
    const resolvedImage = spec.visual?.image
      ? await resolveSpeakerMedia(spec.visual.image, recipeDir, id, 'visual.image', IMAGE_MIME_TYPES, MAX_PRESENTER_IMAGE_BYTES)
      : undefined;
    const resolvedVideo = spec.visual?.video
      ? await resolveSpeakerMedia(spec.visual.video, recipeDir, id, 'visual.video', VIDEO_MIME_TYPES, MAX_PRESENTER_VIDEO_BYTES)
      : undefined;
    const rendererSource = spec.visual?.renderer ? serializeRenderer(spec.visual.renderer, id) : undefined;
    speakers[id] = { ...spec, accent };
    visuals[id] = {
      ...(resolvedImage ? { image: resolvedImage } : {}),
      ...(resolvedVideo ? { video: resolvedVideo } : {}),
      ...(spec.visual?.visualizer ? { visualizer: spec.visual.visualizer } : {}),
      ...(rendererSource ? { rendererSource } : {}),
    };
    const metaVisual = spec.visual
      ? {
          ...(spec.visual.image ? { image: spec.visual.image } : {}),
          ...(spec.visual.video ? { video: spec.visual.video } : {}),
          ...(spec.visual.visualizer ? { visualizer: spec.visual.visualizer } : {}),
          ...(rendererSource ? { customRenderer: true } : {}),
        }
      : undefined;
    metadata[id] = {
      name: spec.name,
      ...(spec.role ? { role: spec.role } : {}),
      accent,
      ...(spec.slot ? { slot: spec.slot } : {}),
      ...(spec.anchor ? { anchor: spec.anchor } : {}),
      ...(spec.defaultSize ? { defaultSize: spec.defaultSize } : {}),
      ...(metaVisual && Object.keys(metaVisual).length ? { visual: metaVisual } : {}),
    };
    index++;
  }
  return { speakers, metadata, visuals };
}

function buildStageState(visibleEntries, activeSpeakerId, speakers, visuals, { activeTurn, cursorDwellMs = DEFAULT_CURSOR_DWELL_MS } = {}) {
  if (!speakers || !visibleEntries.length) {
    return {
      side: 'right',
      cursorDwellMs,
      ...(activeTurn ? { activeTurn } : {}),
      presenters: [],
    };
  }
  const presenters = [];
  let leftVotes = 0;
  let cornerCount = 0;
  for (const entry of visibleEntries) {
    const spec = speakers[entry.id];
    if (!spec || entry.size === 'hidden') continue;
    const anchor = entry.anchor || spec.anchor || 'corner';
    if (anchor === 'corner') {
      cornerCount++;
      if (spec.slot === 'top-left' || spec.slot === 'bottom-left') leftVotes++;
    }
    const visual = visuals[entry.id] || {};
    presenters.push({
      id: entry.id,
      name: spec.name,
      ...(spec.role ? { role: spec.role } : {}),
      accent: spec.accent,
      ...(visual.image ? { image: visual.image } : {}),
      ...(visual.video ? { video: visual.video } : {}),
      ...(visual.visualizer ? { visualizer: visual.visualizer } : {}),
      ...(visual.rendererSource ? { rendererSource: visual.rendererSource } : {}),
      size: entry.size,
      anchor,
      active: entry.id === activeSpeakerId,
    });
  }
  const side = cornerCount > 0 && leftVotes === cornerCount ? 'left' : 'right';
  return {
    side,
    cursorDwellMs,
    ...(activeTurn ? { activeTurn } : {}),
    presenters,
  };
}

function formatSpeakerCaption(caption, speakerName, multiSpeaker) {
  if (!caption) return '';
  if (multiSpeaker && speakerName) return `${speakerName}: ${caption}`;
  return caption;
}

export async function captureVideo(definition, scenarioDir, options) {
  const staging = await mkdtemp(path.join(tmpdir(), 'stop-motion-video-'));
  try {
    const report = await captureInto(definition, staging, options);
    if (report) await writeFile(path.join(path.dirname(scenarioDir), 'continuity.json'), JSON.stringify(report, null, 2));
  }
  finally {
    try { await cp(staging, scenarioDir, { recursive: true }); }
    finally {
      if (!within(path.resolve(tmpdir()), path.resolve(staging))) throw new Error('Unexpected video staging directory');
      await rm(staging, { recursive: true, force: true });
    }
  }
  return scenarioDir;
}

async function captureInto(definition, dir, { recipeDir, cacheDir, narration, signal, log = () => {}, existingPage, onProgress }) {
  const reporter = createProgressReporter({ emit: onProgress });
  const viewport = definition.viewport || { width: 1280, height: 800 };
  if (![viewport.width, viewport.height].every(n => Number.isInteger(n) && n >= 64 && n <= 4096 && n % 2 === 0)) throw new Error('Viewport dimensions must be even integers from 64 to 4096');
  const captureFps = definition.captureFps ?? defaultCaptureFps;
  if (!Number.isInteger(captureFps) || captureFps < 1 || captureFps > 30) throw new Error('captureFps must be an integer from 1 to 30');
  const captureMode = definition.captureMode ?? defaultCaptureMode;
  if (!CAPTURE_MODES.has(captureMode)) throw new Error(`Invalid captureMode "${definition.captureMode}"`);
  const stepped = captureMode === 'stepped';
  if (definition.stepFrame !== undefined && typeof definition.stepFrame !== 'function') {
    throw new Error('stepFrame must be a function');
  }
  if (definition.stepAnimations !== undefined && typeof definition.stepAnimations !== 'boolean') {
    throw new Error('stepAnimations must be a boolean');
  }
  const stepPageFrames = definition.stepPageFrames ?? false;
  if (typeof stepPageFrames !== 'boolean') throw new Error('stepPageFrames must be a boolean');
  if (stepPageFrames && !stepped) throw new Error("stepPageFrames requires captureMode 'stepped'");
  if (stepPageFrames && existingPage) throw new Error('stepPageFrames needs a page opened by the recorder');
  const stepAnimations = stepped ? (definition.stepAnimations ?? !existingPage) : false;
  const pointer = definition.pointer || { x: 80, y: 80 };
  if (![pointer.x, pointer.y].every(Number.isFinite) || pointer.x < 0 || pointer.x >= viewport.width || pointer.y < 0 || pointer.y >= viewport.height) throw new Error('Initial pointer must be inside the viewport');
  const pointerPop = readPointerPop(definition.pointerPop);
  const turnPauseMs = definition.turnPauseMs ?? DEFAULT_TURN_PAUSE_MS;
  if (!Number.isFinite(turnPauseMs) || turnPauseMs < 0 || turnPauseMs > MAX_TURN_PAUSE_MS) {
    throw new Error(`turnPauseMs must be between 0 and ${MAX_TURN_PAUSE_MS}`);
  }
  const defaultAnchor = definition.presenterAnchor ?? 'corner';
  if (!PRESENTER_ANCHORS.has(defaultAnchor)) {
    throw new Error(`Invalid presenterAnchor "${definition.presenterAnchor}"`);
  }
  const defaultCursorDwellMs = definition.cursorDwellMs ?? DEFAULT_CURSOR_DWELL_MS;
  if (!Number.isFinite(defaultCursorDwellMs) || defaultCursorDwellMs < 0 || defaultCursorDwellMs > MAX_CURSOR_DWELL_MS) {
    throw new Error(`cursorDwellMs must be between 0 and ${MAX_CURSOR_DWELL_MS}`);
  }
  const { speakers, metadata: speakerMetadata, visuals: speakerVisuals } = await validateSpeakers(definition.speakers, recipeDir);
  const multiSpeaker = Boolean(speakers && Object.keys(speakers).length > 1);
  const declared = definition.segments;
  if (typeof definition.ready !== 'function') throw new Error('defineVideo requires ready(page) to navigate and prepare the app before capture');
  if (!Array.isArray(declared) || !declared.length || declared.length > 100) throw new Error('defineVideo requires 1–100 declared segments');
  reporter.progress(0, declared.length, 'segments', 'preparing');
  const ids = new Set(), prepared = [], envelopes = new Map();
  let browser, page, cdp, overlay, pop, active, step = 'setup', recording = false, origin = 0, captureError, lastTime = -Infinity, bytes = 0;
  let frameIndex = 0;
  let carryMs = 0;
  const frameStepMs = 1000 / captureFps;
  const frames = [], pointerTrack = [], segments = [], writes = new Set();
  let cueTimer;
  const errors = [];
  const onPageError = error => errors.push(error.message);
  const abort = () => { void browser?.close().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  const nowSec = () => (stepped ? frameIndex / captureFps : Date.now() / 1000);
  const clock = () => (stepped ? frameIndex / captureFps : Date.now() / 1000 - origin);
  async function saveFrame(buffer, sourceTime, capturedAt) {
    if (frames.length >= 18000 || bytes + buffer.length > 512 * 1024 * 1024) throw new Error('Continuous capture exceeded 18000 frames / 512 MiB; split the recipe');
    bytes += buffer.length;
    const file = `frames/${String(frames.length).padStart(5, '0')}.jpg`;
    frames.push({ file, sourceTime, capturedAt });
    lastTime = sourceTime;
    const pending = writeFile(path.join(dir, file), buffer).catch(error => { captureError ??= error; });
    writes.add(pending); void pending.then(() => writes.delete(pending));
  }
  async function restoreSteppedAnimations() {
    if (!stepAnimations || !page || page.isClosed?.()) return;
    await page.evaluate(() => {
      for (const anim of document.getAnimations()) {
        const owned = anim.__stopMotionOwned;
        if (!owned) continue;
        delete anim.__stopMotionOwned;
        if (owned.wasRunning && anim.playState === 'paused') anim.play();
      }
    }).catch(() => {});
  }
  async function stepOneFrame() {
    check();
    frameIndex += 1;
    if (stepAnimations || speakers) {
      await page.evaluate(({ dt, stepAnimations }) => {
        const overlay = document.getElementById('__stop-motion-video')?.shadowRoot;
        for (const card of overlay?.querySelectorAll('.presenter.leaving') ?? []) card.__stepLeave?.(dt);
        if (!stepAnimations) return;
        for (const anim of document.getAnimations()) {
          if (anim.playState === 'running' && !anim.__stopMotionOwned) {
            anim.__stopMotionOwned = { wasRunning: true, playbackRate: anim.playbackRate };
            anim.pause();
          }
          const owned = anim.__stopMotionOwned;
          if (owned && typeof anim.currentTime === 'number') {
            anim.currentTime += dt * owned.playbackRate;
          }
        }
      }, { dt: frameStepMs, stepAnimations }).catch(async error => {
        // A click can replace the document during the release frames. Restore the
        // overlay on the new page without replaying the click or a game step.
        if (!isNavigationContextError(error)) throw error;
        await page.waitForLoadState('domcontentloaded');
        await overlay.ensure();
      });
    }
    if (stepPageFrames) await stepPageFrame(page, frameStepMs);
    await pop?.step(frameStepMs);
    if (definition.stepFrame) await definition.stepFrame(page, frameStepMs);
    if (!recording) return;
    reporter.heartbeat(clock());
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    const at = frameIndex / captureFps;
    await saveFrame(Buffer.from(data, 'base64'), at, at);
  }
  async function waitMs(ms) {
    if (!stepped) return page.waitForTimeout(ms);
    carryMs += Math.max(0, ms);
    while (carryMs + 1e-6 >= frameStepMs) {
      await stepOneFrame();
      carryMs -= frameStepMs;
    }
  }
  async function boundaryFrame() {
    if (stepped && frames.length > 0) return;
    await overlay?.ensure().catch(() => {});
    const buffer = await page.screenshot({ type: 'jpeg', quality: 85 });
    const at = frames.length ? Math.max(lastTime + 0.000001, clock()) : 0;
    await saveFrame(buffer, at, stepped ? at : Date.now() / 1000);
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
      if (item.presenterAnchor !== undefined && !PRESENTER_ANCHORS.has(item.presenterAnchor)) {
        throw new Error(`Invalid presenterAnchor "${item.presenterAnchor}" in segment "${item.id}"`);
      }
      if (item.cursorDwellMs !== undefined && (!Number.isFinite(item.cursorDwellMs) || item.cursorDwellMs < 0 || item.cursorDwellMs > MAX_CURSOR_DWELL_MS)) {
        throw new Error(`Segment "${item.id}" cursorDwellMs must be between 0 and ${MAX_CURSOR_DWELL_MS}`);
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
          if (turn.anchor !== undefined && !PRESENTER_ANCHORS.has(turn.anchor)) {
            throw new Error(`Invalid presenter anchor "${turn.anchor}" in segment "${item.id}" turn ${turnIndex}`);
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
          if (preparedAudio && speakers && !envelopes.has(preparedAudio.ref)) {
            envelopes.set(preparedAudio.ref, await extractAudioEnvelope(path.join(dir, preparedAudio.ref), { signal }));
          }
          const rawCaption = turn.caption ?? turn.text ?? '';
          const anchor = turn.anchor ?? item.presenterAnchor ?? speaker?.anchor;
          turns.push({
            index: turnIndex,
            ...(speakerId ? { speaker: speakerId, speakerName: speaker.name } : {}),
            ...(turn.text ? { text: turn.text } : {}),
            caption: formatSpeakerCaption(rawCaption, speaker?.name, multiSpeaker),
            ...(turn.size ?? speaker?.defaultSize ? { size: turn.size ?? speaker?.defaultSize } : {}),
            ...(anchor ? { anchor } : {}),
            pauseAfterMs: pauseMs,
            ...(preparedAudio ? { audio: preparedAudio.ref, audioDuration: preparedAudio.duration } : { audioDuration: 0 }),
          });
        }
        prepared.push({ ...item, speed, dialogue: turns, audioDuration: turns.reduce((sum, t) => sum + t.audioDuration, 0) });
      } else {
        const speaker = item.speaker ? speakers[item.speaker] : undefined;
        const audio = await prepareAudio(item, { definition, scenarioDir: dir, recipeDir, cacheDir, narration, signal, speaker });
        if (audio && speakers && !envelopes.has(audio.ref)) {
          envelopes.set(audio.ref, await extractAudioEnvelope(path.join(dir, audio.ref), { signal }));
        }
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
    if (existingPage) {
      page = existingPage;
    } else {
      browser = await chromium.launch(recordingBrowser(definition.browser));
      check();
      page = await browser.newPage({ viewport, baseURL: definition.baseURL, deviceScaleFactor: 1 });
      page.setDefaultTimeout(definition.actionTimeoutMs ?? 30_000);
    }
    page.on('pageerror', onPageError);
    if (stepPageFrames) await page.addInitScript(installPageFrames);
    await definition.ready?.(page);
    check();
    // Before the overlay exists, so its frames are never mistaken for the app's.
    if (stepPageFrames) await holdPageFrames(page);
    const shot = definition.canvasShot;
    const item = prepared[0];
    if (shot && stepped && !existingPage && prepared.length === 1 && !item.caption && !item.dialogue &&
        !item.speaker && item.speed === 1 && item.fitSeconds === undefined && !definition.pointer &&
        !definition.pointerPop && !definition.stepFrame && page.frames().length === 1 &&
        await supportsCanvasShot(page, shot.driver, viewport, captureFps)) {
      step = item.id;
      const count = Math.ceil(Math.max(shot.durationMs / 1000, item.audio ? item.audioDuration + 0.2 : 0) * captureFps);
      const end = count / captureFps;
      if (end > 120) throw new Error('Timed shot exceeds 120 seconds including narration');
      log('Video: ASAP canvas ' + item.id);
      const file = 'frames/canvas.mp4';
      const { video: _path, ...stats } = await recordCanvas(page, {
        driver: shot.driver, frames: count, fps: captureFps, maxSpeed: shot.maxSpeed, video: path.join(dir, file), signal,
      });
      check();
      if (errors.length) throw new Error('Browser errors: ' + errors.join('; '));
      await writeFile(path.join(dir, 'recording.json'), JSON.stringify({
        schema: 2, mode: 'continuous-browser-page', captureMode: 'asap', viewport, captureFps,
        sourceDuration: end, outputDuration: end, canvas: { file, ...stats },
        pointerTrack: [], segments: [{ ...item, start: 0, end, outputStart: 0, outputDuration: end }],
        errors, audioCapture: 'narration-only',
      }, null, 2));
      reporter.progress(1, 1, 'segments', item.id);
      return;
    }
    if (shot) log('Video: using stepped page capture for ' + item.id);
    overlay = createVideoOverlay(page, pointer, { borrowed: Boolean(existingPage), pointerPop, stepped });
    await overlay.install();
    if (pointerPop) pop = createPointerPop(overlay, { idleMs: pointerPop.idleMs, nowSec, waitMs, stepped });
    const mouse = await createPacedMouse(page, {
      ...pointer,
      signal,
      ...(stepped ? { clock: { nowSec, waitMs, stepFrame: stepOneFrame, frameStepMs, stepped: true } } : {}),
      onMove: point => overlay.paintPointer(point),
      onPress: pressed => overlay.paintPointer({ pressed }),
      onSample: sample => pointerTrack.push(sample),
    });
    let stageEntries = [];
    let turnSeq = 0;
    function applySingleSpeakerStage(item) {
      const dwellMs = item.cursorDwellMs ?? defaultCursorDwellMs;
      if (!item.speaker || !speakers?.[item.speaker]) {
        stageEntries = [];
        return {
          caption: item.caption || '',
          captionSpeaker: '',
          captionAccent: '',
          speed: item.speed,
          fitSeconds: item.fitSeconds,
          stage: { side: 'right', cursorDwellMs: dwellMs, presenters: [] },
        };
      }
      const spec = speakers[item.speaker];
      const size = item.presenterSize ?? spec.defaultSize ?? 'pill';
      const anchor = item.presenterAnchor ?? spec.anchor ?? defaultAnchor;
      stageEntries = size === 'hidden' ? [] : [{ id: item.speaker, size, anchor }];
      const activeId = size === 'hidden' ? null : item.speaker;
      const activeTurn = activeId
        ? {
            seq: ++turnSeq,
            startedAtEpoch: Date.now(),
            speakerId: activeId,
            durationMs: Math.round((item.audioDuration || 0) * 1000),
            ...(item.audio && envelopes.has(item.audio) ? { envelope: envelopes.get(item.audio) } : {}),
            text: item.narration || item.caption || '',
          }
        : undefined;
      return {
        caption: item.caption || '',
        captionSpeaker: multiSpeaker ? spec.name : '',
        captionAccent: spec.accent,
        speed: item.speed,
        fitSeconds: item.fitSeconds,
        stage: buildStageState(stageEntries, activeId, speakers, speakerVisuals, { activeTurn, cursorDwellMs: dwellMs }),
      };
    }
    function applyDialogueTurnStage(item, turn, turnIndex) {
      const dwellMs = item.cursorDwellMs ?? defaultCursorDwellMs;
      if (turnIndex === 0 && item.clearStage) stageEntries = [];
      let nextEntries = stageEntries.map(entry => ({ ...entry }));
      const spec = turn.speaker ? speakers?.[turn.speaker] : undefined;
      if (turn.speaker && spec) {
        const size = turn.size ?? item.presenterSize ?? spec.defaultSize ?? 'card';
        const anchor = turn.anchor ?? item.presenterAnchor ?? spec.anchor ?? defaultAnchor;
        const existingIndex = nextEntries.findIndex(entry => entry.id === turn.speaker);
        if (size === 'hidden') {
          if (existingIndex >= 0) nextEntries.splice(existingIndex, 1);
        } else if (existingIndex >= 0) {
          nextEntries[existingIndex].size = size;
          nextEntries[existingIndex].anchor = anchor;
        } else {
          nextEntries.push({ id: turn.speaker, size, anchor });
        }
      }
      stageEntries = nextEntries;
      const activeTurn = turn.speaker
        ? {
            seq: ++turnSeq,
            startedAtEpoch: Date.now(),
            speakerId: turn.speaker,
            durationMs: Math.round((turn.audioDuration || 0) * 1000),
            ...(turn.audio && envelopes.has(turn.audio) ? { envelope: envelopes.get(turn.audio) } : {}),
            text: turn.text || turn.caption || '',
          }
        : undefined;
      return {
        caption: turn.caption || '',
        captionSpeaker: multiSpeaker && spec ? spec.name : '',
        captionAccent: spec?.accent || '',
        speed: item.speed,
        fitSeconds: item.fitSeconds,
        stage: buildStageState(stageEntries, turn.speaker || null, speakers, speakerVisuals, { activeTurn, cursorDwellMs: dwellMs }),
      };
    }

    origin = stepped ? 0 : Date.now() / 1000;
    await boundaryFrame();
    cdp = await page.context().newCDPSession(page);
    const minFrameGap = Math.max(0.012, (1 / captureFps) - 0.006);
    // Chromium stops sending frames when the page goes still. Keep the latest
    // throttled paint until another replaces it or a gap proves it was the
    // start of a hold. Preserve its actual timestamp, even across segments.
    let pendingFrame;
    function retain(frame) {
      const { timestamp } = frame.metadata;
      void saveFrame(Buffer.from(frame.data, 'base64'), timestamp - origin, timestamp)
        .catch(error => { captureError ??= error; });
    }
    if (!stepped) {
      cdp.on('Page.screencastFrame', frame => {
        void cdp.send('Page.screencastFrameAck', { sessionId: frame.sessionId }).catch(() => {});
        const { timestamp } = frame.metadata;
        const sourceTime = timestamp - origin;
        if (!recording || sourceTime <= lastTime || (pendingFrame && timestamp <= pendingFrame.metadata.timestamp)) return;
        if (sourceTime - lastTime < minFrameGap) {
          pendingFrame = frame;
          return;
        }
        if (pendingFrame && timestamp - pendingFrame.metadata.timestamp >= minFrameGap) retain(pendingFrame);
        pendingFrame = undefined;
        retain(frame);
      });
    }
    recording = true;
    if (!stepped) {
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: viewport.width, maxHeight: viewport.height, everyNthFrame: 1 });
    }
    async function present(state) {
      clearTimeout(cueTimer);
      cueTimer = undefined;
      await overlay.setPresentation(state);
      if (stepped) return;
      // An idle compositor can omit the overlay paint entirely. Give the
      // screencast time to deliver it without delaying the recipe's actions.
      const paintedAt = clock();
      const needsFrame = () => recording && cueTimer === timer && lastTime < paintedAt
        && (!pendingFrame || pendingFrame.metadata.timestamp - origin < paintedAt);
      const timer = setTimeout(async () => {
        if (!needsFrame()) return;
        try {
          const at = clock();
          const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
          // A new cue, resumed stream or teardown wins over a late snapshot.
          if (!needsFrame()) return;
          if (pendingFrame) retain(pendingFrame);
          pendingFrame = undefined;
          await saveFrame(Buffer.from(data, 'base64'), at, origin + at);
        } catch (error) {
          if (needsFrame()) captureError ??= error;
        }
      }, 100);
      cueTimer = timer;
    }
    let next = 0;
    function requireSegment(input = false) {
      check();
      if (!active) throw new Error('Video helpers must be awaited inside video.segment()');
      if (input && (active.speed !== 1 || active.fitSeconds !== undefined)) throw new Error('Pointer interactions must be 1x; park the pointer during accelerated waits');
    }
    let pointerBusy = false;
    async function runPointerAction(action) {
      if (pointerBusy) throw new Error('Await the current pointer action before starting another');
      pointerBusy = true;
      try {
        await pop?.show();
        await overlay.setPointerMoving(true);
        return await action();
      } finally {
        pointerBusy = false;
        await overlay.setPointerMoving(false);
        pop?.rest();
      }
    }
    async function segment(id, run, cue) {
      check();
      if (active || prepared[next]?.id !== id) throw new Error('Run each declared segment once, in order, without nesting');
      step = id; log(`Video: ${id}`);
      reporter.progress(segments.length, prepared.length, 'segments', id);
      const item = prepared[next++];
      const start = segments.length ? segments.at(-1).end : 0;
      active = item;
      async function record() {
        // Include any locator wait and the visual lead in the footage, but
        // start speech only once the cue has had time to appear.
        if (cue) await waitMs(cue.options.leadMs ?? 180);
        const speechStart = cue ? clock() : start;
        if (item.dialogue?.length) {
          const recordedTurns = [];
          let turnStart = speechStart;
          for (const [turnIndex, turn] of item.dialogue.entries()) {
            if (turnIndex > 0) {
              turnStart = Math.max(turnStart, clock());
            }
            await present(applyDialogueTurnStage(item, turn, turnIndex));
            if (turnIndex === 0) {
              await run();
            }
            const tailSeconds = turnIndex < item.dialogue.length - 1 ? turn.pauseAfterMs / 1000 : Math.max(0.2, turn.pauseAfterMs / 1000);
            const targetDuration = turn.audio ? turn.audioDuration + tailSeconds : (turnIndex < item.dialogue.length - 1 ? turn.pauseAfterMs / 1000 : 0);
            const remaining = targetDuration - (clock() - turnStart);
            if (remaining > 0) await waitMs(remaining * 1000);
            await overlay.ensure().catch(() => {});
            check();
            const turnEnd = Math.max(clock(), turnStart + 0.01);
            recordedTurns.push({ ...turn, start: turnStart, end: turnEnd });
            turnStart = turnEnd;
          }
          const end = recordedTurns.at(-1).end;
          segments.push({ ...item, dialogue: recordedTurns, start, end });
          reporter.progress(segments.length, prepared.length, 'segments', id);
        } else {
          await present(applySingleSpeakerStage(item));
          await run();
          // Speech is never time-stretched. Let its normal-rate cue finish.
          const duration = item.audio ? item.audioDuration + 0.2 : cue && !definition[guided] ? 1.2 : 0;
          const remaining = duration - (clock() - speechStart);
          if (remaining > 0) await waitMs(remaining * 1000);
          await overlay.ensure().catch(() => {});
          check();
          const end = Math.max(clock(), start + 0.01);
          const delay = cue && item.audio ? { audioOffset: speechStart - start } : {};
          segments.push({ ...item, ...delay, start, end });
          reporter.progress(segments.length, prepared.length, 'segments', id);
        }
      }
      try {
        if (!cue) return await record();
        if (item.speed !== 1 || item.fitSeconds !== undefined) throw new Error('Focus requires a 1x segment');
        await withFocus(page, cue.locator, cue.options, record);
      } finally { active = undefined; }
    }
    const video = {
      now: nowSec,
      segment: (id, run) => segment(id, run),
      focus: (id, locator, options = {}, run = async () => {}) => segment(id, run, { locator, options }),
      async drag(source, destination, options) {
        requireSegment(true);
        await runPointerAction(() => mouse.drag(source, destination, options));
      },
      async click(locator, options) { requireSegment(true); await runPointerAction(() => mouse.click(locator, options)); },
      async dragAt(from, to) { requireSegment(true); await runPointerAction(() => mouse.dragAt(from, to)); },
      async clickAt(x, y) { requireSegment(true); await runPointerAction(() => mouse.clickAt(x, y)); },
      async moveTo(x, y) { requireSegment(true); await runPointerAction(() => mouse.moveTo(x, y)); },
      async hold(milliseconds) {
        requireSegment();
        if (!Number.isFinite(milliseconds) || milliseconds < 0 || milliseconds > 120_000) throw new Error('hold must be 0–120000 ms');
        await waitMs(milliseconds);
      },
      async advanceUntil(predicate, { maxFrames = 600, timeoutMs = 30_000 } = {}) {
        requireSegment();
        if (typeof predicate !== 'function') throw new Error('advanceUntil requires a predicate function');
        if (!Number.isInteger(maxFrames) || maxFrames < 1 || maxFrames > 18_000) throw new Error('advanceUntil maxFrames must be an integer from 1 to 18000');
        if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('advanceUntil timeoutMs must be a positive number');
        const startedAt = Date.now();
        for (let count = 0; count <= maxFrames; count++) {
          check();
          if (await predicate(page)) return count;
          if (count === maxFrames) throw new Error(`advanceUntil exceeded ${maxFrames} frames`);
          if (Date.now() - startedAt > timeoutMs) throw new Error(`advanceUntil timed out after ${timeoutMs} ms`);
          if (stepped) await stepOneFrame();
          else await page.waitForTimeout(frameStepMs);
        }
      },
    };
    const traces = await definition.run({ page, video, signal });
    if (active || next !== prepared.length) throw new Error('Recipe must await every declared segment');
    check();
    if (errors.length) throw new Error(`Browser errors: ${errors.join('; ')}`);
    recording = false;
    if (!stepped) await cdp.send('Page.stopScreencast');
    if (pendingFrame) retain(pendingFrame);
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
      captureMode,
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
    if (definition[guided]) return checkContinuity(traces, { segments, frames, pointerTrack, origin, captureFps });
  } catch (error) {
    step = error.step ?? step;
    error.step = step;
    await page?.screenshot({ path: path.join(dir, 'failure.png') }).catch(() => {});
    await writeFile(path.join(dir, 'failure.json'), JSON.stringify({ error: error.message, step, frames, segments, errors }, null, 2));
    throw error;
  } finally {
    recording = false;
    clearTimeout(cueTimer);
    pop?.dispose();
    page?.off('pageerror', onPageError);
    await restoreSteppedAnimations();
    if (!stepped) await cdp?.send('Page.stopScreencast').catch(() => {});
    await cdp?.detach().catch(() => {});
    await overlay?.dispose();
    await Promise.allSettled(writes);
    signal.removeEventListener('abort', abort);
    await browser?.close().catch(() => {});
  }
}
