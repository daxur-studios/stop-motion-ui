import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createProgressReporter } from '../lib/progress.mjs';
import { captureVideo, defineVideo } from '../lib/video.mjs';
import { renderVideo } from '../lib/render-video.mjs';

test('createProgressReporter emits structured progress and throttled heartbeats', () => {
  const events = [];
  let clock = 0;
  const reporter = createProgressReporter({
    emit: event => events.push(event),
    heartbeatIntervalMs: 1_000,
    progressIntervalMs: 1_000,
    now: () => clock,
  });

  reporter.progress(0, 4, 'segments', 'intro');
  reporter.progress(1, 4, 'segments', 'intro');
  reporter.heartbeat(1.234);
  clock = 500;
  reporter.heartbeat(2.5); // throttled
  clock = 1_000;
  reporter.heartbeat(3.456);
  reporter.throttledProgress(10, 100, 'frames', 'encoding');
  clock = 1_500;
  reporter.throttledProgress(20, 100, 'frames', 'encoding'); // throttled
  reporter.throttledProgress(100, 100, 'frames', 'encoding'); // terminal always fires

  assert.deepEqual(events, [
    { type: 'progress', done: 0, total: 4, unit: 'segments', message: 'intro' },
    { type: 'progress', done: 1, total: 4, unit: 'segments', message: 'intro' },
    { type: 'heartbeat', sim: 1.23 },
    { type: 'heartbeat', sim: 3.46 },
    { type: 'progress', done: 10, total: 100, unit: 'frames', message: 'encoding' },
    { type: 'progress', done: 100, total: 100, unit: 'frames', message: 'encoding' },
  ]);
});

test('stepped captureVideo and renderVideo emit segment, heartbeat and frame progress', async () => {
  const html = `<!doctype html><html><body style="margin:0;background:#111;color:#fff;font:24px sans-serif">
    <div id="t">0</div>
    <script>
      window.__sim = 0;
      window.__step = (dt) => { window.__sim += dt; document.getElementById('t').textContent = Math.round(window.__sim); };
    </script>
  </body></html>`;
  const server = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const root = await mkdtemp(path.join(tmpdir(), 'smu-progress-'));
  try {
    const captureEvents = [];
    const scenarioDir = path.join(root, 'scenario');
    const recipe = defineVideo({
      viewport: { width: 320, height: 240 },
      captureMode: 'stepped',
      captureFps: 10,
      stepFrame: async (page, dtMs) => {
        await page.evaluate(dt => window.__step(dt), dtMs);
      },
      ready: async page => {
        await page.goto(`http://127.0.0.1:${port}/`);
      },
      segments: [
        { id: 'first', caption: 'First' },
        { id: 'second', caption: 'Second' },
      ],
      run: async ({ video }) => {
        await video.segment('first', async () => { await video.hold(300); });
        await video.segment('second', async () => { await video.hold(300); });
      },
    });
    await captureVideo(recipe, scenarioDir, {
      recipeDir: root,
      cacheDir: path.join(root, '.cache'),
      narration: 'off',
      signal: new AbortController().signal,
      onProgress: event => captureEvents.push(event),
    });

    const segProgress = captureEvents.filter(e => e.type === 'progress' && e.unit === 'segments');
    const heartbeats = captureEvents.filter(e => e.type === 'heartbeat');
    assert.deepEqual(
      segProgress.map(e => [e.done, e.total, e.message]),
      [
        [0, 2, 'preparing'],
        [0, 2, 'first'],
        [1, 2, 'first'],
        [1, 2, 'second'],
        [2, 2, 'second'],
      ],
    );
    assert.ok(heartbeats.length >= 1, 'expected at least one stepped heartbeat');
    assert.ok(heartbeats.every(e => typeof e.sim === 'number' && e.sim > 0));

    const renderEvents = [];
    const runDir = path.join(root, 'render');
    await renderVideo(scenarioDir, runDir, {
      fps: 10,
      codec: 'h264',
      narration: 'off',
      onProgress: event => renderEvents.push(event),
    });

    const frameProgress = renderEvents.filter(e => e.type === 'progress' && e.unit === 'frames');
    assert.ok(frameProgress.length >= 2, 'expected start and end frame progress');
    assert.equal(frameProgress[0].done, 0);
    assert.equal(frameProgress.at(-1).done, frameProgress.at(-1).total);
    assert.equal(frameProgress.at(-1).message, 'encoded');
  } finally {
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
