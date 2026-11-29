---
type: EngineeringRecord
title: "Multi-speaker presenter stage"
description: "Dated decisions, findings and evidence for Multi-speaker presenter stage."
timestamp: 2026-11-28T00:00:00Z
tags: [engineering-records]
record_id: er-007
scope_history_schema: 1
plans:
  - /docs/plans/007_multi-speaker-presenter-stage.md
performance: []
---

# Engineering Record 007: Multi-speaker presenter stage

Plan: [PLAN-007](/docs/plans/007_multi-speaker-presenter-stage.md).

## 2026-11-28 — Starting

**Goal.** Add a resizable, multi-speaker presenter stage and sequential Q&A conversation mode to `stop-motion-ui`, starting with navigation-safe overlays and static image avatars in `defineVideo`, then extending to SVG/Three.js renderers, video clips, and `defineDemo` parity.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/007_multi-speaker-presenter-stage.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

### 2026-11-28 — Concept art review and architectural check

- **Architecture check:** Inspected `lib/audio.mjs`, `lib/daxur-speech.mjs`, `lib/video.mjs`, and `lib/video-overlay.mjs`. Because `prepareAudio()` synthesizes and caches every clip before launching Chromium, sequential multi-speaker dialogue turns fit cleanly without live TTS latency or overlapping-audio mixing complexity.
- **Boundary with `brunos-video-editor`:** Confirmed via `D:/code/brunos-video-editor/ROADMAP.md` that `stop-motion-ui` owns single-take capture and live presentation overlays, while `brunos-video-editor` owns multi-clip cuts and post-production. Aligning speaker/turn fields in `timeline.json` keeps both tools compatible.
- **Visual direction approved by owner:** Generated three 16:9 concept mockups (compact bottom-right pill during clicks, expanded rounded card for longer explanations, and stacked right-side two-speaker Q&A with active highlight border and dimmed listener). Bruno confirmed the visual direction ("yeah that works") and requested drafting this Plan.

### 2026-11-28 — Phase 1 (`overlay-and-dialogue-core`) implemented and verified

- **Navigation-resilient overlay (`lib/video-overlay.mjs`, `lib/video.mjs`):** Replaced one-shot `installVideoOverlay()` with stateful `createVideoOverlay(page, pointer)` using `page.addInitScript` plus `domcontentloaded` / `framenavigated` listeners and retry-on-context-destroyed. Pointer samples from `createPacedMouse` update overlay state so full page navigations preserve cursor position, caption, and speed badge.
- **Multi-speaker audio & sequential dialogue (`lib/audio.mjs`, `lib/daxur-speech.mjs`, `lib/video.mjs`, `lib/render-video.mjs`, `lib/index.d.ts`):**
  - Added recipe-level `speakers` config (`name`, `role`, `accent`, `slot`, `defaultSize`, `visual`, `audioProvider`, `audioOptions`) and `turnPauseMs` (default 350 ms).
  - Updated `prepareAudio()` to merge speaker `audioOptions` into the cache hash and `synthesize()` options, and allow speaker-level `audioProvider` overrides. Updated `daxurSpeech()` to honor `options.voice` and `options.model`.
  - Added per-segment sequential `dialogue` turns (`{ speaker, text, audio, caption, size, pauseAfterMs }`) with validation for unknown speakers, speed/fit conflicts, and narration/dialogue conflicts.
  - Recorded `speakers` metadata and per-turn `start`, `end`, `outputStart`, `outputDuration` in `recording.json` and `timeline.json`, mixed all turn clips at their exact `outputStart` offsets in FFmpeg, and formatted multi-speaker turns in `transcript.txt` and speaker-prefixed captions.
- **Functional verification:** Ran `daxur queue run --label "stop-motion-ui phase1 tests" -- npm test` — 8/8 tests passed (`tests/dialogue-and-navigation.test.mjs` verified per-speaker cache separation, provider override, validation errors, full-page navigation overlay retention, and sequential 2-speaker MP4 rendering; all existing tests remained green). Visual acceptance of the presenter stage itself is deferred to Phase 2 (`image-presenter-stage`).

### 2026-11-28 — Phase 2 (`image-presenter-stage`) implemented and rendered for review

