---
type: Plan
title: "ASAP canvas recording"
description: "Record stepped canvas frames as quickly as the host and encoder allow, with normal playback."
timestamp: 2026-12-26T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/023_asap-canvas.md
map_schema: 1
document_id: plan-023
initiative_id: "asap-canvas"
performance: []
---

# Plan 023: ASAP canvas recording

Status: **implemented**. Evidence and decisions: [ER 023](/docs/engineering-records/023_asap-canvas.md).

<!-- tri:scope -->

## Intended outcome

Offer an opt-in recorder for prepared Chromium pages that advances only when the game and encoder are ready. Preserve frame count, simulation steps and normal speed at playback. Keep ordinary DOM recording and playback controls unchanged.

## Phases and acceptance

- **canvas** — Export a typed ASAP API. Acceptance: verify delayed host steps, batch boundaries, optional pacing, cleanup, exact timestamps and decoded content.
- **angular** — Test a real BSP Angular panel during Ribcage drops. Acceptance: compare physics, capture and time through MP4. Check the output and request visual review.

## Relationships

[Plan 022](022_stepped-capture.md) covers the existing screenshot path.
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| canvas   | done    |
| angular  | done    |

<!-- tri:review version="1" scope-hash="e53fb5a589b0fd6259b2f2d7bd9756c9ad100fa6259be617318304b20c8b3867" reviewed="2026-12-26" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="canvas" blocks="canvas" state="resolved" -->

- [x] Should the recorder guess a maximum physics rate?
  - Why it matters: a physics estimate cannot account for rendering or encoding.
  - Next action: review the measured playback with Bruno.
  - Resolution: await the driver and encoder, with an optional upper bound on average speed.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

Record dated milestones, evidence and material changes in the linked Engineering Record.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
