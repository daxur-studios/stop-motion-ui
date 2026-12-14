---
type: Plan
title: "Preferred rover camera"
description: "Keep the rover near its preferred side view, ignore subsecond crossings and return after two clear simulation seconds. Keep the predictive glide and cap the fallback at 45 degrees."
timestamp: 2026-12-13T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/014_preferred-rover.md
map_schema: 1
document_id: plan-014
initiative_id: "preferred-rover"
performance: []
---

# Plan 014: Preferred rover camera

Status: **done**. Evidence and decisions: [ER 014](/docs/engineering-records/014_preferred-rover.md).

<!-- tri:scope -->

## Intended outcome

Keep the rover near its preferred side view, ignore subsecond crossings and return after two clear simulation seconds. Keep the predictive glide and cap the fallback at 45 degrees.

## Phases and acceptance

- **follow** — Apply the engine controller. Acceptance: verify both crossings and the rock route at wide and narrow widths, including pause, replay, manual override and return. Inspect a narrated recording.

## Relationships

- related-to: [Plan 013](/docs/plans/013_moving-obstacles.md)
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| follow | done |

<!-- tri:review version="1" scope-hash="d8d8d6020875f74f45628412068677b9e2cd123a77e6992c571bb2cf1a58e101" reviewed="2026-12-13" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

2026-12-13 — Complete. Both routes returned to the side in the geometry sweep and browser checks. Reviewed both narrated recordings. See ER 014 for the transition correction, evidence and limits.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
