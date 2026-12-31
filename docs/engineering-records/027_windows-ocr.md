---
type: EngineeringRecord
title: "Windows OCR targeting"
description: "Dated decisions, findings and evidence for Windows OCR targeting."
timestamp: 2026-12-31T00:00:00Z
tags: [engineering-records]
record_id: er-027
scope_history_schema: 1
plans:
  - /docs/plans/027_windows-ocr.md
performance: []
---

# Engineering Record 027: Windows OCR targeting

Plan: [PLAN-027](/docs/plans/027_windows-ocr.md).

## 2026-12-31 — Starting

**Goal.** Let agents select painted text on an inactive desktop with no fixed position.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/027_windows-ocr.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

**2026-12-31 [decision]** Compile OCR into the worker only on request. Inbox Windows metadata and completion callbacks avoided the prototype's extra SDK requirement. Recognize only the current client and keep words in memory. Require a unique exact match and a result predicate. Recheck window and pixels before input. Matching cannot guarantee recognition accuracy or prevent a race after the check.

**2026-12-31 [verification]** A background capture with a synthetic scheduling grid matched the same duty and read 19:20 UTC using the packaged grid example at two different positions. A third layout with a duplicate inside the target block stopped at selection. An independent observer counted 1,170 foreground samples, one external focus change, zero worker or fixture activations and zero desktop switches. This exercise used an adapted recipe, with no model in the loop. The target legacy application and other Windows environments remain untested.

**2026-12-31 [verification]** Package build, recipe doctor with windowsOcr, record checks and TypeScript 7 passed. The local type check extended the capture project with existing Node declarations and a typed recipe. The full Node suite ran in two groups with TEST_WINDOWS_OCR=1 (86 passed, one skipped). This covered the packaged file list, target rejection, caption and legacy point paths, and the OCR parcel walkthrough. No new media render of the scheduling recipe was reviewed.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
