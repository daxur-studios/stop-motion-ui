---
type: Plan
title: "Local flicker verification"
description: "Review transient disappearances in generated MP4s."
timestamp: 2026-12-20T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/021_local-flicker.md
map_schema: 1
document_id: plan-021
initiative_id: "local-flicker"
performance: []
---

# Plan 021: Local flicker verification

Status: **active**. Evidence and decisions: [ER 021](/docs/engineering-records/021_local-flicker.md).

<!-- tri:scope -->

## Intended outcome

Locate transient surface defects before sharing an MP4. Preserve the global detector, keep paid review separate and leave reference projects untouched.

## Phases and acceptance

- **scan** — Offline scan. Acceptance: Find frame 102 without coordinates and compare against controls and global timing.
- **handoff** — Evidence. Acceptance: Produce highlighted triplets and a verdict, rehearse budgeted review and narrate the comparison.

## Relationships

<!-- Add only links that have a defined relation; omit this placeholder line when there are none. -->
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| scan | done |
| handoff | done |

<!-- tri:review version="1" scope-hash="2f6294f6feccd550ac2baa8ee44b7762b5a460aafb64e1dffb0064eef7f6d727" reviewed="2026-12-20" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="scan" blocks="scan" state="resolved" -->

- [x] Can aligned reversal scores separate movement from disappearing detail?
  - Why it matters: Noise makes automatic review expensive.
  - Next action: Review evidence before adoption.
  - Resolution: The scan distinguished the moving label from the strap. An intentional blink still triggers review.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

Offline scan and optional provider walkthrough verified on 2026-12-20. Human acceptance pending.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
