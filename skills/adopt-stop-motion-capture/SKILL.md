---
name: adopt-stop-motion-capture
description: Record an existing Playwright Test workflow with recordPage, create standalone MP4 walkthroughs of web apps, games or native Windows desktop apps, or export compact captioned GIFs with Stop Motion UI.
---

# Stop Motion UI demos

**Interactive video priority** — Follow [cursor continuity](../../docs/agent-cli.md#cursor-continuity). Plan the player’s path and check the exported frames. Fix any jump or freeze before sharing.

For native Windows app capture, start with the [Windows guide](references/windows.md) and skip the browser steps.

Read the host instructions and [setup](../../docs/agent-cli.md#setup). From the host project, locate the approved package with `node -p "require.resolve('@daxur-studios/stop-motion-ui')"`. Adjust the paths below for hoisting. If the package is missing or doctor fails, report the cause and follow the host's setup policy. Avoid `npx` fallback and global copies.

Use a permitted app URL and synthetic data. Keep sign-in outside capture. Start a rehearsal with `narration: 'off'` or CLI `--narration off`. Follow host requirements for final narration. Check what may be attached, uploaded or sent to speech providers.

## Narrated interactive UIs

Prefer guided steps when doctor lists `guidedSteps` in `features`. On a prepared Chromium page with an approved speech provider, use the host workflow below and pass locators directly.

```js
const result = await recordPage(page, { audioProvider, steps: [
  { id: 'save', target: save, label: 'Save', click: true,
    narration: 'Save the changes.', ready: () => saved.waitFor() },
] }, { out: 'artifacts/videos/save' });
```

Give each thought one step. A target alone highlights without moving. Add `point: true` to glide. Each click or drag needs a real result check. Let the recorder handle timing. A failed check stops the run. Inspect `result.continuity` and the encoded video. For a new page use [the flight recipe](../../examples/flight.video.mjs) with `target: page => page.getByTestId('flight')`. See [guided steps](../../docs/agent-cli.md#guided-steps) for drags, defaults and output. On older versions, use supported manual segments below.

## Existing Playwright tests

1. Run the original test in the host's Chromium project. Check MP4 support with `node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor --host-page --json`. Verify `toolVersion`, `ok: true` and `recordPage` in `features`. This check skips the browser. See [rehearsal and older versions](../../docs/agent-cli.md#existing-playwright-tests).
2. Import `recordPage` from `@daxur-studios/stop-motion-ui` in an [opt-in demo](../../examples/playwright/save.demo.ts). Preserve host fixtures, assertions, timeouts and cleanup. Set an even fixed viewport and device scale 1 for the demo. When reusing imperative [shared actions](../../examples/playwright/save.ts), inject `target => video.click(target)` in a manual segment.
3. Use a separate Chromium config. Check both configs with `--list` to ensure ordinary discovery is unchanged. Run the demo with the host Playwright runner. Never pass a test file to CLI `doctor` or `run`.

## Standalone app or game

Use this route only when a fresh page is appropriate. Adapt [defineVideo](../../examples/continuous.demo.mjs) and [fixture-server.mjs](../../examples/fixture-server.mjs) in `demos/`. Prepare state in `ready(page)`. Both commands import code. Review the recipe first, substitute its path and require a successful doctor result before recording.

```sh
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor demos/continuous.demo.mjs --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs run demos/continuous.demo.mjs --out artifacts/videos/example --json
```

## Quick reference

Import all public helpers from `@daxur-studios/stop-motion-ui` (speech helpers: `kokoroSpeech`, `cliSpeech`, `elevenLabsSpeech`, `daxurSpeech`; both `kokoroSpeech` and `cliSpeech` live in `lib/cli-speech.mjs`, there is no `lib/kokoro*.mjs`). Check `lib/index.d.ts` or `docs/agent-cli.md` for types instead of reading `lib/` internals.

| Call | Use |
| --- | --- |
| `video.click(locator)` | Glide to a visible main-frame locator and press (do not pass coordinates). |
| `video.clickAt(x, y)` | Glide to viewport CSS pixels and press (e.g. projected canvas target). |
| `video.moveTo(x, y)` | Glide pointer to viewport CSS pixels without pressing. |
| `video.drag(src, dst \| { offset }, { beforeDrop })` | Drag between visible centers or by a CSS-pixel offset. |
| `video.hold(ms)` | Authored presentation pause (not an app readiness wait). |
| `video.advanceUntil((page) => ..., { maxFrames, timeoutMs })` | Advance frames in stepped mode until predicate returns truthy. |

Check installed capabilities first: `node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor --json` (or `--host-page --json` for an existing Playwright page) and read `toolVersion` and `features` (e.g. `steppedCapture`, `pointerPop`, `checkFlicker`, `flickerRegions`).

## Capture and review

For either video path, keep artifacts ignored and use paced input.

For manual segments, check doctor features for `video.focus` and `video.drag`. Declare one thought per segment at default speed. Use `focus` instead of `segment` for a named subject. For example, given visible card and lane locators and three declared IDs in order,

```js
await video.focus('from', card, { label: 'Open ticket' });
await video.focus('to', lane, { label: 'In review' });
await video.segment('move', () => video.drag(card, lane));
```

Assert the result and cue it wherever it appears. See [empty destinations and dialog clicks](../../docs/agent-cli.md#focus-and-drag) and the [working example](../../examples/flight.video.mjs). For stills, use `demo.focus(card, { id: 'from', label: 'Open ticket' })` if available. Switch to a supported continuous build for visible dragging.

- **Before scripting**, check control roles and observe changing state before, during and after the action in a trace or safe rehearsal. Base waits on values the app actually reports. Pass data to `page.waitForFunction` and put the comparison inside its browser callback.
- **Plan the segments in order.** For a fleeting event, register a listener or start the wait before triggering it. Speech can extend the triggering segment past the event. Keep that segment short and narrate the outcome once confirmed. Assert the expected final value before holding the result.
- **Review the MP4.** Check `result.json` and the contact sheet for errors and private details. Continuous `reviewFrames` samples only once per segment. Play or extract frames across transitions, midway through the final hold and just before the end. Verify the speed badge appears during acceleration and clears on return to 1×. Check the result and caption are current and fully visible. Revisit speech longer than five seconds without a clear visual reference.
- **Prefer stepped capture for deterministic games and parallel GPU runs.** When `doctor --json` lists `steppedCapture` in `features` and the scene exposes a deterministic frame-stepper hook, set `captureMode: 'stepped'` and `stepFrame(page, dtMs)` on `defineVideo`, and use `video.advanceUntil(predicate, { maxFrames, timeoutMs })` (when `video.advanceUntil` is listed) for simulation-driven waits. Because each frame advances by exact `1000 / captureFps` ms on a virtual clock, stepper-driven frames avoid wall-clock drops under load and can default to a parallel GPU queue slot (e.g. `--parallel --gpu` instead of `--exclusive`, unless the run is a timing or needs the machine to itself). Caveats: wall-clock `setTimeout`/`setInterval` logic outside `stepFrame` still runs in real time, and `stepAnimations` defaults to `false` on borrowed `recordPage` pages (resuming owned animations on exit). Leave real-time wall-clock recipes on default `captureMode: 'realtime'`.
- **Check for flicker or z-fighting (opt-in, MP4 only).** For 3D/WebGL or rapid-motion captures, check `doctor --json` for `checkFlicker` in `features` (if absent on an older install, skip it and do not pass `--check-flicker`). Pass `--check-flicker` to MP4 `run`/`render`, or run `check-flicker <video.mp4> [--out <dir|heatmap.png>] --json`. Read `flickerDetected` from the JSON (exit code is 0 even when flagged) and inspect any flagged frame and `flicker-heatmap.png` (written only when `flickerDetected` is true on `run`/`render`). Treat this `A→B→A` oscillation pass as a heuristic: fast intentional motion can false-positive, and a clean result does not prove zero z-fighting.
- **Hand off the tested command** with its directory and required environment variable names. Omit secrets. If a PowerShell wrapper requires a separator, quote `'--'` once before the child command. Only repeat a run when safe and authorized. Say what you verified, what you sampled and what still needs human review.

For **reconstructed screenshots**, use [defineDemo](../../examples/save-project.demo.mjs), start with `demo.capture` and give each step a unique ID. For GIF, add `--format gif` to doctor and run, using `--out artifacts/gifs/example`.

For a **compact GIF**, use `defineDemo` and put `gif: { caption: 'Deploying v2.8.0', holdMs: 2500 }` on each screenshot step you want to include. The hold is independent of the time the app takes to reach its next state. Instant cursor jumps are the default. Use `--gif-cursor-frames 3` when the pointer motion helps explain an action. The GIF is silent, and a retained scenario can be exported again with `render <scenario-dir> --format gif`. In Codex, embed the GIF with `![Demo GIF](<absolute-path-to-demo.gif>)`. See [Compact GIFs](../../docs/agent-cli.md#compact-gifs) for defaults and a command example.

In **Codex desktop/remote chat**, put `![Demo video](<absolute-path-to-demo.mp4>)` in the response, replacing the placeholder with the actual absolute file path (Windows: forward slashes). Keep the leading `!`; a plain link/path is only a fallback. The user confirmed phone playback of the pilot's H.264/AAC MP4 on 2026-11-05. No public host, separate upload call or replay app was used. In **Claude Code**, use its available `SendUserFile` tool with absolute `files`, `display: "render"`, `status: "normal"` and a caption. Check playback on the receiving client. See [delivery details](../../docs/agent-cli.md#discovery-and-delivery). Sharing alone does not require loading video into model context or establish content acceptance.

For speech, follow the host’s provider choice. Only for approved ElevenLabs narration, read [ElevenLabs setup](references/elevenlabs.md). Use `audioProvider: kokoroSpeech()` without a voice for local Kokoro. It follows the calling agent's own voice automatically. Only use the hosted `daxurSpeech()` adapter when authorized. Author narration on steps, without `audio` paths. The hosted adapter uses the supported `daxur generate gemini-speech` command; credentials and provider caching stay in Daxur. Keep each step within 2000 characters; changing text/voice/model invalidates local audio caching. See the guide for custom commands/model/timeouts. Supplied step `audio` paths remain supported and take priority. Select `--narration off` explicitly for a silent demo; it makes no speech calls. Verify requested speech is audible in the final MP4. Fix or report missing speech. Use `capture` or continuous `run --keep-source` to retain intermediate inputs for rerendering without running the app again. Successful continuous `run` removes source frames by default; failed jobs can retain diagnostics.

Each run has an isolated output folder, so retries preserve earlier evidence and authored text. On failure, read the reported stage/step, `run.log` and any `scenario/failure.png` before retrying. Correct the actual failure; do not replace readiness conditions with guessed sleeps.

For continuous recipes, await `video.segment` and the recorder’s pointer helpers inside it. Keep input and speech at 1x. Mark parked-pointer waits/travel with `speed: 3` or `5`; the baked-in speed badge describes footage retiming, not simulation speed. Wait on actual game/app conditions, use `video.hold` only for presentation pauses, and prefer page-exposed semantic actions or projected bounds over walking a Three.js scene graph. The package prepares speech before capture and extends a narrated segment if needed. It records the browser page and supplied/generated narration, not game/system audio. `render` reuses a retained source scenario and `timeline.json` records source/output mapping.

Optional presenter stage for `defineVideo`: when a walkthrough has longer spoken explanations, Q&A back-and-forth, or benefits from a speaker presence without cluttering short silent demos, recipe authors can add `speakers`, sequential `dialogue` turns, corner presenter sizes (`hidden`, `pill`, `avatar`, `card`), avatar-free audio-reactive voice visualizers (`orb`, `bars`, `wave`), or cursor-anchored dwell popups (`anchor: 'cursor'`). See [Presenters and multi-speaker dialogue](../../docs/agent-cli.md#presenters-and-multi-speaker-dialogue), [the portrait Q&A example](../../examples/multi-speaker-qa.video.mjs) and [the voice-visualizer + cursor example](../../examples/voice-visualizer-qa.video.mjs).

HEVC/hvc1 is the compact default (phone playback confirmed 2026-11-06); use `--codec h264` for compatibility. `result.json.captureMode` distinguishes continuous page recording from screenshot reconstruction. Neither a preview nor a successful render verifies speech quality, remote playback or performance. Keep testing assertions and human visual acceptance separate.
