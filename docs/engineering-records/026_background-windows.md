---
type: EngineeringRecord
title: "Background Windows walkthroughs"
description: "Dated decisions, findings and evidence for Background Windows walkthroughs."
timestamp: 2026-12-30T00:00:00Z
tags: [engineering-records]
record_id: er-026
scope_history_schema: 1
plans:
  - /docs/plans/026_background-windows.md
performance: []
---

# Engineering Record 026: Background Windows walkthroughs

Plan: [PLAN-026](/docs/plans/026_background-windows.md).

## 2026-12-30 — Starting

**Goal.** Let an agent record a classic Windows application without changing the input desktop.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/026_background-windows.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

**2026-12-30 [decision]** Use the existing screenshot manifest and speech pipeline. Keep the Windows worker in the package, compile on demand and fail closed. A previous experiment showed that an accessibility button proxy can require foreground input.

**2026-12-30 [finding]** Checking another process's thread desktop was unreliable. Enumerate the explicit private desktop handle, filter by the launched process and client size, and recheck the worker desktop and target ownership before input. Windows creates zero-area helper windows.

**2026-12-30 [verification]** A Windows CLI capture drove a synthetic owner-drawn roster and modal. An independent foreground observer saw zero changes across 282 samples. An agent then used screenshots to author a five-step recipe. The narrated run produced 438 frames at 30 fps with five AAC-mixed clips, selected the expected Friday duty and closed its dialog. Local flicker scan returned no alerts. Across 21,174 samples, other applications changed foreground but neither target nor worker took focus, and no desktop switches were observed. This establishes behavior on the test machine only. No production application was exercised.

**2026-12-31 [verification]** The packaged parcel example passed the inactive-desktop check, nested painted control, exact captions, owned dialog and odd-size padding. Tests verified process exit after success, a disabled button, a no-change timeout and abort. Decoded consecutive roster frames showed the arrow crossing the window and reaching Next before the sheet changed. Human acceptance pending.

**2026-12-31 [verification]** After integrating the latest voice and cursor work, the package build and Windows recipe doctor passed. Three browser cases failed or timed out in the initial concurrent run. The complete Node test set passed in two groups with one file at a time (83 passed, one pre-existing skip). TypeScript 7 passed using a local config extending the capture project with existing Node declarations from a previous consumer rehearsal and a typed Windows recipe. The standalone project config lacks installed Node declarations on this machine. No dependencies changed.

**2026-12-31 [fix]** Visible helper windows with positive client area could be mistaken for the main form before it appeared or counted alongside it. Filter small or non-activating tool surfaces as described in the [Windows guide](/docs/agent-cli.md#background-windows-demos). Keep owned dialogs, process checks and inactive desktop checks separate. Ambiguous main windows now report class, size and style flags without window titles.

**2026-12-31 [verification]** The original worker failed on synthetic helper windows. The updated parcel test completed the OCR walkthrough with a 20×20 popup and a 120×90 non-activating tool window, then rejected a second ordinary 64×64 root in a separate run. The foreground observer saw no switches or focus changes in 876 samples during the Windows tests. The build, TypeScript 7 and doctor passed. The full Node suite with TEST_WINDOWS_OCR=1 passed 86 tests with one skip. Actual system input indicators on other machines remain unverified.

**2026-12-31 [follow-up]** The childless filter missed a 50×50 UAC Input Indicator. A synthetic popup with a child and the reported class and styles reproduced the conflicting candidates. Match the unowned, borderless popup by exact class and overlay flags even with a child. The OCR walkthrough passed while the ordinary second root and variants with a different class or style still stopped. The monitor observed no foreground changes or desktop switches over 1,086 samples. Build, doctor, TypeScript 7 and the full Node suite with TEST_WINDOWS_OCR=1 passed (86 passed, one skipped). Retesting on the affected machine remains open.

**2026-12-31 [fix]** An otherwise valid main form with an invisible 0×0 owner timed out before its first frame. Recognize a captioned form only when the owner is unowned and enumerated in the same process on the private desktop. Exclude standard dialog windows. Count competing candidates and keep checking the main handle and dialog relationship before input.

**2026-12-31 [verification]** The synthetic case timed out with the old worker. With the change the Windows tests completed a direct walkthrough including a dialog, rejected duplicate forms and visible, nonzero-width and nested owners, and passed the ordinary batch handoff. One batch run stopped at a process image query with Win32 error 5 and passed on retry. The cause remains unknown. A separate eight-step batch walkthrough into a synthetic app with an invisible 0×0 owner completed OCR selection and a modal round trip. No foreground changes or desktop switches occurred in 540 samples during that walkthrough. Other machines remain unverified.

**2027-01-01 [fix]** The previous test expected a timeout for a visible 0×0 owner. A window can carry the visible flag while occupying no space. Check the owner's full rectangle independently of that flag. The captured form still has to be visible and captioned. Keep the same process, desktop, ownership, dialog and ambiguity checks.

**2027-01-01 [verification]** All nine focused Windows tests passed with OCR enabled. Both visibility variants completed the dialog walkthrough and rejected duplicate forms and owners with nonzero width. A separate synthetic batch rehearsal opened a movable MDI child, repositioned it, selected text by OCR and verified details in a dialog. The observer saw no foreground changes or desktop switches in 1,728 samples during the rehearsal. Package build, doctor and TypeScript 7 passed. Other applications remain unverified.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
