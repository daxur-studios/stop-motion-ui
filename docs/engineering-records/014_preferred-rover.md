---
type: EngineeringRecord
title: "Preferred rover camera"
description: "Dated decisions, findings and evidence for Preferred rover camera."
timestamp: 2026-12-13T00:00:00Z
tags: [engineering-records]
record_id: er-014
scope_history_schema: 1
plans:
  - /docs/plans/014_preferred-rover.md
performance: []
---

# Engineering Record 014: Preferred rover camera

Plan: [PLAN-014](/docs/plans/014_preferred-rover.md).

## 2026-12-13 — Starting

**Goal.** Keep the rover camera close to its preferred side view. Ignore short interruptions, avoid overhead shortcuts and return when the view clears.

**Decision.** Use the existing sibling Triangular build (ER 100). The game knows the path, so chooseDemoShot handles persistence over six samples 200 ms apart for each vehicle independently. DemoFollowCamera handles preference, minimum hold and return in simulation time. Set the live tolerance to zero to avoid double counting the second already in the forecast. The host glides on wall time, including while paused. A manual Auto request while paused evaluates current cover and checks the next stretch of the route before choosing an escape. An automatic return needs both a clear side view now and a clear forecast. Only designated blockers and landmarks are tested.

## History

**2026-12-13 [finding]** A low rear view (20° elevation, −80° yaw) sees along the lane past the rocks even at portrait aspect ratios. Both ends of the return were clear, but a straight orbit briefly hid tyre landmarks. Added a smooth vertical arc during that transition. For traffic the 31° turn keeps the blue truck in view. A 39° fallback helps on narrower canvases. The previous roughly 61° overhead shot is gone. Alternatives must clear the projected bounds, a separation margin and 4.6 seconds of sampled sight lines for this known path.

**[verification]** Swept the local Three.js meshes and director in 40 ms simulation steps at aspect ratios 0.6, 0.8, 1.1, 1.45, 1.75 and 2.15. Every drive went from side to one alternative and back. The quick truck obscured some landmarks for about 0.4 seconds without moving the camera. The rock pass and slower crossing kept all sampled landmarks clear including through the glides. The return starts 9.16–9.52 seconds into the traffic route and 9.64–10.72 seconds into the rock route. A glide can finish after arrival.

**[verification]** Built with npm run build:playground against the local engine. The queued node playground/check.mjs run passed both inbox and rover at 1152×800 and 360×800, including projected labels, blocked clicks, manual override, paused recovery, arrival, replay and return on both routes. Inspected both paused truck screenshots. Browser layout checks do not establish physical phone playback, performance or human visual acceptance.

