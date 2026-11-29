import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { extractAudioEnvelope } from '../lib/audio-envelope.mjs';
import { command, mediaBinary } from '../lib/system.mjs';
import { validateRecording } from '../lib/render-video.mjs';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));

async function invoke(args) {
  try {
    const r = await exec(process.execPath, [path.join(root, 'bin/stop-motion-ui.mjs'), ...args, '--json'], {
      cwd: root,
      timeout: 120_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    return { code: 0, result: JSON.parse(r.stdout) };
  } catch (error) {
    if (!error.stdout) throw error;
    return { code: error.code, result: JSON.parse(error.stdout) };
  }
}

test('extractAudioEnvelope tracks loudness and speech-band shifts around silence', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'stop-motion-envelope-'));
  const wavPath = path.join(dir, 'tone-silence-tone.wav');
  await command(mediaBinary('ffmpeg'), [
    '-y',
    '-f', 'lavfi', '-i', 'sine=frequency=420:duration=0.5',
    '-f', 'lavfi', '-i', 'anullsrc=r=16000:cl=mono:d=0.45',
    '-f', 'lavfi', '-i', 'sine=frequency=1800:duration=0.5',
    '-filter_complex', '[0:a][1:a][2:a]concat=n=3:v=0:a=1[out]',
    '-map', '[out]',
    wavPath,
  ]);

  const env = await extractAudioEnvelope(wavPath, { rate: 30, bands: 5 });
  assert.equal(env.rate, 30);
  assert.ok(env.durationMs >= 1400 && env.durationMs <= 1500, `unexpected durationMs: ${env.durationMs}`);
  assert.ok(env.levels.length >= 40 && env.levels.length <= 48);
  assert.equal(env.bands.length, env.levels.length);
  assert.equal(env.bands[0].length, 5);

  // First tone (~0.15s..0.35s => indices 5..10): loud and strongest near band 1 (420 Hz)
  const firstMid = env.levels.slice(5, 11);
  assert.ok(Math.min(...firstMid) >= 50, `expected first tone levels >= 50, got ${firstMid}`);
  assert.ok(env.bands[7][1] > env.bands[7][3], `expected 420Hz band > 1800Hz band during first tone: ${env.bands[7]}`);

  // Silence gap (~0.60s..0.85s => indices 18..25): near-zero
  const silenceMid = env.levels.slice(19, 25);
  assert.equal(Math.max(...silenceMid), 0, `expected 0 during silence, got ${silenceMid}`);

  // Second tone (~1.05s..1.35s => indices 32..40): loud and strongest near band 3 (1800 Hz)
  const secondMid = env.levels.slice(33, 39);
  assert.ok(Math.min(...secondMid) >= 50, `expected second tone levels >= 50, got ${secondMid}`);
  assert.ok(env.bands[35][3] > env.bands[35][1], `expected 1800Hz band > 420Hz band during second tone: ${env.bands[35]}`);
});

