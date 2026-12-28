import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineVideo, captureVideo } from '../lib/video.mjs';
import { renderVideo, validateRecording } from '../lib/render-video.mjs';

const shot = {
  browser: { channel: 'chromium' }, viewport: { width: 320, height: 180 },
  captureFps: 24, stepPageFrames: true, segments: [{ id: 'orbit' }],
  canvasShot: { driver: 'game', durationMs: 500 },
  async ready(page) {
    await page.route('http://localhost/', r => r.fulfill({ contentType: 'text/html',
      body: '<canvas width="320" height="180"></canvas>' }));
    await page.goto('http://localhost/');
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas');
      let last;
      window.game = { canvas, completeFrame: true, async step(frame) {
        if (frame.index === 5) await new Promise(resolve => setTimeout(resolve, 80));
        window.__stopMotionFrames.draw(frame.dtMs, () => {
          const time = performance.now();
          if (last !== undefined && Math.abs(time - last - frame.dtMs) > 0.00001) throw Error('clock drift');
          last = time;
          canvas.getContext('2d').fillRect(frame.index, 0, 20, 20);
        });
      } };
    });
  },
};

async function capture(t, options = {}) {
  const dir = await mkdtemp(path.join(tmpdir(), 'timed-shot-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const signal = new AbortController().signal;
  const scenario = path.join(dir, 'scenario');
  await captureVideo(defineVideo({ ...shot, ...options }), scenario, {
    recipeDir: dir, cacheDir: dir, narration: 'off', signal,
  });
  return { dir, scenario, signal, data: await validateRecording(scenario, 'off', signal) };
}

test('timed canvas shot retains a verified stream and renders matching and converted fps', async t => {
  const { dir, scenario, signal, data } = await capture(t);
  assert.equal(data.captureMode, 'asap');
  assert.equal(data.canvas.frames, 12);
  for (const fps of [24, 30]) {
    const result = await renderVideo(scenario, path.join(dir, String(fps)), { fps, codec: 'h264', signal });
    assert.equal(Number(result.media.streams[0].nb_frames), fps / 2);
    assert.ok((await readFile(result.contactSheet)).length > 0);
  }
});

test('incomplete frames and captions use page capture', async t => {
  for (const overrides of [
    { async ready(page) { await shot.ready(page); await page.evaluate(() => { delete window.game.completeFrame; }); } },
    { segments: [{ id: 'orbit', caption: 'Keep me' }] },
  ]) {
    const { data } = await capture(t, overrides);
    assert.equal(data.captureMode, 'stepped');
    assert.ok(data.frames.length >= 12);
  }
});

test('a timed shot never replaces a script or retries a failing driver as page capture', async t => {
  assert.throws(() => defineVideo({ ...shot, captureMode: 'realtime' }), /stepped/);
  assert.throws(() => defineVideo({ ...shot, async run() {} }), /without run/);
  await assert.rejects(capture(t, { async ready(page) {
    await shot.ready(page);
    await page.evaluate(() => { window.game.step = () => { throw Error('terrain pending'); }; });
  } }), /terrain pending/);
});
