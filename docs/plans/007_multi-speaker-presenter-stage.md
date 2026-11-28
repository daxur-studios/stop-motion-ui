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

Status: **planned**. Evidence and decisions: [ER 007](/docs/engineering-records/007_multi-speaker-presenter-stage.md).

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
- **Pluggable visuals:** Start with static images/avatars, then support custom DOM/SVG/Three.js renderers (receiving `{ state: 'speaking' | 'idle', size, text, progress }`) and pre-rendered video clips (e.g. AI talking-head MP4/WebM synced to the turn).
- **Navigation resilience:** Keep the `defineVideo` overlay alive across page navigations so multi-page web demos do not drop the presenter stage mid-recording.

### Scope boundaries

- **In scope:** Multi-speaker cast definition, sequential dialogue synthesis/caching, navigation-safe overlay mounting in `defineVideo`, resizable corner stage with image avatars, pluggable SVG/Three.js and video presenter slots, `defineDemo` parity, and speaker/turn metadata in `timeline.json` / `recording.json`.
- **Out of scope:** Overlapping simultaneous voices, built-in lip-sync or AI avatar video generation, multi-clip editing/cuts (owned by `brunos-video-editor`), and dedicated 9:16 mobile layout presets (deferred until 16:9 desktop is accepted).

## Phases and acceptance

- **overlay-and-dialogue-core** — Make `defineVideo` overlays survive page navigation, add recipe-level `speakers` config and per-segment sequential `dialogue` turns in `lib/audio.mjs` and `lib/video.mjs`, and record turn timings in `recording.json` / `timeline.json`. Acceptance: unit tests verify multi-speaker audio caching, sequential turn timing, and validation errors; a multi-page continuous fixture retains its overlay across navigation without crashing.
- **image-presenter-stage** — Implement the corner presenter stage in `lib/video-overlay.mjs` supporting `hidden`, `pill`, `avatar`, and `card` states, static image avatars, active speaking glow/waveform, dimmed listener state, and speaker-prefixed captions. Add a runnable two-speaker Q&A example recipe under `examples/`. Acceptance: running the example recipe produces a playable MP4 where the host starts as a compact pill, expands to a card for an explanation, and stacks with a second speaker popping in below for a Q&A turn; contact sheet and full frames visually match the approved concept art.
- **custom-renderers-and-video** — Add pluggable presenter visual adapters for custom SVG/Three.js renderers and pre-rendered video clips (MP4/WebM) synced to turn start/end. Acceptance: an example fixture renders an SVG/canvas speaking indicator and a short local video clip inside the presenter card without breaking frame timing or leaking resources.
- **demo-parity-and-editor-handoff** — Mirror the presenter stage in `defineDemo` (screenshot reconstruction) and verify that `timeline.json` / `recording.json` speaker-turn metadata aligns with `brunos-video-editor` Milestone 4 cutscene beats. Acceptance: a `defineDemo` two-speaker fixture renders cleanly to MP4, and `timeline.json` exposes stable speaker IDs, text, and output timestamps.

## Relationships

- [Plan 005: Reusable continuous video recipes](/docs/plans/005_reusable-continuous-video.md): continuous capture, paced pointer, and overlay foundation this plan extends.
- [Plan 006: Curated video templates and daily development stories](/docs/plans/006_curated-video-templates.md): future vertical/desktop templates can reuse this presenter stage.
- [Bruno's Video Editor roadmap](../../../brunos-video-editor/ROADMAP.md): Milestone 4 cutscene grammar consumes speaker and dialogue metadata; `stop-motion-ui` remains a single-take capture/demo tool.
<!-- /tri:scope -->

## Current phase status

| Phase | State |
| --- | --- |
| overlay-and-dialogue-core | planned |
| image-presenter-stage | planned |
| custom-renderers-and-video | planned |
| demo-parity-and-editor-handoff | planned |

<!-- tri:review version="1" scope-hash="bc8ab4920c987942a6456592a883d566a108e68aeb3778a5a79d8bbcc13d063f" reviewed="2026-11-28" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="image-presenter-stage,demo-parity-and-editor-handoff" blocks="demo-parity-and-editor-handoff" state="open" -->

- [ ] Should `defineVideo` ship and be visually accepted first before mirroring the presenter stage into `defineDemo`?
  - Why it matters: `defineVideo` uses live Shadow DOM overlays (`lib/video-overlay.mjs`), while `defineDemo` renders through the bundled Angular replay player; validating the API and visual design in `defineVideo` first avoids maintaining two implementations while the layout is still settling.
  - Next action: Build and review `overlay-and-dialogue-core` and `image-presenter-stage` in `defineVideo`, get owner visual sign-off on the example MP4, then implement `demo-parity-and-editor-handoff`.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

2026-11-28: Plan and ER created after owner reviewed and approved three 16:9 concept mockups (compact pill during clicks, expanded card for long explanations, and stacked two-speaker Q&A with active highlight and dimmed host).

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
