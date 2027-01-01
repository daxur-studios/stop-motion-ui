---
type: EngineeringRecord
title: "Windows context menus"
description: "Dated decisions, findings and evidence for Windows context menus."
timestamp: 2027-01-01T00:00:00Z
tags: [engineering-records]
record_id: er-030
scope_history_schema: 1
plans:
  - /docs/plans/030_windows-menus.md
performance: []
---

# Engineering Record 030: Windows context menus

Plan: [PLAN-030](/docs/plans/030_windows-menus.md).

## 2027-01-01 — Starting

**Goal.** Inspect a native context menu on the private desktop.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/030_windows-menus.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

**[finding]** The adapter sends left clicks or button activation. Its batch canvas centers clients with dark blue padding. It has no path to capture a native popup.

## 2027-01-01 — Native menu capture

- **[finding]** At 150% scaling a synthetic legacy client painted 641 by 321 pixels into a 961 by 481 capture. Matching the window DPI context restored the bottom-right corner. Normal canvas padding is a separate effect.
- **[decision]** Read the native popup and command rectangles on the inactive desktop. Reject multiple popups, menus outside the client, stale captures and ambiguous or disabled commands. Verify the highlighted command before sending Enter.
- **[verification]** Windows batch and packaged examples passed. Corrected the test launcher title and reran both menu tests with OCR enabled. Verified the final command, read-only result and fitted cursor. A 33-second comparison replay showed the menu offset by three pixels from the target. The foreground observer recorded no desktop switches or focus changes during capture.
- **[limits]** Custom menus, nested menus and arbitrary third-party apps remain unverified.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
