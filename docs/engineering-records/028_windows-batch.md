---
type: EngineeringRecord
title: "Windows batch walkthroughs"
description: "Dated decisions, findings and evidence for Windows batch walkthroughs."
timestamp: 2026-12-31T00:00:00Z
tags: [engineering-records]
record_id: er-028
scope_history_schema: 1
plans:
  - /docs/plans/028_windows-batch.md
performance: []
---

# Engineering Record 028: Windows batch walkthroughs

Plan: [PLAN-028](/docs/plans/028_windows-batch.md).

## 2026-12-31 — Starting

**Goal.** Follow a local batch launch from a private folder view to one new application.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/028_windows-batch.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

**2026-12-31 [decision]** Use a native folder view restricted to the configured route. Avoid starting the system file manager, which can redirect to an existing desktop. A batch is trusted code and can affect shared files and services. Restrict target discovery to the private job and intended image path.

**2026-12-31 [verification]** A real batch file started a synthetic desktop application and exited. The recorder continued in the new process on the same inactive desktop. The first capture found 188 OCR words and opened the expected read-only details. The narrated rehearsal rendered 1,032 frames in 34.4 seconds with eight speech clips. The independent observer saw no foreground changes or desktop switches in 16,812 samples. The flicker scan reported no spikes. Decoded frames showed the arrow reaching the folder and script before the transitions. The owner accepted the private browser walkthrough.

**2026-12-31 [verification]** Package build, TypeScript 7 with local Node declarations, batch recipe doctor and all Node test files with TEST_WINDOWS_OCR=1 passed (89 passed, one existing skip). Tests covered the packaged recipe, script execution count, rejected shortcuts, wrong executable path, duplicate targets, nonzero exit, absent target, cleanup, OCR and modal interaction. No external desktop application or other Windows configuration was tested.

**2026-12-31 [diagnostics]** A disposable worker that simulated a denied child handle previously returned only `Access is denied`. The CLI now identifies the batch child, its PID, `OpenProcess` and Win32 error 5 at the launch step. A real invalid executable reported the direct application and `CreateProcess`. A script returning 5 still reported a batch exit code. The error field excluded application paths and arguments. No privileges or desktop permissions changed.

**2026-12-31 [verification]** Package build, TypeScript 7, doctor and a batch capture into the synthetic application passed. The capture found 188 OCR words and the observer recorded zero focus changes or desktop switches across 366 samples. Across all Node test files with OCR enabled, 89 passed and one was skipped after reruns. The browser cursor dwell assertion also failed on the unchanged base and passed in the combined run. Both Windows examples timed out when run together in that run and passed separately with unchanged timeouts. The simulated denial does not establish the cause on another machine.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
