import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineVideo } from '../lib/video.mjs';
import { captureVideo } from '../lib/video.mjs';
import { renderVideo } from '../lib/render-video.mjs';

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
      return { simMs, frames };
    };
    window.__gameState = () => ({ simMs, frames, animTime: document.getAnimations()[0]?.currentTime ?? 0 });
    draw();
  </script>
</body>
</html>`;

test('stepped capture drives virtual clock, CSS animations, and game stepFrame cleanly at 1x playback', async () => {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(FIXTURE_HTML);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseURL = `http://127.0.0.1:${port}`;
  const workDir = await mkdtemp(path.join(tmpdir(), 'stop-motion-stepped-test-'));
  const scenarioDir = path.join(workDir, 'scenario');
  const runDir = path.join(workDir, 'run');

  try {
    let gameState;
    const recipe = defineVideo({
      captureMode: 'stepped',
      captureFps: 30,
      viewport: { width: 640, height: 480 },
      baseURL,
      ready: async page => {
        await page.goto('/');
        await page.locator('#boost').waitFor({ state: 'visible' });
      },
      stepFrame: async (page, dtMs) => {
        await page.evaluate(dt => window.__gameStep(dt), dtMs);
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
          pace: { leadMs: 200, hoverMs: 360, resultMs: 2000 },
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
    const wallStart = Date.now();
    await captureVideo(recipe, scenarioDir, {
      recipeDir: workDir,
      cacheDir: workDir,
      narration: 'off',
      signal: controller.signal,
    });
    const wallMs = Date.now() - wallStart;

    const recording = JSON.parse(await readFile(path.join(scenarioDir, 'recording.json'), 'utf8'));
    assert.equal(recording.captureMode, 'stepped');
    assert.equal(recording.captureFps, 30);
    assert.ok(recording.sourceDuration >= 3.5, `expected >= 3.5s virtual duration, got ${recording.sourceDuration}`);
    assert.ok(recording.frames.length >= 100, `expected >= 100 stepped frames, got ${recording.frames.length}`);

    // Verify frame spacing is locked to 1/30s (no dropped frames).
    let maxGap = 0;
    for (let i = 1; i < recording.frames.length; i++) {
      maxGap = Math.max(maxGap, recording.frames[i].sourceTime - recording.frames[i - 1].sourceTime);
    }
    assert.ok(maxGap <= 0.036, `expected locked 30fps spacing (<=36ms), got ${(maxGap * 1000).toFixed(1)}ms`);

    // Verify both game simulation and CSS keyframe animation advanced on the virtual clock.
    assert.ok(gameState.simMs >= 2500, `expected game simMs >= 2500, got ${gameState.simMs}`);
    assert.ok(gameState.frames >= 75, `expected game frames >= 75, got ${gameState.frames}`);
    assert.ok(gameState.animTime >= 2500, `expected CSS animation currentTime >= 2500, got ${gameState.animTime}`);

    // Render to a real MP4 and confirm it succeeds.
    const rendered = await renderVideo(scenarioDir, runDir, {
      fps: 30,
      codec: 'h264',
      narration: 'off',
      signal: controller.signal,
    });
    const mp4Info = await stat(rendered.video);
    assert.ok(mp4Info.size > 5000, `expected non-empty MP4, got ${mp4Info.size} bytes`);
    console.log(`[stepped-capture] virtual=${recording.sourceDuration.toFixed(2)}s frames=${recording.frames.length} wall=${(wallMs / 1000).toFixed(2)}s maxGap=${(maxGap * 1000).toFixed(1)}ms mp4=${mp4Info.size}B`);
  } finally {
    server.close();
    await rm(workDir, { recursive: true, force: true });
  }
});