test('continuous video renders built-in voice visualizers (orb, bars, wave) and cursor-anchored dwell popups', { timeout: 120_000 }, async () => {
  const dir = await mkdtemp(path.join(root, 'ignore/test-phase3-viz-'));
  const toneOrb = path.join(dir, 'orb.wav');
  const toneWave = path.join(dir, 'wave.wav');
  const toneBars = path.join(dir, 'bars.wav');
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=1.1', toneOrb]);
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.7', toneWave]);
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=900:duration=0.7', toneBars]);

  const recipe = path.join(dir, 'viz-and-cursor.ts');
  const out = path.join(dir, 'runs');

  const html = `<!doctype html><html><body style="margin:0;width:800px;height:600px;background:#0f172a;color:#fff;font-family:sans-serif">
    <button id="target-btn" style="position:absolute;left:220px;top:160px;padding:12px 20px;font-size:16px">Target</button>
    <div id="marker" style="position:absolute;left:520px;top:240px;width:40px;height:40px;background:#38bdf8"></div>
  </body></html>`;

  const content = `import { defineVideo } from '@daxur-studios/stop-motion-ui';
export default defineVideo({
  viewport: { width: 800, height: 600 },
  captureFps: 24,
  cursorDwellMs: 220,
  speakers: {
    orbSpeaker: { name: 'Fola', accent: '#38bdf8', defaultSize: 'pill', visual: { visualizer: 'orb' }, audioOptions: { clip: 'orb' } },
    waveSpeaker: { name: 'Alex', accent: '#fb923c', defaultSize: 'card', visual: { visualizer: 'wave' }, audioOptions: { clip: 'wave' } },
    barsSpeaker: { name: 'Sam', accent: '#a78bfa', defaultSize: 'avatar', visual: { visualizer: 'bars' }, audioOptions: { clip: 'bars' } },
  },
  audioProvider: {
    id: 'phase3-fixture',
    version: '1',
    async synthesize({ options }) {
      if (options.clip === 'wave') return ${JSON.stringify(toneWave)};
      if (options.clip === 'bars') return ${JSON.stringify(toneBars)};
      return ${JSON.stringify(toneOrb)};
    },
  },
  segments: [
    {
      id: 'cursor-dwell',
      speaker: 'orbSpeaker',
      presenterSize: 'pill',
      presenterAnchor: 'cursor',
      caption: 'Hovering calmly on Target shows the cursor orb.',
      narration: 'Cursor dwell popup appears after resting and disappears on movement.',
    },
    {
      id: 'corner-visualizers',
      clearStage: true,
      dialogue: [
        { speaker: 'waveSpeaker', anchor: 'corner', size: 'card', text: 'Wave card reacts to speech.' },
        { speaker: 'barsSpeaker', anchor: 'corner', size: 'avatar', text: 'Bars avatar shows frequency bands.' },
      ],
    },
  ],
  async ready(page) {
    await page.setContent(${JSON.stringify(html)});
    await page.locator('#target-btn').waitFor();
    await page.evaluate(() => {
      window.__cursorStates = [];
      setInterval(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const cs = root?.getElementById('cursor-stage');
        if (!cs) return;
        const rect = cs.getBoundingClientRect();
        window.__cursorStates.push({
          t: performance.now(),
          hidden: cs.hidden || cs.classList.contains('cursor-hidden'),
          hasCard: Boolean(cs.querySelector('.presenter[data-speaker="orbSpeaker"] .viz-orb')),
          top: rect.top,
          left: rect.left,
        });
      }, 45);
    });
  },
  async run({ page, video }) {
    await video.segment('cursor-dwell', async () => {
      await video.click(page.locator('#target-btn'));
      // Allow cursorDwellMs (220ms) + reveal transition to appear below resting cursor
      await video.hold(520);
      const afterRest = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const cs = root?.getElementById('cursor-stage');
        const cap = root?.getElementById('caption');
        const ptr = root?.getElementById('pointer');
        const csRect = cs.getBoundingClientRect();
        const ptrTop = parseFloat(ptr.style.top || '0');
        return {
          visible: !cs.hidden && !cs.classList.contains('cursor-hidden'),
          belowPointer: csRect.top > ptrTop,
          captionNotShiftedByCursor: !cap.className.includes('stage-pill'),
          hasOrb: Boolean(cs.querySelector('.viz-orb-core')),
          waveHiddenInMeta: Boolean(cs.querySelector('.wave')?.hidden),
        };
      });
      if (!afterRest.visible || !afterRest.belowPointer || !afterRest.captionNotShiftedByCursor || !afterRest.hasOrb || !afterRest.waveHiddenInMeta) {
        throw new Error('Unexpected cursor dwell state: ' + JSON.stringify(afterRest));
      }
      // Next pointer move must immediately hide the cursor stage during movement
      await video.moveTo(540, 260);
      const immediatelyAfterMove = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const cs = root?.getElementById('cursor-stage');
        return { hidden: cs.hidden || cs.classList.contains('cursor-hidden') };
      });
      if (!immediatelyAfterMove.hidden) {
        throw new Error('Expected cursor stage to hide when next move started');
      }
    });

    await video.segment('corner-visualizers', async () => {
      await video.hold(100);
      const waveState = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const card = root?.querySelector('#stage .presenter[data-speaker="waveSpeaker"]');
        return {
          hasSvgWave: Boolean(card?.querySelector('svg.viz-wave path.wave-main')),
          metaWaveHidden: Boolean(card?.querySelector('.wave')?.hidden),
        };
      });
      if (!waveState.hasSvgWave || !waveState.metaWaveHidden) {
        throw new Error('Unexpected wave visualizer DOM: ' + JSON.stringify(waveState));
      }
    });
  },
});`;

  await writeFile(recipe, content);
  const run = await invoke(['run', recipe, '--out', out, '--fps', '24', '--codec', 'h264', '--keep-source']);
  assert.equal(run.code, 0, JSON.stringify(run.result));
  assert.ok(run.result.media.streams.some(s => s.codec_type === 'video'));
  assert.ok(run.result.media.streams.some(s => s.codec_type === 'audio'));

  const recording = await validateRecording(run.result.scenarioDir);
  assert.equal(recording.speakers.orbSpeaker.visual.visualizer, 'orb');
  assert.equal(recording.speakers.waveSpeaker.visual.visualizer, 'wave');
  assert.equal(recording.speakers.barsSpeaker.visual.visualizer, 'bars');
  assert.equal(JSON.stringify(recording).includes('"envelope"'), false, 'raw envelopes stay out of recording.json');
});

