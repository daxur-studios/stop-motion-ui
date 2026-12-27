import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineVideo, captureVideo } from '../lib/video.mjs';

// The app has no stepping hook. One loop is plain, one re-requests after an await, as async renderers do.
const HTML = `<!doctype html><button id="go">Go</button><script>
  window.log = []; window.asyncTimes = []; window.clicks = 0;
  document.getElementById('go').onclick = () => window.clicks++;
  function frame(now) { log.push({ now, clock: performance.now() }); requestAnimationFrame(frame); }
  async function later(now) { asyncTimes.push(now); await null; requestAnimationFrame(later); }
  cancelAnimationFrame(requestAnimationFrame(() => { window.cancelledRan = true; }));
  requestAnimationFrame(frame); requestAnimationFrame(later);
</script>`;

async function capture(overrides = {}) {
  const server = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end(HTML); });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const dir = await mkdtemp(path.join(tmpdir(), 'stop-motion-frames-'));
  const counts = page => page.evaluate(() => [log.length, asyncTimes.length]);
  try {
    let result;
    await captureVideo(defineVideo({
      captureMode: 'stepped', stepPageFrames: true, captureFps: 30, viewport: { width: 640, height: 480 },
      baseURL: `http://127.0.0.1:${server.address().port}`,
      ready: async page => { await page.goto('/'); await page.waitForFunction(() => window.log.length > 3); },
      segments: [{ id: 'play', caption: 'Play' }],
      run: async ({ page, video }) => {
        await video.segment('play', async () => {
          const before = await counts(page);
          await new Promise(resolve => setTimeout(resolve, 300));
          const idle = await counts(page);
          const start = video.now();
          await video.click(page.locator('#go'));
          await video.hold(1000);
          const app = await page.evaluate(() => ({ log, asyncTimes, clicks, cancelled: window.cancelledRan }));
          result = { ...app, before, idle, frames: Math.round((video.now() - start) * 30) };
        });
      },
      ...overrides,
    }), path.join(dir, 'scenario'), { recipeDir: dir, cacheDir: dir, narration: 'off', signal: new AbortController().signal });
    if (result) result.recording = JSON.parse(await readFile(path.join(dir, 'scenario/recording.json'), 'utf8'));
    return result;
  } finally {
    server.close();
    await rm(dir, { recursive: true, force: true });
  }
}

test('stepPageFrames runs an unmodified app loop once per captured frame', async () => {
  const result = await capture();
  assert.deepEqual(result.idle, result.before, 'the app must stand still between captured frames');
  assert.equal(result.clicks, 1);
  assert.equal(result.cancelled, undefined);
  const stepped = result.log.slice(result.before[0]);
  assert.ok(result.frames >= 30);
  assert.equal(stepped.length, result.frames);
  assert.equal(result.asyncTimes.length - result.before[1], result.frames);
  stepped.forEach((frame, i) => {
    assert.equal(frame.clock, frame.now, 'performance.now must match the frame time');
    if (i) assert.ok(Math.abs(frame.now - stepped[i - 1].now - 1000 / 30) < 1e-6);
  });
});

test('stepPageFrames is refused in realtime mode', async () => {
  await assert.rejects(capture({ captureMode: 'realtime' }), /requires captureMode 'stepped'/);
});

test('chained animations take their own length in frames, however long each frame really takes', async () => {
  for (const pause of [0, 60]) {
    let frames;
    await capture({
      stepFrame: () => new Promise(resolve => setTimeout(resolve, pause)),
      run: ({ page, video }) => video.segment('play', async () => {
        await page.evaluate(() => {
          // A fresh callback each time, started after an await, as most tween helpers do.
          const tween = ms => new Promise(done => {
            let start;
            const step = now => { start ??= now; if (now - start < ms) requestAnimationFrame(step); else done(); };
            requestAnimationFrame(step);
          });
          (async () => { for (let i = 0; i < 3; i++) await tween(300); window.tweened = true; })();
        });
        frames = await video.advanceUntil(() => page.evaluate(() => window.tweened), { maxFrames: 120 });
      }),
    });
    assert.ok(frames >= 26 && frames <= 36, `900 ms should be about 30 frames, took ${frames} with ${pause} ms per frame`);
  }
});

test('promise work from one callback runs before the next callback in the same frame, as in a browser', async () => {
  let order;
  await capture({
    run: ({ page, video }) => video.segment('play', async () => {
      await page.evaluate(() => {
        window.order = [];
        // Requested from inside the app's own loop, so both are held for the same stepped frame.
        const { push } = log;
        log.push = entry => {
          log.push = push;
          requestAnimationFrame(() => { order.push('first'); queueMicrotask(() => order.push('first settled')); });
          requestAnimationFrame(() => order.push('second'));
          return log.push(entry);
        };
      });
      await video.hold(200);
      order = await page.evaluate(() => window.order);
    }),
  });
  assert.deepEqual(order, ['first', 'first settled', 'second']);
});
