---
type: Plan
title: "Cinematic rover walkthrough"
description: "Frame two moving rovers and annotate their arrival in a narrated game demo."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/010_cinematic-rover.md
map_schema: 1
document_id: plan-010
initiative_id: "cinematic-rover"
performance: []
---

# Plan 010: Cinematic rover walkthrough

Status: **done**. Evidence and decisions: [ER 010](/docs/engineering-records/010_cinematic-rover.md).

<!-- tri:scope -->

## Intended outcome

Show two independently tracked vehicles driving through the valley. Glide between fixed wide, side and chase cameras. Tie a scene annotation to the actual arrival. Keep the game logic in the playground and use the existing Triangular build and recorder. No package release, shared host changes or engine changes.

## Phases and acceptance

- **direction** — Animate camera changes and project two labeled subjects. Acceptance: both stay framed at desktop and phone sizes, changes work while paused and while moving, and the arrival cue clears on restart.
- **walkthrough** — Demonstrate and verify the scene. Acceptance: the Playwright recipe waits for the camera and arrival, the playground checks exercise both layouts, and a narrated MP4 has decoded frames for review.

## Relationships

- related-to: [Plan 009](/docs/plans/009_video-first-playground.md)
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| direction | done |
| walkthrough | done |

<!-- tri:review version="1" scope-hash="53ea36c472ee83f189a0a0cf2887daaf9730ec9196ca3b51f578b7e9cdab0c69" reviewed="2026-12-12" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

2026-12-12 — Production build and four desktop and mobile route checks passed. The second pass verified marker clearance and reduced motion. The five-segment recording decoded successfully. See ER 010 for the recording and review limits.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