test('custom DOM renderer lifecycle (mount/update/unmount) and local MP4 video presenter clip', { timeout: 120_000 }, async () => {
  const dir = await mkdtemp(path.join(root, 'ignore/test-phase3-custom-video-'));
  const toneA = path.join(dir, 'a.wav');
  const toneB = path.join(dir, 'b.wav');
  const clipMp4 = path.join(dir, 'clip.mp4');
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=0.7', toneA]);
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=700:duration=0.7', toneB]);
  await command(mediaBinary('ffmpeg'), [
    '-y', '-f', 'lavfi', '-i', 'testsrc2=size=160x120:rate=15:duration=1.2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clipMp4,
  ]);

  const recipe = path.join(dir, 'custom-and-clip.ts');
  const out = path.join(dir, 'runs');

  const content = `import { defineVideo } from '@daxur-studios/stop-motion-ui';
export default defineVideo({
  viewport: { width: 800, height: 600 },
  captureFps: 15,
  turnPauseMs: 150,
  speakers: {
    custom: {
      name: 'Custom',
      accent: '#34d399',
      defaultSize: 'card',
      audioOptions: { clip: 'a' },
      visual: {
        renderer(ctx) {
          const el = document.createElement('div');
          el.className = 'custom-probe';
          el.textContent = ctx.speaker.name;
          ctx.container.append(el);
          window.__customMounted = (window.__customMounted || 0) + 1;
          window.__customUpdates = 0;
          window.__customMaxLevel = 0;
          return {
            update(next) {
              window.__customUpdates++;
              window.__customMaxLevel = Math.max(window.__customMaxLevel || 0, next.level || 0);
              el.dataset.state = next.state;
            },
            unmount() {
              window.__customUnmounted = (window.__customUnmounted || 0) + 1;
            },
          };
        },
      },
    },
    clipper: {
      name: 'Clipper',
      accent: '#f472b6',
      defaultSize: 'card',
      audioOptions: { clip: 'b' },
      visual: { video: './clip.mp4' },
    },
  },
  audioProvider: {
    id: 'phase3-custom-fixture',
    version: '1',
    async synthesize({ options }) {
      return options.clip === 'b' ? ${JSON.stringify(toneB)} : ${JSON.stringify(toneA)};
    },
  },
  segments: [
    {
      id: 'stage-one',
      dialogue: [
        { speaker: 'custom', text: 'Custom renderer mounts and receives live audio telemetry.' },
        { speaker: 'clipper', text: 'Local MP4 clip plays inside the presenter slot.' },
      ],
    },
    {
      id: 'stage-two',
      speaker: 'clipper',
      presenterSize: 'card',
      narration: 'Custom renderer unmounted while video clip continues.',
    },
  ],
  async ready(page) {
    await page.setContent('<div style="width:800px;height:600px;background:#111827"></div>');
  },
  async run({ page, video }) {
    await video.segment('stage-one', async () => {
      await video.hold(150);
    });
    await video.segment('stage-two', async () => {
      await video.hold(600);
      const stats = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const vid = root?.querySelector('.presenter[data-speaker="clipper"] video.avatar-video');
        return {
          mounted: window.__customMounted,
          updates: window.__customUpdates,
          maxLevel: window.__customMaxLevel,
          unmounted: window.__customUnmounted,
          hasVideoSrc: vid?.src?.startsWith('data:video/mp4;base64,'),
          videoReady: (vid?.readyState || 0) >= 1,
          videoPlaying: Boolean(vid && !vid.paused),
        };
      });
      if (stats.mounted !== 1 || stats.updates < 2 || stats.maxLevel <= 0 || stats.unmounted !== 1 || !stats.hasVideoSrc || !stats.videoPlaying) {
        throw new Error('Unexpected custom/video presenter stats: ' + JSON.stringify(stats));
      }
    });
  },
});`;

  await writeFile(recipe, content);
  const run = await invoke(['run', recipe, '--out', out, '--fps', '15', '--codec', 'h264', '--keep-source']);
  assert.equal(run.code, 0, JSON.stringify(run.result));

  const recording = await validateRecording(run.result.scenarioDir);
  assert.equal(recording.speakers.custom.visual.customRenderer, true);
  assert.equal(recording.speakers.clipper.visual.video, './clip.mp4');
});

