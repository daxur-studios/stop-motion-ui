import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cliSpeech, kokoroSpeech } from '@daxur-studios/stop-motion-ui';
import { prepareAudio } from '../lib/audio.mjs';
import { sessionVoice } from '../lib/cli-speech.mjs';

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'speech cli '));
  const { PATH, STOP_MOTION_TTS_COMMAND, STOP_MOTION_SPEECH_PROVIDER } = process.env;
  t.after(async () => {
    process.env.PATH = PATH;
    if (STOP_MOTION_TTS_COMMAND === undefined) delete process.env.STOP_MOTION_TTS_COMMAND;
    else process.env.STOP_MOTION_TTS_COMMAND = STOP_MOTION_TTS_COMMAND;
    if (STOP_MOTION_SPEECH_PROVIDER === undefined) delete process.env.STOP_MOTION_SPEECH_PROVIDER;
    else process.env.STOP_MOTION_SPEECH_PROVIDER = STOP_MOTION_SPEECH_PROVIDER;
    await rm(dir, { recursive: true, force: true });
  });
  delete process.env.STOP_MOTION_TTS_COMMAND;
  delete process.env.STOP_MOTION_SPEECH_PROVIDER;
  const script = path.join(dir, 'local speech.mjs');
  await writeFile(script, '#!/usr/bin/env node\n' +
    "import { writeFileSync } from 'node:fs';\n" +
    "const args = process.argv.slice(2);\n" +
    "const out = args.findIndex(arg => arg === '--out' || arg === '--file');\n" +
    "if (out >= 0) writeFileSync(args[out + 1], JSON.stringify(args));\n", { mode: 0o755 });
  return { script, dir, request: {
    text: '-- "hello" & $(literal) %PATH%\n{voice} {output}',
    outputPath: path.join(dir, 'my voice.wav'), signal: new AbortController().signal,
  } };
}

test('a single setting switches the same Kokoro recipe between installed CLIs', async t => {
  const { dir, script, request } = await fixture(t);
  process.env.PATH = [dir, path.dirname(process.execPath)].join(path.delimiter);
  for (const name of ['work-cli', 'daxur']) {
    if (process.platform === 'win32') {
      await writeFile(path.join(dir, name + '.cmd'), '@"%_prog%" "%dp0%\\local speech.mjs" %*');
    } else {
      await writeFile(path.join(dir, name), await readFile(script), { mode: 0o755 });
    }
    if (name === 'work-cli') process.env.STOP_MOTION_TTS_COMMAND = name;
    else delete process.env.STOP_MOTION_TTS_COMMAND;
    const provider = kokoroSpeech();
    assert.equal(provider.id === 'daxur-kokoro', name === 'daxur');
    const result = await provider.synthesize(request);
    assert.deepEqual(JSON.parse(await readFile(result, 'utf8')),
      ['tts', '--engine', 'kokoro', '--voice', 'af_heart', '--out', request.outputPath, '--', request.text]);
  }
});

test('custom speech syntax keeps arguments literal, respects voice and isolates cache keys', async t => {
  const { script, request } = await fixture(t);
  const command = [process.execPath, script, 'speak', '--file', '{output}', '-v', '{voice}', '{text}'];
  process.env.STOP_MOTION_TTS_COMMAND = JSON.stringify(command);
  const provider = kokoroSpeech();
  assert.equal(provider.id, cliSpeech({ command }).id);
  assert.notEqual(provider.id, cliSpeech({ command: [...command, '--other'] }).id);
  assert.notEqual(provider.id, kokoroSpeech({ command: [process.execPath, script] }).id);
  assert.notEqual(provider.id, kokoroSpeech({ command: ['daxur'] }).id);
  const result = await provider.synthesize({ ...request, options: { voice: 'Second voice' } });
  assert.deepEqual(JSON.parse(await readFile(result, 'utf8')),
    ['speak', '--file', request.outputPath, '-v', 'Second voice', request.text]);
  await assert.rejects(provider.synthesize({ ...request, signal: AbortSignal.abort() }), { name: 'AbortError' });
});

