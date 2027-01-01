---
type: Plan
title: "Windows context menus"
description: "Implementation goals and acceptance criteria."
timestamp: 2027-01-01T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/030_windows-menus.md
map_schema: 1
document_id: plan-030
initiative_id: "windows-menus"
performance: []
---

# Plan 030: Windows context menus

Status: **active**. Evidence and decisions: [ER 030](/docs/engineering-records/030_windows-menus.md).

<!-- tri:scope -->

## Intended outcome

Show one native context menu beside its target on the inactive desktop. Keep the main client and cursor in the same coordinate system through a batch launch. Exclude global input and custom menu rendering.

## Phases and acceptance

- **capture** — Verify the menu position and the destination of one named action on a synthetic form. Acceptance: reject unsupported or ambiguous targets. Inspect raw and fitted frames.

## Relationships

Extends [batch walkthroughs](028_windows-batch.md).
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| capture | done |

<!-- tri:review version="1" scope-hash="2ac8843f2f33dc691d616165d93298b2eeb6f6fa7e263b3870ee76016ccfdc9b" reviewed="2027-01-01" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="capture" blocks="capture" state="resolved" -->

- [x] The native popup painted and accepted a selection on the inactive desktop.
  - Why it matters: A blank popup could hide the actual choice.
  - Resolution: Verified a native menu command in the synthetic form.
  - Next action: Check a representative app separately before relying on its menu.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

Record dated milestones, evidence and material changes in the linked Engineering Record.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
