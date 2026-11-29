import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { prepareAudio } from '../lib/audio.mjs';
import { command, mediaBinary } from '../lib/system.mjs';
import { validateRecording } from '../lib/render-video.mjs';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../', import.meta.url));

async function invoke(args) {
  try {
    const r = await exec(process.execPath, [path.join(root, 'bin/stop-motion-ui.mjs'), ...args, '--json'], { cwd: root, timeout: 90_000, maxBuffer: 2 * 1024 * 1024 });
    return { code: 0, result: JSON.parse(r.stdout) };
  } catch (error) {
    if (!error.stdout) throw error;
    return { code: error.code, result: JSON.parse(error.stdout) };
  }
}

test('prepareAudio caches separately per speaker audioOptions and honors speaker audioProvider override', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'stop-motion-speaker-audio-'));
  const scenarioDir = path.join(dir, 'scenario');
  const cacheDir = path.join(dir, 'cache');
  const toneA = path.join(dir, 'tone-a.wav');
  const toneB = path.join(dir, 'tone-b.wav');
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4', toneA]);
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=0.6', toneB]);

  const calls = [];
  const baseProvider = {
    id: 'mock-tts',
    version: '1',
    options: { voice: 'HostVoice' },
    async synthesize({ text, options }) {
      calls.push({ provider: 'base', text, voice: options.voice });
      return options.voice === 'ReviewerVoice' ? toneB : toneA;
    },
  };
  const overrideProvider = {
    id: 'override-tts',
    version: '1',
    options: { voice: 'OverrideVoice' },
    async synthesize({ text, options }) {
      calls.push({ provider: 'override', text, voice: options.voice });
      return toneB;
    },
  };

  const controller = new AbortController();
  const ctx = { definition: { audioProvider: baseProvider }, scenarioDir, recipeDir: dir, cacheDir, narration: 'short', signal: controller.signal };

  const hostFirst = await prepareAudio({ id: 'turn-0', text: 'Same line' }, { ...ctx, speaker: { name: 'Host', audioOptions: { voice: 'HostVoice' } } });
  const reviewerFirst = await prepareAudio({ id: 'turn-1', text: 'Same line' }, { ...ctx, speaker: { name: 'Reviewer', audioOptions: { voice: 'ReviewerVoice' } } });
  const hostCached = await prepareAudio({ id: 'turn-2', text: 'Same line' }, { ...ctx, speaker: { name: 'Host', audioOptions: { voice: 'HostVoice' } } });
  const overrideFirst = await prepareAudio({ id: 'turn-3', text: 'Same line' }, { ...ctx, speaker: { name: 'Guest', audioProvider: overrideProvider } });

  assert.equal(calls.length, 3, 'two distinct voices + one override synthesized; repeat hit cache');
  assert.deepEqual(calls.map(c => `${c.provider}:${c.voice}`), ['base:HostVoice', 'base:ReviewerVoice', 'override:OverrideVoice']);
  assert.ok(Math.abs(hostFirst.duration - 0.4) < 0.05);
  assert.ok(Math.abs(reviewerFirst.duration - 0.6) < 0.05);
  assert.equal(hostCached.ref, 'narration/turn-2.wav');
  assert.ok(Math.abs(overrideFirst.duration - 0.6) < 0.05);
});

