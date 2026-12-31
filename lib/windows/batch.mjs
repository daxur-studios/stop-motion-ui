import path from 'node:path';
import { realpath, stat } from 'node:fs/promises';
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