test('Phase 3 validates invalid visualizers, anchors, dwell thresholds, and video clips', async () => {
  const dir = await mkdtemp(path.join(root, 'ignore/test-phase3-val-'));
  const recipe = path.join(dir, 'invalid.ts');
  const out = path.join(dir, 'runs');
  const base = (extra) => `import { defineVideo } from '@daxur-studios/stop-motion-ui';
export default defineVideo({
  segments: [{ id: 's1', speaker: 'a' }],
  speakers: { a: { name: 'A' ${extra.speaker || ''} } },
  ${extra.top || ''}
  async ready() {},
  async run({ video }) { await video.segment('s1', async () => {}); },
});`;

  await writeFile(recipe, base({ speaker: ", visual: { visualizer: 'confetti' }" }));
  const badViz = await invoke(['capture', recipe, '--out', out]);
  assert.equal(badViz.code, 1);
  assert.match(badViz.result.error, /invalid visual\.visualizer/i);

  await writeFile(recipe, base({ speaker: ", anchor: 'floating'" }));
  const badAnchor = await invoke(['capture', recipe, '--out', out]);
  assert.equal(badAnchor.code, 1);
  assert.match(badAnchor.result.error, /invalid anchor/i);

  await writeFile(recipe, base({ top: 'cursorDwellMs: -10,' }));
  const badDwell = await invoke(['capture', recipe, '--out', out]);
  assert.equal(badDwell.code, 1);
  assert.match(badDwell.result.error, /cursorDwellMs/);

  await writeFile(recipe, base({ speaker: ", visual: { video: './missing.mp4' }" }));
  const missingVid = await invoke(['capture', recipe, '--out', out]);
  assert.equal(missingVid.code, 1);
  assert.match(missingVid.result.error, /visual\.video not found/i);

  await writeFile(path.join(dir, 'clip.mov'), 'stub');
  await writeFile(recipe, base({ speaker: ", visual: { video: './clip.mov' }" }));
  const badExt = await invoke(['capture', recipe, '--out', out]);
  assert.equal(badExt.code, 1);
  assert.match(badExt.result.error, /unsupported extension/i);

  await writeFile(recipe, base({ speaker: ", visual: { renderer: 'not-a-fn' }" }));
  const badRenderer = await invoke(['capture', recipe, '--out', out]);
  assert.equal(badRenderer.code, 1);
  assert.match(badRenderer.result.error, /visual\.renderer must be a function/i);
});