- **Presenter stage overlay (`lib/video-overlay.mjs`, `lib/video.mjs`, `lib/index.d.ts`):**
  - Added `#stage` inside the `#__stop-motion-video` Shadow DOM supporting `hidden`, `pill`, `avatar`, and `card` presenter states, dark glassmorphic styling, per-speaker accent colors, animated speaking waveform bars, dimmed listening state for non-active stacked speakers, and automatic caption margin adjustment so captions do not overlap the presenter stack.
  - Added local `visual.image` resolution in `lib/video.mjs` (validating existence, supported image extensions, and a 5 MiB size limit, encoding local files to data URIs for cross-origin/navigation-safe Shadow DOM rendering while keeping relative paths in `recording.json`/`timeline.json`).
  - Wired segment-level and dialogue-turn stage state in `lib/video.mjs` so single-speaker segments transition cleanly (`pill` → `card`) and dialogue segments carry over the preceding visible speaker in dimmed listening mode (with `clearStage: true` opt-out) when a second speaker pops in below.
  - Styled multi-speaker caption prefixes (`Name: `) with the active speaker's accent color using safe DOM text nodes.
- **Runnable example (`examples/multi-speaker-qa.video.mjs`, `examples/assets/fola-avatar.svg`, `examples/assets/alex-avatar.svg`):**
  - Added a self-contained two-speaker Q&A dashboard recipe (runs out of the box with paced preview tones or with local Kokoro voices via `SPEECH_ENGINE=kokoro`).
- **Functional verification:**
  - Extended `tests/dialogue-and-navigation.test.mjs` to assert Shadow DOM presenter states (`pill` with local SVG data URI, stacked 2-speaker Q&A with dimmed `host` and speaking `reviewer`) and missing `visual.image` validation.
  - Ran `daxur queue run --label "stop-motion-ui phase2 tests" '--' npm test` — 8/8 tests passed (41.8s).
- **Visual artifact for owner review (not yet human-accepted):**
  - Rendered `examples/multi-speaker-qa.video.mjs` with `SPEECH_ENGINE=kokoro` via `daxur queue run` to `artifacts/videos/multi-speaker-qa/run-gu9pnb/demo.mp4` (16.80s, 1280×720 H.264 `yuv420p` + AAC mono, 465 KB, 4 Kokoro audio clips).
  - Inspected `artifacts/videos/multi-speaker-qa/run-gu9pnb/contact-sheet.jpg` — confirmed compact `pill` during the Deploy click, expanded `card` for the explanation, stacked Q&A with dimmed host above speaking reviewer, and active speaker swap on the answer turn with no caption overlap. Shared with Bruno for visual sign-off (`Q1`).

### 2026-11-28 — Phase 2 review polish (entrance/morph/exit animations + example avatar alignment)

- **Owner review feedback:** Presenters teleported in instead of animating smoothly, and both example portraits looked male despite `reviewer` (Alex) using a female voice (`af_heart`).
- **Changes:**
  - Updated `lib/video-overlay.mjs` to reconcile `.presenter` nodes in `#stage` by `data-speaker` instead of clearing and recreating them on every state change. New presenters now fade and slide up smoothly (`opacity: 0; translateY(22px) scale(0.92)` → resting state over 360 ms ease-out), existing presenters smoothly transition between `pill`/`avatar`/`card` sizes and `active`/`idle` focus states, removed presenters fade/slide out before unmount, and navigation restores pass `animate: false` so already-visible presenters do not re-pop mid-sentence.
  - Added a subtle accent ring to the library's gender-neutral monogram fallback (`avatar-ring` + initials) when no `visual.image` is set.
  - Updated `examples/assets/alex-avatar.svg` so the example reviewer portrait matches Alex's female Kokoro voice (`af_heart`).
- **Verification:**
  - Ran `daxur queue run --label "stop-motion-ui phase2 animation tests" '--' npm test` — 8/8 tests passed (37.7s).
  - Re-rendered `examples/multi-speaker-qa.video.mjs` with `SPEECH_ENGINE=kokoro` to `artifacts/videos/multi-speaker-qa/run-62Mf4m/demo.mp4` (16.93s, H.264 + AAC, 472 KB) and inspected `artifacts/videos/multi-speaker-qa/run-62Mf4m/contact-sheet.jpg` (confirmed soft fade-up entrance on frame 1 and updated Alex portrait on frames 4–6).

