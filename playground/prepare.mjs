import { build } from 'esbuild';
import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only the playground uses the engine. Resolve its public subpath from a
// local package build so testing a new DemoKit needs no registry release.
const here = dirname(fileURLToPath(import.meta.url));
const workspace = resolve(here, '../../triangular-workspace');
const engine = resolve(process.env.TRIANGULAR_ENGINE_DIR || resolve(workspace, 'dist/triangular-engine'));
const three = resolve(process.env.THREE_DIR || resolve(workspace, 'node_modules/three'));
const checkTraffic = process.argv.includes('--check-traffic');
const outfile = resolve(here, checkTraffic ? '../artifacts/playground-check/traffic.mjs' : 'generated/rover.js');
mkdirSync(dirname(outfile), { recursive: true });
function unavailable(message) {
  if (checkTraffic) throw new Error(message);
  console.warn(message);
  writeFileSync(outfile, 'export function mount() { throw new Error(' + JSON.stringify(message) + ') }');
}

if (!existsSync(resolve(engine, 'package.json')) || !existsSync(resolve(three, 'package.json'))) {
  unavailable('Rover unavailable. Set TRIANGULAR_ENGINE_DIR and THREE_DIR to local package directories and restart the playground.');
} else {
  const pkg = JSON.parse(readFileSync(resolve(engine, 'package.json'), 'utf8'));
  const entry = pkg.exports?.['./demo-kit']?.default;
  const outdated = 'Rover unavailable. Rebuild Triangular Engine with the DemoKit camera, visibility and bounds helpers, then restart the playground.';
  if (!entry) {
    unavailable(outdated);
  } else {
    try {
      await build({
        logLevel: 'silent',
        entryPoints: [resolve(here, checkTraffic ? 'check-traffic.mjs' : 'rover.mjs')],
        outfile,
        alias: { 'triangular-engine/demo-kit': resolve(engine, entry), three },
        format: 'esm',
        platform: checkTraffic ? 'node' : 'browser',
        mainFields: ['browser', 'module', 'main'],
        bundle: true,
        minify: !checkTraffic,
      });
    } catch (error) {
      const stale = error.errors?.some(({ text }) =>
        /No matching export .* for import "(interpolateDemoCameraPose|projectDemoBoundsPx|DemoSightLines|DemoFollowCamera|chooseDemoShot)"/.test(text),
      );
      if (!stale) throw error;
      unavailable(outdated);
    }
  }
}
