---
type: Plan
title: "Multi-speaker presenter stage"
description: "Add a resizable, multi-speaker presenter overlay and sequential conversation mode for web demos, with pluggable image, SVG/Three.js, and video visuals."
timestamp: 2026-11-28T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/007_multi-speaker-presenter-stage.md
map_schema: 1
document_id: plan-007
initiative_id: "multi-speaker-presenter-stage"
performance: []
---

# Plan 007: Multi-speaker presenter stage

Status: **done**. Evidence and decisions: [ER 007](/docs/engineering-records/007_multi-speaker-presenter-stage.md).

<!-- tri:scope -->

## Intended outcome

**TL;DR.** Let `stop-motion-ui` recipes show one or more pop-in presenters (`hidden`, `pill`, `avatar`, or expanded `card`) with sequential multi-speaker Q&A dialogue, so long explanations feel natural and engaging instead of dead air over a static screen.

### Visual and behavioral model

- **Cast (`speakers`):** A recipe declares one or more named speakers (e.g. `host`, `reviewer`), each with a display name, optional role/label, voice/audio provider options, default corner/slot, and visual source. Single-speaker recipes continue to work unchanged as a shorthand.
- **Sequential dialogue turns:** A segment or step accepts either a single `narration` string or an ordered `dialogue` list of turns (`{ speaker, text, audio?, size?, layout? }`). Every clip is synthesized and cached *before* browser capture starts, using `lib/audio.mjs`, so turn durations are exact and playback never waits on live TTS. Turns play sequentially with a short natural pause between speakers (no overlapping voices).
- **Stage & size states:** The overlay renders a clean corner stage (default right-hand stack on 16:9) where each visible speaker can appear as:
  - `hidden` — off-screen during uncluttered UI clicks.
  - `pill` — compact badge (name + optional tiny avatar and speaking wave) while interacting with the UI.
  - `avatar` — small portrait/icon badge.
  - `card` — expanded rounded rectangle for longer explanations.
- **Conversation focus:** When a second speaker pops in (for example, below the host to ask a question), the active speaker gets a clear highlight border and waveform while other visible speakers shift into a dimmed listening state. Captions prefix the speaker name whenever more than one speaker is defined.
- **Pluggable visuals & voice visualizers:** Support static images/avatars, built-in audio-reactive voice visualization widgets (`orb`, `bars`, `wave`) driven by pre-computed per-turn loudness/band envelopes extracted from the TTS clips, custom DOM/SVG/Canvas/Three.js renderers (receiving `{ state: 'speaking' | 'idle', level, bands, size, text, progress }`), and pre-rendered video clips (e.g. AI talking-head MP4/WebM synced to the turn).
- **Cursor-anchored dwell popups:** In addition to the corner stage, allow presenters to opt into `anchor: 'cursor'`, appearing just below the cursor (viewport-clamped) only when the pointer pauses during longer speech and smoothly disappearing as soon as the next pointer action begins.
- **Navigation resilience:** Keep the `defineVideo` overlay alive across page navigations so multi-page web demos do not drop the presenter stage mid-recording.

### Scope boundaries

- **In scope:** Multi-speaker cast definition, sequential dialogue synthesis/caching, navigation-safe overlay mounting in `defineVideo`, resizable corner stage and cursor-anchored dwell popups, image avatars, built-in audio-reactive voice visualizers (`orb`, `bars`, `wave`), pluggable SVG/Canvas/Three.js and video presenter slots, speaker/turn metadata handoff in `timeline.json` / `recording.json`, and updated skill/CLI/example documentation.
- **Out of scope:** Overlapping simultaneous voices, built-in lip-sync or AI avatar video generation, multi-clip editing/cuts (owned by `brunos-video-editor`), `defineDemo` / `replay-app` presenter parity (deferred by owner in favor of `defineVideo` MP4 workflows), and dedicated 9:16 mobile layout presets (deferred until 16:9 desktop is accepted).

## Phases and acceptance

- **overlay-and-dialogue-core** — Make `defineVideo` overlays survive page navigation, add recipe-level `speakers` config and per-segment sequential `dialogue` turns in `lib/audio.mjs` and `lib/video.mjs`, and record turn timings in `recording.json` / `timeline.json`. Acceptance: unit tests verify multi-speaker audio caching, sequential turn timing, and validation errors; a multi-page continuous fixture retains its overlay across navigation without crashing.
- **image-presenter-stage** — Implement the corner presenter stage in `lib/video-overlay.mjs` supporting `hidden`, `pill`, `avatar`, and `card` states, static image avatars, active speaking glow/waveform, dimmed listener state, and speaker-prefixed captions. Add a runnable two-speaker Q&A example recipe under `examples/`. Acceptance: running the example recipe produces a playable MP4 where the host starts as a compact pill, expands to a card for an explanation, and stacks with a second speaker popping in below for a Q&A turn; contact sheet and full frames visually match the approved concept art.
- **custom-renderers-and-video** — Add pre-computed per-turn audio envelope extraction (`~30 Hz` loudness + energy bands), built-in voice visualization widgets (`orb`, `bars`, `wave`) as avatar-free speaker visuals/fallbacks, optional cursor-anchored dwell popups (`anchor: 'cursor'` that appear below the pointer during longer speech pauses and fade out before the next pointer action), and pluggable presenter adapters for custom SVG/Canvas/Three.js renderers and pre-rendered video clips (MP4/WebM) synced to turn start/end. Acceptance: automated tests cover envelope extraction, built-in visualizers, cursor-dwell appear/hide timing, custom renderer cleanup, and local video clip sync; a runnable Kokoro example MP4 demonstrates audio-reactive voice visualizers and cursor-anchored dwell popups smoothly at 30 fps.
- **demo-parity-and-editor-handoff** — Scope updated per owner direction (2026-11-29) to defer `defineDemo` / `replay-app` UI parity in favor of `defineVideo` MP4s; verify that `timeline.json` / `recording.json` speaker-turn metadata aligns with `brunos-video-editor` Milestone 4 cutscene beats, demonstrate large corner card pop-out alongside pop-in, update `skills/adopt-stop-motion-capture/SKILL.md`, `docs/agent-cli.md`, and `README.md`, and verify package build. Acceptance: `timeline.json` contract test passes, `npm run build:package` / `npm pack --dry-run` include updated docs/skills/examples, and rendered MP4 frames confirm smooth corner card dismissal.

