---
type: Plan
title: "Guided interactive walkthroughs"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-14T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/018_guided-walkthroughs.md
map_schema: 1
document_id: plan-018
initiative_id: "guided-walkthroughs"
performance: []
---

# Plan 018: Guided interactive walkthroughs

Status: **done**. Evidence and decisions: [ER 018](/docs/engineering-records/018_guided-walkthroughs.md).

<!-- tri:scope -->

## Intended outcome

Make the Gantt pilot's guided pacing the normal recipe for narrated interactive UI. Keep host ownership, manual recipes and explicit screenshots and GIFs intact. Leave Daxur UI read-only. No installation or release.

## Phases and acceptance

- **steps** — Use one thought, locator, action and result check. Acceptance: both entry points play cues, show mouse travel and hold the verified result without hand timing.
- **checks** — Inspect the pointer and retained frames. Acceptance: tests catch jumps, lost drag frames and rushed clicks. Document and inspect a second live recording.

## Relationships

- related-to: [Plan 017](/docs/plans/017_narration-focus.md)
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| steps | done |
| checks | done |

<!-- tri:review version="1" scope-hash="a250aa3a01750ab7ba68c5c8bc5bf208ab4e9db62af3f705906868fa9df665a5" reviewed="2026-12-14" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

2026-12-14 — Added guided steps, doctor feature detection, timing checks and a runnable standalone example. The complete test suite passed, including a real host-page drag and a stationary cue outside a side dialog.

2026-12-14 — After correcting the opening sample, 33 tests passed. Inspected the standalone flight and packaged Angular inbox recordings and handed the local usage to Daxur UI. Consumer migration and release remain separate.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
