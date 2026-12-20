# ElevenLabs narration

Use this option only when the host approves sending the narration script to ElevenLabs and spending speech credits. Keep real customer details out of the script and recording. Use the project's approved test data. The adapter sends text, voice ID and model to the [speech API](https://elevenlabs.io/docs/api-reference/text-to-speech/convert).

## Setup

Follow the [usual MP4 setup](../../../docs/agent-cli.md#setup). Check that `doctor --host-page --json` lists `elevenLabsSpeech` in `features`. If missing, report the installed version and follow the project's upgrade policy. No separate speech CLI, SDK or local voice engine is needed.

Set `ELEVENLABS_API_KEY` in the recording process through a secret manager or private environment. Never put the key in chat, code, options, logs or command arguments. Set `ELEVENLABS_VOICE_ID` to a voice ID the account can use, or pass `elevenLabsSpeech({ voice: 'YOUR_VOICE_ID' })`. Configure the voice before creating the provider.

On a prepared Playwright Chromium page with a Save button and a status message, use the same provider for the whole demo.

```js
import { elevenLabsSpeech, recordPage } from '@daxur-studios/stop-motion-ui';

const result = await recordPage(page, {
  audioProvider: elevenLabsSpeech(),
  steps: [{
    id: 'save', target: page.getByRole('button', { name: 'Save' }),
    click: true, narration: 'Save the changes and check the confirmation.',
    ready: () => page.getByRole('status').filter({ hasText: 'Saved' }).waitFor(),
  }],
});
if (!result.audioClips) throw new Error('Missing narration');
```

For standalone demos, set the same `audioProvider` on `defineVideo`. Each spoken step needs `narration`. Captions alone are silent. The default model is `eleven_multilingual_v2` and the request timeout is 120 seconds. Override with `model` and `timeoutMs`. For dialogue, set each speaker's `audioOptions.voice`.

## Before sharing

- Rehearse with narration off. Silent runs and supplied audio bypass speech requests. Enable narration for the final MP4.
- With a continuous recipe, `doctor <recipe> --json` and recording check local settings for declared speech before synthesis. `doctor --host-page` alone has no recipe. `recordPage` checks automatically. For dynamic `defineDemo` steps, call `provider.preflight()` on the configured provider before a narrated run. These checks use no credits and cannot verify account access, voice availability or quota.
- The first uncached synthesis contacts ElevenLabs. Resolve HTTP errors before continuing. Never switch providers or deliver a silent replacement on failure. Reuse the output directory for cached speech. Keep the cache, clips and transcripts private.
- Check `result.audioClips` against the expected count. Run `ffmpeg -i demo.mp4 -map 0:a:0 -af volumedetect -f null -` on the final file to check audio levels. Listen for intelligible speech and timing throughout. Report missing audio or any listening check you couldn't perform.
