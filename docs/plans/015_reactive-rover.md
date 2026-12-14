---
type: Plan
title: "Reactive rover camera"
description: "Follow both rovers using current sight lines alone. Keep the preferred side view through brief crossings and recover from sustained cover without climbing overhead."
timestamp: 2026-12-13T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/015_reactive-rover.md
map_schema: 1
document_id: plan-015
initiative_id: "reactive-rover"
performance: []
---

# Plan 015: Reactive rover camera

Status: **done**. Evidence and decisions: [ER 015](/docs/engineering-records/015_reactive-rover.md).

<!-- tri:scope -->

## Intended outcome

Follow both rovers using current sight lines alone. Keep the preferred side view through brief crossings and recover from sustained cover without climbing overhead.

## Phases and acceptance

- **live** — Compare fast and braking traffic with no trajectory input to the camera. Acceptance: verify one second of tolerance, delayed return, repeat cover, pause, replay, framing and pitch across viewport shapes. Keep the predictive examples passing and inspect a narrated comparison.

## Relationships

- related-to: [Plan 014](/docs/plans/014_preferred-rover.md)
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| live | done |

<!-- tri:review version="1" scope-hash="28d2b988e36d058c24696cb84531562fac13fe0222c51fd59b82d0c2c827f3af" reviewed="2026-12-13" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

2026-12-13 — Complete. The geometry sweep, browser checks, replay and narrated live comparison passed. See ER 015 for the clearance correction and evidence limits.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
