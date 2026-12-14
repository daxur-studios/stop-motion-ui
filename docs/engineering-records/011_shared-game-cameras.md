---
type: EngineeringRecord
title: "Share cinematic tools with Triangular games"
description: "Dated decisions, findings and evidence for Share cinematic tools with Triangular games."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record_id: er-011
scope_history_schema: 1
plans:
  - /docs/plans/011_shared-game-cameras.md
performance: []
---

# Engineering Record 011: Share cinematic tools with Triangular games

Plan: [PLAN-011](/docs/plans/011_shared-game-cameras.md).

## 2026-12-12 — Starting

**Goal.** Share camera moves and tracking with an existing Triangular game. Keep scene composition in the host, with no engine dependency in the recorder.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/011_shared-game-cameras.md).

The two hosts use different target spaces. Share camera interpolation and projection, keeping labels, timing, controls and game rules with the host.

## History

### 2026-12-12 — Integration and checks

The rover now consumes the two public DemoKit exports from a rebuilt local Triangular package (still marked 0.2.0). Tested an older 0.2.0 in an isolated copy of the preparation step. It produced the explanatory stub for the game. No install, publication or engine dependency in the recorder.

The original extraction inverted the screen Y extrema. The first projection checks caught absent rectangles. After the fix, the local sweep against the built entry checked two vehicle envelopes and estimated tag placement at seven sizes, fifteen positions, six changes and thirteen samples per change. All 8,190 samples passed. The first queued build request hit a database lock. The retry of `npm run build:playground` and all four headless `node playground/check.mjs` cases passed at widths 1152 and 360. No physical phone or performance measurement.

### 2026-12-12 — Narrated capture

Ran the app-owned `moon-boop-camera.video.mjs` recipe with the local 0.4.0-dev.0 recorder and four Kokoro clips. It selected the collector with a paced canvas click, followed the lift and switched focus after a verified human care event. All six cats remained stacked. Local output lives under `artifacts/videos/moon-boop/run-u8f5h0/`. The recipe uses the host’s existing 0.3.0 definition helper. The 17.267 s MP4 contains HEVC and AAC, 1360 × 880, 815,954 bytes. FFmpeg decoded both streams without errors. Inspected the contact sheet, the final framing and 16 samples through the lift and handoff. No listening check, device acceptance, occlusion guarantee or performance claim.

**[debrief]** Shared camera and projection tools applied to Moon Boop. [Listen (0:50)](file:///D:/code/stop-motion-ui/artifacts/speech/er-011-final.m4a) · [wav](file:///D:/code/stop-motion-ui/artifacts/speech/er-011-final.wav)

<details><summary>Script</summary>

> As of December twelfth, twenty twenty six, this is the camera and tracking update for Operation Moon Boop. We took two things that worked in the rover demo and moved them into Triangular. Games can now glide between camera angles and draw a tight green frame around a moving character. The game still chooses who to follow and where to put the camera. The new walkthrough asks the agent to click the human on the actual canvas, follow the ride up the lift, and move the name tag to cat four when the head pat lands. The camera can also change direction halfway through a move, and players who prefer reduced motion can switch views instantly. The thing to judge is whether your eye follows that handoff comfortably. The next step would be to try a scene where scenery gets in the way. A box can tell you that someone is in frame, but it cannot tell you whether a wall hides them.

</details>

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