**[verification]** [Narrated rock pass](file:///D:/code/stop-motion-ui/artifacts/videos/preferred-occlusion/run-TpKM6Z/demo.mp4) recorded as a functional check with Chrome and local Kokoro. 22.13 seconds, 986,057 bytes, 1152×720 HEVC with AAC, 456 source frames and 664 output frames. Verified FFprobe streams, full FFmpeg decode, transcript and 33 sampled frames. Manual side loses the scout and label. Auto recovers them while paused at the rocks, follows from behind, then returns to the side at the relay. No listening test or timing claim.

**[verification]** [Narrated traffic](file:///D:/code/stop-motion-ui/artifacts/videos/preferred-traffic/run-JOtjxS/demo.mp4) on exclusive Chrome with local Kokoro. 15.8 seconds, 861,978 bytes, 1152×720 HEVC with AAC, 380 source frames and 474 output frames. Checked FFprobe streams, full FFmpeg decode, transcript and 40 sampled frames. Side holds through the yellow truck. The 31° turn keeps both rovers visible above the blue truck, which is partly cropped at the bottom. Side returns before arrival. All 14 Stop Motion UI records validate. No new packages, engine edits or releases.

**[debrief]** The rover prefers the side and goes around the rocks. [Listen (0:46)](file:///D:/code/stop-motion-ui/artifacts/speech/er-014-camera.m4a) · [WAV](file:///D:/code/stop-motion-ui/artifacts/speech/er-014-debrief.wav)

<details><summary>Script</summary>

> As of December thirteenth, twenty twenty six, this is the rover camera update. The camera has a favourite view, twenty degrees above the side of the convoy. When the rocks hide the scout, it can swing behind both vehicles at the same height. The yellow truck passes so quickly that the camera stays put. The slower blue truck gives it a reason to turn and rise a little. What I would like you to judge is whether the move back feels natural. It starts after two clear seconds. Next, I would try a route with several obstacles close together. One thing we caught in testing was that both ends of a camera move could look perfect, while a wheel disappeared halfway through. The return from behind the rocks now follows a shallow arc to keep the wheels in sight.

</details>

## 2026-12-13 — Follow-up on clustered traffic

**[finding]** Three fast carriers caused separate brief dips with no camera move. Four closely spaced slow carriers needed just one detour. Two slow carriers followed by a third after a gap exposed a premature return. At aspect 1.45 with carriers starting at X = 4, 7 and 24 m travelling at 1.35 m/s, the director returned at 6.64 s. The third truck started obscuring the scout at 9.48 s, before the three-second minimum shot allowed another move at 9.64 s. The 2.4 s side forecast was shorter than the hold itself.

**[decision]** Cover this with a reproducible simulation using the playground meshes, director and local engine build. Check a return for the same 4.6 s of clearance required of other destinations. Keep a long-gap control so the camera still takes a safe opportunity to return.

**[finding]** A second spacing test with three trucks at 9 m/s showed a separate issue. Fixed-side checks every 10 ms found three dips of about 440 ms with 170–180 ms of clear sight in between. The original 200 ms forecast could miss both gaps and trigger a needless move. With the trucks 3.6 m apart the same test saw one continuous block lasting about 1.14 s. Preserve that distinction with 100 ms forecast spacing and eleven consecutive affected samples per vehicle.

**[verification]** The new test initially reproduced partial cover from 9.28 s to 10.40 s at aspect 0.6. After extending the return check, the tighter fast-truck test still reproduced an unnecessary detour until the sampling change. The final `npm run check:traffic` passed 72 drives across six layouts of moving carriers, six aspect ratios from 0.6 to 2.15 and steps of 40 and 120 ms. Repeating the matrix locally with the step list replaced by `[1000 / 60, 1000 / 30]` passed 72 more drives. These are simulated steps, not measured rendering speeds. All drives kept both projected bounds inside and pitch at or below 39° through the glides. Three distinct fast passes held side. A continuous fast block and four slow trucks each prompted one detour and one return. The unsafe gap held the detour through arrival. The longer gap allowed a return and a second departure. Gaps below 100 ms can still fall between samples. No engine changes.

**[verification]** Rebuilt the playground and ran `npm run check:playground` through the machine queue after both fixes. The traffic matrix and existing Playwright inbox and rover checks passed at 1152×800 and 360×800. The clustered routes run as geometry simulations only. No new video, physical phone check or performance measurement.

## 2026-12-13 — Side-by-side recording

**[decision]** Record the clustered cases as a follow-up to the preferred camera checks. Use the existing game twice in one browser frame, with shared test inputs, separate camera state and a common drive start. Show the measured camera elevation and shot history. Keep this comparison with the playground recipes.

**[action]** Shared four routes between the mesh checks and [comparison page](../../demos/compare.html). Isolated each DemoKit page API in its own object. The normal playground still exposes its API on the window. The [recipe](../../demos/compare.video.mjs) verifies the shot sequences, peak pitch, visibility dip counts and framing from the game’s per-render observations. The displayed history records destinations at the start of glides. The elevation readout follows the camera through the move.

**[verification]** Built the package and playground. Chrome rehearsal at 1280×680 showed three separate dips only on the spaced route, with no camera move. Tight spacing produced a single turn and return. The short gap held the raised view and the long gap allowed a return and a second turn. Both elevations peaked at 31° or lower. CLI doctor passed. The first narrated take (local run-mnHgbV) passed all assertions and decoded fully. Sampled frames and cue timings showed the rise was being described as the camera started to return. Moved that explanation to the start of the drive and used the first visibility dip to cue the next line.

**[verification]** The full playground check passed 72 simulated drives and the existing inbox and rover browser checks at widths 1152 and 360. Rebuilt the playground after the narration change and confirmed the served recipe matched the source. The final exclusive Chrome run of `npm run demo:compare` passed all four routes. Local evidence at `artifacts/videos/compare/run-NOe53f/demo.mp4` is 30.03 s, 1,952,206 bytes, 1280×680 HEVC with eight Kokoro cues mixed to AAC. There were 691 captured and 901 encoded frames. Full audio and video decode passed. Inspected the transcript, audio levels and timings, 30 overview frames, 12 more fast-crossing samples and the closing path labels. The early lift cue now starts at 3.61 s and the second comparison at 15.64 s. Foreground trucks can extend past the lower edge. No listening check, physical phone playback, performance claim or human acceptance.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
