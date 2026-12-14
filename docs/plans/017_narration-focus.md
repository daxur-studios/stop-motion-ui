---
type: Plan
title: "Narrated focus and drag gestures"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-14T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/017_narration-focus.md
map_schema: 1
document_id: plan-017
initiative_id: "narration-focus"
performance: []
---

# Plan 017: Narrated focus and drag gestures

Status: **done**. Evidence and decisions: [ER 017](/docs/engineering-records/017_narration-focus.md).

<!-- tri:scope -->

## Intended outcome

Viewers can identify the subject, follow the mouse through an actual drag and see the resulting decision. Ship locator cues in both capture modes and paced mouse drags in continuous recordings, including borrowed pages. Keep the Gantt consumer read-only. Exclude cross-frame, native file and touch dragging.

## Phases and acceptance

- **focus** — Show one labelled target or offset preview per thought. Acceptance: it tracks or disappears, preserves input and works above a modal. Speech follows the cue.
- **gesture** — Move the mouse to the source, hold, travel and release. Acceptance: the app receives paced input, records the expected result and can still receive clicks after failures.
- **walkthrough** — Ship an agent example and verify a narrated MP4. Acceptance: a local interactive fixture shows the drag, conflict, dialog click and result. Check decoded frames separately from viewer approval.

## Relationships

- related-to: [Plan 016](/docs/plans/016_blind-agent-trials.md)
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| focus | done |
| gesture | done |
| walkthrough | done |

<!-- tri:review version="1" scope-hash="ad7781b15a151f38f70bc8cb51608111b333f222527467440360cdf226f14eae" reviewed="2026-12-14" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="walkthrough" blocks="walkthrough" state="resolved" -->

- [x] Can a viewer follow the grab, release and fix at phone width?
  - Why it matters: a legible label alone did not teach the gesture.
  - Next action: use the accepted example for the consumer pilot.
  - Resolution: sampled 390 px frames cover each step. Bruno approved the clip for release. Playback device unspecified.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

2026-12-14 — Package helpers and example complete. Bruno approved the interactive recording for release. Adoption in the live Gantt application is a separate consumer task.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
