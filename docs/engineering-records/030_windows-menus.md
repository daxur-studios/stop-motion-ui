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

## 2027-01-01 — Menus crossing the client boundary

- **[finding]** The original containment guard rejected a 405-pixel popup on a 310-pixel synthetic client. The guard ran after menu discovery.
- **[decision]** Expand the bitmap to include the verified native popup. Keep input and OCR in main-client units. Reuse the maximum extents per process for all its replay frames and transform each click against its preceding frame. Limit combined dimensions to 4096. Nested and custom menus remain unsupported.
- **[verification]** The 17-second narrated batch replay selected command 18 on a 321-pixel client at y=637. Inspected the exported arrow, full menu and resulting status. No flicker detected across 408 frames. The observer saw no test foreground events or desktop switches.
- **[finding]** One separate batch launch failed with Win32 error 5 during a child image query. The cause was not established. Recheck for a terminated child on that same handle before reporting an error. Live process denials still fail closed.
- **[verification]** All 14 Windows tests passed with OCR enabled, including direct and batch overflow, synthetic offsets on opposing sides, denied handle and denied image queries. The package build, packaged documentation test and TypeScript check passed. External app behavior remains unverified.

## 2027-01-01 — Application-positioned menus

- **[finding]** The previous recorder rejected a valid native popup when its corner was more than 16 pixels from the right-click. Reproduced this on the private desktop with the parcel fixture in offset mode.
- **[decision]** Accept the measured location independent of click distance. Keep the app and thread checks, stable pixels, menu readiness, exact enabled command and highlighted-item checks. Verify the selected record in the recipe.
- **[verification]** With the same fixture the recorder opened menus on opposite sides of the click, selected both commands and verified both resulting status messages. The replay cursor matched the original click and measured command centers. Six menu tests with OCR enabled where applicable, the package documentation check and the TypeScript check passed.

## 2027-01-01 — Native submenus

- **[decision]** Follow native submenu handles from root to active popup. Keep every level in the capture bounds. Expose the active level for OCR, distinguish branch opening from command invocation, and verify the same application thread and the highlighted item.
- **[verification]** Focused Windows checks with OCR passed a two-level batch launch near the screen edge and a three-level selection with repeated captions across levels. Same-level duplicates, disabled branches and wrong-level choices were rejected. An initial edge test caught a missing parent in the union of rectangles, corrected before replay.
- **[verification]** Inspected a 17.8-second narrated batch replay of Service, Delivery and Overview. The final status confirmed the deepest choice. The monitor recorded no test foreground events or desktop switches. TypeScript and package build passed. Wider Windows suite pending at handoff. Custom menus and other applications remain unverified.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
