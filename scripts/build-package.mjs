import { build } from 'esbuild';
import { copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
await build({
  entryPoints: [path.join(root, 'shared/capture-session.ts')],
  outfile: path.join(root, 'dist/capture-session.mjs'),
  bundle: true, platform: 'node', format: 'esm', external: ['sharp'],
});
await build({
  entryPoints: [path.join(root, 'renderer/canvas.ts')],
  outfile: path.join(root, 'dist/canvas/canvas.js'),
  bundle: true, platform: 'browser', minify: true,
});
await copyFile(path.join(root, 'renderer/index.html'), path.join(root, 'dist/canvas/index.html'));
