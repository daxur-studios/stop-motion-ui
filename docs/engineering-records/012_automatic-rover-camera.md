---
type: EngineeringRecord
title: "Automatic rover camera angles"
description: "Dated decisions, findings and evidence for Automatic rover camera angles."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record_id: er-012
scope_history_schema: 1
plans:
  - /docs/plans/012_automatic-rover-camera.md
performance: []
---

# Engineering Record 012: Automatic rover camera angles

Plan: [PLAN-012](/docs/plans/012_automatic-rover-camera.md).

## 2026-12-12 — Starting

**Goal.** Keep both vehicles visible past a rock outcrop with an optional automatic camera. Preserve manual control and the existing open route.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/012_automatic-rover-camera.md).

## History

**[decision]** Sample known landmarks against explicit scene blockers. Keep manual angles available and report actual visibility separately from the chosen destination.

### 2026-12-12 — Implementation and checks

**[action]** Added an optional rock pass, a higher tracking view, Auto selection and a five-segment recording. The default route stays clear. Both actors supply five landmarks. Auto compares the worse vehicle at the current position and an estimate 1.9 metres ahead, preserving clear views. The render reports the actual angle, transition, framing, landmark fraction and centre sight line. Picking considers the nearest rock. See the [recipe](/demos/occlusion.video.mjs).

**[verification]** The local DemoKit package and Angular playground built. A synthetic sweep over 281 route positions at four aspect ratios reproduced a hidden scout in manual side view and kept every Auto sample clear. Playwright confirmed the blocked scout could not be selected through the outcrop, its tag hid and Auto recovered without moving either vehicle at 1152 and 360 pixels. Manual override with reduced motion worked. The extended arrival check caught an overlap between the high-angle relay caption and the tracking box. The caption now rises above the box with the pin on the lamp.

**[verification]** Final npm run build:playground and queued node playground/check.mjs passed inbox and rover at 1152×800 and 360×800. The additional autonomous drive checked both sampled sight lines on each browser animation callback through arrival, requiring the high angle and no annotation overlap. The narrated take separately demonstrates recovery while paused.

**[verification]** Local CLI doctor for demos/occlusion.video.mjs passed. The queued exclusive Chrome run with local Kokoro produced [the clip](file:///D:/code/stop-motion-ui/artifacts/videos/occlusion/run-Ban67B/demo.mp4) at 1152×720, HEVC/AAC, 21.933 seconds and 821,790 bytes. 457 source images, 658 encoded frames, five narrated segments at 1×. FFprobe and full FFmpeg decode passed. Inspected the contact sheet, transcript, final frame and a crop of 49 consecutive frames covering the camera move. The reveal works and the relay caption clears the box. No controlled timing, physical phone check or human acceptance. No dependencies installed or published.

**[debrief]** Both scenes now switch to a clearer angle when selected obstacles hide a subject. [Listen (0:46)](file:///D:/code/stop-motion-ui/artifacts/speech/er-012-final.m4a) · [WAV](file:///D:/code/stop-motion-ui/artifacts/speech/er-012-debrief.wav)

<details><summary>Script</summary>

> As of December twelfth, twenty twenty six, the game camera can tell when scenery hides the subject. In the rover playground, choose Auto camera and start driving. Watch the camera rise before the scout reaches the rocks. You can also pause behind the outcrop and switch to automatic to bring the scout back into view. In Moon Boop, the tower of cats hid two of the three points we checked on the human. The camera found a front view where all three were clear. The main thing for you to judge is whether the move feels natural. Next, I would try a moving obstacle that crosses the camera briefly. One detail worth knowing is that games choose which objects can block the view. The camera checks a few points on each subject, so a clear result still leaves room for a small edge to be hidden.

</details>

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
