import path from 'node:path';
import { readFile, realpath, stat } from 'node:fs/promises';
import sharp from 'sharp';

export async function checkBatch({ batch, cwd, args, executable }, recipeDir) {
  if (batch === undefined) return;
  if (cwd !== undefined || args !== undefined || !batch || typeof batch.root !== 'string' ||
      !batch.root || typeof batch.file !== 'string' || !batch.file)
    throw new Error('Batch mode needs a root and relative file. Set arguments and working directory in the script.');
  const parts = batch.file.split(/[\\/]/);
  const leaf = parts.at(-1);
  if (parts.some(p => !p || /[<>:"|?*\x00-\x1f]|[. ]$/.test(p)) ||
      !/^[\p{L}\p{N} _().-]+\.(bat|cmd)$/iu.test(leaf) || parts.slice(0, -1).includes(leaf))
    throw new Error('Use a relative batch path and a simple .bat or .cmd filename.');
  const root = path.resolve(recipeDir, batch.root);
  const file = path.join(root, ...parts);
  const expected = path.resolve(recipeDir, executable);
  if (![root, expected].every(p => /^[a-z]:\\/i.test(p)) ||
      !(await stat(file)).isFile() || (await realpath(file)).toLowerCase() !== file.toLowerCase())
    throw new Error('Use a local batch file under the configured root without redirected paths.');
  const { width, height } = batch.viewport ?? { width: 1280, height: 720 };
  if (![width, height].every(n => Number.isInteger(n) && n >= 64 && n <= 4096 && n % 2 === 0))
    throw new Error('Batch viewport dimensions must be even integers from 64 to 4096.');
  return { root, file, parts, expected: await realpath(expected), viewport: { width, height } };
}

// Each process keeps native client coordinates. Only the replay uses this shared canvas.
export function placement(frame, viewport) {
  const scale = Math.min(viewport.width / frame.width, viewport.height / frame.height);
  const width = Math.max(1, Math.round(frame.width * scale));
  const height = Math.max(1, Math.round(frame.height * scale));
  return { width, height, left: Math.floor((viewport.width - width) / 2),
    top: Math.floor((viewport.height - height) / 2) };
}

export async function canvas(frame, viewport) {
  const { width, height, top, left } = placement(frame, viewport);
  return sharp(frame.png).extract({ left: 0, top: 0, width: frame.width, height: frame.height })
    .resize(width, height, { fit: 'fill' }).extend({ top, left, bottom: viewport.height - height - top,
      right: viewport.width - width - left, background: '#182434' }).png().toBuffer();
}

// A popup can cross any edge. Use one envelope per process so opening it never
// moves the app. A batch launcher keeps its own framing before the handoff.
export async function saveWindowsFrames(shots, session, viewport, batch) {
  const layouts = new Map();
  for (const { pid, width, height, capture } of shots) {
    const area = layouts.get(pid) ?? { left: 0, top: 0, right: 0, bottom: 0, width, height };
    area.left = Math.max(area.left, capture.left);
    area.top = Math.max(area.top, capture.top);
    area.right = Math.max(area.right, capture.width - capture.left - width);
    area.bottom = Math.max(area.bottom, capture.height - capture.top - height);
    layouts.set(pid, area);
  }
  for (const area of layouts.values()) {
    // Leave room for the replay arrow below and to the right of its tip.
    area.width += area.left + area.right;
    area.height += area.top + area.bottom;
    if (area.width > 4096 || area.height > 4096) throw new Error('Combined menu area exceeds 4096 pixels.');
    if (area.right) area.width = Math.min(4096, area.width + 24);
    if (area.bottom) area.height = Math.min(4096, area.height + 24);
  }
  // Direct recordings retain native resolution. Batch recipes own their viewport.
  if (!batch && shots.length) {
    const area = layouts.get(shots[0].pid);
    viewport.width = area.width + area.width % 2;
    viewport.height = area.height + area.height % 2;
  }
  let prior, cursor;
  for (const { pid, file, capture, event, point } of shots) {
    const area = layouts.get(pid);
    const left = area.left - capture.left, top = area.top - capture.top;
    let png = await readFile(file);
    if (area.width !== capture.width || area.height !== capture.height) {
      const width = batch ? area.width : viewport.width, height = batch ? area.height : viewport.height;
      png = await sharp(png).extract({ left: 0, top: 0, width: capture.width, height: capture.height })
        .extend({ left, top, right: width - capture.width - left, bottom: height - capture.height - top,
          background: '#182434' }).png().toBuffer();
    }
    if (batch) png = await canvas({ ...area, png }, viewport);
    event.screenshotRef = await session.saveScreenshot(png, { quality: 92 });
    // A click belongs to the screenshot BEFORE its result, including the batch launch.
    if (point) {
      cursor = { x: point.x + prior.left, y: point.y + prior.top };
      if (batch) {
        const box = placement(prior, viewport);
        cursor.x = box.left + cursor.x * box.width / prior.width;
        cursor.y = box.top + cursor.y * box.height / prior.height;
      }
    } else {
      cursor ??= { x: event.cursor.x, y: event.cursor.y };
    }
    Object.assign(event.cursor, cursor);
    prior = area;
  }
}
