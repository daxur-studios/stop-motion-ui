---
type: EngineeringRecord
title: "Local flicker verification"
description: "Dated decisions, findings and evidence for Local flicker verification."
timestamp: 2026-12-20T00:00:00Z
tags: [engineering-records]
record_id: er-021
scope_history_schema: 1
plans:
  - /docs/plans/021_local-flicker.md
performance: []
---

# Engineering Record 021: Local flicker verification

Plan: [PLAN-021](/docs/plans/021_local-flicker.md).

## 2026-12-20 — Starting

**Goal.** Find transient defects without author-supplied coordinates before sharing a video.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/021_local-flicker.md).

**Checks.** See the measurements below.

## History

### 2026-12-20

**[finding]** The original global scan missed the known disappearance at 3.400 s. Its peak was 0.71% at 64.367 s. Ranking aligned high-contrast reversals alone put pointer motion in all five top spots. A surrounding-color test removed these, but a 4 px search still ranked a changing gauge first.

**[decision]** Seed overlapping 12 × 12 windows every six pixels from strong changes. Fit a symmetric integer translation up to three pixels per frame on the surrounding ring. Require a high-contrast return, filled-in neighbors on opposite sides and at least five solid 2 × 2 blocks. Suppress nearby duplicates and retain eight examples. Favor precision for disappearing details. This can miss speckles, appearing objects, longer defects and changes during acceleration. Keep the existing flash check and let callers opt into local review.

**[verification]** Package build and 10 focused tests passed. Set ROVER_FLICKER_VIDEO to the private original (SHA-256 prefix 8886cdb08c16), then run `node --test tests/flicker.test.mjs tests/regions.test.mjs`. Without that file only the original regression skips. Two of two planted disappearances detected. One of five compressed negative controls alerted (intentional blink), with no local alerts for ordinary movement, fade, cut or pointer. Mocked disagreement and provider failure preserved the hold.

**[finding]** Local only, regenerate by running `check-flicker <clip> --regions --out <fresh-dir>` per file. The 2,353-frame original produced 17 qualifying windows. All eight retained samples visibly lost a strap (frames 102, 138, 1768, 1783, 1792, 1829, 1843, 1990). The tracked 55-frame strap clip flagged relative frame 14, its label control had no local alerts. Focus and gesture walkthroughs (236 and 513 frames) produced no local alerts. The global gesture peak was 91.62%. These are development cases with incomplete ground truth. Eight visible hits do not establish recall or general precision.

**[verification]** Single exclusive comparison on the 78.43 s recording using checkFlicker with defaults then regions and PNG output took 9.518 s and 16.794 s. System CPU utilization was approximately 100% and 96%, so these are noisy observations. The final refactor moved seed binning into the scanner and shortened small crop labels. No performance budget established.

**[verification]** Authorized Gemini Decision 2 review via the example in agent-cli.md. The full game-3d preset plus instability question returned ship (94.9%) and no instability. Three automatically chosen crops returned yes at frames 1792, 102 and 1990 (94.4%, 93.7%, 64.1%). Full call $0.0023149 plus $0.0003564 for images, total $0.0026713. These are model scores and reported costs. The adapter adds no credential, billing or retry logic. The 32.167 s narrated reconstruction had zero global or local alerts across 965 frames. Checked the encoded slides and transcript. Human review pending.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
