---
type: EngineeringRecord
title: "ASAP canvas recording"
description: "Dated decisions, findings and evidence for ASAP canvas recording."
timestamp: 2026-12-26T00:00:00Z
tags: [engineering-records]
record_id: er-023
scope_history_schema: 1
plans:
  - /docs/plans/023_asap-canvas.md
performance: []
---

# Engineering Record 023: ASAP canvas recording

Plan: [PLAN-023](/docs/plans/023_asap-canvas.md).

## 2026-12-26 — Starting

**Goal.** Run the recording faster than real time and keep the movie at normal speed.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/023_asap-canvas.md).

**Checks.** Verify the exported API on a prepared page and compare it with the previous BSP experiment.

## History

### 2026-12-26 — Canvas driver and Angular trial

The new recordCanvas host API leaves existing recipes alone. The host owns fixed ticks, worker readiness, animations and composition. WebCodecs emits H.264 and FFmpeg copies video while adding optional audio. Capture paces only when capped. A transfer race lost three frames in an early 288-frame test. Detaching the batch before asynchronous copying fixed it. Verify track length and count before publishing a new file.

Package build passed. Running node --test --test-concurrency=1 on tests/record-canvas.test.mjs, tests/stepped-capture.test.mjs and tests/page-frames.test.mjs passed all nine tests including delayed transfer, alternating decoded pixels, timestamps and existing stepped recordings.

BSP used the last successful Angular 22.3.4 Small Worlds build, a styled copy of its live stats DOM, test animations, a Three.js drop fixture and Ribcage with 60 Hz steps. Its regular engine loop was held. Eleven 12-second recordings matched the three reference state hashes and expected frame times. Shared GPU observations at 24 fps were 2.04× serial at 960 × 540, 2.39–3.44× with a physics worker and 3.91–4.09× with a cached panel. At 640 × 360 the cached panel reached 4.76× capture and 4.01× through MP4. A 16 fps experiment reached 5.23× capture. No guaranteed rate. Startup, speech preparation and offline review were separate.

Local only, from BSP with its experimental harness and the recorder worktree as the argument, run `ae queue run --parallel --gpu --label "bsp video asap" -- node artifacts/videos/angular-asap/run.mjs <recorder-root>` and append `small` for the size comparison. The harness and recordings are outside this package. The 540p worker demo triggered regional review. Inspection showed scale marks and landing rings crossing the frame during the tracking shot. Human review pending. Arbitrary DOM, a full engine loop and long recordings remain untested.

### 2026-12-27 — Local merge and five-minute test

**Decision.** Bruno approved merging the demonstrated API. Landed locally at 79bed6b. BSP resolves the package directly from the sibling checkout. Keep existing recipes unchanged.

**Finding.** On one 12-second cached-panel take, 1.22 of 2.03 seconds elapsed waiting for WebCodecs queue space. Frame construction took 24 ms. Deeper queues and forcing a CPU readback gave no dependable win. Queue wait includes pending GPU work. Compositing the scene and HUD onto a 2D output canvas avoided uploading the changing HUD as a WebGL texture. Two paired 540p trials reduced queue waits from 1155 and 1027 ms to 364 and 310 ms. Capture improved from 6.40× and 8.01× to 7.38× and 9.60×. Rebuilding the whole Angular panel each frame instead of caching still cost time, reaching 3.20× and 5.48× with 2D composition. Shared GPU load varied.

**Verification.** One cold run of the merged package recorded 25 repetitions of the same three drops, simulating each anew. At 960 × 540 and 24 fps, 300 seconds took 35.49 seconds to capture, 36.08 through verified MP4 and 39.46 including setup. All 7200 presentation times, live Angular counters and animation samples passed, as did 75 physics hashes. Inspected six decoded frames. Reused the short audio track at the start. No full-game or sustained arbitrary DOM claim. Local only, from BSP run `ae queue run --parallel --gpu --label "bsp video asap" -- node artifacts/videos/angular-asap/run.mjs ../stop-motion-ui long`. The untracked experiment uses a cached panel, a separate worker and a local development build.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