test('Phase 4 timeline.json exposes stable speaker/turn metadata and clears corner cards cleanly', { timeout: 120_000 }, async () => {
  const dir = await mkdtemp(path.join(root, 'ignore/test-phase4-handoff-'));
  const toneA = path.join(dir, 'speaker-a.wav');
  const toneB = path.join(dir, 'speaker-b.wav');
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=340:duration=0.6', toneA]);
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=620:duration=0.6', toneB]);

  const recipe = path.join(dir, 'handoff.ts');
  const out = path.join(dir, 'runs');
  const content = `import { defineVideo } from '@daxur-studios/stop-motion-ui';
export default defineVideo({
  viewport: { width: 800, height: 500 },
  captureFps: 15,
  turnPauseMs: 200,
  speakers: {
    alex: {
      name: 'Alex',
      role: 'Reviewer',
      accent: '#fb923c',
      defaultSize: 'card',
      audioOptions: { clip: 'a' },
      visual: { visualizer: 'wave' },
    },
    sam: {
      name: 'Sam',
      role: 'Audio EQ',
      accent: '#a78bfa',
      defaultSize: 'card',
      audioOptions: { clip: 'b' },
      visual: {
        renderer: ({ container }) => {
          container.textContent = 'Custom';
          return { update() {}, unmount() {} };
        },
      },
    },
  },
  audioProvider: {
    id: 'phase4-handoff-fixture',
    version: '1',
    async synthesize({ options }) {
      return options.clip === 'b' ? ${JSON.stringify(toneB)} : ${JSON.stringify(toneA)};
    },
  },
  segments: [
    {
      id: 'qa-cards',
      dialogue: [
        { speaker: 'alex', size: 'card', text: 'Corner cards pop in for dialogue.' },
        { speaker: 'sam', size: 'card', text: 'Then both cards clear cleanly on outro.' },
      ],
    },
    {
      id: 'outro-clear',
      clearStage: true,
      caption: 'Stage cleared.',
    },
  ],
  async ready(page) {
    await page.setContent('<div style="width:800px;height:500px;background:#0b101b"></div>');
  },
  async run({ page, video }) {
    await video.segment('qa-cards', async () => {
      await video.hold(150);
      const countTurn0 = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        return root?.querySelectorAll('#stage .presenter').length || 0;
      });
      if (countTurn0 !== 1) throw new Error('Expected 1 corner card during first dialogue turn, got ' + countTurn0);
    });
    await video.segment('outro-clear', async () => {
      const beforeExitCount = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        return root?.querySelectorAll('#stage .presenter').length || 0;
      });
      if (beforeExitCount !== 2) throw new Error('Expected 2 stacked corner cards entering outro, got ' + beforeExitCount);
      await video.hold(900);
      const cleared = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const stage = root?.getElementById('stage');
        return {
          hidden: Boolean(stage?.hidden),
          presentersLeft: root?.querySelectorAll('#stage .presenter').length || 0,
        };
      });
      if (!cleared.hidden || cleared.presentersLeft !== 0) {
        throw new Error('Expected corner cards to unmount after exit delay: ' + JSON.stringify(cleared));
      }
    });
  },
});`;

  await writeFile(recipe, content);
  const run = await invoke(['run', recipe, '--out', out, '--fps', '15', '--codec', 'h264']);
  assert.equal(run.code, 0, JSON.stringify(run.result));
  assert.ok(run.result.video, 'Expected rendered MP4 output path');

  const timelinePath = path.join(path.dirname(run.result.video), 'timeline.json');
  const timeline = JSON.parse(await readFile(timelinePath, 'utf8'));

  assert.equal(timeline.fps, 15);
  assert.ok(Number.isFinite(timeline.outputDuration) && timeline.outputDuration > 1.5);
  assert.ok(Math.abs(run.result.durationSeconds - timeline.outputDuration) <= 0.15);

  assert.equal(timeline.speakers.alex.name, 'Alex');
  assert.equal(timeline.speakers.alex.role, 'Reviewer');
  assert.equal(timeline.speakers.alex.accent, '#fb923c');
  assert.equal(timeline.speakers.alex.defaultSize, 'card');
  assert.deepEqual(timeline.speakers.alex.visual, { visualizer: 'wave' });

  assert.equal(timeline.speakers.sam.name, 'Sam');
  assert.equal(timeline.speakers.sam.visual.customRenderer, true);
  assert.equal('renderer' in timeline.speakers.sam.visual, false);

  assert.equal(timeline.segments.length, 2);
  const [qaSeg, outroSeg] = timeline.segments;
  assert.equal(qaSeg.id, 'qa-cards');
  assert.equal(qaSeg.dialogue.length, 2);

  let prevStart = -1;
  for (const [idx, turn] of qaSeg.dialogue.entries()) {
    assert.equal(turn.index, idx);
    assert.ok(turn.speaker === 'alex' || turn.speaker === 'sam');
    assert.ok(typeof turn.speakerName === 'string' && turn.speakerName.length > 0);
    assert.ok(typeof turn.text === 'string' && turn.text.length > 0);
    assert.ok(Number.isFinite(turn.outputStart) && turn.outputStart > prevStart);
    assert.ok(Number.isFinite(turn.outputDuration) && turn.outputDuration > 0);
    assert.ok(turn.outputStart + turn.outputDuration <= timeline.outputDuration + 0.05);
    prevStart = turn.outputStart;
  }

  assert.equal(outroSeg.id, 'outro-clear');
  assert.ok(outroSeg.outputStart >= qaSeg.outputStart + qaSeg.outputDuration - 0.05);
});