## Relationships

- [Plan 005: Reusable continuous video recipes](/docs/plans/005_reusable-continuous-video.md): continuous capture, paced pointer, and overlay foundation this plan extends.
- [Plan 006: Curated video templates and daily development stories](/docs/plans/006_curated-video-templates.md): future vertical/desktop templates can reuse this presenter stage.
- [Bruno's Video Editor roadmap](../../../brunos-video-editor/ROADMAP.md): Milestone 4 cutscene grammar consumes speaker and dialogue metadata; `stop-motion-ui` remains a single-take capture/demo tool.
<!-- /tri:scope -->

## Current phase status

| Phase | State |
| --- | --- |
| overlay-and-dialogue-core | done |
| image-presenter-stage | done |
| custom-renderers-and-video | done |
| demo-parity-and-editor-handoff | done |

<!-- tri:review version="1" scope-hash="069d1ed09131c185d8ec74e25b240f47c633f9ba5bb1eb4b914ed5cd52032ba9" reviewed="2026-11-29" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="image-presenter-stage,demo-parity-and-editor-handoff" blocks="demo-parity-and-editor-handoff" state="resolved" -->

- [x] Should `defineVideo` ship and be visually accepted first before mirroring the presenter stage into `defineDemo`?
  - Why it matters: `defineVideo` uses live Shadow DOM overlays (`lib/video-overlay.mjs`), while `defineDemo` renders through the bundled Angular replay player; validating the API and visual design in `defineVideo` first avoids maintaining two implementations while the layout is still settling.
  - Next action: Closed — `defineVideo` presenter stage, voice visualizers, cursor popups, `timeline.json` handoff test, and docs are shipped and verified.
  - Resolution: Owner confirmed prioritizing smooth `defineVideo` MP4 workflows over `replay-app` / `defineDemo` parity (2026-11-29); closed Plan 007 with `timeline.json` handoff verification, updated docs/skill/README, and large-card pop-in/pop-out demo coverage.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

2026-11-28: Plan and ER created after owner reviewed and approved three 16:9 concept mockups (compact pill during clicks, expanded card for long explanations, and stacked two-speaker Q&A with active highlight and dimmed host).
2026-11-28: Completed Phase 1 (`overlay-and-dialogue-core`) — navigation-resilient video overlay, recipe-level `speakers` config, per-speaker audio caching/provider options, sequential `dialogue` turns in `defineVideo` and `renderVideo`, and unit/end-to-end test coverage (8/8 tests passing).
2026-11-28: Completed Phase 2 (`image-presenter-stage`) — corner presenter stage (`hidden`, `pill`, `avatar`, `card`), local/URL image avatar resolution, active speaker glow/waveform with dimmed listener stacking, speaker-accented captions, runnable `examples/multi-speaker-qa.video.mjs` example, and H.264+AAC review MP4 rendered with local Kokoro voices. Awaiting owner visual sign-off (`Q1`) before Phase 4 (`demo-parity-and-editor-handoff`).
2026-11-29: Completed Phase 3 (`custom-renderers-and-video`) — pre-computed ~30 Hz multi-band speech envelope extraction (`lib/audio-envelope.mjs`), built-in `orb`/`bars`/`wave` voice visualization widgets, viewport-clamped cursor-anchored dwell popups (`anchor: 'cursor'`, auto-hiding on pointer movement), pluggable custom renderer lifecycle (`mount`/`update`/`unmount`), local/URL MP4/WebM presenter clips, `tests/phase3-visualizers-and-cursor.test.mjs` (12/12 tests passing), and Kokoro review MP4 (`artifacts/videos/voice-visualizer-qa/run-mXjbnM/demo.mp4`).
2026-11-29: Completed Phase 4 (`demo-parity-and-editor-handoff`) & wrap-up — deferred `defineDemo` parity per owner decision, fixed post-paint `.leaving` animation timing in `lib/video-overlay.mjs`, added `clear-stage-outro` large-card dismissal to `examples/voice-visualizer-qa.video.mjs` (verified via Kokoro render `artifacts/videos/voice-visualizer-qa/run-lrxhyL/demo.mp4`), added `timeline.json` contract test (13/13 tests passing), updated `skills/adopt-stop-motion-capture/SKILL.md`, `docs/agent-cli.md`, and `README.md`, and verified distributable packaging.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
