---
type: EngineeringRecord
title: "Video-first demo playground and agent workflow"
description: "Dated decisions, findings and evidence for Video-first demo playground and agent workflow."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record_id: er-009
scope_history_schema: 1
plans:
  - /docs/plans/009_video-first-playground.md
performance: []
---

# Engineering Record 009: Video-first demo playground and agent workflow

Plan: [PLAN-009](/docs/plans/009_video-first-playground.md).

## 2026-12-12 — Starting

**Goal.** Start the approved playground revamp, preserving existing capture formats while retiring the interactive replay and legacy narration stack.

**Finding.** The screenshot exporter depends on a privately served Angular canvas. Continuous footage and GIF encoding do not. Preserve the canvas drawing and timed samples as a small standalone browser entry.

**Decision.** Separate clean capture routes from the example shell. Keep game dependencies in demo builds only and use external narration providers.

## History

### 2026-12-12 — Recorder and examples

- **[verification]** Before retiring the player code, six queued tests passed across cursor continuity, GIF, continuous footage and screenshot export. The extracted TypeScript canvas also passed strict checking. The package build now uses esbuild with an explicit distribution allowlist. Old replay code, Angular TTS settings, server and obsolete source pipelines were removed. Saved scenario data was left in place.
- **[decision]** Bruno approved local Triangular and Three.js packages. The example build uses the existing Triangular 0.2.0 distribution's public demo-kit export and the local Three.js 0.187.0 package. No registry release, engine repo change or runtime dependency is needed. Version the local recorder 0.4.0-dev.0 to distinguish it from differing 0.3.0 copies.
- **[action]** The Angular playground has two interactive examples and two clean routes. Scripts live under demos/ at the root so package self-resolution also works inside this checkout. Shared ticket actions accept native or paced clicks. The rover uses a Three.js raycast, rendered bounds checks, a locked wide shot and two DemoKit follow views.
- **[verification]** The first browser pass verified both widths (1152 and 360), the exact displayed recipes, state changes, direct clean URLs and native scene picking. Manual review of the narrow screenshot found overlapping labels. Move the camera status to the bottom at that width and check their rectangles. Rerun with npm run check:playground after building. Evidence is local under artifacts/playground-check.
- **[action]** The CLI now reports capabilities and checks the requested encoder and recipe browser. Continuous review samples are decoded by frame index from the final MP4, one midpoint per segment. External local Kokoro prepared seven clips. A first full ae verify --parallel pass reported 15/15 before adding the caller-owned page test.
- **[decision]** Two four-model instruction checks used the requested aliases. Kept local setup separate from adopter guidance, explicitly documented session ownership, secret handling, external providers, opt-in testing, host timeouts, retention, and human review. No application speech settings are needed for external narration or agent debriefs.
- **[action]** Add recordPage for a prepared Chromium fixture. Keep page setup and teardown with the host. Remove injected listeners, CDP session and overlay on exit, and avoid persistent init scripts. Use a cookie-authenticated route fixture for success, error, cooperative cancellation, retry and same-page concurrency checks.

### 2026-12-12 — Rehearsal

- **[verification]** Built with `npm run build:package` and `npm run build:playground`. The queued `node playground/check.mjs` rerun passed the inbox and rover checks at both 1152 and 360 pixels. It covers reset state, ticket assignment and resolution, the scene click, pause and chase controls, framing and label separation. After a further rover recipe change, both production and dev-server recipe files matched their sources byte for byte. Added a pretest step to create the ignored test directory and build the renderer on fresh checkouts.
- **[verification]** Packed the library with `npm pack` and unpacked the tarball in a separate consumer under `artifacts/revamp/consumer`. The queued consumer check resolved the public entry point from the tarball, passed doctor, produced a four-segment MP4 (run-WGjEQY) and passed the cookie fixture test against the packed library. The consumer reused available runtime dependencies. This does not establish clean-install compatibility or verify a real workplace site.
- **[evidence]** The inbox recording at `artifacts/videos/inbox/run-139iCl/demo.mp4` runs for 13.33 seconds and contains three narration clips. Inspected the decoded samples, including the resolved ticket and two remaining open tickets. The first rover recording (run-ch8xpH) completed, but source timestamps showed a two-second gap during movement. Requested another run on the exclusive GPU queue with the installed Chrome option and a longer chase view.
- **[reproduction]** After the builds, run `npm run demo:inbox` and `npm run demo:rover` through the machine queue. Set `ROVER_CHROME=1` for the Windows Chrome path. Both recipes use the local Daxur CLI and a built loopback app unless `PLAYGROUND_URL` selects the dev server. Inspect the MP4, timeline and decoded frames in each new run folder. Review of samples and stream metadata does not establish real-time performance or human acceptance of playback and narration.

