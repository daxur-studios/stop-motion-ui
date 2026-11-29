import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { defineVideo } from '@daxur-studios/stop-motion-ui';

// Avatar-free voice visualization & cursor-dwell demo:
// 1. Fola (cursor-anchored Orb pill) clicks a metric card and pauses to explain; the glowing orb fades in below the cursor, driven by real speech.
// 2. When the next click starts, the cursor popup fades away before moving, then pops up below the new control after resting.
// 3. Switches to the corner stage to showcase Orb, Wave, and Bars audio-reactive voice visualizers.
// 4. Large corner cards fade and slide out cleanly to reveal the unobstructed dashboard.
//
// Run with local Kokoro narration (optional):
//   SPEECH_ENGINE=kokoro stop-motion-ui run examples/voice-visualizer-qa.video.mjs --out artifacts/videos/voice-visualizer-qa --codec h264
// Or run with zero external dependencies (generates paced dual-tone preview clips):
//   stop-motion-ui run examples/voice-visualizer-qa.video.mjs --out artifacts/videos/voice-visualizer-qa --codec h264

const useKokoro = process.env.SPEECH_ENGINE === 'kokoro';

function createToneWavBuffer(seconds, frequencyHz) {
  const sampleRate = 16000;
  const numSamples = Math.max(1, Math.round(seconds * sampleRate));
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const cadence = 0.35 + 0.65 * Math.max(0, Math.sin(t * 7.5));
    const env = Math.min(1, t * 18) * Math.min(1, (seconds - t) * 18) * cadence;
    const sample = (Math.sin(2 * Math.PI * frequencyHz * t) * 0.14 + Math.sin(2 * Math.PI * frequencyHz * 2 * t) * 0.06) * env;
    buf.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }
  return buf;
}

