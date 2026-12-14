import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { localFile } from './server.mjs';

const background = '#182a42';
const defaultHoldMs = 1500;
const maxPixelBytes = 256 * 1024 * 1024;

export function validateGifStep(value, id) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`Step ${id}: gif must be an object`);
  const { caption, holdMs } = value;
  if (caption !== undefined && (typeof caption !== 'string' || caption.length > 240)) {
    throw new Error(`Step ${id}: GIF caption must be text up to 240 characters`);
  }
  if (holdMs !== undefined && (!Number.isInteger(holdMs) || holdMs < 20 || holdMs > 60000 || holdMs % 10 !== 0)) {
    throw new Error(`Step ${id}: GIF holdMs must be a multiple of 10 from 20 to 60000`);
  }
  return { caption, holdMs };
}

function cursorSvg({ x, y }, width, height) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <path transform="translate(${x} ${y})" d="M0 0V20L5 15L10 24L14 22L9 13L18 12Z"
      fill="white" stroke="#101827" stroke-width="2" stroke-linejoin="round"/>
  </svg>`);
}

async function captionImage(caption, width, padding) {
  const text = caption.trim();
  if (!text) return null;
  const escaped = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  const fontSize = Math.max(12, Math.min(28, Math.round(width / 36)));
  return sharp({ text: {
    text: `<span foreground="white">${escaped}</span>`,
    font: `sans-serif bold ${fontSize}`,
    width: width - padding * 2,
    wrap: 'word-char',
    rgba: true,
  } }).png().toBuffer({ resolveWithObject: true });
}

export async function renderGif(scenarioDir, runDir, { cursorFrames = 0, signal, log = () => {} } = {}) {
  if (cursorFrames !== 0 && cursorFrames !== 3) throw new Error('GIF cursor frames must be 0 or 3');
  signal?.throwIfAborted();
  const manifest = JSON.parse(await readFile(path.join(scenarioDir, 'manifest.json'), 'utf8'));
  const { width, height } = manifest.viewport || {};
  if (![width, height].every(n => Number.isInteger(n) && n >= 64 && n <= 4096)) {
    throw new Error('GIF viewport dimensions must be integers from 64 to 4096');
  }
  if (!Array.isArray(manifest.events)) throw new Error('Scenario has no events');
  const marked = manifest.events.filter(event => event?.gif !== undefined);
  const selected = marked.length ? marked : manifest.events.filter(event => event?.screenshotRef && !event.focusTransition);
  if (!selected.length) throw new Error('Scenario has no screenshot steps for GIF export');

  const steps = selected.map(event => {
    if (!event.id || !event.screenshotRef || ![event.cursor?.x, event.cursor?.y].every(Number.isFinite)) {
      throw new Error(`Invalid GIF screenshot step: ${event.id}`);
    }
    const { caption, holdMs = defaultHoldMs } = event.gif === undefined ? {} : validateGifStep(event.gif, event.id);
    const legacyText = event.narrationShort || event.narrationLong;
    return {
      ref: event.screenshotRef,
      caption: caption ?? (typeof legacyText === 'string' ? legacyText.slice(0, 240) : ''),
      holdMs,
      x: Math.max(0, Math.min(width - 1, Math.round(event.cursor.x))),
      y: Math.max(0, Math.min(height - 1, Math.round(event.cursor.y))),
    };
  });
  const padding = Math.max(8, Math.min(24, Math.round(width / 50)));
  let captionHeight = 0;
  const timeline = [];
  for (const [index, step] of steps.entries()) {
    signal?.throwIfAborted();
    step.file = await localFile(scenarioDir, step.ref);
    step.text = await captionImage(step.caption, width, padding);
    if (step.text) captionHeight = Math.max(captionHeight, step.text.info.height + 2 * padding);
    const next = steps[index + 1];
    const delay = Math.min(70, Math.floor((step.holdMs - 20) / 30) * 10);
    const motion = next && (next.x !== step.x || next.y !== step.y) && delay >= 20 ? cursorFrames : 0;
    timeline.push({ step, x: step.x, y: step.y, delay: step.holdMs - motion * delay });
    for (let frame = 1; frame <= motion; frame++) {
      const fraction = frame / (motion + 1);
      timeline.push({
        step,
        x: Math.round(step.x + (next.x - step.x) * fraction),
        y: Math.round(step.y + (next.y - step.y) * fraction),
        delay,
      });
    }
  }

  const frameHeight = height + captionHeight;
  const channels = 3;
  const frameBytes = width * frameHeight * channels;
  const totalBytes = frameBytes * timeline.length;
  if (totalBytes > maxPixelBytes) throw new Error('GIF exceeds 256 MiB of frame pixels. Use fewer steps, instant cursor jumps, or a smaller viewport.');

  const pixels = Buffer.allocUnsafe(totalBytes);
  const rawFrame = { width, height: frameHeight, channels };
  let currentStep, base;
  for (const [index, frame] of timeline.entries()) {
    signal?.throwIfAborted();
    if (frame.step !== currentStep) {
      currentStep = frame.step;
      const image = sharp(currentStep.file).resize(width, height, { fit: 'fill' }).flatten({ background });
      if (captionHeight) image.extend({ bottom: captionHeight, background });
      if (currentStep.text) image.composite([{ input: currentStep.text.data, left: padding, top: height + padding }]);
      base = await image.toColourspace('srgb').removeAlpha().raw().toBuffer();
    }
    const cursor = cursorSvg(frame, width, height);
    const composed = await sharp(base, { raw: rawFrame }).composite([{ input: cursor, top: 0, left: 0 }])
      .removeAlpha().raw().toBuffer();
    composed.copy(pixels, index * frameBytes);
  }

  signal?.throwIfAborted();
  const delays = timeline.map(frame => frame.delay);
  const durationSeconds = delays.reduce((sum, delay) => sum + delay, 0) / 1000;
  log(`Encoding GIF: ${timeline.length} frames (${durationSeconds}s)`);
  const gif = path.join(runDir, 'demo.gif');
  const { size: bytes } = await sharp(pixels, { raw: {
    width, height: frameHeight * timeline.length, pageHeight: frameHeight, channels,
  } }).gif({ delay: delays, loop: 0, dither: 0, keepDuplicateFrames: true }).toFile(gif);
  signal?.throwIfAborted();
  return { gif, format: 'gif', width, height: frameHeight, durationSeconds, frameCount: timeline.length, bytes };
}
