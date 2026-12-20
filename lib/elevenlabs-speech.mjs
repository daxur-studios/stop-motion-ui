import { writeFile } from 'node:fs/promises';
import { speechSetup } from './audio.mjs';

function checkSettings({ voice, model }) {
  const key = process.env.ELEVENLABS_API_KEY?.trim();
  if (!key) throw new Error('Set ELEVENLABS_API_KEY in the recording process to use ElevenLabs');
  if (typeof voice !== 'string' || !/^[A-Za-z0-9_-]+$/.test(voice))
    throw new Error('Provide an ElevenLabs voice ID via voice or ELEVENLABS_VOICE_ID');
  if (typeof model !== 'string' || !model.trim()) throw new Error('Provide an ElevenLabs model ID');
  return key;
}

/** Hosted speech is opt-in. Never put the credential in provider options or diagnostics. */
export function elevenLabsSpeech({
  voice = process.env.ELEVENLABS_VOICE_ID, model = 'eleven_multilingual_v2', timeoutMs = 120_000,
} = {}) {
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2_147_483_647)
    throw new Error('ElevenLabs timeoutMs must be a positive 32-bit integer');
  const defaults = { voice, model };
  function preflight(options = {}) { checkSettings({ ...defaults, ...options }); }
  return {
    id: 'elevenlabs', version: '1', options: defaults, preflight,
    [speechSetup]: { extension: 'mp3', preflight },
    async synthesize({ text, options = {}, outputPath, signal }) {
      signal.throwIfAborted();
      const settings = { ...defaults, ...options };
      const key = checkSettings(settings);
      if (typeof text !== 'string' || !text.trim()) throw new Error('ElevenLabs needs narration text');
      const url = 'https://api.elevenlabs.io/v1/text-to-speech/' + settings.voice + '?output_format=mp3_44100_128';
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
      let response, bytes;
      try {
        response = await fetch(url, {
          method: 'POST', redirect: 'error', signal: deadline,
          headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
          body: JSON.stringify({ text, model_id: settings.model }),
        });
        if (response.ok && response.headers.get('content-type')?.startsWith('audio/'))
          bytes = await response.bytes();
        else await response.body?.cancel();
      } catch {
        deadline.throwIfAborted();
        throw new Error('ElevenLabs request failed. Check connectivity and API access.');
      }
      if (!response.ok) throw new Error('ElevenLabs speech failed (HTTP ' + response.status + '). Check key, voice, model and quota.');
      if (!bytes?.length) throw new Error('ElevenLabs returned no audio');
      await writeFile(outputPath, bytes, { signal: deadline });
      return outputPath;
    },
  };
}
