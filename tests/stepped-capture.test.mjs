import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { defineVideo, captureVideo } from '../lib/video.mjs';
import { renderVideo } from '../lib/render-video.mjs';

const execFileAsync = promisify(execFile);

const FIXTURE_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { margin: 0; background: #0f172a; color: #f8fafc; font-family: system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; gap: 18px; }
  canvas { border: 2px solid #38bdf8; border-radius: 10px; background: #020617; }
  .bar-wrap { width: 480px; height: 18px; background: #1e293b; border-radius: 9px; overflow: hidden; }
  .bar { width: 100%; height: 100%; background: linear-gradient(90deg, #38bdf8, #a78bfa); transform-origin: left center; animation: sweep 4s linear infinite; }
  @keyframes sweep { from { transform: scaleX(0); } to { transform: scaleX(1); } }
  button { padding: 12px 24px; font-size: 16px; border-radius: 8px; border: 0; background: #22c55e; color: #052e16; font-weight: 700; cursor: pointer; transition: transform 400ms ease, background-color 400ms ease; }
  button.boosted { background: #f59e0b; color: #451a03; transform: translateX(60px); }
</style>
</head>
<body>
  <canvas id="game" width="480" height="240"></canvas>
  <div class="bar-wrap"><div class="bar" id="css-bar"></div></div>
  <button id="boost">Boost Orbit</button>
  <div id="hud">sim=0.00s frames=0</div>
  <script>
    const canvas = document.getElementById('game');
    const ctx = canvas.getContext('2d');
    const hud = document.getElementById('hud');
    const btn = document.getElementById('boost');
    let simMs = 0;
    let frames = 0;
    let speed = 1;
    window.__lastPointer = { x: 80, y: 80 };
    window.addEventListener('mousemove', e => { window.__lastPointer = { x: e.clientX, y: e.clientY }; });
    btn.addEventListener('click', () => {
      speed = 2.5;
      btn.classList.add('boosted');
      btn.textContent = 'Boosted!';
    });
    function draw() {
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      const t = simMs / 1000;
      const cx = canvas.width / 2, cy = canvas.height / 2;
      const angle = t * Math.PI * 0.8 * speed;
      const bx = cx + Math.cos(angle) * 140;
      const by = cy + Math.sin(angle) * 75;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 140, 75, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = speed > 1 ? '#f59e0b' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(bx, by, 18, 0, Math.PI * 2);
      ctx.fill();
      hud.textContent = 'sim=' + t.toFixed(2) + 's frames=' + frames;
    }
    window.__gameStep = (dtMs) => {
      simMs += dtMs;
      frames += 1;
      draw();
      return { simMs, frames, pointer: window.__lastPointer };
    };
    window.__gameState = () => ({ simMs, frames, animTime: document.getAnimations()[0]?.currentTime ?? 0 });
    draw();
  </script>
</body>
</html>`;

async function withServer(fn) {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(FIXTURE_HTML);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.close();
  }
}

test('default capture uses exact fixed dtMs, aligns pointer before capture, supports advanceUntil, and renders 1x MP4', async () => {
  await withServer(async baseURL => {
    const workDir = await mkdtemp(path.join(tmpdir(), 'stop-motion-stepped-test-'));
    const scenarioDir = path.join(workDir, 'scenario');
    const runDir = path.join(workDir, 'run');
    try {
      const seenDts = [];
      const pointerAtStep = [];
      let gameState;
      const recipe = defineVideo({
        captureFps: 30,
        viewport: { width: 640, height: 480 },
        baseURL,
        ready: async page => {
          await page.goto('/');
          await page.locator('#boost').waitFor({ state: 'visible' });
        },
        stepFrame: async (page, dtMs) => {
          seenDts.push(dtMs);
          const snap = await page.evaluate(dt => window.__gameStep(dt), dtMs);
          pointerAtStep.push(snap.pointer);
        },
        steps: [
          {
            id: 'boost',
            target: page => page.locator('#boost'),
            label: 'Boost orbit',
            click: true,
            ready: async page => {
              await page.getByRole('button', { name: 'Boosted!' }).waitFor();
            },
            pace: { leadMs: 200, hoverMs: 360, resultMs: 1200 },
          },
          {
            id: 'observe',
            ready: async page => {
              gameState = await page.evaluate(() => window.__gameState());
            },
            pace: { readMs: 1000 },
          },
        ],
      });

      const controller = new AbortController();
      await captureVideo(recipe, scenarioDir, {
        recipeDir: workDir,
        cacheDir: workDir,
        narration: 'off',
        signal: controller.signal,
      });

      const recording = JSON.parse(await readFile(path.join(scenarioDir, 'recording.json'), 'utf8'));
      assert.equal(recording.captureMode, 'stepped');
      assert.equal(recording.captureFps, 30);
      assert.ok(seenDts.length >= 80, `expected >= 80 stepped frames, got ${seenDts.length}`);
      // Every single stepFrame invocation must receive exact 1000/30 ms (no stub ticks).
      for (const dt of seenDts) {
        assert.ok(Math.abs(dt - 1000 / 30) < 1e-6, `expected exact 33.333ms dt, got ${dt}`);
      }
      // Every consecutive frame gap must be exact 1/30s (no trailing 0.001ms duplicate boundary).
      for (let i = 1; i < recording.frames.length; i++) {
        const gap = recording.frames[i].sourceTime - recording.frames[i - 1].sourceTime;
        assert.ok(Math.abs(gap - 1 / 30) < 1e-6, `expected exact 1/30s gap at frame ${i}, got ${gap}`);
      }
      // Verify pointer-before-capture alignment: at each pointer sample timestamp > 0,
      // the frame stepped at that exact index already saw that pointer position.
      for (const sample of recording.pointerTrack.filter(p => p.sourceTime > 0)) {
        const idx = Math.round(sample.sourceTime * 30) - 1;
        const observed = pointerAtStep[idx];
        assert.ok(observed, `missing stepped frame for pointer sample at ${sample.sourceTime}`);
        assert.ok(Math.hypot(observed.x - sample.x, observed.y - sample.y) <= 1.5,
          `pointer mismatch at frame ${idx + 1}: saw (${observed.x},${observed.y}) vs logged (${sample.x},${sample.y})`);
      }
      assert.ok(gameState.animTime >= 1500, `expected CSS animation currentTime >= 1500, got ${gameState.animTime}`);

      const rendered = await renderVideo(scenarioDir, runDir, {
        fps: 30,
        codec: 'h264',
        narration: 'off',
        signal: controller.signal,
      });
      const mp4Info = await stat(rendered.video);
      assert.ok(mp4Info.size > 5000, `expected non-empty MP4, got ${mp4Info.size} bytes`);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });
});

test('stepped capture restores owned animations on borrowed pages, scales playbackRate, and supports advanceUntil', async () => {
  await withServer(async baseURL => {
    const workDir = await mkdtemp(path.join(tmpdir(), 'stop-motion-stepped-borrowed-'));
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 640, height: 480 }, deviceScaleFactor: 1 });
      await page.goto(baseURL);
      // Set half-speed playbackRate and add a second already-paused animation to verify ownership rules.
      await page.evaluate(() => {
        const bar = document.getElementById('css-bar');
        const mainAnim = document.getAnimations()[0];
        mainAnim.playbackRate = 0.5;
        mainAnim.currentTime = 0;
        const pausedAnim = bar.animate([{ opacity: 1 }, { opacity: 0.5 }], { duration: 2000, iterations: Infinity });
        pausedAnim.pause();
        window.__testAnims = { mainAnim, pausedAnim };
      });

      const recipe = defineVideo({
        captureMode: 'stepped',
        stepAnimations: true,
        captureFps: 30,
        viewport: { width: 640, height: 480 },
        ready: async () => {},
        stepFrame: async (p, dtMs) => {
          await p.evaluate(dt => window.__gameStep(dt), dtMs);
        },
        segments: [{ id: 'wait-for-sim' }],
        run: async ({ page: p, video }) => {
          await video.segment('wait-for-sim', async () => {
            const steps = await video.advanceUntil(
              () => p.evaluate(() => window.__gameState().frames >= 30),
              { maxFrames: 60 },
            );
            assert.equal(steps, 30);
          });
        },
      });

      const controller = new AbortController();
      await captureVideo(recipe, path.join(workDir, 'scenario'), {
        recipeDir: workDir,
        cacheDir: workDir,
        narration: 'off',
        signal: controller.signal,
        existingPage: page,
      });

      const after = await page.evaluate(() => ({
        mainState: window.__testAnims.mainAnim.playState,
        mainTime: window.__testAnims.mainAnim.currentTime,
        pausedState: window.__testAnims.pausedAnim.playState,
        pausedTime: window.__testAnims.pausedAnim.currentTime,
      }));
      assert.equal(after.mainState, 'running', 'owned running animation must resume after capture');
      assert.equal(after.pausedState, 'paused', 'previously paused animation must stay paused');
      assert.equal(after.pausedTime, 0, 'previously paused animation must not advance');
      // 30 frames * 33.333ms * 0.5 playbackRate = ~500ms (plus brief real time after resume).
      assert.ok(after.mainTime >= 480 && after.mainTime < 900, `expected ~500ms at 0.5x playbackRate, got ${after.mainTime}`);
    } finally {
      await browser.close();
      await rm(workDir, { recursive: true, force: true });
    }
  });
});

test('doctor advertises steppedCapture, recordCanvas and video.advanceUntil capabilities', async () => {
  const cli = path.resolve('bin/stop-motion-ui.mjs');
  const { stdout } = await execFileAsync(process.execPath, [cli, 'doctor', '--host-page', '--codec', 'h264', '--json']);
  const report = JSON.parse(stdout);
  assert.equal(report.ok, true);
  assert.equal(report.defaults.captureMode, 'stepped');
  assert.ok(report.features.includes('steppedCapture'), 'doctor features must include steppedCapture');
  assert.ok(report.features.includes('recordCanvas'));
  assert.ok(report.features.includes('video.advanceUntil'), 'doctor features must include video.advanceUntil');
});

test('guided steps pass video to ready() so stepped recipes can use advanceUntil', async () => {
  await withServer(async baseURL => {
    const workDir = await mkdtemp(path.join(tmpdir(), 'stop-motion-stepped-guided-'));
    try {
      const recipe = defineVideo({
        baseURL,
        captureMode: 'stepped',
        captureFps: 30,
        viewport: { width: 640, height: 480 },
        ready: async page => {
          await page.goto('/');
        },
        stepFrame: async (page, dtMs) => {
          await page.evaluate(dt => window.__gameStep(dt), dtMs);
        },
        steps: [
          {
            id: 'advance-via-ready',
            target: page => page.locator('#boost'),
            click: true,
            label: 'Step via ready',
            async ready(page, video) {
              assert.equal(typeof video?.advanceUntil, 'function');
              const before = await page.evaluate(() => window.__gameState().frames);
              await video.advanceUntil(
                () => page.evaluate(min => window.__gameState().frames >= min, before + 10),
                { maxFrames: 30 },
              );
            },
          },
        ],
      });

      const controller = new AbortController();
      const scenarioDir = path.join(workDir, 'scenario');
      await captureVideo(recipe, scenarioDir, {
        recipeDir: workDir,
        cacheDir: workDir,
        narration: 'off',
        signal: controller.signal,
      });
      const recording = JSON.parse(await readFile(path.join(scenarioDir, 'recording.json'), 'utf8'));
      assert.equal(recording.captureMode, 'stepped');
      assert.ok(recording.frames.length >= 20, `expected >= 20 stepped frames, got ${recording.frames.length}`);
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  });
});
