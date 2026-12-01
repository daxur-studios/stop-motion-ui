import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../bin/stop-motion-ui.mjs', import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/gifs/', import.meta.url));

async function render(scenario, out, args = []) {
  const { stdout } = await exec(process.execPath, [cli, 'render', scenario, '--format', 'gif', '--out', out, '--json', ...args]);
  return JSON.parse(stdout);
}

test('GIF CLI selects authored steps, bakes captions and preserves delays with cursor motion', async () => {
  await mkdir(artifacts, { recursive: true });
  const scenario = await mkdtemp(path.join(artifacts, 'test-'));
  const screenshotRef = 'screen.png';
  const viewport = { width: 320, height: 160 };
  await sharp({ create: { ...viewport, channels: 3, background: '#ecf4fa' } }).png().toFile(path.join(scenario, screenshotRef));
  const events = [
    { id: 'before', screenshotRef, cursor: { x: 10, y: 20 }, gif: { caption: 'v2.7 is live', holdMs: 1000 } },
    { id: 'working', screenshotRef, cursor: { x: 80, y: 30 }, gif: { caption: 'Deploy <v2.8> & wait', holdMs: 2000 } },
    { id: 'done', screenshotRef, cursor: { x: 140, y: 80 }, gif: { caption: 'v2.8 is live', holdMs: 500 } },
  ];
  const ignoredEvent = { id: 'ignored', screenshotRef: 'not-needed.png', cursor: { x: 20, y: 20 } };
  await writeFile(path.join(scenario, 'manifest.json'), JSON.stringify({ viewport, events: [ignoredEvent, ...events] }));

  const exact = path.join(scenario, 'instant.gif');
  const instant = await render(scenario, exact);
  const animated = await render(scenario, scenario, ['--gif-cursor-frames', '3']);
  assert.equal(instant.gif, exact);
  assert.equal(instant.durationSeconds, 3.5);
  assert.equal(animated.durationSeconds, 3.5);
  assert.equal(instant.frameCount, 3);
  assert.equal(animated.frameCount, 9);
  assert.equal(instant.bytes, (await stat(instant.gif)).size);

  const stills = await sharp(instant.gif, { animated: true }).metadata();
  const motion = await sharp(animated.gif, { animated: true }).metadata();
  assert.equal(stills.width, viewport.width);
  assert.ok(stills.pageHeight > viewport.height, 'caption band leaves the original screenshot area intact');
  const { data: band } = await sharp(instant.gif).extract({
    left: 0, top: viewport.height, width: viewport.width, height: stills.pageHeight - viewport.height,
  }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.ok(band.some(value => value > 230), 'caption has light text on a dark band');
  assert.equal(stills.loop, 0);
  assert.equal(stills.pages, 3);
  assert.deepEqual(stills.delay, [1000, 2000, 500]);
  assert.equal(motion.pages, 9);
  assert.deepEqual(motion.delay, [790, 70, 70, 70, 1790, 70, 70, 70, 500]);
  await assert.rejects(render(scenario, exact), error => {
    assert.equal(error.code, 1);
    assert.match(JSON.parse(error.stdout).error, /overwrite/);
    return true;
  });

  await writeFile(path.join(scenario, 'manifest.json'), JSON.stringify({
    viewport,
    events: events.map(({ gif, ...event }) => event),
  }));
  const legacy = await render(scenario, scenario);
  const legacyMetadata = await sharp(legacy.gif, { animated: true }).metadata();
  assert.equal(legacyMetadata.pageHeight, viewport.height);
  assert.deepEqual(legacyMetadata.delay, [1500, 1500, 1500]);
});
