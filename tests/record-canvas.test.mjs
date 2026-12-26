import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { recordCanvas } from '@daxur-studios/stop-motion-ui';
import { command, mediaBinary } from '../lib/system.mjs';

test('ASAP validates settings before touching a page', async () => {
  for (const invalid of [{ frames: 0 }, { fps: 1.5 }, { maxSpeed: 0 }, { maxSpeed: Infinity }]) {
    await assert.rejects(recordCanvas(null, { video: 'x.mp4', driver: 'game', frames: 60, ...invalid }), /positive/);
  }
});

test('ASAP awaits each frame, keeps 1× timestamps across batches and preserves the host', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'asap-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const browser = await chromium.launch({ channel: 'chromium' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('http://localhost/', route => route.fulfill({ contentType: 'text/html',
    body: '<canvas width="320" height="180"></canvas>' }));
  await page.goto('http://localhost/');
  await page.evaluate(() => {
    // Force pending encoder output to arrive during the first transfer.
    const copy = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = async function () {
      await new Promise(resolve => setTimeout(resolve, 80));
      return copy.call(this);
    };
    const canvas = document.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    window.game = { canvas, calls: [], async step(frame) {
      if (frame.index !== this.calls.length) throw new Error('out of order');
      await new Promise(resolve => setTimeout(resolve, 1));
      this.calls.push(frame);
      ctx.fillStyle = frame.index % 2 ? '#fff' : '#000';
      ctx.fillRect(0, 0, 320, 180);
    } };
  });
  const video = path.join(dir, 'take.mp4');
  const options = { video, frames: 55, fps: 30, driver: 'game' };
  const result = await recordCanvas(page, options);
  assert.equal(result.waitMs, 0);
  assert.equal(result.speed, result.durationMs / result.totalMs);
  const calls = await page.evaluate(() => window.game.calls);
  assert.equal(calls.length, 55);
  for (const [i, frame] of calls.entries()) {
    assert.deepEqual(frame, { index: i, fps: 30, dtMs: 1000 / 30, timeMs: (i + 1) * 1000 / 30 });
  }
  const { stdout } = await command(mediaBinary('ffprobe'), ['-v', 'error', '-show_entries',
    'frame=pts_time', '-of', 'json', video]);
  const { frames } = JSON.parse(stdout);
  assert.equal(frames.length, 55);
  frames.forEach(({ pts_time }, i) => assert.ok(Math.abs(Number(pts_time) - i / 30) < 0.000001));
  const pixels = await command(mediaBinary('ffmpeg'), ['-v', 'error', '-i', video, '-vf', 'scale=1:1',
    '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], { encoding: 'buffer' });
  assert.equal(pixels.stdout.length, 55);
  pixels.stdout.forEach((byte, i) => assert.equal(byte > 127, Boolean(i % 2)));

  const original = await readFile(video);
  await page.evaluate(() => { window.game.calls = []; });
  const capped = await recordCanvas(page, { ...options, frames: 6, maxSpeed: 0.5, video: path.join(dir, 'cap.mp4') });
  assert.ok(capped.captureMs >= 395);
  await page.evaluate(() => { window.game.calls = []; });
  await assert.rejects(recordCanvas(page, { ...options, frames: 2 }), /EEXIST/);
  assert.deepEqual(await readFile(video), original);
  await page.evaluate(() => { window.game.step = () => { throw new Error('host failed'); }; });
  await assert.rejects(recordCanvas(page, options), /host failed/);
  assert.deepEqual((await readdir(dir)).sort(), ['cap.mp4', 'take.mp4']);
  assert.equal(page.isClosed(), false);
});
