---
type: Plan
title: "Windows OCR targeting"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-31T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/027_windows-ocr.md
map_schema: 1
document_id: plan-027
initiative_id: "windows-ocr"
performance: []
---

# Plan 027: Windows OCR targeting

Status: **implemented**. Evidence and decisions: [ER 027](/docs/engineering-records/027_windows-ocr.md).

<!-- tri:scope -->

## Intended outcome

Let Windows demo recipes inspect painted words locally and single-click an exact, unique match in the current frame. The recipe supplies domain checks. Support inactive desktop capture only.

## Phases and acceptance

- **ocr** — Add optional OCR to the existing worker and recipe. Acceptance: exercise a moving target and reject ambiguous or stale input. Keep caption and point workflows independent of OCR.

## Relationships

Extends [background Windows capture](026_background-windows.md).
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| ocr | done |

<!-- tri:review version="1" scope-hash="4e870fd6dc49174b6ab1e96ef6d2eec2831dc751901d3f37f4cb94b76aaa99fa" reviewed="2026-12-31" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="ocr" blocks="ocr" state="resolved" -->

- [x] Can a recipe handle repeated names without fixed points?
  - Why it matters: The wrong row can select a different record.
  - Next action: Check the real client on disposable data.
  - Resolution: Both synthetic layouts passed. A repeated match in one block stopped input.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

The synthetic exercise passed. See the linked record for deployment limits.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
