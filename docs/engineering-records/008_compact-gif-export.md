---
type: EngineeringRecord
title: "Compact GIF export for screenshot demos"
description: "Dated decisions, findings and evidence for Compact GIF export for screenshot demos."
timestamp: 2026-12-01T00:00:00Z
tags: [engineering-records]
record_id: er-008
scope_history_schema: 1
plans:
  - /docs/plans/008_compact-gif-export.md
performance: []
---

# Engineering Record 008: Compact GIF export for screenshot demos

Plan: [PLAN-008](/docs/plans/008_compact-gif-export.md).

## 2026-12-01 — Starting

**Goal.** Package silent, captioned screenshot GIFs as a Stop Motion UI export option.

## History

### 2026-12-01

- **[finding]** The local mock deployment exported as three frames and 24,133 bytes with cursor jumps, or nine frames and 28,209 bytes with cursor motion. Both decoded to 7.2 seconds. Regenerate the local mock with `python artifacts/gif-export-spike/make_deployment_gifs.py`.
- **[decision]** Reuse the installed Sharp dependency for screenshot composition and per-frame GIF delays. Keep caption and hold overrides with their screenshot steps so a retained scenario can be rendered again.
- **[action]** Added the installed CLI GIF option, per-step recipe metadata, a packaged example, and GIF instructions in the CLI guide and adoption skill.
- **[verification]** The full Node suite passed all 14 tests through the machine queue. The GIF test verified marked step selection, baked caption pixels, per-frame holds, cursor frames, legacy captures and overwrite protection.
- **[verification]** Built the tarball with `npm pack` and installed it in a fresh consumer. The packaged example produced a 68,830-byte GIF with three frames over 6.4 seconds with FFmpeg unavailable and a speech provider configured to throw if called. Exporting the retained capture without Chromium produced a 71,634-byte GIF with nine frames and the same duration. FFprobe verified the frame count and duration, and Pillow verified individual holds.
- **[finding]** The remote default branch is `main`. At review, the local branch already contained three presenter and dialogue commits beyond the remote. Live Azure capture and playback in the work destination remain pending.

- **[debrief]** GIF export implementation and commit review. Local artifacts are [AAC (0:46)](../../artifacts/speech/er-008-debrief.m4a) and [WAV](../../artifacts/speech/er-008-debrief.wav). Regenerate from the script below with `ae speech generate`.

  > As of December first, compact GIF export is implemented in Stop Motion UI. A screenshot recipe can mark the steps to keep, give each one a caption, and control how long it stays on screen. The cursor jumps by default. Three intermediate frames are available when the movement helps explain the action. The exporter uses the image encoder the package already ships with, so there are no added dependencies. All fourteen tests passed, and I verified the example from a fresh installation of the package. The bundled skill explains how to capture and rerender. The work project and live Azure deployment still need a check. Before publishing, review the three earlier local commits, because the remote branch is called main and a push from this checkout would include those commits too.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
