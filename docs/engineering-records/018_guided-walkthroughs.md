---
type: EngineeringRecord
title: "Guided interactive walkthroughs"
description: "Dated decisions, findings and evidence for Guided interactive walkthroughs."
timestamp: 2026-12-14T00:00:00Z
tags: [engineering-records]
record_id: er-018
scope_history_schema: 1
plans:
  - /docs/plans/018_guided-walkthroughs.md
performance: []
---

# Engineering Record 018: Guided interactive walkthroughs

Plan: [PLAN-018](/docs/plans/018_guided-walkthroughs.md).

## 2026-12-14 — Starting

**Goal.** Replace consumer-side timing code with guided steps for narrated UI.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/018_guided-walkthroughs.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

Read the Daxur Gantt pilot and its continuity report (run-qNPBOW). It retained 25 intermediate drag frames and waited for a verified result after each action. Use its step fields directly on the host and allow page callbacks for CLI locators. Preserve manual recipes for games and custom timing.

## 2026-12-14 — Guided authoring

1. **[decision]** Treat `steps` as the ordinary interactive UI path. Leave existing manual segments and screenshot recipes unchanged. Accept locators on borrowed pages and locator factories in standalone recipes. Keep speech preparation outside recording. New package builds advertise `guidedSteps` in doctor. The released 0.4.0 build lacks it.
2. **[action]** Reuse the paced mouse and cue canvas. Use a single lead, hover, pressed interval, destination dwell and post-verification pause. Recheck after hovering. A stationary observation may outline a visible row beside an existing native review dialog. A new modal or a modal covering the row center clears the cue. The overlay never makes the background interactive.
3. **[decision]** Derive the report from completed Playwright inputs, successful readiness callbacks and retained screencast timestamps. These differ from the pilot's document pointer events and release-to-end time. Report the time available after verification, even for slow results. No document input logger survives navigation. Manual input outside the helpers is outside these checks.
4. **[finding]** The initial CLI flight run-bTCmOM exported video without a continuity report. The recipe and recorder loaded separate module instances. Switched the internal marker to a shared symbol and added a test using the CLI's tsx loader. The regression test passed in isolation.
5. **[verification]** Reviewed the four-model skill feedback in `artifacts/videos/guided/skill-feedback.txt`. Kept the basic click in the skill, documented older builds and moved detail to the guide. Skill validation passed. Strict TypeScript compiled public host and standalone examples in the extracted offline pack, including a negative check for missing readiness. No dependencies installed.

6. **[verification]** `ae verify --exclusive` passed 32/32 in `artifacts/verify/2026-12-14T15-05-10-626Z_459086.log`. Coverage includes actual held input and focus clearing, a stationary cue outside a modal, a control covered during hover, mouse jumps, sparse drag frames, short click and result holds, deliberate overrides, host cleanup, manual segments and screenshot/GIF regression tests.

7. **[finding]** The extracted package's live Angular inbox (run-ym3MCq) and the second CLI flight (run-k66tRF) exposed a false positive. The initial parked pointer shared the recording origin's millisecond. Its intentional cue lead registered as a 342 ms gap on the inbox despite 15 frames during travel. Measure the approach from the start of the action, keep the original gap threshold and attribute failures to the affected step. The new isolated test passed.
8. **[verification]** Inspected six decoded 390 px frames of the reference Gantt MP4. They show the source, offset preview, held pointer, release and the separate conflict cues on the row and in the native side sheet. Output stayed under `artifacts/videos/guided/` in this repository. The consumer was read-only.

## 2026-12-14 — Final checks and handoff

1. **[verification]** Rebuilt the package and repeated the extracted pack type and skill checks. Full `ae verify --exclusive` passed 33/33 in `artifacts/verify/2026-12-14T15-13-48-464Z_b2b5ed.log`. Git whitespace checks passed.
2. **[verification]** From the repo root ran `node bin/stop-motion-ui.mjs run examples/flight.video.mjs --out artifacts/videos/guided --json`. Run-QlBC8I produced 20.633 s, 449,268 bytes. Source drag travel lasted 0.916 s with 27 retained frames, a 50 ms largest gap and 0.673 s at destination. The shortest result hold was 0.654 s. The cue preceded narration by 0.22–0.28 s including preparation.
3. **[verification]** Ran `node artifacts/videos/guided/package/inbox.mjs` against the built Angular support inbox with the extracted offline package and host-owned Chromium page. No timing overrides. The inbox/run-L7cP39 MP4 was 10.333 s, 255,866 bytes. Three hovers lasted 0.376–0.384 s. The same-position replacement control moved by under three pixels. Its short approach retained four distinct paints.
4. **[inspection]** Both HEVC/AAC files decoded fully at 30 fps with non-silent audio. Ran `node artifacts/videos/guided/review.mjs`. Inspected 18 flight and 10 inbox frames at 390 px. The flight moved through 08:25, 08:10 and 07:56 before landing at 07:50. The busy row, dialog selection and final assignment followed. Inbox samples showed the control changes and two remaining tickets. Small body text is still small on a phone. Human playback and listening acceptance remain open. These are functional checks, not performance benchmarks.
5. **[handoff]** With Bruno's permission, sent the existing step-array migration, both paths, tests, limitations and doctor feature check to the Daxur UI session. No live Gantt rerun, external project changes, install, commit or publication.
6. **[debrief]** Guided steps provide automatic timing around real application checks. [Listen (0:46)](file:///D:/code/stop-motion-ui/artifacts/speech/er-018-debrief.m4a) · [wav](file:///D:/code/stop-motion-ui/artifacts/speech/er-018-debrief.wav)
   <details><summary>Script</summary>

   > As of December fourteenth, twenty twenty six, this is the Stop Motion U I update on guided walkthroughs. You liked the way the scheduling demo gave you time to see each move. We brought that rhythm into the recorder. An agent names the control, writes a line of speech, and tells the recorder how to check the result. The pointer pauses before pressing. When it drags, you can see the trip and the landing. The next pause starts once the application confirms the change. Please look at the flight example and see whether the handoff from the moving flight to the crew conflict feels natural. The next step is to try the same recipe in the scheduling app. One thing to watch for is the version. The package already on the public registry still needs the older approach. These new steps are in the local checkout.

   </details>

## 2026-12-14 — Release preparation

1. **[decision]** After the local handoff Bruno approved the 0.5.0 release. The consuming app stays separate. No dependency changes.
2. **[verification]** Release rerun of `ae verify --exclusive` passed 33/33 (`artifacts/verify/2026-12-14T15-48-37-304Z_786c64.log`). The 42-file archive (96,586 bytes) passed the npm publish dry run, strict TypeScript consumer check and host-page doctor with `guidedSteps`. The adoption skill validated. Archive SHA-256: `80D940F82B2C1096C673B2DEB3E359F2E0887CB146F2BA567F999EC5DD55DAC2`.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
