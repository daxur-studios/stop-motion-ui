import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { defineVideo } from '@daxur-studios/stop-motion-ui';

// Two-speaker presenter stage example:
// 1. Host starts as a compact pill while clicking a button on the dashboard.
// 2. Host expands to a rounded card for a deeper architecture explanation.
// 3. Reviewer pops in below the dimmed host to ask a question, then the host answers.
//
// Run with local Kokoro narration (optional):
//   SPEECH_ENGINE=kokoro stop-motion-ui run examples/multi-speaker-qa.video.mjs --out artifacts/videos/multi-speaker-qa --codec h264
// Or run with zero external dependencies (generates short paced placeholder tones):
//   stop-motion-ui run examples/multi-speaker-qa.video.mjs --out artifacts/videos/multi-speaker-qa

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
    const env = Math.min(1, t * 18) * Math.min(1, (seconds - t) * 18);
    const sample = Math.sin(2 * Math.PI * frequencyHz * t) * 0.08 * env;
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
      options: { frequency: 440 },
      async synthesize({ text, options, outputPath }) {
        const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
        const seconds = Math.max(1.2, Math.min(4.5, words * 0.28));
        const freq = Number(options.frequency || 440);
        await writeFile(outputPath, createToneWavBuffer(seconds, freq));
        return outputPath;
      },
    };

const dashboardHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Deployments / Production</title>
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
    .orb {
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: linear-gradient(135deg, #38bdf8, #818cf8);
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
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(52, 211, 153, 0.35);
      color: #a7f3d0;
      font-size: 14px;
      font-weight: 600;
    }
    .banner.visible { display: flex; }
  </style>
</head>
<body>
  <aside>
    <div class="logo"><div class="orb"></div>Control Plane</div>
    <div class="nav-item">Overview</div>
    <div class="nav-item">Analytics</div>
    <div class="nav-item active">Deployments</div>
    <div class="nav-item">Environments</div>
    <div class="nav-item">Settings</div>
  </aside>
  <main>
    <header>
      <h1><span>Deployments /</span> Production</h1>
      <div class="actions">
        <button class="btn" type="button">View Logs</button>
        <button id="deploy-btn" class="btn btn-primary" type="button">Deploy Release</button>
      </div>
    </header>
    <div id="rollout-banner" class="banner">
      <span>Release v2.14.0 rolled out cleanly — cache hit rate 99.4%, zero dropped requests.</span>
      <span>HEALTHY</span>
    </div>
    <section class="kpis">
      <div class="card"><div class="kpi-label">Active Users</div><div class="kpi-value">24,810</div></div>
      <div class="card"><div class="kpi-label">Uptime</div><div class="kpi-value">99.98%</div></div>
      <div class="card"><div class="kpi-label">Cache Hit Rate</div><div class="kpi-value">99.4%</div></div>
      <div class="card"><div class="kpi-label">Latency</div><div id="latency-val" class="kpi-value">42ms</div></div>
    </section>
    <section class="charts">
      <div class="card">
        <div class="chart-title">Request Volume &amp; Cache Hits</div>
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
        <div class="chart-title">Deployment Latency (Last 7 Days)</div>
        <svg viewBox="0 0 420 220" width="100%" height="220">
          <defs>
            <linearGradient id="area2" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.35"/>
              <stop offset="100%" stop-color="#2dd4bf" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M0 160 C55 150, 85 95, 130 135 C180 175, 220 120, 275 130 C330 140, 360 105, 420 125 L420 220 L0 220 Z" fill="url(#area2)"/>
          <path d="M0 160 C55 150, 85 95, 130 135 C180 175, 220 120, 275 130 C330 140, 360 105, 420 125" fill="none" stroke="#2dd4bf" stroke-width="3"/>
        </svg>
      </div>
    </section>
  </main>
  <script>
    document.getElementById('deploy-btn').addEventListener('click', () => {
      const btn = document.getElementById('deploy-btn');
      btn.textContent = 'Deployed v2.14.0';
      btn.classList.add('deployed');
      document.getElementById('rollout-banner').classList.add('visible');
      document.getElementById('latency-val').textContent = '34ms';
    });
  </script>
</body>
</html>`;

export default defineVideo({
  viewport: { width: 1280, height: 720 },
  captureFps: 30,
  pointer: { x: 640, y: 360 },
  turnPauseMs: 350,
  audioProvider,
  speakers: {
    host: {
      name: 'Fola',
      role: 'Host',
      accent: '#38bdf8',
      defaultSize: 'pill',
      visual: { image: './assets/fola-avatar.svg' },
      audioOptions: { voice: 'am_michael', frequency: 440 },
    },
    reviewer: {
      name: 'Alex',
      role: 'Reviewer',
      accent: '#fb923c',
      defaultSize: 'card',
      visual: { image: './assets/alex-avatar.svg' },
      audioOptions: { voice: 'af_heart', frequency: 620 },
    },
  },
  segments: [
    {
      id: 'deploy-click',
      speaker: 'host',
      presenterSize: 'pill',
      caption: 'Click Deploy Release to start the rollout.',
      narration: 'Click Deploy Release to start the production rollout.',
    },
    {
      id: 'architecture-note',
      speaker: 'host',
      presenterSize: 'card',
      caption: 'Behind the scenes, each step is cached so re-renders take seconds.',
      narration: 'Behind the scenes, each step is cached so re-renders take seconds.',
    },
    {
      id: 'qa-timeout',
      dialogue: [
        {
          speaker: 'reviewer',
          text: 'Wait — what happens if the API request times out mid-save?',
          size: 'card',
        },
        {
          speaker: 'host',
          text: 'It rolls back atomically and keeps the previous release serving traffic.',
          size: 'card',
        },
      ],
    },
  ],
  async ready(page) {
    await page.setContent(dashboardHtml);
    await page.locator('#deploy-btn').waitFor();
  },
  async run({ page, video }) {
    await video.segment('deploy-click', async () => {
      await video.click(page.locator('#deploy-btn'));
      await page.locator('#rollout-banner.visible').waitFor();
    });
    await video.segment('architecture-note', async () => {
      await video.moveTo(580, 380);
    });
    await video.segment('qa-timeout', async () => {
      await video.hold(300);
    });
  },
});
