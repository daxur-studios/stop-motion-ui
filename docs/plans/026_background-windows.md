---
type: Plan
title: "Background Windows walkthroughs"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-30T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/026_background-windows.md
map_schema: 1
document_id: plan-026
initiative_id: "background-windows"
performance: []
---

# Plan 026: Background Windows walkthroughs

Status: **implemented**. Evidence and decisions: [ER 026](/docs/engineering-records/026_background-windows.md).

<!-- tri:scope -->

## Intended outcome

An agent can inspect and drive a fresh, trusted classic Windows application on an inactive desktop, then replay its screenshots with simulated pointer movement and speech. Never activate a window on the input desktop or fall back to global input. Attaching to existing windows, real-time video, GPU surfaces and arbitrary multi-process applications are outside scope.

## Phases and acceptance

- **capture** — Launch and contain the process, observe its client and interact with native buttons, custom controls and owned dialogs. Acceptance: Windows tests exercise input, error paths and cleanup.
- **delivery** — Connect the public recipe, doctor and renderer. Acceptance: an agent produces a narrated MP4 from a synthetic application while an independent monitor checks focus.

## Relationships

Uses the common scenario in [ADR 001](../adr/ADR-001-dual-capture-backends.md).
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| capture | done |
| delivery | done |

<!-- tri:review version="1" scope-hash="460e16aa8c0ad49049c534b77712366d80e0cb9d02b59eff4d9fa6812e354d4e" reviewed="2026-12-31" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="capture" blocks="capture" state="resolved" -->

- [x] Can an inactive application respond to clicks without desktop-wide input?
  - Why it matters: A fallback to real input would interrupt other work.
  - Next action: Validate each new application on disposable data before adoption.
  - Resolution: Verified on two synthetic applications. The adapter targets window handles and stops on unsupported input.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

Both phases passed on Windows. See the linked record for limits and outstanding human review.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
