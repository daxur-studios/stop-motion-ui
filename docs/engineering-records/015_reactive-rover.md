---
type: EngineeringRecord
title: "Reactive rover camera"
description: "Dated decisions, findings and evidence for Reactive rover camera."
timestamp: 2026-12-13T00:00:00Z
tags: [engineering-records]
record_id: er-015
scope_history_schema: 1
plans:
  - /docs/plans/015_reactive-rover.md
performance: []
---

# Engineering Record 015: Reactive rover camera

Plan: [PLAN-015](/docs/plans/015_reactive-rover.md).

## 2026-12-13 — Starting

**Goal.** Follow both rovers using current sight lines alone. Keep the preferred side view through brief crossings and recover from sustained cover without climbing overhead.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/015_reactive-rover.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

1. **[decision]** Use the local Triangular DemoFollowCamera and current mesh sight lines. Keep route timing in the playground. Test repeatable unannounced braking alongside existing predictive traffic.

2. **[finding]** Scoring the exact orbit alone left the scout partially covered for 3.04 s at aspect 0.6 with 40 ms steps. At aspect 2.15 a small turn still left 2.64 s of partial cover. The target could be clear at selection and obstructed by the time the glide finished.
3. **[action]** In live mode score the least visible vehicle at each framed eye. Slightly penalise a new detour if shifting the eye two metres either way at the base scale clips a sight line. Scale this offset with camera distance. Keep actual current and preferred visibility unpenalised. At 40 ms the same cases cleared in 2.00 s and 1.72 s respectively including the initial one-second delay.
4. **[verification]** The traffic suite passed 72 predictive and 36 live simulations using six aspect ratios and 40/120 ms steps. It independently checks the off-screen side view, delay, clearance, pitch through glides, cooldown and framing. A four-second simulated pause during cover leaves the delay intact. Maximum permitted pitch was 39.01°. These finite fixtures cannot guarantee visibility against arbitrary new obstacles.
5. **[verification]** Built package and playground. CLI doctor passed. Recorded npm run demo:live in Chrome through the exclusive machine queue with eight local Kokoro clips. Local artifacts/videos/live/run-OhmtRh/demo.mp4 is 28.90 s, 1,820,738 bytes, 1280×680 HEVC with AAC, 726 source and 867 encoded frames. Both pairs passed the recipe assertions including the 31° ceiling, delay and return. FFprobe and full FFmpeg decode passed. Inspected 29 sampled frames and the second crossing at 21.55 s, checked the transcript and audio levels (peak −3.9 dB). Foreground trucks can extend below the frame. No listening, phone playback, performance or human acceptance check.
6. **[verification]** Full playground check passed for inbox and rover at 1152×800 and 360×800. A separate Chrome rehearsal on port 4241 exercised both comparison recipes with ordinary clicks and verified replay starts from the side. First queue ticket ended on a database lock before launch. Retried after checking queue status. Fast cover lasted 0.44 s, the brake caused 1.85 s of partial cover and the following truck delayed return from 7.34 to 8.74 simulation seconds.
7. **[debrief]** Live camera recovery and return timing. [Listen (0:46)](file:///D:/code/stop-motion-ui/artifacts/speech/er-015-live.m4a) · [wav](file:///D:/code/stop-motion-ui/artifacts/speech/er-015-debrief.wav)
    <details><summary>Script</summary>

    > As of December thirteenth, twenty twenty six, this is the live rover camera update for Stop Motion U I. The camera now handles a truck that brakes without warning. It holds the side view through a quick crossing, waits one second if the truck stays in the way, then moves to see both rovers. On narrow screens the first version could pick a view that barely cleared the truck. Checking a little to either side fixed that in the tests. When you watch the comparison, look at the second drive. The extra truck on the right delays the return. See whether the wait feels natural to you. Next I would try a moving obstacle in a playable game. One thing to remember is that the one second controls when the camera starts moving. The glide itself takes a little longer.

    </details>

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