- **[verification]** After an earlier queue database lock, `ae verify --parallel` passed all 16 tests across eight files. Log at `artifacts/verify/2026-12-12T18-50-13-481Z_1afa8c.log`. The final canvas comment cleanup produced byte-identical bundled code.
- **[evidence]** The exclusive Chrome run against the dev server produced `artifacts/videos/rover/run-ymUBfK/demo.mp4` (18.33 seconds, 579751 bytes, four narration clips, 383 source frames). The decoded samples show selection, side follow, chase and return to wide with the focus box visible. The two-second gap did not recur during motion. Source intervals still varied, including 164 ms near 14.9 seconds. Chrome, capture rate, hold time and machine load changed together, so the comparison cannot isolate a cause. FFprobe found HEVC and AAC in both delivered MP4s.
- **[follow-up]** Trial a real Playwright workflow with synthetic data before publishing. Review both videos on the intended device. Keep this Plan and ER intact until a maintainer commits the pair.
- **[debrief]** The playground records a ticket and a rover, and an existing Playwright session can be reused. [▶ Listen (0:55)](file:///D:/code/stop-motion-ui/artifacts/speech/er-009-debrief.m4a) · [wav](file:///D:/code/stop-motion-ui/artifacts/speech/er-009-debrief.wav)
  <details><summary>Script</summary>

  > As of December twelfth, twenty twenty six, the Stop Motion revamp has a working playground and two examples. A support inbox shows how to share actions between an ordinary browser test and a narrated walkthrough. A three dimensional rover shows selection, a green tracking box and two moving cameras. The old replay application and speech settings have retired. Screenshot exports still work through a small private canvas. For work projects, a new recording function can use a browser page that is already signed in. I tested that with a simulated account, including what happens when a recording fails or gets cancelled. The main thing to review is how the camera movement and narration feel on your phone. Next, I would try one real work flow with safe test data before publishing a release. One detail worth knowing is that the game engine stays in the playground. Ordinary applications can use the recording library without installing it.

  </details>

### 2026-12-12 — Contrast fixes after visual review

- **[feedback]** Bruno preferred the mockup's flat green frame and attached name tag. The pale pointer disappeared on the light ticket list.
- **[change]** The playground overrides DemoKit's inline glow with square edges in `#a2ff8c` and an opaque tag with `#203324` lettering. Projection stays with DemoKit. Continuous video now draws an SVG pointer with a white fill and two-pixel black outline through movement and clicks. Its tip stays at the real mouse coordinates. The screenshot and GIF renderers already use dark outlines.
- **[verification]** `ae verify --parallel` passed 17/17, including a pixel check across both edges of the arrow on white while released and pressed. Confirmed the updated SVG style in the local offline pack under `ignore/packages/outlined-pointer/`. No publish or engine change.

- **[verification]** The first tag-position assertion assumed the label stopped at the outer border. The label covers the stroke to prevent a gap. Updated the assertion to account for that thickness. Queued `node playground/check.mjs` passed both examples at 1152 and 360 pixels. Inspected decoded MP4 samples from `artifacts/videos/inbox/run-L3yS3m/` and `artifacts/videos/rover/run-Nm4j0G/`, including the pale ticket row and the three camera views. FFprobe confirmed HEVC and AAC in each.

### 2026-12-12 — Existing Playwright Test adoption follow-up

- **[decision]** Bruno selected the Daxur UI theme picker as the pilot. Used its existing browser build, Playwright Test 1.64.1 and a byte-identical copy of `e2e/theme-picker.spec.ts` on loopback in `artifacts/adoption/theme/`. Left the UI checkout and its installed 0.2.0 package alone. No workplace records or credentials were used.
- **[verification]** All three original tests passed. Adapted the first into shared theme actions with separate fast and narrated tests. Both passed, including the original final attribute and accent checks. The demo used the local outlined-pointer tarball, a host-owned Chromium page and three local Kokoro clips. Decoded the full 9 s HEVC/AAC output at `artifacts/videos/theme-picker/run-gUMmW2/demo.mp4`, inspected segment samples and verified the Playwright attachment matched by SHA-256. Human listening and phone playback remain unverified.
- **[finding]** Restoring the unpacked recorder's declared dependencies offline in an isolated consumer resolved Playwright 1.66.0 alongside the host's 1.64.1. Runtime recording worked. TypeScript rejected the recursive page and locator types. Plain doctor also failed for the missing standalone 1.66 browser. No browser was downloaded. The host uses its own executable.
- **[change]** Infer recordPage callbacks and click targets from the host page. Added `doctor --host-page` for MP4 dependencies with explicit browser ownership and no recipe import. Added the [opt-in Playwright rehearsal](../../examples/playwright/playwright.demo.config.ts). Two four-model skill reviews informed runner selection, exact paths, legacy feature detection, opt-in isolation and result review.
- **[verification]** Repacked locally under `ignore/packages/host-rehearsal/`. TypeScript strict checks with the host's Node declarations passed for the shipped example against the mixed versions. Host-page doctor passed, default Playwright discovery found zero examples and the dedicated config passed 2/2. The attached silent MP4 matched `artifacts/adoption/rehearsal/artifacts/videos/save/run-8EkWQC/demo.mp4`. The full automated gate passed 18/18 in `artifacts/verify/2026-12-12T19-30-41-186Z_09cfa0.log`. This used the local host runner and cached packages. No registry installation or publication.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
