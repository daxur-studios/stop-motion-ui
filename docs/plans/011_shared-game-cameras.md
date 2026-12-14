---
type: Plan
title: "Share cinematic tools with Triangular games"
description: "Share camera moves and tracking with an existing Triangular game. Keep scene composition in the host, with no engine dependency in the recorder."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/011_shared-game-cameras.md
map_schema: 1
document_id: plan-011
initiative_id: "shared-game-cameras"
performance: []
---

# Plan 011: Share cinematic tools with Triangular games

Status: **done**. Evidence and decisions: [ER 011](/docs/engineering-records/011_shared-game-cameras.md).

<!-- tri:scope -->

## Intended outcome

Share camera moves and tracking with an existing Triangular game. Keep scene composition in the host, with no engine dependency in the recorder.

## Phases and acceptance

- **integration** — Consume the local engine build in the rover. Acceptance: both games use the public helpers, desktop and narrow playground checks pass and the new game exports a narrated MP4.

## Relationships

- related-to: [Plan 010](/docs/plans/010_cinematic-rover.md)
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| integration | done |

<!-- tri:review version="1" scope-hash="816547ccb63217ba609195ddd4c979bbe0aabe0fe254c4c41e7a5461b4eca978" reviewed="2026-12-12" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

2026-12-12 — Both scenes use the shared public helpers. The headless checks and narrated game recording passed. See the paired record for verification limits.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
