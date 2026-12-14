---
type: EngineeringRecord
title: "Narrated focus and drag gestures"
description: "Dated decisions, findings and evidence for Narrated focus and drag gestures."
timestamp: 2026-12-14T00:00:00Z
tags: [engineering-records]
record_id: er-017
scope_history_schema: 1
plans:
  - /docs/plans/017_narration-focus.md
performance: []
---

# Engineering Record 017: Narrated focus and drag gestures

Plan: [PLAN-017](/docs/plans/017_narration-focus.md).

## 2026-12-14 — Starting

**Goal.** Replace the prototype's jumps between stills with a visible, repeatable interaction. Bruno liked the guidance but could not see how the actions happened.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/017_narration-focus.md).

**Checks.** Separate browser assertions, decoded footage and viewer review. No performance claims.

## History

The 0.2.0 consumer reconstructs screenshots. Its raw mouse events do not animate the recorder cursor. Target the shared continuous recorder for real movement, keeping screenshot focus useful independently.

## 2026-12-14 — Interactive recording

1. **[decision]** Use `video.focus` for a whole declared segment. Record the lead and any wait for a visible locator in the segment, then delay speech until after the lead. A labelled canvas follows the element and clears on exit. While a modal is open the cursor and canvas share a click-through manual popover. `demo.focus` uses sampled stills. Omit its lead and cleanup steps from GIFs.
2. **[action]** Added a pressed ring, a timed glide while held and release in a finally block. Accept a visible drop locator or the same relative displacement used by the preview. A pre-release assertion can inspect transient state. A release can still change the application after a failed check. Keep demonstrations on safe data.
3. **[action]** Added an interactive [flight fixture](../../examples/flight.html) and [recipe](../../examples/flight.video.mjs). Updated doctor, types, agent skill, README and guidance. Four-model scratch review in `artifacts/videos/gestures/skill-feedback.txt` prompted a locator-first snippet, feature checks, explicit segment ownership, pixel units and a screenshot fallback. The standalone 0.2.0 workaround remains in demos.
4. **[verification]** Built the package and ran `node bin/stop-motion-ui.mjs run examples/flight.video.mjs --out artifacts/videos/gestures --fps 24 --codec h264 --keep-source --json`. First pass run-jaXFhr showed the drag. Corrected the end of the busy flight on the time scale, updated the time during travel and named the new crew member at the end. Final local run-6PToHc was 21.375 s, 537,480 bytes, eight Kokoro clips, H.264/AAC. Full FFmpeg decode passed. Selected 390 px frames show preview, ring, intermediate positions, release, conflict, native dialog, selection, confirmation and final state. The fixture shows the conflict after release. The real Gantt flow opens its dialog on release. No Gantt changes or live run, device playback, listening assessment or performance measurement.
5. **[verification]** The three new browser tests passed. Full suite passed 25/25 in `artifacts/verify/2026-12-14T14-00-51-300Z_4e1411.log`. Includes host-page drag and dialog, speech lead, cleanup, locator movement, offscreen rejection and still/GIF coverage. Skill validation and host doctor passed. All 17 Plan/ER pairs validated after correcting the phase state spelling.
6. **[verification]** New local 0.4.0 archive under `artifacts/videos/gestures/` contains 41 files and 91,576 bytes. SHA256 `1b4d02f79bd1cb8a178bd54f7347031022d17b078e136139c9a94d946b68d4b1`. A direct import of the internal .mjs file bypassed package types. Strict TypeScript checks using the extracted package's public name passed for all three paths. The extracted CLI exported a narrated screenshot MP4 (still/run-1WYW0m). Decoded frames show the box appear, hold and clear. This archive supersedes the pre-gesture candidate in ER 016 for local trials. No publication, commits or consumer installs.

7. **[debrief]** Visible gestures and narration now work together on an interactive flight board. [Listen (0:46)](file:///D:/code/stop-motion-ui/artifacts/speech/er-017-debrief.m4a) · [wav](file:///D:/code/stop-motion-ui/artifacts/speech/er-017-debrief.wav)
   <details><summary>Script</summary>

   > As of December fourteenth, twenty twenty six, this is the Stop Motion U I update on showing people how to do something. The earlier walkthrough guided your eye, but the flight changed position without showing the gesture. The new recording uses a small interactive flight board. Watch the mouse pick up the flight and move it left. A ring shows when the button is down. The next cue explains why Sam is busy. You can then follow the clicks to select Ben and confirm the change. Please check whether you could repeat the action after watching once, especially on a phone. The next step is to try this in the real scheduling application. One thing that is easy to miss is that the older screenshot recorder still cannot show a real drag. The other agent will need the new package and continuous recording.

   </details>

## 2026-12-14 — Walkthrough accepted

Bruno approved the interactive walkthrough and requested commit, push and release of 0.4.0. The phone-width evidence comes from sampled frames. His playback device is unknown. The separate Gantt consumer stayed read-only.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
