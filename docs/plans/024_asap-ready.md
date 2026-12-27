---
type: Plan
title: "Frame readiness for ASAP recording"
description: "Use the existing CLI for one timed canvas shot with normal-speed audio and automatic stepped fallback."
timestamp: 2026-12-27T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/024_asap-ready.md
map_schema: 1
document_id: plan-024
initiative_id: "asap-ready"
performance: []
---

# Plan 024: Frame readiness for ASAP recording

Status: **implemented**. Evidence and decisions: [ER 024](/docs/engineering-records/024_asap-ready.md).

<!-- tri:scope -->

## Intended outcome

Use the existing CLI for one timed canvas shot with normal-speed audio and automatic stepped fallback.

## Phases and acceptance

- **capture** — Integrate fixed shots. Acceptance: A complete driver keeps its exact frames. Incompatible pages retain DOM capture and failed steps abort.

## Relationships

Keep schema 1 for page shots. Store the verified H.264 stream as schema 2, preserve speech and review output, and copy matching video without a second lossy encode.
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| capture | done |

<!-- tri:review version="1" scope-hash="bfa11b284b799850d6c9e63adf63056ef0d16a896b765a71fddcdbc15e15727e" reviewed="2026-12-27" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

Implementation and focused checks complete on the task branch. Integration pending review.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