### 2026-11-28 — Continuous capture smoothness fix (screencast stalls & post-paint transitions)

- **Owner review feedback:** Animations still looked like instant pop-ins in `run-62Mf4m/demo.mp4`. Owner also noted they almost never use the replay app anymore and prefer watching rendered MP4 videos directly because they are smaller, so smooth rendered video quality is the top priority.
- **Root cause analysis:**
  1. Mid-recording `boundaryFrame()` (`page.screenshot()`) calls at segment/turn boundaries stalled CDP `Page.startScreencast` for 212–302 ms right on top of the 360 ms ease-out entrance.
  2. The first presenter was pre-mounted before `Page.startScreencast` began, hiding its entrance.
  3. Default `captureFps: 15` with strict `< 1 / captureFps` throttling yielded ~12 fps (~83 ms/frame).
  4. After 3+ seconds of idle playback, Chromium's compositor took ~266 ms on the first paint of a new presenter layer; starting the CSS transition synchronously before that paint caused the first half of the fade-up to elapse during the stall.
- **Changes:**
  - `lib/video.mjs`: Removed mid-recording `boundaryFrame()` stalls (keeping `boundaryFrame()` only at `t = 0` before screencast starts and once after `Page.stopScreencast`), stopped pre-mounting the first presenter before recording starts, raised default `captureFps` to `24`, and adjusted the frame-gap throttle (`Math.max(0.012, 1 / captureFps - 0.006)`) so 24–30 fps capture does not drop to 12–20 fps.
  - `lib/video-overlay.mjs`: Tuned entrance (`0.52s`), size-morph (`.morphing`), and exit (`0.44s`) curves, and deferred removing `.entering`/`.morphing` until after two `requestAnimationFrame` ticks so the transition starts after the first layer paint at full capture FPS.
  - `examples/multi-speaker-qa.video.mjs`: Set `captureFps: 30`.
- **Verification:**
  - Ran `daxur queue run --label "stop-motion-ui smooth capture tests and render" '--' ... npm test` — 8/8 tests passed (37.1s).
  - Re-rendered `examples/multi-speaker-qa.video.mjs` with `SPEECH_ENGINE=kokoro` to `artifacts/videos/multi-speaker-qa/run-NmH97B/demo.mp4` (16.73s, 451 captured source frames, 1280×720 H.264 + AAC, 493 KB).
  - Extracted frame strips at `t = 0.00–0.65s` and `t = 7.90–8.75s` from `run-NmH97B/demo.mp4` and visually verified multi-frame fade-up + slide-in motion for both Fola and Alex. Shared with Bruno for visual sign-off (`Q1`).

### 2026-11-28 — Phase 3 scope expanded: voice visualizers & cursor-anchored dwell popups

- **Owner direction:**
  - Add avatar-free **voice visualization** options (`orb`, `bars`, `wave`) so speakers can appear as moving sound-visualization profile icons instead of static characters, driven by real speech audio.
  - Add an optional **cursor-anchored dwell** mode (`anchor: 'cursor'`) where the compact presenter icon/pill pops up just below the mouse when the cursor pauses for longer speech and disappears smoothly as soon as the next pointer action starts.
- **Updated Phase 3 (`custom-renderers-and-video`) design:**
  1. Pre-compute ~30 Hz loudness + multi-band envelopes from each prepared TTS audio file via FFmpeg before browser capture starts.
  2. Built-in audio-reactive voice visualizer presets (`orb`, `bars`, `wave`) working across `pill`, `avatar`, and `card`, plus usable as an avatar-free fallback.
  3. Cursor-anchored dwell positioning (`anchor: 'cursor'`, viewport-clamped below cursor, configurable dwell threshold, auto-hide on next pointer move/click).
  4. Pluggable custom DOM/SVG/Canvas/Three.js renderer adapter receiving `{ level, bands, state, size, progress }` and local pre-rendered MP4/WebM video clip adapter.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
