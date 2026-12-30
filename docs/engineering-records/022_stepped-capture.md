---
type: EngineeringRecord
title: "Stepped virtual-clock video capture"
description: "Dated decisions, findings and evidence for Stepped virtual-clock video capture."
timestamp: 2026-12-20T00:00:00Z
tags: [engineering-records]
record_id: er-022
scope_history_schema: 1
plans:
  - /docs/plans/022_stepped-capture.md
performance: []
---

# Engineering Record 022: Stepped virtual-clock video capture

Plan: [PLAN-022](/docs/plans/022_stepped-capture.md).

## 2026-12-20 — Starting

**Goal.** Add `captureMode: 'stepped'` and `stepFrame(page, dtMs)` to `stop-motion-ui` so games (e.g. `triangular-engine`'s `EngineService.stepFrame(dtMs)`) and CSS-animated UIs record deterministic 30 fps 1× MP4s without real-time frame drops or `--exclusive` queue locks.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/021_stepped-capture.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

### 2026-12-20 — Prototype, deadlock finding, real-scene proof, and confirmation

- **Decision (virtual clock without `page.clock.pauseAt`):** First prototype installed Playwright's `page.clock.pauseAt()`, which froze Chromium's `requestAnimationFrame` and deadlocked Playwright's own `page.screenshot()` / `locator.waitFor()` calls. Removed `page.clock.pauseAt()` and stepped Stop Motion UI's own virtual clock (`virtualMs`), CSS Web Animations (`document.getAnimations()`), and the recipe's `stepFrame(page, dtMs)` hook directly.
- **Functional check (prototype):** `node --test tests/stepped-capture.test.mjs` passed (`virtual=4.18s`, `frames=128`, `maxGap=33.3ms`, playable H.264 MP4, guided continuity check passed). `tests/guided.test.mjs` (8/8) and `tests/continuous.test.mjs` (5/5) passed unchanged.
- **Real-scene proof (`triangular-engine` `/offline-render-lab`):** Recorded a 20.0s narrated 1280×720 30 fps H.264 + AAC demo in a `--parallel --gpu` queue slot (`ae queue run --parallel --gpu --short`): 602 stepped frames, `maxFrameGapMs: 33.3`, `captureWallSeconds: 22.49` (including Kokoro TTS + Chrome startup), `renderWallSeconds: 8.4`, 968 KB MP4.
- **Human visual acceptance:** Embedded MP4 shared with Bruno; Bruno confirmed (`conf, proceed`) to formalize and land on `main`.
- **Full suite verification:** `ae queue run --parallel --label "stop-motion-ui full test suite" -- npm test` passed (`44/44` tests across 17 files, 56.5s), and `triangular docs records check --root .` passed (`OK: 21 mapped and 0 legacy plan(s)`).

### 2026-12-20 — Independent review fixes before single-game pilot

- **Scoped animation ownership & cleanup:** Added `stepAnimations` (default `true` on CLI-owned pages, `false` on borrowed `recordPage` pages), scaled stepped animation advancement by `playbackRate`, left previously paused animations untouched, and restored owned animations in `finally`.
- **Exact fixed-step frame counter:** Replaced per-wait `min(frameStepMs, remaining)` stub ticks with integer `frameIndex` + `carryMs` remainder carry so every `stepFrame(page, dtMs)` call receives exact `1000 / captureFps` ms and frames have exact `1 / captureFps` spacing without trailing duplicate boundary stills.
- **Pointer-before-capture alignment:** Moved pointer updates ahead of `stepOneFrame()` during stepped glides so logged `pointerTrack` coordinates match the rendered screenshot at that timestamp; preserved monotonic `performance.now()` for realtime glides.
- **Engine readiness & capability discovery:** Added `video.advanceUntil(predicate, { maxFrames, timeoutMs })` and advertised `steppedCapture` + `video.advanceUntil` in `doctor --json`.

### 2026-12-22 — Page-owned frame loops and a render hang

- **Decision (`stepPageFrames`):** Stepped capture only helped apps with a stepping hook. The opt-in setting holds the page's own `requestAnimationFrame` loops after `ready` and runs one per captured frame. Recorder and Playwright callbacks stay native, since holding those deadlocks capture. JS timers still run in real time.
- **Trials:** Two real pages recorded in `--parallel --gpu` slots with no app changes and every frame gap 33 ms: Ribcage rotors (2,266 frames, 75.5 s video, 108 s capture job) and Mycelia boundaries (1,849 frames, 61.7 s video, about 143 s capture). Slower than real time; the limit was not profiled. Bruno accepted both videos.
- **Finding (render hang, already on `main`):** The narrated FFmpeg graph used an endless `apad` cut by `atrim`. Looping the test's encode for 55 s on FFmpeg 8.1.1 hung 7 of 31 runs. Bounding it with `apad=whole_dur` stopped the hangs but skipped the final silence in 31 of 281 runs (audio 1.88 s instead of 2 s). Mixing over an `anullsrc` track of the exact length gave 274 of 274 correct runs, so `lib/render-video.mjs` uses that, in the first clip's rate and channels to keep its level. The screenshot renderer's separate `apad` with `-t` was not tested.

### 2026-12-23 — New animations kept real time

- **Finding (already on `main`):** with `stepPageFrames`, a callback the recorder had not seen before got a real timestamp, then stepped ones. Helpers that create a new callback per animation were too short or too long, depending on machine load. Three chained 300 ms animations took 13 frames at 60 ms real time per frame, and over 200 with no pause. About 30 is right.
- **Fix:** once frames are held, that first callback gets the stepped time. `tests/page-frames.test.mjs` covers fast and slow frames.
- **Remaining limit:** code that calls `performance.now()` itself after an `await`, outside a frame, still reads real time.

### 2026-12-23 — Pointer that pops in and out

- **Request:** Bruno wants the mouse to guide attention in explainer videos, and to pop by scaling rather than fade, which is easier to miss.
- **Decision:** opt-in `pointerPop`. Hidden until a pointer helper runs, then hidden again after resting. It scales around the tip, so aim never shifts. Stepped capture advances the pop itself, one frame at a time.
- **Checks:** `tests/pointer-pop.test.mjs` 4 of 4 in stepped and realtime modes. Every test file ran in three groups; eight tests first failed because `npm test` creates `ignore/` and the files were run directly, then passed once it existed. Bruno has not yet reviewed the motion.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->

### 2026-12-27 — False Angular errors in long stepped takes

- **Finding:** `step()` ran every held callback in one go. A browser settles promise work between callbacks. Angular's own scheduler is one of those callbacks, so without the pause it counted the app's normal per-frame updates as endless ones and logged NG0103 about every 100 frames. The recorder then refused the take. A consuming game gave none in 500 normal frames.
- **Fix:** `step()` is async and yields once between callbacks. Drivers that call it directly should await it.
- **Checks:** the new case in `tests/page-frames.test.mjs` fails without the fix and passes with it. The 0.5x `playbackRate` case in `tests/stepped-capture.test.mjs` failed both with and without the fix on a fully loaded computer, then passed twice with it, so it depends on load.
- **Regression comparison:** six recorder tests that failed on a loaded computer ran twice on the old and new code, alternating. With the fix, four passed both times. `continuous CLI retains real footage` and `real capture, cached audio` failed every run on both, so they were failing before this change and are still open. The consuming game then ran 500 stepped frames with no NG0103.

### 2026-12-28 — Stepped by default for continuous page recordings

- Both `defineVideo` and `recordPage` now use stepped capture when the recipe omits the mode. `doctor --json` advertises the default. Choose `captureMode: 'realtime'` for wall-clock footage. Complete timed canvas shots can still use ASAP.
- A Playwright wait alone records no intervening frames on this clock. The rover recipes opt into page frame stepping and use `video.advanceUntil` during drives. Existing JavaScript timers and borrowed pages keep their own clocks.
- The first full run exposed a navigation race, a presenter removal timer that could lag the capture clock, and a real-time CLI test timeout. The recorder now restores the overlay on document replacement during animation stepping and counts presenter exit time in captured frames. The real-time timeout remains unchanged.
- Both package and playground builds passed. The combined branch with the Angular callback fix passed 75 tests across 24 files with `node --test --test-concurrency=1 tests/*.test.mjs`. One optional case skipped because `ROVER_FLICKER_VIDEO` was absent. Narrated Chromium recordings confirmed stepped mode in the Angular inbox (24 fps) and 3D rover (30 fps). The installed Chrome channel was unavailable. Reviewed decoded contact sheets. No throughput comparison or consumer package rollout.

### 2026-12-28 — Recordings ask for the discrete GPU

- **Finding:** on the owner's laptop (RTX 3080 plus AMD integrated), a recipe with no browser options drew WebGL in software. Playwright's Chromium with GPU arguments used AMD. Installed Chrome used NVIDIA because Windows is set that way. Chromium on Windows ignores `powerPreference`.
- **Timing (two runs each, alternating, shared queue):** 150 rover frames took 35.6 and 36.8 s in software, 7.8 to 8.4 s on AMD and 6.6 to 7.6 s on NVIDIA. 72 Space Program giant-weather frames took 3.9 and 3.6 s on AMD, 3.2 and 3.0 s on NVIDIA.
- **Decision:** `lib/browser.mjs` adds `--enable-gpu --force-high-performance-gpu` to CLI-owned recording browsers. SwiftShader, `--disable-gpu` or an explicit GPU preference opts out. `recordPage` hosts still own their browser.
- **Checks:** 77 of 79 tests passed and one optional case skipped. `continuous CLI retains real footage` failed in the grouped run, then passed alone on both old and new code. A recording with no options reported NVIDIA.

### 2026-12-30 — Keep the pointer visible throughout iframe travel

- In a game walkthrough the real mouse and saved pointer track moved, but the painted cursor stayed behind until the next segment. Child-frame pointer events never reached the top document’s overlay.
- The recorder now paints each paced move and press at the viewport position before capture. Long moves accelerate, cruise and brake with a peak of 1,000 CSS pixels per second (at most 42 per stepped frame at 24 fps). The guided duration check follows travel distance. Longer trips can extend a segment.
- Manual `video.click` accepts iframe locators. `video.dragAt(from, to)` handles sliders and projected scene points. Locator drags and focus cues still require main-frame controls.
- The package build and 22 tests passed across iframe-cursor, stepped-capture, guided, gestures, pointer-pop and dialogue-and-navigation. The new Chromium test checks actual JPEG pixels for intermediate positions and the drag ring, plus real click and drag coordinates. No full-suite, performance or human acceptance claim.
