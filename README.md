# Stop Motion UI

Record a Playwright walkthrough of an HTML app or a browser game. The agent delivers a small MP4 with a paced pointer, captions, optional narration and labeled fast-forward segments. Recipients play the file directly.

Continuous recordings (`defineVideo` and `recordPage`) default to **stepped** capture. The recording clock advances one frame at a time. Use [`video.advanceUntil`](docs/agent-cli.md#continuous-games-and-animation) to film a wait. Choose `captureMode: 'realtime'` only when you need elapsed wall time.

For games with a fixed-step clock and a complete canvas frame, start with [ASAP capture](docs/agent-cli.md#asap-canvas-recording). `recordCanvas` records as fast as the simulation and encoder allow while preserving normal playback.

For narrated interactive UIs, start with [guided steps](docs/agent-cli.md#guided-steps) in 0.5.0 or later. Check for `guidedSteps` in doctor features first. On a prepared Chromium page with a speech provider and two locators, give the recorder the action and its observable result.

```js
import { recordPage } from '@daxur-studios/stop-motion-ui';
const result = await recordPage(page, { audioProvider, steps: [
  { id: 'save', target: save, label: 'Save', narration: 'Save the changes.',
    click: true, ready: () => saved.waitFor() },
] });
console.log(result.video, result.continuity);
```

The [runnable flight example](examples/flight.video.mjs) shows live dragging, a conflict and dialog clicks without scripting pauses. Use [manual segments](docs/agent-cli.md#focus-and-drag) for custom timing or older builds.

For classic Windows desktop apps, use [background Windows demos](docs/agent-cli.md#background-windows-demos). `defineWindowsDemo` launches a fresh instance on an inactive desktop and turns verified clicks and screenshots into a narrated replay.
For applications started by a trusted local script, [record the folder and batch launch](docs/agent-cli.md#launch-an-app-through-a-batch-file) and continue in the new application.

## For an agent working in another repo

Use the host-approved `@daxur-studios/stop-motion-ui` package. For MP4 recording you need Node 22.18+, Playwright Chromium, FFmpeg and FFprobe. A silent demo needs no speech service, Angular or game engine. See [setup and workspace paths](docs/agent-cli.md#setup).

For [ElevenLabs narration](skills/adopt-stop-motion-capture/references/elevenlabs.md), use `audioProvider: elevenLabsSpeech()` with a voice ID and API key. It uses Node's built-in fetch.

For local narration, use `audioProvider: kokoroSpeech()`. It uses the calling agent's Æ voice when available, otherwise Daxur. Set `STOP_MOTION_TTS_COMMAND` per machine to use a different executable or argument layout with the same recipe. See [speech commands, API providers and timings](docs/agent-cli.md#narration).

### Existing Playwright tests

Version 0.4.0 adds `recordPage` for a Chromium page prepared by your tests. Give your agent this prompt and name the test you want to demonstrate.

> Read `node_modules/@daxur-studios/stop-motion-ui/skills/adopt-stop-motion-capture/SKILL.md`. Verify the installed package supports `recordPage`. Run the original test with synthetic data, then make a separate opt-in Chromium demo that reuses its fixtures, actions and assertions. Keep sign-in outside the recording and normal test discovery unchanged. Start with a silent MP4. Check the final screen and caption, then give me the local video path and the tested command. Keep recordings and reports private.

The [adoption skill](skills/adopt-stop-motion-capture/SKILL.md) and [Playwright rehearsal](docs/agent-cli.md#existing-playwright-tests) ship with the package. A source checkout alone does not add the library or register a skill in another project.

### Standalone recording

1. Copy [continuous.demo.mjs](examples/continuous.demo.mjs) and [fixture-server.mjs](examples/fixture-server.mjs) from the installed package into `demos/` for a self-contained silent rehearsal.
2. Run the following from the host root. Use only trusted recipes. They are executable code.

```sh
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor demos/continuous.demo.mjs --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs run demos/continuous.demo.mjs --out artifacts/videos/save --json
```

3. Inspect `result.json`, the per-segment contact sheet, the MP4 and any narration. Replace the fixture with your app, its readiness conditions and assertions. The CLI creates its own page. For a logged-in Playwright fixture, use [recordPage](docs/agent-cli.md#existing-playwright-tests) inside a dedicated demo test.

Choose `defineVideo` for continuous capture. Use `defineDemo` for a reconstructed screenshot walkthrough or silent GIF. Supplied audio, external providers and explicit silence are supported. Game and system sound are outside capture. Use synthetic work data. The local output may contain screenshots, audio and transcripts even when a run fails.

## For maintainers

These paths and commands are for the source checkout. From the repo root with workspace dependencies already installed, build the package and launch the playground.

```sh
npm run build:package
npm run dev
```

Open [Rover traverse](http://localhost:4221/rover) or [Support inbox](http://localhost:4221/inbox). The inbox works independently. Rover uses demo-only Triangular Engine DemoKit and Three.js from local builds. See `playground/README.md` for setup. Select **Auto camera** and drive to see the camera swing behind the convoy to see around the rocks. The recipe in `demos/occlusion.video.mjs` waits until a hidden scout is visible again. Select **Crossing traffic** to see Auto hold through a quick pass and turn before a slower truck crosses, then return to the side. The recipe in `demos/traffic.video.mjs` checks both moves. No engine assets ship with the CLI.

For unattended use, build the examples once and run each recipe from the root. These use local Daxur Kokoro. Pass `-- --narration off` for a silent functional check.

```sh
npm run build:playground
npm run check:playground
npm run demo:inbox
npm run demo:rover
npm run demo:occlusion
npm run demo:traffic
npm test
```

`npm pack` builds the private screenshot canvas and capture session with esbuild. The old players, settings UI, TTS server and source export commands are retired. Render existing local scenarios directly with the [installed CLI](docs/agent-cli.md). See `docs/plans/009_video-first-playground.md` for migration and remaining work.