const audioProvider = useKokoro
  ? {
      id: 'daxur-kokoro-cli',
      version: '1',
      options: { voice: 'am_michael' },
      async synthesize({ text, options, outputPath, signal }) {
        const voice = String(options.voice || 'am_michael');
        const rawArgs = ['tts', '--engine', 'kokoro', '--voice', voice, '--out', outputPath, text];
        const args = process.platform === 'win32'
          ? rawArgs.map(a => /[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)
          : rawArgs;
        await new Promise((resolve, reject) => {
          const child = spawn('daxur', args, {
            signal,
            shell: process.platform === 'win32',
            windowsHide: true,
          });
          let stderr = '';
          child.stderr.on('data', chunk => { stderr += chunk; });
          child.stdout.resume();
          child.on('error', reject);
          child.on('close', code => code === 0 ? resolve() : reject(new Error(`daxur tts failed (${code}): ${stderr.slice(-800)}`)));
        });
        return outputPath;
      },
    }
  : {
      id: 'paced-tone-preview',
      version: '1',
      options: { frequency: 420 },
      async synthesize({ text, options, outputPath }) {
        const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
        const seconds = Math.max(1.4, Math.min(4.5, words * 0.28));
        const freq = Number(options.frequency || 420);
        await writeFile(outputPath, createToneWavBuffer(seconds, freq));
        return outputPath;
      },
    };

const dashboardHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Signal Telemetry / Production</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      width: 1280px;
      height: 720px;
      overflow: hidden;
      background: #0b101b;
      color: #e2e8f0;
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      display: grid;
      grid-template-columns: 224px 1fr;
    }
    aside {
      background: #0f1624;
      border-right: 1px solid rgba(148, 163, 184, 0.14);
      padding: 24px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .logo {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 16px;
      padding: 4px 10px 18px;
      color: #f8fafc;
    }
    .logo-mark {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: linear-gradient(135deg, #38bdf8, #a78bfa);
    }
    .nav-item {
      padding: 10px 12px;
      border-radius: 8px;
      color: #94a3b8;
      font-size: 14px;
      font-weight: 500;
    }
    .nav-item.active {
      background: rgba(56, 189, 248, 0.12);
      color: #f8fafc;
      border: 1px solid rgba(56, 189, 248, 0.25);
    }
    main {
      padding: 28px 34px;
      display: flex;
      flex-direction: column;
      gap: 20px;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    h1 {
      margin: 0;
      font-size: 24px;
      font-weight: 700;
      color: #f8fafc;
    }
    h1 span { color: #64748b; font-weight: 500; }
    .actions { display: flex; gap: 12px; align-items: center; }
    .btn {
      border: 1px solid rgba(148, 163, 184, 0.26);
      background: #151e30;
      color: #e2e8f0;
      border-radius: 9px;
      padding: 10px 16px;
      font: 600 14px/1 system-ui, sans-serif;
      cursor: pointer;
    }
    .btn-primary {
      background: #f8fafc;
      color: #0f172a;
      border-color: #f8fafc;
    }
    .btn-primary.deployed {
      background: #10b981;
      color: #052e16;
      border-color: #34d399;
    }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 14px;
    }
    .card {
      background: #111827;
      border: 1px solid rgba(148, 163, 184, 0.14);
      border-radius: 12px;
      padding: 16px 18px;
      transition: border-color .2s ease, background .2s ease;
    }
    .card.clickable { cursor: pointer; }
    .card.selected {
      border-color: #38bdf8;
      background: #132033;
    }
    .kpi-label { font-size: 13px; color: #94a3b8; margin-bottom: 8px; }
    .kpi-value { font-size: 28px; font-weight: 700; color: #f8fafc; }
    .charts {
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 16px;
      flex: 1;
    }
    .chart-title { font-size: 15px; font-weight: 600; margin-bottom: 14px; color: #f1f5f9; }
    .banner {
      display: none;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      border-radius: 10px;
      background: rgba(56, 189, 248, 0.12);
      border: 1px solid rgba(56, 189, 248, 0.35);
      color: #bae6fd;
      font-size: 14px;
      font-weight: 600;
    }
    .banner.visible { display: flex; }
  </style>
</head>
<body>
  <aside>
    <div class="logo"><div class="logo-mark"></div>Signal Plane</div>
    <div class="nav-item">Overview</div>
    <div class="nav-item active">Telemetry</div>
    <div class="nav-item">Workers</div>
    <div class="nav-item">Environments</div>
  </aside>
  <main>
    <header>
      <h1><span>Telemetry /</span> Pipeline</h1>
      <div class="actions">
        <button class="btn" type="button">Inspect Cache</button>
        <button id="deploy-btn" class="btn btn-primary" type="button">Promote Canary</button>
      </div>
    </header>
    <div id="rollout-banner" class="banner">
      <span>Canary v3.4.1 promoted — audio envelope synced cleanly across all 30 fps frames.</span>
      <span>LIVE</span>
    </div>
    <section class="kpis">
      <div class="card"><div class="kpi-label">Active Streams</div><div class="kpi-value">1,284</div></div>
      <div id="cache-card" class="card clickable" role="button" tabindex="0"><div class="kpi-label">Cache Hit Rate</div><div class="kpi-value">99.4%</div></div>
      <div class="card"><div class="kpi-label">Frame Pace</div><div class="kpi-value">30 fps</div></div>
      <div class="card"><div class="kpi-label">Latency</div><div id="latency-val" class="kpi-value">28ms</div></div>
    </section>
    <section class="charts">
      <div class="card">
        <div class="chart-title">Speech Envelope Energy (Real-Time)</div>
        <svg viewBox="0 0 500 220" width="100%" height="220">
          <defs>
            <linearGradient id="area1" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M0 175 C60 155, 110 110, 175 118 C240 126, 290 78, 360 66 C420 55, 460 72, 500 50 L500 220 L0 220 Z" fill="url(#area1)"/>
          <path d="M0 175 C60 155, 110 110, 175 118 C240 126, 290 78, 360 66 C420 55, 460 72, 500 50" fill="none" stroke="#38bdf8" stroke-width="3"/>
        </svg>
      </div>
      <div class="card">
        <div class="chart-title">Queue Depth</div>
        <svg viewBox="0 0 420 220" width="100%" height="220">
          <defs>
            <linearGradient id="area2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#fb923c" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#fb923c" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M0 160 C55 150, 85 95, 130 135 C180 175, 220 120, 275 130 C330 140, 360 105, 420 125 L420 220 L0 220 Z" fill="url(#area2)"/>
          <path d="M0 160 C55 150, 85 95, 130 135 C180 175, 220 120, 275 130 C330 140, 360 105, 420 125" fill="none" stroke="#fb923c" stroke-width="3"/>
        </svg>
      </div>
    </section>
  </main>
  <script>
    document.getElementById('cache-card').addEventListener('click', () => {
      document.getElementById('cache-card').classList.add('selected');
    });
    document.getElementById('deploy-btn').addEventListener('click', () => {
      const btn = document.getElementById('deploy-btn');
      btn.textContent = 'Canary Live';
      btn.classList.add('deployed');
      document.getElementById('rollout-banner').classList.add('visible');
      document.getElementById('latency-val').textContent = '21ms';
    });
  </script>
</body>
</html>`;

export default defineVideo({
  viewport: { width: 1280, height: 720 },
  captureFps: 30,
  pointer: { x: 280, y: 120 },
  cursorDwellMs: 360,
  turnPauseMs: 350,
  audioProvider,
  speakers: {
    fola: {
      name: 'Fola',
      role: 'Host',
      accent: '#38bdf8',
      defaultSize: 'pill',
      visual: { visualizer: 'orb' },
      audioOptions: { voice: 'am_michael', frequency: 190 },
    },
    alex: {
      name: 'Alex',
      role: 'Reviewer',
      accent: '#fb923c',
      defaultSize: 'card',
      visual: { visualizer: 'wave' },
      audioOptions: { voice: 'af_heart', frequency: 440 },
    },
    sam: {
      name: 'Sam',
      role: 'Audio EQ',
      accent: '#a78bfa',
      defaultSize: 'card',
      visual: { visualizer: 'bars' },
      audioOptions: { voice: 'am_adam', frequency: 900 },
    },
  },
  segments: [
    {
      id: 'cursor-dwell-cache',
      speaker: 'fola',
      presenterSize: 'pill',
      presenterAnchor: 'cursor',
      caption: 'Cache hits stay at ninety-nine point four percent even under burst load.',
      narration: 'When the cursor pauses here, my voice orb fades up below the pointer to explain why cache hits stay high.',
    },
    {
      id: 'cursor-dwell-deploy',
      speaker: 'fola',
      presenterSize: 'pill',
      presenterAnchor: 'cursor',
      caption: 'As soon as I move to Promote Canary, the badge clears the way.',
      narration: 'As soon as the cursor moves to Promote Canary, the popup vanishes until we settle again.',
    },
    {
      id: 'corner-qa-visualizers',
      clearStage: true,
      dialogue: [
        {
          speaker: 'alex',
          anchor: 'corner',
          size: 'card',
          text: 'And for longer Q and A exchanges, every speaker reacts to their real vocal envelope.',
        },
        {
          speaker: 'sam',
          anchor: 'corner',
          size: 'card',
          text: 'With orb, wave, and equalizer bars all available out of the box with zero portraits.',
        },
      ],
    },
    {
      id: 'clear-stage-outro',
      clearStage: true,
      caption: 'Presenters dismissed — full dashboard unobstructed.',
    },
  ],
  async ready(page) {
    await page.setContent(dashboardHtml);
    await page.locator('#cache-card').waitFor();
  },
  async run({ page, video }) {
    await video.segment('cursor-dwell-cache', async () => {
      await video.click(page.locator('#cache-card'));
      await page.locator('#cache-card.selected').waitFor();
    });
    await video.segment('cursor-dwell-deploy', async () => {
      await video.click(page.locator('#deploy-btn'));
      await page.locator('#rollout-banner.visible').waitFor();
    });
    await video.segment('corner-qa-visualizers', async () => {
      await video.hold(250);
    });
    await video.segment('clear-stage-outro', async () => {
      await video.hold(1400);
    });
  },
});
