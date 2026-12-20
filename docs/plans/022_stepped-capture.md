---
type: Plan
title: "Stepped virtual-clock video capture"
description: "Add deterministic virtual-clock stepped capture to defineVideo and recordPage so game and UI demos record cleanly at 1x playback without exclusive machine locks."
timestamp: 2026-12-20T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/022_stepped-capture.md
map_schema: 1
document_id: plan-022
initiative_id: "stepped-capture"
performance: []
---

# Plan 022: Stepped virtual-clock video capture

Status: **implemented**. Evidence and decisions: [ER 022](/docs/engineering-records/022_stepped-capture.md).

<!-- tri:scope -->

## Intended outcome

Recipes using `defineVideo` or `recordPage` can opt into `captureMode: 'stepped'` with an optional `stepFrame(page, dtMs)` callback. Instead of real-time CDP screencasting and `page.waitForTimeout`, the recorder drives a monotonic virtual clock (`1000 / captureFps` ms per frame), advances cursor glides, CSS Web Animations (`document.getAnimations()`), and the app's `stepFrame(page, dtMs)` hook in lockstep, and captures one JPEG per tick.

This guarantees locked 30 fps 1× playback with zero dropped frames even under heavy parallel load, allowing stepped game/UI recordings to run in parallel GPU queue slots instead of locking the machine exclusively.

Out of scope: modifying `triangular-engine` itself, adding a `triangular-engine/testing` integration, or skipping still frames during silent holds (future optimization).

## Phases and acceptance

- **stepped-capture-core** — Add `captureMode: 'realtime' | 'stepped'` and `stepFrame(page, dtMs)` to `lib/video.mjs`, `lib/paced-mouse.mjs`, `lib/guided.mjs`, `lib/index.d.ts`, and `docs/agent-cli.md`. Acceptance: `tests/stepped-capture.test.mjs` verifies locked `33.3 ms` frame spacing, CSS animation + game stepping + guided continuity + MP4 render; existing `continuous` and `guided` suites pass unchanged.
- **real-scene-proof** — Record a narrated 3D `triangular-engine` demo (`/offline-render-lab`) in `--parallel --gpu` and deliver the MP4 for human visual review. Acceptance: MP4 renders smoothly at 30 fps with zero dropped frames and Bruno confirms the result.

## Relationships
<!-- /tri:scope -->

## Current phase status

| Phase                | State |
| -------------------- | ----- |
| stepped-capture-core | done  |
| real-scene-proof     | done  |

<!-- tri:review version="1" scope-hash="d4e4016aa378231ed3e20b00ceb38159b1d2036aff9650c56cababc58244a369" reviewed="2026-12-20" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="stepped-capture-core" blocks="stepped-capture-core" state="resolved" -->

- [x] Should stepped capture pause Chromium's `requestAnimationFrame` via Playwright `page.clock.pauseAt()`?
  - Why it matters: Pausing `rAF` deadlocks Playwright's own `page.screenshot()` and `locator.waitFor()` stability checks.
  - Next action: None (implemented and verified in ER 022).
  - Resolution: Keep Chromium's `rAF` running and step `document.getAnimations()`, `stepFrame(page, dtMs)`, and Stop Motion UI's virtual clock directly.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

Record dated milestones, evidence and material changes in the linked Engineering Record.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
