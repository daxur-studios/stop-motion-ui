# Agent video demos

**Recording a game faster than real time?** Prefer [ASAP canvas recording](#asap-canvas-recording) when the host can step the scene and draw every visible layer into one canvas. For DOM overlays outside the canvas or scripted pointer actions, keep stepped capture. Explicit capture modes still take precedence.

For narrated interactive UIs, use [guided steps](#guided-steps). For an existing Playwright suite, start with [setup](#setup) and [record the host page](#existing-playwright-tests). For an independent browser session, use a [standalone recipe](#standalone-commands).

## Setup

Use Node 22.18+, Chromium matching the Playwright runner, FFmpeg and FFprobe. `FFMPEG_PATH` and `FFPROBE_PATH` override binary discovery. Follow the host's approval process for missing tools, dependencies and data access.

From the consuming project, check `node -p "require.resolve('@daxur-studios/stop-motion-ui')"`. If absent, use the host's package manager to add the approved version as a dev dependency. For an approved local build, run `npm pack` in the source checkout and `npm install --save-dev "/path/to/package.tgz"` in the consumer. Keep the archive accessible for reinstalls. A machine-local path in a shared lockfile will fail on another machine. Prefer the approved registry version for a shared project.

The resolved file ends in `lib/index.mjs`. Its parent package contains `bin/`, `skills/`, `docs/` and `examples/`. The commands below assume a direct local installation. If the package is hoisted, substitute its actual package directory and quote paths containing spaces. Keep the working directory at the host project. Direct Node commands avoid package lookups by `npx`. If resolution fails, report the missing package or use the host's approved setup. Never substitute the unscoped package.

## Guided steps

Start here for narrated interactive UIs with 0.5.0 or later. Check for `guidedSteps` in the `features` array from `doctor --host-page --json` or standalone doctor. On 0.4.0 use [manual segments](#focus-and-drag). Keep screenshots and GIFs on `defineDemo`.

For a host-owned Chromium page, pass existing locators and application checks directly. Here `flight`, `preview` and `sheet` are locators for the original flight, its held preview and the resulting review dialog. Use a configured speech provider, supplied audio, or rehearse with `narration: 'off'`.

```js
import { recordPage } from '@daxur-studios/stop-motion-ui';
const result = await recordPage(page, { audioProvider, steps: [
  { id: 'from', target: flight, point: true, label: '08:30', narration: 'This flight leaves at eight thirty.' },
  { id: 'move', target: flight, drag: { offset: { x: -72 } }, label: '07:50',
    narration: 'Drag it left to seven fifty.',
    beforeDrop: () => preview.filter({ hasText: '07:50' }).waitFor(),
    ready: () => sheet.waitFor() },
] }, { out: 'artifacts/videos/flight' });
console.log(result.video, result.continuity);
```

For a fresh page, copy [flight.video.mjs](../examples/flight.video.mjs) and [flight.html](../examples/flight.html) together. Run `node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs run demos/flight.video.mjs --out artifacts/videos/flight --json` after doctor. The example uses local Kokoro. In `defineVideo({ ready, steps })`, prepare the page in the top-level `ready(page)`. Use `target: page => page.getByRole('button', { name: 'Save' })`, `click: true` and a step-level `ready: page => page.getByText('Saved', { exact: true }).waitFor()` for a click. Use unique IDs and one thought per step. Do not combine steps with `segments` or `run`.

- An observation without a target leaves the cursor still. A target alone adds a neutral cue. This can highlight a row still visible beside an open modal without interacting with the background. Add `point: true` to glide to an interactive target. Use `side: 'left'` to avoid covering nearby text or `tone: 'neutral'` for a white action cue.
- Actions approach during speech. The green cue clears on press. A drag accepts a visible destination locator or a relative offset in CSS pixels. An offset also draws a dashed preview. Keep both centers on screen. Use `beforeDrop` for a transient check. Even a failed check releases the mouse and may commit the drop. Use safe data.
- Each click or drag requires a `ready` check that waits for the result or throws. A false result also fails. Avoid raw input and fixed readiness sleeps. The recorder holds after verification and waits for speech to finish. For deliberate adjustments, set per-step `pace` fields in milliseconds. Defaults are `leadMs: 200`, `hoverMs: 360` (670 for drag), `dropMs: 650`, `resultMs: 650` and `readMs: 850`. Use manual segments for typing, custom motion, fast-forward or dialogue.
- Guided capture and output default to 30 fps. Explicit rates still apply. Low rates can lose motion. Check `continuity.json` next to `result.json` for approach, hover, drag frames and verified result holds in seconds. The recorder rejects timing and source-frame gaps during capture. Inspect the final MP4 as well. Sampled input and paints cannot prove the app actually moved or that a viewer could read the result.

## Standalone commands

After copying the [recipe and fixture](#authoring), use `doctor` and then `run` for an MP4. The last two commands show the alternative two-stage workflow. Replace `run-ABC/scenario` with the scenario path returned by `capture`.

```sh
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor demos/continuous.demo.mjs --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs run demos/continuous.demo.mjs --out artifacts/videos/save-project --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs capture demos/continuous.demo.mjs --out artifacts/videos/save-project --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs render artifacts/videos/save-project/run-ABC/scenario --out artifacts/videos/save-project/revised.mp4 --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs check-flicker artifacts/videos/save-project/run-ABC/demo.mp4 --out artifacts/videos/save-project/run-ABC --json
```

### Verify an MP4 before sharing

When doctor advertises `flickerRegions`, add `--regions` to MP4 `run` or `render` for automatic offline verification. Read `result.json` → `flicker.verdict`. To review an existing file, use a fresh evidence directory and read the top-level verdict.

```sh
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs check-flicker demo.mp4 --regions --out artifacts/videos/check-01 --json
```

- Hold on `review` or `inconclusive`. Inspect the peak and open each `local.regions[].evidence` PNG. Rows show aligned before, middle and after crops. The box uses analysis pixels. Check the source at `timeSeconds` and compare with intended behavior. Correct and rerender, or explain a deliberate change. A successful CLI exit means the scan ran. Even `no-alerts` leaves visual and narration review to the author.
- The original `--check-flicker` and plain `check-flicker` measure global reversals. `flickerDetected`, `--min-jump` and `--fail-percent` refer only to that check. A small change can disappear below the default 1% threshold. A UI transition can exceed it.
- `--regions` includes that check and ranks up to eight local disappearances. Counts are overlapping candidate windows before suppression. Scores rank samples within a clip. They are not probabilities. The scan uses consecutive decoded frames at up to 640 px wide and estimates times from average fps. Expect misses at borders, during fast motion, on fine, low-contrast or multi-frame defects, or when a defect only appears for one frame. Intentional blinks can trigger review.

For a script that exits 1 on review or insufficient coverage, run the [review example](../examples/review-regions.mjs) instead of scanning twice. It writes a new report directory. Two arguments keep the check offline.

```sh
node examples/review-regions.mjs demo.mp4 artifacts/videos/check
node examples/review-regions.mjs demo.mp4 artifacts/videos/check /path/to/decision-cli.mjs game-3d estimate
```

The optional adapter expects a trusted Node CLI with Gemini Decisions' `decide <file> --json` interface and `game-3d` or `ui-demo` presets. Use `estimate` for dry runs. Only use `send` with upload and spending authorization. It sends the entire MP4 through the provider's normal media handling, then up to three PNGs (highest score, earliest and latest retained samples, deduplicated). The CLI owns proxying, credentials, budget and duplicate guards. Check `provider` for completion and `calls` for actual coverage. Any defect or incomplete call holds delivery. A favorable answer cannot clear a local alert.

`run` captures and renders; `capture` retains a scenario; `render` needs only that scenario. Put new outputs under gitignored `artifacts/videos/<topic>/` in the consuming repository; without `--out`, the CLI defaults to `artifacts/videos/stop-motion/`. Each invocation creates an isolated `run-*` folder beneath `--out`, preserving earlier evidence and authored inputs. These files do not automatically expire. For render only, `--out <new.mp4>` also copies the video to that exact path and refuses overwrite. JSON results identify artifacts and diagnostics. Failed jobs retain `result.json`, `run.log` and any captured `scenario/failure.png`.

The installed CLI defaults to compact HEVC/H.265 video (CRF 28, `hvc1`) with AAC narration. Use `--codec h264` for H.264 compatibility output (CRF 23). These settings are applied at the final encode; no separate Daxur compression command or extra lossy pass is needed. The owner confirmed HEVC playback in this Codex chat on their phone on 2026-11-06. `--fps` defaults to 30. Exports are limited to 120 seconds, 3600 frames and 512 MiB of temporary frame data. `--timeout-ms` bounds the job (default ten minutes). The final encode has no separate time limit, but stops if FFmpeg produces no new frame for two minutes. Cancellation closes owned browser/app processes; a deliberately reused app remains running. A successful continuous `run` removes its captured JPEG frames by default; use `--keep-source` to retain them for rerendering. `capture` retains its scenario, and failed jobs may retain diagnostic source frames. Temporary rendered frames are removed. Delete old run folders when no longer needed.

## Authoring

### Cursor continuity

**A visible jump or frozen arrow blocks delivery of an interactive walkthrough.** Plan the player’s route before recording. Start the real and drawn pointer together with `pointer` (default 80, 80). Let it travel from the last position across narration boundaries, navigation and embedded pages. Arrive before pressing. Keep the button held through a drag and release at the destination.

- Await `video.click(locator)` for controls or `video.clickAt(x, y)` for scene points. Use `video.moveTo(x, y)` for a hover. Travel automatically eases in and out. Longer trips take more time. Give the action room at 1× speed.
- Use [locator drags](#focus-and-drag) on the main page. For sliders or embedded scenes, use `await video.dragAt({ x, y }, { x: endX, y })`. Coordinates are CSS pixels in the main viewport. Playwright’s `boundingBox()` already includes the iframe offset.
- Check doctor for `iframeCursor` and `video.dragAt` when working with an installed version. Older builds can leave the overlay behind inside an iframe. Raw Playwright input bypasses recorder pacing. A step count, sleep or hidden cursor cannot fix that. Use readiness waits for app state.
- Watch the exported video at normal speed or inspect consecutive decoded frames. Follow the longest move, a segment boundary and any drag. The arrow must pass through intermediate positions, agree with hover feedback and reach the target before it reacts. Fix and re-record a failed transition even if the action and pointer log passed.

Static shots need no artificial movement. [Compact GIFs](#compact-gifs) use a separate renderer.

### Setting up a recording

Start with continuous recording. Copy [the working example](../examples/continuous.demo.mjs) and [fixture server](../examples/fixture-server.mjs) into `demos/` or point a recipe at your own app. Run commands from the host root. Only load trusted code. The optional doctor recipe argument imports the module to read browser settings. Doctor checks the selected video encoder and returns version, features and defaults. It does not start your app or test speech.

The CLI creates a fresh page. Existing Playwright Test projects, fixtures and authentication do not transfer automatically. Extract reusable functions that accept a page and a click callback. Let tests call the locator normally. Pass `target => video.click(target)` from a demo. Keep business assertions in both flows and confirm the changed state before the next segment. Use synthetic data, prepare logins before capture, and check output files and failure diagnostics for private information.

After continuous export, `result.json.reviewFrames` lists a decoded, full-resolution midpoint JPEG for each output segment with its ID, zero-based frame and output time in seconds. The contact sheet labels these frames. Check fast events separately. A midpoint alone cannot confirm an entire transition, audio or framing throughout a shot.

`webServer.command` is an argument array executed without a shell in the caller's working directory. On Windows use `process.execPath` plus a JS entrypoint rather than a `.cmd` file. `webServer.url` is the HTTP readiness check; `baseURL` controls relative page URLs. Explicitly set `reuseExistingServer: true` to use an already-running app. Step `ready` callbacks should assert the resulting app state before capture.

## Existing Playwright tests

Run the original test first in the host's Chromium project with safe, synthetic records. If Playwright already prepares the page, keep its login, mocks, assertions and teardown. The Playwright runner loads test files. CLI `doctor <file>` and `run <file>` load standalone recipes.

From the host project run

```sh
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor --host-page --json
```

Check `toolVersion`, `ok: true` and `recordPage` in `features`. This checks FFmpeg, FFprobe and the selected MP4 encoder. The host supplies Chromium, so `browser.checked` is false. If only HEVC is missing, try the same check with `--codec h264` and set `codec: 'h264'` in the recording options. Verify both the host test and the recording, particularly when the host and recorder resolve different Playwright versions.

If an older CLI rejects the flag, use `doctor --json` for feature discovery. It may exit with an error for a missing standalone Chromium. That browser is unnecessary for `recordPage` if the host Chromium test passes and the MP4 checks succeed. Report other failures or missing features. Older builds can share actions with a CLI recipe only when a new page is suitable.

### Rehearse in a host that has Playwright Test

Copy the installed [playwright folder](../examples/playwright/) into `demos/playwright/` and [fixture-server.mjs](../examples/fixture-server.mjs) into `demos/`. Use an empty destination. Leave `DEMO_SPEECH` unset for a silent rehearsal. From the host root use the host's Playwright Test runner. For a direct local installation run

```sh
node ./node_modules/@playwright/test/cli.js test --config demos/playwright/playwright.demo.config.ts --list
node ./node_modules/@playwright/test/cli.js test --config demos/playwright/playwright.demo.config.ts
```

The separate [config](../examples/playwright/playwright.demo.config.ts) starts a local fixture on port 4237. It runs the [ordinary check](../examples/playwright/save.check.ts) and the [demo test](../examples/playwright/save.demo.ts) in Chromium. Both use the [same save action and assertion](../examples/playwright/save.ts). The demo attaches the MP4 to the test and prints the path to `result.json` under `artifacts/videos/save/`. This rehearsal is silent by default. Set `DEMO_SPEECH=kokoro` to use the [configured speech command](#narration).

### Adapt a host workflow

Keep the real host config and fixture imports. Put the demo outside normal test discovery and select it with a separate Chromium config. Compare the normal runner's `--list` before and after and check the demo config selects only the intended tests. Reuse locators and result assertions in [guided steps](#guided-steps). If an existing imperative action needs a custom sequence, accept a click callback that defaults to `target => target.click()` and inject `target => video.click(target)` during a manual segment.

Use synthetic data and a local report for the first run. The rehearsal attaches the video automatically. If reports or traces are uploaded, check host policy before enabling attachments or running the demo in CI. Keep the MP4 local until reviewed. Hand off the working directory, exact tested command and required environment variable names without secrets. If a PowerShell script wrapper requires a literal separator, use `'--'` once before the child command. Direct Node commands above need no separator.

The example below assumes the host has already configured login, routes and a base URL.

```ts
import { test, expect } from '@playwright/test';
import { recordPage } from '@daxur-studios/stop-motion-ui';

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, video: 'off' });
test('save changes as a demo', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/project');
  const save = page.getByRole('button', { name: 'Save changes' });
  await expect(save).toBeEnabled();
  const result = await recordPage(page, {
    steps: [{
      id: 'save', target: save, label: 'Save the project', click: true,
      ready: () => expect(page.getByText('Changes saved', { exact: true })).toBeVisible(),
    }],
  }, { out: 'artifacts/videos/save', narration: 'off' });
  console.log(result.video);
});
```

Use a Chromium page with an even fixed viewport between 64 and 4096 pixels on each axis, device scale 1 and the pointer inside the viewport. The host owns its browser, context, timeouts, mocks, navigation and teardown. Browser launch and web server options are ignored. An optional `ready(page)` runs before capture. The page remains at the end of the flow. The recorder removes its overlay and listeners and detaches its CDP session. Navigation on a borrowed page uses removable listeners, so the first paint of a new document may precede the overlay.

One recording at a time per page. Separate invocations create isolated run directories. Options include `recipeDir` for local media references (defaults to the working directory), `keepSource`, `fps`, `codec`, `narration`, `log` and an abort `signal`. Cancellation is cooperative. Await all interactions, honor the supplied signal in callbacks and set host timeouts for slow waits. Check the host's separate trace and screenshot policy. No automatic redaction occurs.

## Continuous games and animation

Both `defineVideo` and `recordPage` default to `'stepped'`. Check `doctor --json` for `defaults.captureMode`. Older builds can support `steppedCapture` but still default to real time, so specify `captureMode: 'stepped'` on those builds. To preserve elapsed wall time, opt in with `captureMode: 'realtime'`.

Stepping controls the recording clock and pointer. It does not automatically step a simulation or JavaScript timers. Use `stepFrame` for a game with its own clock, or `stepPageFrames: true` for a recorder-owned page driven by animation frames. While recording, use `video.advanceUntil` to show progress during a wait. A plain Playwright wait advances no recorded frames and can stall a paused animation.

For web UIs and games, use `defineVideo` using the same `run`, `capture` and `render` commands. Copy [the continuous example](../examples/continuous.demo.mjs) alongside the fixture server, or use this shape against your app:

```js
import { defineVideo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';

export default defineVideo({
  baseURL: 'http://localhost:4200',
  stepPageFrames: true,
  audioProvider: kokoroSpeech(),
  segments: [
    { id: 'intro', caption: 'Starting a round', narration: 'Our collector is ready.' },
    { id: 'start', caption: 'Assigning the collector' },
    { id: 'travel', caption: 'Travelling to the garden', speed: 5 },
    { id: 'arrival', caption: 'Arrived', narration: 'The collector has reached the garden.' },
  ],
  async ready(page) {
    await page.goto('/game');
    await page.getByTestId('game-ready').waitFor();
    // Set up deterministic starting state here, before capture begins.
  },
  async run({ page, video }) {
    await video.segment('intro', async () => {});
    await video.segment('start', async () => {
      await video.click(page.getByRole('button', { name: 'Start collecting', exact: true }));
    });
    await video.segment('travel', async () => {
      await video.advanceUntil(() => page.getByTestId('collector-at-garden').isVisible());
    });
    await video.segment('arrival', async () => {});
  },
});
```

Declare every segment up front and await it once, in order. `ready(page)` navigates and prepares the application before recording. Speech is resolved and cached before launching the browser, so TTS latency never becomes footage. Each segment lasts for the recorded frames. Recording continues until speech plus a short tail fits. Speech segments must use 1x. `--narration off` skips all speech requests. The short/long switch selects speech or silence as in screenshot recipes; a continuous recipe contains one authored speech variant.

`video.click(locator)` scrolls a visible control into view, glides to its centre and checks the hit target before pressing. Covered, disabled, offscreen-centre or repeatedly moving targets fail. For iframe support and coordinate drags, see [cursor continuity](#cursor-continuity). Keep interactions at 1×. Accelerated segments reject pointer helpers. Reserve `video.hold(ms)` for presentation pauses.

`speed` ranges from 1 to 20 and changes **footage time**, never simulation speed. **Fit a part into X seconds:** give a segment `fitSeconds: 8` instead of `speed`. After capture the recorder sets that segment's speed to recorded duration ÷ 8, clamped to 1–20× (never slows real time; if more than 20× would be needed it stays at 20× and logs it, `recording.json` has `fitMet`). Use it for long, variable parts such as a 40 km descent so the video length is predictable; the badge reads `FAST FORWARD`. Same rules as `speed`: no narration, no pointer helpers. Captions and a visible `3× SPEED`/`5× SPEED` badge are baked into captured frames. The pointer stays where the last helper left it during accelerated waits. Prefer semantic app actions, stable DOM locators, and page-exposed scene bounds/readiness; the recorder does not inspect Three.js internals. When navigation occurs during capture, the overlay automatically re-attaches across page loads while preserving pointer position, stage presenters, captions, and speed state.

Optional settings: `viewport` (default 1280×800), `pointer: { x, y }` (default 80,80), `captureFps` (1–30, default 24), `captureMode` (`'stepped'` by default, or `'realtime'` for a live screencast), `stepFrame(page, dtMs)` (optional per-frame callback invoked in `'stepped'` mode with exact `1000 / captureFps` steps before each JPEG capture, e.g. to call `engine.stepFrame(dtMs)`), `stepPageFrames: true` (in `'stepped'` mode, advances the page's own `requestAnimationFrame` loop one frame per capture, so the app needs no stepping hook; CLI-owned pages only; inside `run`, wait for simulation state with `video.advanceUntil`, not `page.waitForFunction`, because the app only moves when frames are captured; JS timers still run in real time), `stepAnimations` (default `true` on CLI-owned pages, `false` on borrowed `recordPage` pages; restores owned animations on exit), `turnPauseMs` (default 350), `cursorDwellMs` (default 400), and `browser: { channel: 'chrome', args: [...] }` for an installed Chrome/game GPU setup. Browsers always run headless and ask for the discrete GPU by default (`--enable-gpu --force-high-performance-gpu`). To opt out, pass `--force-low-power-gpu`, `--disable-gpu` or a SwiftShader argument. In `'stepped'` mode, check `doctor --json` for `steppedCapture` and `video.advanceUntil`, and use `video.advanceUntil(predicate, { maxFrames, timeoutMs })` when waiting for engine-driven readiness.

**Pointer that pops in and out:** set `pointerPop: true` when the pointer guides attention rather than operating the app. It stays hidden until `moveTo`, `click`, `clickAt` or `drag`, pops in with a small overshoot (0.32 s), and pops out after resting 1.2 s of footage. Actions closer together keep it visible. Tune with `pointerPop: { idleMs: 1300, size: 1.7 }`; a larger arrow reads better on a phone. The pop scales around the tip, so the aim never shifts. Avoid it with `anchor: 'cursor'` presenters, which would hang below a hidden pointer. Check `doctor --json` for `pointerPop`; older installs ignore the setting.

### ASAP canvas recording

For one timed observation in the normal CLI, check for `canvasShot` in doctor features. Use
`defineVideo({ captureMode: 'stepped', stepPageFrames: true, canvasShot: { driver: 'game', durationMs: 5000 }, ready, segments: [{ id: 'flight', audio: 'voice.wav' }] })`
without a `run` callback. Set `window.game = { completeFrame: true, canvas, step }` during setup only when the driver can draw every desired layer at viewport resolution. Leave the normal page runnable until the first driver step so fallback works. The driver owns animation timing, simulation and UI, including any HUD. The recorder's pointer is absent. Await required assets and worker replies for the exact camera and simulation state before resolving each step. Throw if a frame cannot be completed.

Missing capability, a size mismatch, extra frames embedded in the page, presenter, caption, pointer options, speed edits or a custom frame hook use a stepped page hold. Driver failures stop the take. Shot duration includes at least the speech plus its normal tail. The CLI limit remains 120 seconds. Use `--codec h264 --fps 24` at the default 24 capture fps for stream copy. Other output rates or HEVC require conversion. Retained ASAP sources use recording schema 2 with a silent MP4 under `frames/` and separate speech. Use the updated renderer for these sources. Schema 1 JPEG recordings still render.

Check for `recordCanvas` in doctor features. Use this separate host API when the application can step its simulation and draw the complete frame to one canvas. A prepared Chromium page registers a driver. This example assumes the host supplies a game with a fixed-step clock and a render method.

```js
import { recordCanvas } from '@daxur-studios/stop-motion-ui';

await page.evaluate(() => {
  const game = window.game;
  window.movie = {
    canvas: game.canvas,
    async step({ index, fps, timeMs }) {
      await game.advanceToTick(Math.round((index + 1) * 60 / fps));
      game.renderWithHud(timeMs);
    },
  };
});
const result = await recordCanvas(page, {
  driver: 'movie', frames: 288, fps: 24, video: 'artifacts/videos/drop/take.mp4',
  // maxSpeed: 4, audio: 'narration.wav',
});
console.log(result.captureSpeed, result.speed);
```

Omit `maxSpeed` for ASAP. A positive cap paces average capture from the start and never changes playback. The first step advances one interval and gets index zero. Each frame gets a presentation timestamp of index / fps seconds. Keep the host's normal loop paused. Resolve each step after the worker and UI are ready, with the rendered pixels still available. The recorder waits for the encoder when needed. A slow host simply takes longer. The caller owns readiness, cancellation of stalled host steps, restoring the app and closing the browser. An optional AbortSignal is checked between batches and passed to media tools.

Only canvas pixels are recorded. Composite any Angular elements or other overlays into the canvas and seek animations using the supplied time. For arbitrary DOM, cursor actions or guided segments keep using stepped capture. The existing playback settings are unchanged.

**For WebGL with a changing HUD**, try drawing both layers onto a separate 2D output canvas. In the BSP drop test this reduced time waiting for the encoder. Cache the static UI until the displayed values change. Draw moving parts at each frame's simulation time. Compare with direct capture on the target machine.

```js
// In the page. Both source canvases have the same pixel dimensions.
const output = document.createElement('canvas');
output.width = game.canvas.width;
output.height = game.canvas.height;
const ctx = output.getContext('2d', { alpha: false });
window.movie = {
  canvas: output,
  async step({ index, fps, timeMs }) {
    await game.advanceToTick(Math.round((index + 1) * 60 / fps));
    await hud.drawAt(timeMs);
    game.render();
    ctx.drawImage(game.canvas, 0, 0);
    ctx.drawImage(hud.canvas, 0, 0);
  },
};
```

Use a secure context with WebCodecs H.264 and modern Chromium, an even-sized canvas, FFmpeg and FFprobe. The output must be a new local MP4 path on a filesystem supporting hard links. Defaults are 24 fps (integer 1–60) and 4,000,000 bits/s. Optional local audio starts at zero and is trimmed to the video. Run regional review separately. The result reports elapsed milliseconds for capture including transfer (`captureMs`), host steps within it (`stepMs`), pacing waits (`waitMs`) and through MP4 verification (`totalMs`). Speeds divide playback duration by capture and total times respectively. Page startup, preparing narration and offline review are separate.

### Focus and drag

Check `doctor --json` for `video.focus`, `video.drag` and `demo.focus`. Older installs may lack them. Try the [flight recipe](../examples/flight.video.mjs) with [flight.html](../examples/flight.html) beside it. Use the standalone commands above with the new recipe path and `--narration off` first. The narrated version uses local Kokoro.

For `defineVideo` or `recordPage`, declare each thought in order at default speed. Supply speech as usual. Inside `run`, use `video.focus` **in place of** `video.segment` for that ID. The cue leads speech, follows the original visible main-frame element and clears after the automatic hold or when the element disappears. It leaves the mouse parked unless you supply an action. Bring subjects into view first.

```js
// Given visible Playwright locators and segments from, to, move, result:
await video.focus('from', card, { label: 'Open ticket' });
await video.focus('to', lane, { label: 'In review' });
await video.segment('move', async () => {
  await video.drag(card, lane);
  await lane.getByRole('button', { name: 'Ticket 42' }).waitFor();
});
await video.focus('result', lane.getByRole('button', { name: 'Ticket 42' }), { label: 'Moved' });
```

For empty space, reuse one displacement in CSS pixels from the source center. The dashed preview moves no input. Keep the layout still between preview and drop.

```js
const earlier = { offset: { x: -40 * pixelsPerMinute } };
await video.focus('to', flight, { ...earlier, label: '07:50 ← 08:30' });
await video.segment('move', () => video.drag(flight, earlier));
```

The drag glides to the source, presses, moves with a visible ring, pauses and releases. Both centers must be in the viewport. Use mouse or pointer driven controls. Native file drops, touch and auto-scrolling are outside this helper. A transient warning may only exist while held. Check it with `video.drag(flight, earlier, { beforeDrop: () => warning.waitFor() })`. A failed check still releases the mouse and may commit a drop. Use a safe fixture. Do not nest segments or start another pointer action while held.

Use `tone: 'neutral'` for a white cue when green suggests success. To show a dialog action, use `await video.focus('fix', ben, { label: 'Choose Ben' }, () => video.click(ben))`. Assert the resulting state. Prefer scoped roles to broad text matches that can include captions. Review speech over five seconds without an obvious subject. Split it at a subject change, or use a small speaker pill for deliberate listening.

For `defineDemo`, use `await demo.focus(flight, { id: 'from', label: 'DX 105', narration: 'This is the original flight.' })`. The still uses the same focus options and reserves ID suffixes `--lead` and `--clear` for MP4 timing. GIF exports skip these transitions. Switch to continuous capture when viewers need to see how to drag.

In `'realtime'` mode, Chromium screencasting targets `captureFps` during motion. A busy renderer can deliver fewer frames. When the page goes still, the recorder keeps the last update even if it arrived between samples. If the stream stays quiet after a segment or dialogue cue changes, the recorder requests one fresh frame. You can leave the pointer parked during a result or caption hold. Output `--fps` controls the encoded cadence. Capture covers the browser viewport and excludes native dialogs, desktop UI and game/system audio. Only narration is mixed. Diagnostic capture is not performance evidence.

### Presenters and multi-speaker dialogue

`defineVideo` optionally supports a **presenter stage** and sequential multi-speaker `dialogue` turns for narrated walkthroughs, explanations, and Q&A exchanges. Short silent demos can omit `speakers` to stay uncluttered.

```js
import { defineVideo, daxurSpeech } from '@daxur-studios/stop-motion-ui';

export default defineVideo({
  baseURL: 'http://localhost:4200',
  audioProvider: daxurSpeech({ voice: 'Fola' }),
  speakers: {
    host: {
      name: 'Fola',
      role: 'Host',
      accent: '#38bdf8',
      defaultSize: 'pill',
      anchor: 'cursor', // 'corner' (default) or 'cursor' (dwell popup below pointer)
      visual: { visualizer: 'orb' },
      audioOptions: { voice: 'Fola' },
    },
    reviewer: {
      name: 'Alex',
      role: 'Reviewer',
      accent: '#fb923c',
      defaultSize: 'card',
      visual: { visualizer: 'wave' }, // or image / video / custom renderer
      audioOptions: { voice: 'Alex' },
    },
  },
  segments: [
    { id: 'click', speaker: 'host', caption: 'Opening settings', narration: 'Look at the new preset.' },
    {
      id: 'qa',
      clearStage: true,
      dialogue: [
        { speaker: 'reviewer', anchor: 'corner', size: 'card', text: 'Why switch to voice visualizers?' },
        { speaker: 'host', anchor: 'corner', size: 'card', text: 'They pulse with real speech cadence without needing portraits.' },
      ],
    },
    { id: 'outro', clearStage: true, caption: 'Presenters dismissed.' },
  ],
  async ready(page) { await page.goto('/settings'); },
  async run({ page, video }) {
    await video.segment('click', () => video.click(page.getByRole('button', { name: 'Open' })));
    await video.segment('qa', () => video.hold(250));
    await video.segment('outro', () => video.hold(900));
  },
});
```

- **Sizes:** `hidden`, `pill` (compact corner badge), `avatar` (medium square badge), or `card` (expanded explanation panel). Active speakers highlight in their `accent` color while prior corner speakers stack above in a dimmed listening state; omitting `speaker` or setting `clearStage: true` with no active speaker smoothly dismisses cards (`outro` above).
- **Visuals (`visual`):** leave unset for a gender-neutral initials monogram + accent ring; pass `{ visualizer: 'orb' | 'bars' | 'wave' }` for avatar-free visuals driven by pre-computed ~30 Hz speech loudness/band envelopes; pass `{ image }` (`.png`/`.jpg`/`.webp`/`.svg` URL or local file ≤ 5 MiB); pass `{ video }` (`.mp4`/`.webm` URL or local file ≤ 10 MiB synced to active turns); or pass `{ renderer(ctx) { ... return { update(next), unmount() }; } }` for custom DOM/SVG/Canvas/Three.js graphics.
- **Anchors (`anchor` / `presenterAnchor`):** `'corner'` (default stacked stage) or `'cursor'` (viewport-clamped popup below the pointer that waits `cursorDwellMs` after movement stops and vanishes as soon as the next pointer action begins).
- **Examples & editor handoff:** see [the portrait Q&A example](../examples/multi-speaker-qa.video.mjs) and [the voice-visualizer + cursor example](../examples/voice-visualizer-qa.video.mjs). Rendered runs export `speakers` and exact per-turn `outputStart` / `outputDuration` timestamps in `timeline.json` for downstream editors.

Continuous page capture records timestamped JPEGs, recording time, segment timing, narration refs and the pointer track. Artifacts stage outside the watched app until its browser closes. Source JPEGs are encoded directly into the final HEVC/H.264 MP4, avoiding an intermediate lossy video. For later rerendering without the app or TTS, use `capture` or `run --keep-source`; `result.json` reports `sourceRetained`. Otherwise successful continuous runs remove the JPEGs, and the remaining `recording.json` is metadata, not a rerenderable recording. Final `timeline.json` maps source segments and pointer samples onto output time, including frame-rate rounding; `result.json` reports `captureMode: "continuous-browser-page"`. Check `scenario/recording.json` for the actual mode (`stepped`, `realtime` or `asap`). Contact sheets show decoded output samples; review the edited video for transition timing and speech. Source capture is capped at 18,000 frames / 512 MiB, edited output at 120 seconds / 3600 frames. These are per-run limits; retained runs and failed captures can still accumulate.

This generic package has no dependency on Triangular or its testing entry point. A game recipe may use its existing page helpers alongside the recorder; attaching videos to shared testing result artifacts remains separate integration work.

For a game with several actors, expose the projected targets and camera state from the game. Read the target in viewport pixels while the subject is still, then use `video.clickAt(x, y)`. After a camera switch, wait for the destination view **and** the end of the move. Assert framing for every subject and start the next narration segment when the game reports the event. For example, the rover playground uses this host-specific condition inside the preceding segment.

```js
await page.waitForFunction(() => {
  const shot = window.roverDemo.read();
  return shot.camera === 'free' && !shot.transitioning && shot.event === 'relay-online';
});
```

When scenery can hide a subject, wait for visibility separately from framing. In the rover example, enable Rock pass, choose Auto and wait for `shot.camera === 'auto' && !shot.transitioning && shot.clear`. Check `actor.clickable` immediately before aiming. A zero visibility score can hide a label while the subject is still inside the frame. Games using Triangular can implement these signals with `DemoSightLines` and `chooseDemoAngle` from the updated local `triangular-engine/demo-kit` build. Supply opaque blockers, world-space landmarks and suitable poses in the game. Always check the rendered view during a move. If no angle clears, report the obstruction and stop the take.

The following camera examples live in the source checkout only. For predictable traffic the rover recipe in `demos/traffic.video.mjs` starts with Auto and Traffic enabled. The game uses `chooseDemoShot` to tolerate crossings under one second, then `DemoFollowCamera` to return to its preferred side view after two clear seconds with a safe forecast. The director can hold a detour across several trucks. During a brief obstruction, verify that the angle holds and wait for visibility before clicking. For the slower crossing, check `shot.camera === 'auto' && shot.angle !== 'side' && !shot.transitioning && shot.clear`. The fallback angle depends on the viewport. Wait for a settled `side` shot at the relay in this recipe. The director in `playground/shots.mjs` uses known trajectories. For unpredictable movement, pass live visibility scores directly to the follow camera with its default one-second tolerance.

For a side-by-side example run `npm run demo:compare` in this checkout after building the package and playground. The comparison recipe in `demos/compare.video.mjs` checks both camera paths and the peak elevation. The page collects visibility changes on each render so a brief obstruction between Playwright reads still counts.

When a game cannot predict a driver's next action, use the live camera recipe in `demos/live.video.mjs` as a reference. Run `npm run demo:live` in this checkout. The scene controls braking and sends current visibility to DemoKit. Allow time for the one-second tolerance and the glide. A change of angle marks the start of a move. Wait for a clear, settled frame before aiming. A second truck may interrupt the preferred view's return timer while the displayed view stays clear.

When a game supplies **canvas percentages**, convert them to viewport CSS pixels before clicking. Read both values together after the camera settles and verify the selected ID afterwards. A projected rectangle can include empty space or an occluder.

```js
const { x, y } = await page.evaluate(() => {
  const canvas = document.querySelector('scene canvas').getBoundingClientRect();
  const box = window.moonBoopDemo.targets().find(t => t.id === 'collector');
  if (!box) throw new Error('Collector outside the shot');
  return {
    x: canvas.left + canvas.width * (box.x + box.width / 2) / 100,
    y: canvas.top + canvas.height * (box.y + box.height / 2) / 100,
  };
});
await video.clickAt(x, y);
await page.waitForFunction(() => window.moonBoopDemo.selection() === 'collector');
```

## Reconstructed screenshots

Use [the screenshot recipe](../examples/save-project.demo.mjs) for editable stills or GIF output.

Each `demo.capture`, `click`, `circle`, `scrollTo` or `waitFor` step needs a unique `id` containing letters, digits, `_` or `-`. Start with a `capture` to establish the initial frame. `click` captures after its optional `ready` callback and records scrolling if it must bring the target into view. `scrollTo` samples six controlled positions. `waitFor(callback, options)` captures endpoints around a real readiness condition; it does not continuously record the wait. Screenshots settle finite CSS animations and disable infinite ones. Use direct recording to assess continuous gameplay/animation; these reconstructed demos do not establish performance or motion fidelity.

The MP4 renderer connects cursor moves and circles at their displayed endpoints. Waits and animated scrolls add a visible approach if their requested pointer position differs. Await the `demo` helper and use `ready` for application state. Use `defineVideo` for continuous motion and paced input.

## Background Windows demos

Use `defineWindowsDemo` for classic Windows programs with a stable, printable client area. This produces a **reconstructed** walkthrough. Each click changes the actual application, then the renderer animates a simulated cursor between screenshots. Only the narration goes into the soundtrack. No model, VM or Playwright browser is needed to drive the app. MP4 rendering still uses the usual headless browser and media tools.

Run only a trusted, disposable test instance with synthetic data. A private desktop isolates window input, **not** files, network, user profile, audio or application side effects. Avoid single-instance programs that forward launches to another process. The worker ends the launched process tree even on failure. Never point it at unsaved work, production accounts, administrator prompts or programs that redirect to an existing session.

### Try the synthetic example

On 64-bit Windows, use the installed .NET Framework 4.x C# compiler. The adapter builds its own temporary worker on each capture. If local policy prevents compiling or running it, stop. The adapter has no foreground fallback.

From a host with the package installed, copy [the recipe](../examples/windows.demo.mjs) and compile [the sample form](../examples/Parcel.cs) into a new, ignored directory. In PowerShell run

```powershell
$pkg = Resolve-Path ./node_modules/@daxur-studios/stop-motion-ui
$cli = "$pkg\bin\stop-motion-ui.mjs"
$dir = New-Item -ItemType Directory -Path artifacts/videos/parcel
Copy-Item "$pkg\examples\windows.demo.mjs" $dir
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe "/out:$dir\Parcel.exe" "$pkg\examples\Parcel.cs"
if ($LASTEXITCODE) { throw 'Example compilation failed' }
$recipe = "$dir\windows.demo.mjs"
node $cli doctor $recipe --json
node $cli capture $recipe --narration off --out $dir --json
node $cli run $recipe --out $dir --codec h264 --json
```

Check for `defineWindowsDemo` and `windowsOcr` in features and `checks.windows.ok`. Doctor checks paths without starting the target. The example needs English OCR, which is exercised by capture. Only the last command needs the configured [speech provider](#narration). Use `--narration off` for a silent MP4. Inspect the returned scenario and MP4. The sample refuses to show a form on the input desktop.

### Launch an app through a batch file

Use [the batch recipe](../examples/windows-batch.demo.mjs) for a walkthrough from a folder to a startup script to one new application. A private Windows file view displays real folder entries, including nearby directories, batch filenames and modification dates. Check the directory for sensitive names before recording. It never opens Windows Explorer or takes over a running window. The movie shows the folder navigation and the resulting app. It omits the command prompt and intermediate splash screens.

After compiling the parcel example above, rehearse in a fresh directory from the same PowerShell session.

```powershell
$trial = New-Item -ItemType Directory -Path artifacts/videos/batch
$folder = New-Item -ItemType Directory -Path "$trial/Demo files/Dispatch"
Copy-Item "$dir/Parcel.exe" $folder
Set-Content -LiteralPath "$folder/Start parcel.bat" -Encoding ascii -Value '@start "" ".\Parcel.exe"'
Copy-Item "$pkg/examples/windows-batch.demo.mjs" $trial
$recipe = "$trial/windows-batch.demo.mjs"
node $cli doctor $recipe --json
node $cli capture $recipe --narration off --out $trial --json
```

Check for `windowsBatch` and `checks.windows.ok` in doctor. Doctor checks paths without running the script. **Capture and run execute the real batch file** when the recipe clicks it. Review the script and its dependencies first. Use only trusted local files, disposable test data and a noninteractive startup route. File writes, network calls and launches through a broker can affect your normal session. Never use an installer, elevation prompt, Explorer or a launcher that reuses an existing instance.

- Set `batch.root` to the starting directory and `executable` to the expected application's full path. Both resolve relative to the recipe. Set `batch.file` to the path from that root, such as `Dispatch/Start parcel.bat`. Use exact on-disk names, no redirects or traversal. Use letters, digits, spaces, dots, underscores, hyphens or parentheses in the script basename. Both `.bat` and `.cmd` work.
- Omit `args` and `cwd`. The script runs once in its own directory. Put application arguments in the script. A definition-level `ready` checks the initial folder. Start with `demo.capture`, then click each successive path component by exact caption. The private view shows up to seven adjacent folders or scripts and enables only the next entry. Coordinates and OCR targets are unavailable until the app opens.
- The file click requires a synchronous `ready` predicate verifying the resulting application. The worker looks inside its private process tree for one live instance with the configured executable path, even if the script exits first. It checks the private desktop and process again before input. A failed command, competing matches, an exited target or a readiness timeout stops capture. No foreground fallback. Increase `actionTimeoutMs` for slow startup.
- Use `batch.viewport` for an even-sized replay canvas (default 1280×720). Each client is fitted and centered. Frames, controls and OCR keep original client coordinates. Use the ordinary Windows steps after launch. For an observation-only app check, end the recipe after the file click and inspect the returned frame locally.

### Diagnose a Windows launch failure

For a native launch or process check failure, keep the role, Windows API and `Win32` number. For example, `Windows batch interpreter / CreateProcess failed (Win32 5)` means the worker could not start the interpreter. `Windows batch child PID 1234 / OpenProcess failed (Win32 5)` means the interpreter started and Windows denied inspection of a child. That child could be a helper. The number alone does not establish why access was denied. Keep process IDs and capture files local.

`Batch failed with exit code 5` is a script result. The worker cannot infer which command failed inside the script. Check the script locally. Keep the same user privileges and private desktop during diagnosis.

### Adapt a desktop workflow

Give the agent the executable, arguments, a safe starting state and the expected result. Start with a recipe containing just `await demo.capture({ id: 'start' })`. Run `capture --narration off`, read the returned `scenarioDir/screenshots/0001.jpg`, and add one verified action at a time. Each run starts a fresh process. Keep the final recipe for repeat runs. Verify the selected record before narrating its value, especially when rows can move.

- Set `executable`, optional string array `args` and optional `cwd`. Both paths resolve relative to the recipe. The default working directory is the recipe directory. Pass a direct executable path without shell quoting.
- In `async run({ demo, signal })`, await every step. `demo.inspect()` returns a PNG buffer in `png`, client `width` and `height`, `title`, `dialog`, process ID `pid` and visible controls with nonempty text. It adds no replay event. Use this for in-process visual decisions. Treat all returned data as private.
- `demo.capture({ id, narration })` adds a still. `demo.click('Confirm', { id, narration })` targets one enabled button by exact caption. For painted text, prefer [OCR targeting](#target-painted-words). As a last resort use `demo.click({ x, y }, options)` with integer pixels from the top-left of the main client, including while a dialog is open. Both return the resulting frame. No global keyboard or mouse input is sent.
- Supply a synchronous `ready: frame => boolean` on the definition for launch or on each step for its result. Use `frame.controls.some(c => c.text === 'Booked')`, for example. A click also requires changed pixels, then two matching observations. A stable picture alone cannot prove the right record was selected. The default per-action timeout is 15 seconds, configurable via `actionTimeoutMs`.
- Supported scope is one fixed-size main window (64–4096 pixels per axis) and one owned dialog contained inside it. Odd sizes get one pixel of padding. Hardware surfaces, animations, system menus, non-client areas and controls requiring real focus or physical input may fail or paint incompletely. Inspect screenshots before relying on a new application. Text entry, drags, scrolling and attaching to an existing session are outside this adapter.

Some Windows frameworks give the main form a zero-sized owner. A visible, captioned form can qualify as the main window when its owner's outer rectangle is exactly 0×0, the owner has no owner of its own and both belong to the same process on the private desktop. The zero-sized owner's visibility flag can be on or off. Standard dialog windows (class `#32770`) cannot qualify this way. This works for direct and batch launches without changing the recipe.

If capture reports `Expected a single stable main window`, check the candidate classes, client sizes and style flags in the error locally. The worker ignores unowned, borderless windows without child controls if either client dimension is below 64 pixels or the window is a non-activating tool without the app-window flag. It also recognizes the unowned `UAC Input Indicator` popup by its exact class and overlay flags even when it has a child. It still stops on competing main windows or a change of main window. Reproduce with the parcel example first. Keep application diagnostics private and keep the desktop inactive.

### Native context menus

Check for `windowsContextMenu` in doctor. After the initial capture, open one standard Windows popup by right-clicking an exact button, OCR word or client point. Check the intended record before choosing a command. For example, on the [parcel form](../examples/Parcel.cs) with OCR enabled, use

```js
await demo.rightClick({ ocr: 'Morning' }, {
  id: 'options', ready: f => f.menu?.items.some(i => i.enabled && i.text === 'Slot details') === true,
});
await demo.chooseMenu('Slot details', {
  id: 'details', ready: f => f.controls.some(c => c.text === 'Morning details'),
});
```

Both actions require synchronous readiness checks. The worker composites the real popup at its measured position. While open, `frame.menu` contains its main-client rectangle and items with exact `text`, `enabled` and center `x` and `y`. OCR covers only the menu. The simulated arrow points to the command. The worker sends Down directly to the menu and verifies the highlighted item before sending Enter. A command can change real data.

The popup can extend past any edge of the main client. The recorder captures only the app and its own popup, filling the space around them with a solid background. The replay reserves space for the largest overhang on each side throughout the app sequence. Direct recordings grow to fit. A batch walkthrough fits that complete view into its configured viewport. The folder view keeps its original framing.

`frame.width` and `frame.height` still describe the main client. Menu and OCR coordinates are relative to its top left and can be negative. Add `frame.capture.left` and `frame.capture.top` to locate a point in the raw PNG. The unpadded PNG size is `frame.capture.width` by `frame.capture.height`. Continue using `chooseMenu` for menu items, even outside the client.

For nested menus, check for `windowsSubmenus` in doctor. Use `openSubmenu` once per branch and `chooseMenu` only for the final command. Each frame shows the open menus at their Windows positions. `frame.menus` runs from the root to the deepest level. `frame.menu` and OCR describe the active level. Each menu exposes its parent caption, or null at the root. Check `item.submenu` to distinguish branches from commands. Inspect the intended record before choosing a command.

For example, after the initial capture with the parcel app launched with `args: ['Dispatch', '--nested-menu']` and OCR enabled, use

```js
const has = (text, submenu) => f =>
  f.menu?.items.some(i => i.text === text && i.enabled && i.submenu === submenu) === true;
await demo.rightClick({ ocr: 'Morning' }, { id: 'options', ready: has('Service', true) });
await demo.openSubmenu('Service', { id: 'service', ready: has('Delivery', true) });
await demo.openSubmenu('Delivery', { id: 'delivery', ready: has('Overview', false) });
await demo.chooseMenu('Overview', {
  id: 'overview', ready: f => f.controls.some(c => c.text === 'Delivery overview'),
});
```

The recorder follows one connected chain of standard native popups (class `#32768`) on the active form's thread. It opens branches with Right after verifying the highlight. Captions must be unique within the active level. The app can open a menu away from the pointer or on either side of its parent. Stop for custom, clipped or unrelated menus, or a combined capture over 4096 pixels on either axis. Use exact captions including any accelerator markers. Do not reposition a screenshot or send physical input to compensate.

### Target painted words

Prefer exact native captions on standard buttons. For grids that only paint text, set `ocr: true` in `defineWindowsDemo`. The worker uses local Windows OCR with the current profile's supported languages. It requires the Windows metadata files and a matching recognition language. It uses neither a separate SDK nor an online service. Ordinary recipes leave OCR off. No model runs during playback.

Start with a capture-only recipe on disposable QA data. Confirm a fresh instance paints a meaningful image on the inactive desktop. Compare the screenshot to `frame.words` locally. Stop on missing labels or inaccurate recognition. Keep the screenshots, recognized text and logs private. Each word has `text` and a rectangle (`x, y, width, height`) in main-client pixels. A modal restricts recognition to its own client. The adapter keeps word arrays out of the scenario manifest.

For a unique painted word use `demo.click({ ocr: 'Morning' }, { id: 'pick', ready: selected })` as in the [parcel recipe](../examples/windows.demo.mjs). Matching is case-sensitive and exact, one word at a time. A synchronous `where` filter can narrow repeated matches. Only literal true passes. A missing or repeated match, changed window or changed pixels since the latest observation stops the click. A click still changes the real app. Supply a synchronous `ready` check for the expected result. Failure after input cannot undo it. OCR runs on stable frames before readiness checks.

For a repeating grid, copy [windows-grid.mjs](../examples/windows-grid.mjs) beside the recipe. This example assumes equal-width columns with centered headers and equally spaced blocks with top-aligned row labels. Validate the full set of headings, current page and date context first. Recompute from the latest returned frame after every navigation. Adapt these assumptions and the resulting status check to the app.

```js
import { gridBlock } from './windows-grid.mjs';

// Inside the recipe, after navigating to a known test page
const frame = await demo.capture({ id: 'grid' });
const columns = frame.words.filter(w => /^BAY[1-3]$/.test(w.text));
const rows = frame.words.filter(w => /^(MON|TUE|WED)$/.test(w.text));
if (frame.dialog || columns.length !== 3 || rows.length !== 3) throw Error('Unexpected grid');
const where = gridBlock({ columns, rows, column: 'BAY2', row: 'TUE' });
await demo.click({ ocr: 'LEE', where }, {
  id: 'select',
  ready: f => !f.dialog && f.controls.some(c => c.text === 'Selected TUE / BAY2 / LEE'),
});
```

OCR may miss one of two duplicates. Validate the expected contents of the block too. If identity remains uncertain, stop and use a read-only app integration. Avoid guessing, double-clicks and automatic retries.

## Compact GIFs

Use `defineDemo` for a silent, looping GIF. Mark the screenshots you want with `gif: { caption, holdMs }` on their steps. For a deployment, capture the live version, the deploying state and the final version. Wait for those states through the app's readiness signals. Each `holdMs` controls how long readers see that step, independent of the real deployment time.

```sh
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs doctor --format gif --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs run demos/deployment.demo.mjs --format gif --out artifacts/gifs/deployment --json
node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs render <scenario-dir> --format gif --gif-cursor-frames 3 --json
```

When any step has a `gif` setting, only those marked steps appear. Use `gif: {}` to include a step with defaults. A retained scenario without GIF settings uses all events with screenshots. Captions appear below the screenshot and default to the step's narration text when available. Set `caption: ''` for a blank caption. Holds default to 1500 ms and accept multiples of 10 from 20 to 60000 ms.

The cursor jumps by default. `--gif-cursor-frames 3` adds three intermediate frames within each outgoing hold that has time for them. The loop duration stays fixed. Scrolls, waits and circles contribute their final screenshots. GIF runs use Sharp, the package's existing image dependency, and skip speech generation. Rendering a retained GIF scenario needs neither Chromium nor ffmpeg. `result.json` includes the GIF path, dimensions, frame count, duration and byte size.

## Narration

Default mode is `short`. A step can provide `narration` text and `audio: './audio/save.wav'`, relative to its recipe. Audio is inspected and copied into the isolated scenario. `--narration off` explicitly generates silent video while retaining text. Missing requested audio fails instead of silently dropping speech.

For hosted [ElevenLabs narration](../skills/adopt-stop-motion-capture/references/elevenlabs.md), use `elevenLabsSpeech()`. Continuous recipes check declared speech settings locally during doctor and before recording.

### One Kokoro recipe on different machines

Import `kokoroSpeech` and set `audioProvider: kokoroSpeech()`. With no settings, a recording made by a Claude, Codex, Antigravity or OpenCode session uses that agent's voice from Æ Settings, without the effect added to spoken updates. To choose another agent's voice, or when one agent started another, pass `--speech-provider claude|codex|agy|opencode`. For `recordPage`, set `STOP_MOTION_SPEECH_PROVIDER` instead. An explicit `voice` or `command`, or a speaker's `audioOptions.voice`, always wins. Check for `sessionVoice` in doctor features first.

Without Æ or a recognised session, the recorder runs `daxur tts --engine kokoro --voice af_heart --out <file.wav> -- <text>`. To use a different CLI with those flags, set its name or executable path in the process running the test. Check for `cliSpeech` in doctor features before using this setting. Doctor does not synthesize audio.

```powershell
$env:STOP_MOTION_TTS_COMMAND = 'work-cli'
```

If the flags differ, use a JSON array matching that CLI's help. For example, a CLI that accepts a positional line and a file argument could use

```powershell
$env:STOP_MOTION_TTS_COMMAND = '["work-cli","tts","{text}","--file","{output}"]'
```

Use separate arguments for `{text}`, `{output}` (absolute WAV path) and optionally `{voice}` (speaker override or recipe voice). Leave out the voice flag to use the tool's own default. The CLI must exit successfully after writing the file. No JSON response is required. Use trusted tools only, keep credentials outside arguments and send text to hosted services only with permission. A failed command stops narration without trying another provider.

For an explicit recipe setting, `cliSpeech({ command: ['my-tool', 'say', '{text}', '-o', '{output}'] })` supplies the whole command. The older `kokoroSpeech({ command: ['my-tool'] })` supplies the prefix before `tts`. Both override the environment. Arguments pass without a shell. Windows supports executables and standard npm Node shims. For other Node installations use separate arguments for Node and the script. Changing the command or voice creates a separate cache entry.

### API providers and results

Any provider can implement `AudioProvider`. Its `synthesize` method receives a `SpeechRequest` and returns the local audio path. For an existing API client that returns WAV bytes, the recipe can use

```js
import { writeFile } from 'node:fs/promises';
const audioProvider = {
  id: 'my-speech-api', version: '1', options: { voice: 'example' },
  async synthesize({ text, options, outputPath, signal }) {
    const wav = await client.speak({ text, voice: options.voice, signal });
    await writeFile(outputPath, wav, { signal });
    return outputPath;
  },
};
```

Stop Motion UI measures the audio. After a continuous render, `result.durationSeconds` gives movie length and `result.audioClips` counts clips mixed into it. Read `result.mapping` (`timeline.json`) for each segment's `outputStart`, `outputDuration` and captured `audioDuration` in seconds. A segment can outlast its speech. Dialogue turns have their own timings. A silent rerender can retain the original timing metadata.

Audio is normalized and cached beneath the output root by text, provider ID/version and options. Change the version when changing the adapter or model. Providers receive a capture-owned absolute `outputPath` for generated audio (removed after normalization); returning another supplied file still works. Providers must honor the signal for their owned requests/subprocesses.

### Daxur Gemini speech

With the configured `daxur` CLI installed on PATH, recipes can generate speech directly from step narration:

```js
import { defineDemo, daxurSpeech } from '@daxur-studios/stop-motion-ui';

export default defineDemo({
  audioProvider: daxurSpeech({ voice: 'Fola' }),
  async run({ page, demo }) {
    await page.goto('http://localhost:4200');
    await demo.capture({ id: 'intro', narration: 'Here is the application.' });
  },
});
```

The helper invokes `daxur generate gemini-speech <text> --out <absolute.wav> --voice Fola --model gemini-3.8-flash-tts --agent` using argument arrays without a shell. Daxur owns the encrypted API key and its automatic content cache; no key is read or stored by this package. Stop Motion UI additionally caches normalized WAVs by text, voice, model and adapter version. Repeating unchanged steps against the same output root avoids invoking Daxur at all. Changing text, voice or model requests new audio; Daxur may then serve its own cache. The adapter never requests `--force`.

Keep each step's narration within 2000 characters; longer text fails before calling Daxur and should be split into steps. `model` and `timeoutMs` are configurable (default 120000 ms per call, also bounded by the job timeout). `command: [executable, ...prefixArgs]` supports custom installations; on Windows use Node plus the CLI JS entrypoint for a custom command. Standard Windows npm shims are resolved automatically. Invalid JSON, non-success status, missing/empty or unexpected output paths and provider errors fail the capture with diagnostics. Audio stream/duration checks still run after generation. Supplied step `audio` takes priority; `--narration off` skips synthesis entirely. The replay settings and local narration server have retired.

## Discovery and delivery

For one recording, point the agent directly to the installed skill. For repeat use, the host can add this pointer to its agent instructions after adjusting for any workspace hoisting.

> For UI demo videos, read `node_modules/@daxur-studios/stop-motion-ui/skills/adopt-stop-motion-capture/SKILL.md`.

In **Codex desktop app / remote chat**, include the returned video's absolute filesystem path in a Markdown image/media embed in the assistant response:

```markdown
![Button demo](D:/code/app/artifacts/videos/save/run-123/demo.mp4)
```

Replace the example with the actual result path. Use forward slashes on Windows. For spaces use `![Demo](<D:/code/My App/artifacts/demo.mp4>)`. Keep the leading `!`: a plain file link or printed path is only a fallback; relative paths are insufficient. The app presents the local media through the chat. No separate upload tool, hosted URL, local HTTP server or replay app was used for this handoff.

On 2026-11-05 the user confirmed that the pilot video embedded in this Codex chat plays on their phone. The actual embed targets an absolute `demo.mp4` path (12.467 s, 1280x800, H.264/AAC, about 199 kB). On 2026-11-06 they also confirmed playback of the 34.73-second HEVC/AAC Moon Boop derivative (1,193,824 bytes) and requested compact output by default. These confirmations supersede the earlier report that Codex phone video did not work; they do not establish every client/version or human listening acceptance. Both supported export codecs use `yuv420p` and `+faststart`.

In **Claude Code in the Claude app**, use its available `SendUserFile` tool with absolute `files`, `display: "render"`, `status: "normal"` and a descriptive `caption`. Do not invent that tool in Codex. Verify other clients individually.

Confirm the file exists and retain the run folder during review. Sharing for user playback does not require opening the video in agent vision/audio context. Contact sheets and transcripts support inspection; actual listening is needed to verify speech quality. If inline playback fails, give the absolute artifact link and useful previews, and state the limitation; a printed laptop path or localhost URL alone is not confirmed remote delivery. No external hosting is configured by this CLI.

Already installed immutable tarballs retain their earlier skill text until replaced; do not edit node_modules to update them.