test('continuous video retains overlay across full page navigation and renders sequential multi-speaker dialogue', { timeout: 120_000 }, async () => {
  const dir = await mkdtemp(path.join(root, 'ignore/test-dialogue-nav-'));
  const toneHost = path.join(dir, 'host.wav');
  const toneReviewer = path.join(dir, 'reviewer.wav');
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=520:duration=0.7', toneHost]);
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=760:duration=0.6', toneReviewer]);

  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    if (req.url === '/page-2') {
      res.end(`<style>body{background:#182436;color:white;font-family:sans-serif;padding:40px}</style><h1>Page Two</h1><p id="status">Arrived</p>`);
      return;
    }
    res.end(`<style>body{background:#203040;color:white;font-family:sans-serif}a{position:absolute;left:360px;top:240px;padding:14px 24px;background:#38bdf8;color:#0f172a;text-decoration:none;border-radius:8px;font-weight:700}</style><h1>Page One</h1><a href="/page-2">Go to page 2</a>`);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  const recipe = path.join(dir, 'multi-speaker-nav.ts');
  const out = path.join(dir, 'runs');

  const avatarSvg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#38bdf8"/></svg>';
  await writeFile(path.join(dir, 'host.svg'), avatarSvg);

  const content = `import { defineVideo } from '@daxur-studios/stop-motion-ui';
export default defineVideo({
  viewport: { width: 640, height: 480 },
  captureFps: 12,
  turnPauseMs: 250,
  speakers: {
    host: { name: 'Host', role: 'Engineer', accent: '#38bdf8', defaultSize: 'pill', visual: { image: './host.svg' }, audioOptions: { voice: 'HostVoice' } },
    reviewer: { name: 'Reviewer', role: 'Lead', accent: '#fb923c', defaultSize: 'card', audioOptions: { voice: 'ReviewerVoice' } },
  },
  audioProvider: {
    id: 'dialogue-fixture',
    version: '1',
    async synthesize({ options }) {
      return options.voice === 'ReviewerVoice' ? ${JSON.stringify(toneReviewer)} : ${JSON.stringify(toneHost)};
    },
  },
  segments: [
    { id: 'navigate', speaker: 'host', presenterSize: 'pill', caption: 'Opening page two', narration: 'Let us jump to the second page.' },
    {
      id: 'qa',
      dialogue: [
        { speaker: 'reviewer', text: 'Did the overlay survive the navigation?', size: 'card' },
        { speaker: 'host', text: 'Yes, it re-attached automatically with the cursor intact.', size: 'card' },
      ],
    },
  ],
  async ready(page) {
    await page.goto(${JSON.stringify(url)});
    await page.getByRole('link', { name: 'Go to page 2' }).waitFor();
  },
  async run({ page, video }) {
    await video.segment('navigate', async () => {
      const stageBefore = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const hostCard = root?.querySelector('.presenter[data-speaker="host"]');
        const img = hostCard?.querySelector('img.avatar-img');
        return { size: hostCard?.dataset.size, state: hostCard?.dataset.state, hasDataUri: img?.src?.startsWith('data:image/svg+xml;base64,') };
      });
      if (stageBefore.size !== 'pill' || stageBefore.state !== 'speaking' || !stageBefore.hasDataUri) {
        throw new Error('Unexpected host pill stage state: ' + JSON.stringify(stageBefore));
      }
      await Promise.all([
        page.waitForURL('**/page-2'),
        video.click(page.getByRole('link', { name: 'Go to page 2' })),
      ]);
      await page.locator('#status').waitFor();
    });
    await video.segment('qa', async () => {
      const qaStage = await page.evaluate(() => {
        const root = document.getElementById('__stop-motion-video')?.shadowRoot;
        const cards = [...(root?.querySelectorAll('.presenter') || [])].map(el => ({
          speaker: el.dataset.speaker,
          size: el.dataset.size,
          state: el.dataset.state,
        }));
        return { hasOverlay: Boolean(root), cards };
      });
      if (!qaStage.hasOverlay) throw new Error('Overlay missing after navigation');
      if (qaStage.cards.length !== 2 || qaStage.cards[0].speaker !== 'host' || qaStage.cards[0].state !== 'idle' || qaStage.cards[1].speaker !== 'reviewer' || qaStage.cards[1].state !== 'speaking') {
        throw new Error('Unexpected stacked Q&A stage state: ' + JSON.stringify(qaStage.cards));
      }
    });
  },
});`;

  try {
    await writeFile(recipe, content);
    const run = await invoke(['run', recipe, '--out', out, '--fps', '12', '--keep-source']);
    assert.equal(run.code, 0, JSON.stringify(run.result));
    const r = run.result;
    assert.equal(r.audioClips, 3, 'one single-narration clip + two dialogue turn clips');
    assert.ok(r.media.streams.some(s => s.codec_type === 'audio'));

    const recording = await validateRecording(r.scenarioDir);
    assert.deepEqual(Object.keys(recording.speakers), ['host', 'reviewer']);
    const qa = recording.segments.find(s => s.id === 'qa');
    assert.equal(qa.dialogue.length, 2);
    assert.equal(qa.dialogue[0].speaker, 'reviewer');
    assert.equal(qa.dialogue[0].caption, 'Reviewer: Did the overlay survive the navigation?');
    assert.equal(qa.dialogue[1].speaker, 'host');
    assert.equal(qa.dialogue[1].caption, 'Host: Yes, it re-attached automatically with the cursor intact.');
    assert.ok(qa.dialogue[0].end <= qa.dialogue[1].start + 0.001, 'turns are sequential and non-overlapping');
    assert.ok(qa.dialogue[0].end - qa.dialogue[0].start >= 0.8, 'turn 0 includes audio + pause');
    assert.ok(qa.dialogue[1].end - qa.dialogue[1].start >= 0.7, 'turn 1 includes audio + tail');

    const timeline = JSON.parse(await readFile(r.mapping, 'utf8'));
    assert.deepEqual(Object.keys(timeline.speakers), ['host', 'reviewer']);
    const timelineQa = timeline.segments.find(s => s.id === 'qa');
    assert.equal(timelineQa.dialogue.length, 2);
    assert.ok(Number.isFinite(timelineQa.dialogue[0].outputStart));
    assert.ok(timelineQa.dialogue[1].outputStart >= timelineQa.dialogue[0].outputStart + timelineQa.dialogue[0].outputDuration - 0.001);

    const transcript = await readFile(r.transcript, 'utf8');
    assert.match(transcript, /qa\[0\].*Reviewer: Did the overlay survive the navigation\?/);
    assert.match(transcript, /qa\[1\].*Host: Yes, it re-attached automatically/);

    // Validation error checks
    const badSpeakerRecipe = path.join(dir, 'bad-speaker.ts');
    await writeFile(badSpeakerRecipe, content.replace("speaker: 'reviewer'", "speaker: 'unknown_guest'"));
    const badSpeaker = await invoke(['capture', badSpeakerRecipe, '--out', out]);
    assert.equal(badSpeaker.code, 1);
    assert.match(badSpeaker.result.error, /Unknown speaker "unknown_guest"/);

    const badSpeedRecipe = path.join(dir, 'bad-speed.ts');
    await writeFile(badSpeedRecipe, content.replace("id: 'qa',", "id: 'qa', speed: 2,"));
    const badSpeed = await invoke(['capture', badSpeedRecipe, '--out', out]);
    assert.equal(badSpeed.code, 1);
    assert.match(badSpeed.result.error, /must be 1x/);

    const badMixRecipe = path.join(dir, 'bad-mix.ts');
    await writeFile(badMixRecipe, content.replace("id: 'qa',", "id: 'qa', narration: 'conflict',"));
    const badMix = await invoke(['capture', badMixRecipe, '--out', out]);
    assert.equal(badMix.code, 1);
    assert.match(badMix.result.error, /either dialogue or narration\/audio/i);

    const missingImgRecipe = path.join(dir, 'missing-img.ts');
    await writeFile(missingImgRecipe, content.replace("./host.svg", "./does-not-exist.png"));
    const missingImg = await invoke(['capture', missingImgRecipe, '--out', out]);
    assert.equal(missingImg.code, 1);
    assert.match(missingImg.result.error, /visual\.image not found/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
