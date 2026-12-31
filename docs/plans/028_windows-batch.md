---
type: Plan
title: "Windows batch walkthroughs"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-31T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/028_windows-batch.md
map_schema: 1
document_id: plan-028
initiative_id: "windows-batch"
performance: []
---

# Plan 028: Windows batch walkthroughs

Status: **implemented**. Evidence and decisions: [ER 028](/docs/engineering-records/028_windows-batch.md).

<!-- tri:scope -->

## Intended outcome

Show a real folder path, click a trusted local batch file and continue a narrated walkthrough in the new application on the same inactive desktop. Use a private native folder view to avoid shell redirection. Exclude existing sessions and arbitrary desktop recording.

## Phases and acceptance

- **batch** — Add a private folder route and a verified handoff. Acceptance: demonstrate a narrated recording, monitor focus, reject ambiguous targets and check cleanup.

## Relationships

Extends [inactive Windows capture](026_background-windows.md).
<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| batch | done |

<!-- tri:review version="1" scope-hash="a8718f565a86431a2f07607f47955ed271443bdc42b2cf596cd7ec8128f29aac" reviewed="2026-12-31" reviewer="agent" -->
<!-- tri:item id="Q1" kind="intent" applies-to="batch" blocks="batch" state="resolved" -->

- [x] Can a short-lived launcher exit before the application is ready?
  - Why it matters: The recorder must follow the expected program even if the shell exits first.
  - Next action: Test each trusted script on its intended host.
  - Resolution: A detached child was verified by its job membership, executable path and captured application state.
    <!-- /tri:item -->
    <!-- /tri:review -->

## Delivery progress

The owner accepted the synthetic walkthrough. See the linked record for verification and limits.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
