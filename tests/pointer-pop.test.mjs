import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineVideo, captureVideo } from '../lib/video.mjs';

// Reads the size the viewer sees, once per captured frame when stepped.
const scaleOf = page => page.evaluate(() => {
  const box = document.getElementById('__stop-motion-video').shadowRoot.getElementById('pointer');
  const { left, top } = box.style, s = getComputedStyle(box).scale;
  return { scale: s === 'none' ? 1 : Number(s), x: parseFloat(left), y: parseFloat(top) };
});

async function capture(overrides, run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'stop-motion-pop-'));
  try {
    await captureVideo(defineVideo({
      captureMode: 'stepped', stepPageFrames: true, captureFps: 30, viewport: { width: 640, height: 480 }, pointerPop: true,
      ready: page => page.goto(`data:text/html,${encodeURIComponent('<!doctype html><button style="position:fixed;left:300px;top:200px" onclick="this.textContent=\'Done\'">Go</button>')}`),
      segments: [{ id: 'play', caption: 'Play' }],
      run: ({ page, video }) => video.segment('play', () => run({ page, video })),
      ...overrides,
    }), path.join(dir, 'scenario'), { recipeDir: dir, cacheDir: dir, narration: 'off', signal: new AbortController().signal });
  } finally { await rm(dir, { recursive: true, force: true }); }
}

test('a stepped pointer pops in before it moves and out once it rests', async () => {
  const seen = [];
  await capture({ stepFrame: async page => { seen.push(await scaleOf(page)); } }, async ({ page, video }) => {
    await video.hold(200);
    assert.ok(seen.length && seen.every(s => s.scale === 0), 'hidden until something needs it');
    seen.length = 0;
    await video.moveTo(400, 300);
    const moving = seen.findIndex(s => s.x !== 80);
    assert.ok(moving > 5, 'the pop comes first');
    assert.ok(Math.max(...seen.slice(0, moving).map(s => s.scale)) > 1.2, 'it overshoots so the eye catches it');
    assert.ok(new Set(seen.slice(0, moving).map(s => s.scale)).size > 5, 'it grows over several frames');
    assert.ok(seen.slice(moving).every(s => s.scale === 1), 'normal size while moving');
    await video.hold(900);
    assert.equal(seen.at(-1).scale, 1, 'still there while the viewer looks');
    seen.length = 0;
    await video.click(page.locator('button'));
    assert.ok(seen.every(s => s.scale === 1), 'a second action soon after does not pop again');
    assert.equal(await page.locator('button').textContent(), 'Done');
    seen.length = 0;
    await video.hold(1600);
    const hidden = seen.findIndex(s => s.scale === 0);
    assert.ok(hidden > 34 && hidden < 46, `gone about 1.4 s after resting, was frame ${hidden}`);
    assert.ok(seen.slice(hidden).every(s => s.scale === 0));
  });
});

test('a realtime pointer pops in and out, at the chosen size', async () => {
  await capture({ captureMode: 'realtime', stepPageFrames: undefined, pointerPop: { idleMs: 300, size: 2 } }, async ({ page, video }) => {
    assert.equal((await scaleOf(page)).scale, 0);
    await video.moveTo(400, 300);
    assert.equal((await scaleOf(page)).scale, 2);
    await video.hold(1200);
    assert.equal((await scaleOf(page)).scale, 0);
  });
});

test('without the setting the pointer always shows', async () => {
  await capture({ pointerPop: undefined }, async ({ page, video }) => {
    await video.moveTo(400, 300);
    await video.hold(1600);
    assert.equal((await scaleOf(page)).scale, 1);
  });
});

test('bad settings are refused', async () => {
  for (const pointerPop of ['yes', { idleMs: -1 }, { size: 9 }]) await assert.rejects(capture({ pointerPop }, () => {}), /pointerPop/);
});
