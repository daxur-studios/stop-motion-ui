import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { elevenLabsSpeech, recordPage } from '@daxur-studios/stop-motion-ui';
import { preflightNarration } from '../lib/audio.mjs';
import { command, mediaBinary } from '../lib/system.mjs';

function offline(t) {
  for (const name of ['ELEVENLABS_API_KEY', 'ELEVENLABS_VOICE_ID']) {
    const value = process.env[name];
    t.after(() => { if (value === undefined) delete process.env[name]; else process.env[name] = value; });
    delete process.env[name];
  }
  return t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected HTTP'); });
}

test('preflight checks only selected speakers and skips supplied audio and silence', t => {
  const http = offline(t);
  const provider = elevenLabsSpeech();
  assert.throws(() => preflightNarration({ audioProvider: provider, segments: [{ id: 'one', caption: 'Hi' }] }, 'short'),
    /Add narration text/);
  const recipe = {
    speakers: { guest: { audioProvider: provider, audioOptions: { voice: 'guest' } } },
    segments: [{ id: 'one', speaker: 'guest', dialogue: [{ text: 'Hi', audio: 'hi.wav' }] }],
  };
  preflightNarration(recipe, 'short');
  recipe.segments[0].dialogue.push({ text: 'Hello' });
  preflightNarration(recipe, 'off');
  assert.throws(() => preflightNarration(recipe, 'short'), /ELEVENLABS_API_KEY/);
  process.env.ELEVENLABS_API_KEY = 'test-key';
  assert.throws(() => provider.preflight(), /ELEVENLABS_VOICE_ID/);
  preflightNarration(recipe, 'short');
  assert.throws(() => elevenLabsSpeech({ voice: '../bad' }).preflight(), /voice ID/);
  assert.equal(http.mock.callCount(), 0);
});

test('API errors never echo credentials, service responses or narration', async t => {
  const http = offline(t);
  process.env.ELEVENLABS_API_KEY = 'fake-secret';
  const provider = elevenLabsSpeech({ voice: 'guest' });
  assert.doesNotMatch(JSON.stringify(provider), /fake-secret/);
  const request = { text: 'private-script', signal: new AbortController().signal };
  await assert.rejects(provider.synthesize({ ...request, signal: AbortSignal.abort() }), { name: 'AbortError' });
  assert.equal(http.mock.callCount(), 0);
  for (const status of [401, 429, 500]) {
    http.mock.mockImplementation(async () => new Response('fake-secret private-script', { status }));
    await assert.rejects(provider.synthesize(request), error => {
      assert.match(error.message, new RegExp('HTTP ' + status));
      assert.doesNotMatch(error.message, /fake-secret|private-script/);
      return true;
    });
  }
  http.mock.mockImplementation(async () => new Response('', { headers: { 'content-type': 'audio/mpeg' } }));
  await assert.rejects(provider.synthesize(request), /no audio/);
  assert.equal(http.mock.callCount(), 4);
});

test('a stalled request respects the speech deadline and caller cancellation', async t => {
  const http = offline(t);
  process.env.ELEVENLABS_API_KEY = 'test-key';
  http.mock.mockImplementation(async (_, { signal }) => new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, 2000);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  }));
  const provider = elevenLabsSpeech({ voice: 'guest', timeoutMs: 50 });
  const controller = new AbortController();
  const request = { text: 'Hello', signal: controller.signal };
  await assert.rejects(provider.synthesize(request), { name: 'TimeoutError' });
  const pending = provider.synthesize(request);
  controller.abort();
  await assert.rejects(pending, { name: 'AbortError' });
});

test('doctor and capture detect missing keys before app startup', async t => {
  offline(t);
  await mkdir('ignore', { recursive: true });
  const dir = await mkdtemp(path.resolve('ignore/elevenlabs-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const recipe = path.join(dir, 'example.mjs');
  await writeFile(recipe, `import { defineVideo, elevenLabsSpeech } from '@daxur-studios/stop-motion-ui';
    export default defineVideo({ audioProvider: elevenLabsSpeech({ voice: 'guest' }),
      ready() {}, steps: [{ id: 'one', narration: 'Hello' }] });`);
  for (const action of ['doctor', 'capture']) {
    await assert.rejects(promisify(execFile)(process.execPath,
      ['bin/stop-motion-ui.mjs', action, recipe, '--out', dir, '--json']), error => {
      const result = JSON.parse(error.stdout);
      if (action === 'doctor') {
        assert.ok(result.features.includes('elevenLabsSpeech'));
        assert.match(result.checks.narration.error, /ELEVENLABS_API_KEY/);
      } else {
        assert.equal(result.stage, 'narration-preflight');
        assert.match(result.error, /ELEVENLABS_API_KEY/);
      }
      return true;
    });
  }
});

test('recordPage mixes and caches a simulated ElevenLabs MP3 with no speech CLI', async t => {
  const http = offline(t);
  const out = await mkdtemp(path.join(tmpdir(), 'elevenlabs-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  const clip = path.join(out, 'fixture.mp3');
  await command(mediaBinary('ffmpeg'), ['-v', 'error', '-f', 'lavfi', '-i', 'sine=duration=0.4', clip]);
  http.mock.mockImplementation(async () => new Response(await readFile(clip), { headers: { 'content-type': 'audio/mpeg' } }));
  process.env.ELEVENLABS_VOICE_ID = 'demoVoice';
  process.env.ELEVENLABS_API_KEY = 'test-key';
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  const recipe = {
    audioProvider: elevenLabsSpeech(),
    steps: [{ id: 'first', narration: 'Demo' }, { id: 'second', narration: 'Demo' }],
  };
  const options = { out, fps: 12, codec: 'h264' };
  await assert.rejects(recordPage(page, { ...recipe, speakers: { guest: { name: 'Guest', audioOptions: { voice: '' } } },
    steps: [recipe.steps[0], { ...recipe.steps[1], speaker: 'guest' }] }, options), /voice ID/);
  assert.equal(http.mock.callCount(), 0);
  const result = await recordPage(page, recipe, options);
  assert.equal(result.audioClips, 2);
  assert.equal(http.mock.callCount(), 1);
  const [url, init] = http.mock.calls[0].arguments;
  assert.equal(url, 'https://api.elevenlabs.io/v1/text-to-speech/demoVoice?output_format=mp3_44100_128');
  assert.equal(init.method, 'POST');
  assert.equal(init.redirect, 'error');
  assert.equal(init.headers['xi-api-key'], 'test-key');
  assert.deepEqual(JSON.parse(init.body), { text: 'Demo', model_id: 'eleven_multilingual_v2' });
  const { stderr } = await command(mediaBinary('ffmpeg'), ['-i', result.video, '-map', '0:a:0', '-af', 'volumedetect', '-f', 'null', '-']);
  assert.ok(Number(/max_volume: ([-.\d]+)/.exec(stderr)?.[1]) > -50, stderr);
  assert.doesNotMatch(await readFile(result.resultPath, 'utf8'), /test-key/);
});