test('failed speech never falls back to another CLI and silent capture skips it', async t => {
  const { script, dir, request } = await fixture(t);
  process.env.STOP_MOTION_TTS_COMMAND = '[malformed';
  assert.throws(() => kokoroSpeech(), /STOP_MOTION_TTS_COMMAND/);
  assert.throws(() => cliSpeech({ command: ['tool', '{text}'] }), /{output}/);
  const provider = cliSpeech({ command: [process.execPath, script, '{text}', '{output}'] });
  await assert.rejects(provider.synthesize(request), /produced no audio/);
  process.env.STOP_MOTION_TTS_COMMAND = 'missing-speech-test-tool';
  const definition = { audioProvider: kokoroSpeech() };
  assert.equal(await prepareAudio({ id: 'save', text: 'Save' }, { definition, scenarioDir: dir, narration: 'off' }), null);
  await assert.rejects(definition.audioProvider.synthesize(request), /missing-speech-test-tool/);
});

test('an unconfigured recipe follows the session voice, and explicit choices win', async t => {
  const { dir, script, request } = await fixture(t);
  process.env.PATH = [dir, path.dirname(process.execPath)].join(path.delimiter);
  const install = async (name, file) => process.platform === 'win32'
    ? writeFile(path.join(dir, name + '.cmd'), `@"%_prog%" "%dp0%\\${path.basename(file)}" %*`)
    : writeFile(path.join(dir, name), await readFile(file), { mode: 0o755 });
  const profileFile = path.join(dir, 'profile.json');
  const ae = path.join(dir, 'ae.mjs');
  await writeFile(ae, `#!/usr/bin/env node
    import { readFileSync, writeFileSync } from 'node:fs';
    const args = process.argv.slice(2);
    if (args[1] === 'profile') {
      const profile = JSON.parse(readFileSync(${JSON.stringify(profileFile)}, 'utf8'));
      const asked = args.indexOf('--provider');
      if (asked >= 0) { profile.provider = args[asked + 1]; profile.voice = 'voice_' + profile.provider; }
      if (profile.provider === 'unknown') { console.error('Choose a provider'); process.exit(1); }
      console.log(JSON.stringify(profile));
    } else writeFileSync(args[args.indexOf('--out') + 1], JSON.stringify(args));`);
  await install('ae', ae);
  await install('daxur', script);
  const save = profile => writeFile(profileFile,
    JSON.stringify({ provider: 'claude', voice: 'bm_fable', effect: 'prism', effectIntensity: 60, ...profile }));
  const spoken = async provider => JSON.parse(await readFile(await provider.synthesize(request), 'utf8'));
  await save({});
  assert.deepEqual(await spoken(kokoroSpeech()), ['speech', 'generate', '--engine', 'kokoro',
    '--voice', 'bm_fable', '--out', request.outputPath, '--', request.text], 'videos use the voice without its effect');
  assert.equal((await spoken(kokoroSpeech({ voice: 'am_adam' })))[4], 'am_adam');
  assert.equal((await kokoroSpeech()[sessionVoice]({ voice: 'am_adam' })).id, 'daxur-kokoro');

  const before = await kokoroSpeech()[sessionVoice]();
  await save({ voice: 'bm_george' });
  const after = await kokoroSpeech()[sessionVoice]();
  assert.notDeepEqual(before.options, after.options, 'a Settings change needs new cached narration');

  process.env.STOP_MOTION_SPEECH_PROVIDER = 'opencode';
  assert.equal((await spoken(kokoroSpeech()))[5], 'voice_opencode');
  process.env.STOP_MOTION_SPEECH_PROVIDER = 'unknown';
  await assert.rejects(spoken(kokoroSpeech()), /Could not use the unknown voice/);
  delete process.env.STOP_MOTION_SPEECH_PROVIDER;

  await save({ provider: null });
  assert.equal((await spoken(kokoroSpeech()))[0], 'tts', 'an unknown session keeps the original voice');
});
