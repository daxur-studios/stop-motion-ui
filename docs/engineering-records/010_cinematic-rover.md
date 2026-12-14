---
type: EngineeringRecord
title: "Cinematic rover walkthrough"
description: "Dated decisions, findings and evidence for Cinematic rover walkthrough."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record_id: er-010
scope_history_schema: 1
plans:
  - /docs/plans/010_cinematic-rover.md
performance: []
---

# Engineering Record 010: Cinematic rover walkthrough

Plan: [PLAN-010](/docs/plans/010_cinematic-rover.md).

## 2026-12-12 — Starting

**Goal.** Demonstrate a multi-subject game recording from the existing rover playground.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/010_cinematic-rover.md).

**Checks.** Keep functional, performance and human visual evidence distinct.

## History

2026-12-12 — DemoKit 0.2.0 provides a single-subject camera direction and estimated square. Use host-side framing and annotations to keep both vehicles and tags readable. Keep continuous recording independent of the engine. The shared app registry reports angular-json-missing after the playground move. Use the existing production build and loopback test harness for checks.

2026-12-12 — Straight interpolation cut through the convoy and the original scout lane swapped the subjects' screen order on the turn into chase. Moved the scout to the other lane and interpolated camera bearing, elevation, distance and aim separately. A local projection sweep (artifacts/revamp/sweep.mjs) sampled the three camera moves in both directions at 15 route positions and seven canvas sizes from 290 to 1050 pixels wide. Both vehicle envelopes and estimated label rectangles stayed in bounds and separate. npm run build:playground passed. Browser layout and recording checks follow.

2026-12-12 — Queued playground/check.mjs passed at 1152 and 360 pixels on inbox and rover, including capture routes, both tags, the interrupted camera move, camera changes while paused, the relay label and drive reset. Inspected the two layouts in artifacts/playground-check. The phone arrival marker sits against the first tag. Add space and reduce distance fog for the tall view.

2026-12-12 — Rebuilt after the phone changes. All four queued route and layout cases passed again, including the new reduced motion and marker clearance assertions. The fresh arrival-360.png shows clear separation and both vehicles have better contrast. The agent guide describes the host signals and the playground README links the recipe and camera code.

2026-12-12 — Exclusive Chrome recording with the existing local Kokoro provider completed all five segments. [Rover demo](file:///D:/code/stop-motion-ui/artifacts/videos/rover/run-QECKiA/demo.mp4) has 21.967 seconds of HEVC/AAC at 1152 × 720, 976,669 bytes. FFmpeg fully decoded both streams. Reviewed the transcript, five segment samples and a sheet of 18 transition samples (review/turns.jpg). The recording has 410 source JPEG timestamps and 659 encoded frames. The longest gaps were still holds in the first and last segments. Sampling varied during motion. This is functional evidence only. No listening, physical phone review, performance benchmark or test in an external game. The standalone playground at localhost:4221 served the regenerated rover bundle. No shared host configuration, Triangular package or public recorder change.

2026-12-12 — **[debrief]** Camera moves, tracking and the clear-line-of-sight limitation. [Listen (0:46)](file:///D:/code/stop-motion-ui/artifacts/speech/er-010-debrief.m4a) · [wav](file:///D:/code/stop-motion-ui/artifacts/speech/er-010-debrief.wav)

<details><summary>Script</summary>

> As of December twelfth, twenty twenty six, this is the update on the rover walkthrough in Stop Motion U I. The rover now has a scout. Click either vehicle and both get green tracking boxes with their own name tags. You can swing from the side of the convoy into a chase view, then pull back to see the relay light up when they arrive. The camera can finish moving even if you pause the drive. What needs your eye is whether the pace of those moves gives you enough time to follow both vehicles. The next useful test is to try the same approach in one of your existing games. One detail worth keeping in mind is that a tracking box can be inside the frame while a building hides the vehicle. The playground has a clear route. A game with obstacles will need to check the line of sight as well.

</details>

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
