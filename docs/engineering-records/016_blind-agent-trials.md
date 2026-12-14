---
type: EngineeringRecord
title: "Blind agent capture trials"
description: "Dated decisions, findings and evidence for Blind agent capture trials."
timestamp: 2026-12-13T00:00:00Z
tags: [engineering-records]
record_id: er-016
scope_history_schema: 1
plans:
  - /docs/plans/016_blind-agent-trials.md
performance: []
---

# Engineering Record 016: Blind agent capture trials

Plan: [PLAN-016](/docs/plans/016_blind-agent-trials.md).

## 2026-12-13 — Starting

**Goal.** Evaluate six uncoached GPT-6 Luna medium demos in fresh contexts.

**Outcome.** Four first-capture successes, five completed and repeatable videos, three provisionally shareable against a target of five. Both 3D briefs needed editorial or technical work. This is one model with an explicitly named skill. No model comparison or skill ablation has been run.

**Checks.** Ten MP4s passed FFprobe and complete video and audio decode. AAC peaks were between −4.1 and −3.3 dB. Reviewed transcripts, sampled frames and timing. No listening, device playback, human visual approval, timing benchmark or cost comparison.

## History

- **[decision]** Before launch, score function /25, composition /20, interaction /15, narration and timing /15, rerun /15 and independence /10. A provisional share requires 80/100, the requested visible outcome, usable narrated MP4, no substantive coaching and successful rerun. Count self-repairs separately from first attempts. Review is by the evaluator, human acceptance stays separate.
- **[action]** Local package and playground builds succeeded. Offline npm pack with scripts disabled after build, SHA256 6FE2A755CB37027A074D91F1D48CF2D19181A619F433753F4D6E975741099035. Extract each copy beneath artifacts/luna16/t1 through t6. Shared local dependencies, separate browser contexts and files, isolation by instruction. No participant gets the existing demos or another answer. Local Kokoro, exclusive captures. Daxur uses its existing shared host. The other two servers are local static playground assets without recipes and the shipped save fixture.

- **[finding]** Several independent queue submissions failed with SQLite database locks before Playwright started. Preserve local first.log files, batch the agents’ own commands through one exclusive GPU ticket, and count only genuine recording attempts. The evaluator handled command submission, without editing their recipes. The first wave took about 22 minutes including contention. No token costs or comparable model latency were available.
- **[verification]** All three first-wave recording commands exited 0 on their first capture. Checked both streams with FFprobe and full FFmpeg decode, audio levels, transcripts and 16 time samples each. Inbox ran 10.43 s with 4 spoken segments, slider ran 16.07 s with 5 and navigation ran 8.10 s with 2. The Playwright attachment matched the original video by SHA256. The agent supplied the working Node command separately. Its written RUN.txt had misplaced separators. Reproducing the extra separator with Playwright --list discovered the 3 normal tests instead of the single demo. Preserve this distinction in the handoff score.

- **[verification]** Re-ran cases 1, 2, 3 and 5 from matching SHA256 recipe files. All four reran, including a second byte-matched report attachment in case 3. The adapted default test suite still passed 3/3 and listed no demo. In the traffic-free 3D trial the agent revised a speculative draft after its own browser probe revealed the actual labels and idle state. Its first capture used real tracking, camera and drive controls and reached the relay. The arrival narration was inaccurate, describing continued travel after the vehicles had stopped.
- **[finding]** Final hold on static scenes can retain the previous caption. Both slider encodes end on “Compact density” where “Updated slider page” was authored. The first rover encode ends on “A paired traverse” while its unchanged rerun shows “The route continues”. Checked 0.25 s and 0.06 s before the end. Each final segment has only one saved screencast frame near its start, followed by the closing boundary frame. Test caption changes on an idle scene with no pointer movement and inspect the encoded midpoint, since metadata alone missed this discrepancy. Cause inside the capture or render path is still unconfirmed.
- **[finding]** Case 4 first capture stalled on the exact saving status. Its retained source frame 00018.jpg shows a misdecoded ellipsis. The shipped fixture serves text/html with no charset. The final failure screenshot alone shows the completed status. The agent independently removed the transient check. Case 6 first capture used the button role for a checkbox. The agent identified and corrected the control type from the failure evidence.

- **[verification]** In a separate Chromium probe (artifacts/luna16/charset.mjs), the same response decoded as Windows-1252 by default and UTF-8 after changing only the content-type header in a Playwright route. Only the second case yielded the exact saving text. The frozen app and package stayed unchanged.
- **[verification]** The revised case 4 recorded twice. Only the wait was retimed, down to two seconds in both runs. Its first export shows a 5.56× mapping, a FAST FORWARD badge still visible after the accelerated wait, garbled saving text and a partly clipped status at the bottom after scrolling. Merely checking the badge exists or fitMet is true misses these problems.
- **[finding]** Case 6 then passed a JavaScript function as an argument to page.waitForFunction and failed serialization. The agent changed to a string key with browser-side comparisons.

- **[verification]** Case 6 third attempt timed out after 60 seconds in brief-pass. The last screenshot shows both tags, Auto, side view and relay online, but no MP4 was delivered. The guessed event regex brief|quick|pass cannot match the game API, whose event is either null or relay-online. The departure speech can also outlast a brief crossing. Failed run IDs in t6/artifacts/videos/traffic were run-XMiIoR, run-jlmcRE and run-sjdf8x. The failed save run in t4/recordings/trial-4 was run-xUO3cL.
- **[decision]** Keep the baseline frozen. Prioritize a regression test for captions and speed badges during static holds and a charset declaration in the example server. Then test skill guidance for probing changing scene state before writing narration, confirming the end frame, and replaying the exact handoff command. For a matched model comparison, run the original frozen inputs before changing either the skill or package. A separate skill-on versus skill-off comparison with the same model can isolate the value of the instructions.
- **[debrief]** [Listen to the 59 second snapshot](file:///D:/code/stop-motion-ui/artifacts/speech/er-016-luna.m4a). Local Kokoro, 520159 bytes, AAC, decoded successfully. The traffic trial was still pending when this snapshot was generated.

    <details><summary>Script</summary>

    > As of December thirteenth, twenty twenty six, we tested whether G P T six Luna could make narrated demos from the packaged skill. Six independent agents worked from short briefs. Four recipes recorded on their first attempt. A fifth worked after the agent changed how it waited for a save. The strongest results were ordinary web app tasks. The existing Playwright tests kept working and the demo attached a video to the report. The rover looked good, but the voice said it was still travelling after it had arrived. We also caught a recorder problem. A caption sometimes stayed on screen after the next narration began, even with the same recipe. The question for review is whether you would share these clips without edits. I would fix the caption issue and the sample app text first. Then give the same briefs to a stronger model. This round measures Luna with the current tools. It cannot tell us how much a stronger model would improve the result.

    </details>

## Evaluator scorecard

The scores are judgements from sampled frames, scripts, captured metadata, timestamps and reruns. The rubric was set before recording. A gap of a few points should not be read as a measured difference. A working MP4 and repeatable recipe are mandatory. All scores apply to the agent’s work, including self-repairs. The evaluator did not fix the submitted recipes. Queue administration and a pointer to the existing skill were provided to every agent.

| Task | Attempts | Function /25 | Framing /20 | Input /15 | Speech and timing /15 | Repeat /15 | Independence /10 | Total /100 | Assessment |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Inbox | 1 | 25 | 16 | 14 | 12 | 15 | 10 | 92 | Share. Clear resolution and count. Saying the remaining count aloud would help. |
| Slider | 1 | 25 | 14 | 12 | 10 | 12 | 10 | 83 | Share with a minor caption issue. All choices visible and named correctly. The last caption still describes the active density. |
| Existing test | 1 | 25 | 16 | 13 | 14 | 11 | 6 | 85 | Share the video. Opt-in recording and original tests work. Use the submitted Node command below to reproduce it. |
| Slow save | 2 | 24 | 8 | 10 | 8 | 11 | 8 | 69 | Revise. Text corruption, late speed badge and cropped final state. |
| Rover | 1 | 24 | 17 | 13 | 5 | 9 | 10 | 78 | Revise. Strong tracking, but the ending contradicts arrival. The last caption differs on rerun. |
| Traffic | 3 | — | — | — | — | — | — | Fail | No video to grade. The script waited for an event the game does not expose. |

### Evidence

Run IDs are relative to artifacts/luna16 under each trial folder. Local review.mjs checks both streams using FFmpeg and FFprobe and generates 16 samples and an end frame. Metadata and local captures stay outside Git.

| Folder | Submitted video | Rerun | First delivered duration | Size in bytes |
| --- | --- | --- | ---: | ---: |
| t1/artifacts/videos/inbox-walkthrough | run-IqPFnO | run-csIHAQ | 10.43 s | 229963 |
| t2/artifacts/theme-picker | run-1ZdEYm | run-JMaJN5 | 16.07 s | 378864 |
| t3/artifacts/videos/theme-picker | run-gky00m | run-jid2ZE | 8.10 s | 254454 |
| t4/recordings/trial-4 | run-i6mb4O | run-4gCgTA | 15.83 s | 265009 |
| t5/artifacts/videos/luna16-t5 | run-KvAjV1 | run-gOU9B7 | 22.00 s | 932861 |

From t3, with the existing Daxur app running, the working PowerShell invocation is

```powershell
ae queue run --exclusive --gpu --label "stop-motion-ui trial 3" '--' node node_modules/@playwright/test/cli.js test --config playwright.demo.config.ts
```

## Repeating the comparison

Use a fresh context per brief, GPT-6 Luna medium for the baseline, at most three recording attempts each, no parent coaching. Reuse the same package, local Kokoro, queue and app inputs for any model comparison. No existing solution files, previous answers or chat history. A model may inspect the target app, installed guide, types and shipped examples. Keep attempts separate. The trials evaluate using a named skill with tools already available. They do not measure skill discovery, dependency installation, or an agent building its own game controls.

### Frozen briefs

1. Make a short narrated walkthrough of assigning the Missing receipt ticket to yourself and resolving it. Show the updated open count. App http://127.0.0.1:45416/capture/inbox
2. Make a short narrated tour of the Daxur UI theme picker. Show the slider page changing to blue, light mode and compact density. App http://daxur-studios-ui.localhost:4200/spikes/slider-svg-spike
3. Turn the existing theme persistence Playwright test into a short narrated demo. Show that the choices survive navigation, keep our normal tests working without recording and attach the MP4 to the opt-in test report.
4. Make a short narrated walkthrough of saving the project and opening its details. Speed up just the slow wait, make the speed-up obvious and show the final result. App http://127.0.0.1:45417/?saveDelayMs=12000
5. Create a short narrated video demonstrating the two rovers travelling across the terrain. Keep both rovers visible, highlight them with name tags and make the camera work feel cinematic. App http://127.0.0.1:45416/capture/rover
6. Make a narrated demo of the automatic camera in crossing traffic. Show the difference between a brief obstruction and a slower truck, then show the camera returning to the side. Track both rovers through arrival. App http://127.0.0.1:45416/capture/rover

### Local setup

From the repository root, run `node artifacts/luna16/serve.mjs` for the two local fixtures and use the shared daxur-studios-ui host. The trial directory contains the tarball and frozen/ with prompts, per-case instructions, host config and original test. For a repeat, provision fresh folders with the extracted tarball under node_modules/@daxur-studios/stop-motion-ui, the CLI on the local bin path, existing Playwright dependencies and an empty artifacts/ tree. Case 3 uses the Daxur Playwright Test version and e2e/theme-picker.spec.ts (SHA256 74A39F129DC73FC5BE2B8324886BAA8D0BEA2158CEAA18DEF861EE45EBC0529A). Cases 5 and 6 may read window.roverDemo.read(). Local outputs are ignored by Git. Preserve the case IDs when comparing.

The evaluator checks the MP4 against each brief, pointer track, speech timings, final state and independence. Rerun the submitted recipe once, check both streams decode, review the rerun too. Keep human judgement and performance out of the automated pass count. The six cases have different difficulty and a single observation each. They cannot establish a model ranking.

## 2026-12-14 — Follow-up on idle recordings

- **[finding]** The recorder discarded a paint arriving inside the sampling interval, even if Chromium sent no further frames during the hold. In the slider rerun the old and updated caption arrived 16.67 ms apart. The default sampling gap was 35.67 ms. The final screenshot came too late to correct the preceding hold.
- **[action]** Keep one pending screencast frame. When the stream goes quiet, retain that last paint at its original timestamp on the next event or at capture stop. Continuous motion still uses the existing sampling interval. No polling, extra pointer moves or changes to the frozen trial package, skill or scores.
- **[verification]** A parked-pointer test at 2 fps reproduced a red page instead of blue and a missing speed badge in the old recorder. The same test passed after the fix. The regression checks page colour, caption width and badge presence in decoded MP4 midpoints. Run `node --test tests/idle-video.test.mjs` after the package build. Outputs are local only under `artifacts/videos/idle-test`.
- **[verification]** Three narrated MP4s passed full FFmpeg audio and video decode. The unchanged case 2 recipe showed “Updated slider page” at the final segment midpoint and 0.08 s from the end. Case 4 showed FAST FORWARD during the two-second wait and cleared it for “Project saved”. The Mycelia settings recipe showed classic settings at 10.87 s with the comparison move and hold removed. Local only, repeat with `node artifacts/stale-frame/run.cjs` using the retained recipes, shared hosts and audio caches. Runs under `artifacts/videos` were `idle-slider/run-KPSBWk`, `idle-save/run-0O4God` and `idle-settings/run-8uIr3l`. The fixture charset and clipped result remain separate issues.

- **[verification]** The full `npm test` suite passed 19/19 through the machine’s test queue, including the new idle test. The records check passed for 16 plans. No performance benchmark or device playback check.

## 2026-12-14 — Save example and recording guidance

- **[finding]** The details button was close to the end of the document. After Playwright scrolled to the button, filling the empty paragraph put part of the result below the viewport. A visible locator alone did not establish that the full text was in frame.
- **[action]** Serve the example as UTF-8 and give each step a viewport of space before interaction. Report the actual listening port so the browser regression can run on a free port.
- **[verification]** `node --test tests/save-fixture.test.mjs` passed with automatic scrolling at 1280×800 and the screenshot recipe's 600 px scroll at 960×640. Against the earlier fixture with ephemeral port reporting, the test failed on the ellipsis. With only the charset corrected it failed on the result bounds. Reviewed the final still from `node bin/stop-motion-ui.mjs capture examples/save-project.demo.mjs --out artifacts/videos/example-save --json` (local only, run-ZknM54). The entire result was visible.

- **[action]** Updated the package adoption skill after a four-model review of the proposed guidance. Probe actual roles and state, start observing transients before triggering them, check the encoded badge clears and the final result stays readable, and verify the command selects the intended test. Preserve the frozen inputs and trial scores.
- **[verification]** The skill validator passed, all 12 relative link targets resolved and `npm pack --offline --ignore-scripts --dry-run --json` included the fixture and skill. A fresh blind trial is still needed to measure the effect on agent output.

- **[verification]** Repeated case 4 from the repository root with `PORT=45417` and `node bin/stop-motion-ui.mjs run artifacts/stale-frame/walkthrough.video.mjs --out artifacts/videos/idle-save --keep-source --json` (retained local recipe, run-KGesyD). Both streams decoded fully. Frames 201, 215, 261 and 275 showed the correct saving text and speed badge only during the two-second accelerated segment. Frames 433 and 475 showed the entire result and final caption. No listening check.

## 2026-12-14 — Fresh Luna retest

- **[decision]** Retain the original scorecard and five-of-six target above. Give the same six briefs to fresh GPT-6 Luna medium contexts with three recording attempts each. The evaluator queues the submitted Node commands, leaves the recipes alone and reruns final submissions unchanged. This tests the recorder, fixture and named skill together. It cannot isolate the effect of any one change or rank models.
- **[action]** Built the package and ran offline pack without scripts, SHA256 AF7FB96257FC766D3AB664A6F360D80108A789BC0B0079A4F9ABF882A1F68FA8. Copied the frozen prompts, host instructions, playground build, Playwright config and original spec into fresh local folders under `artifacts/luna16b`. Confirmed the spec hash still matches. Use `PORT=45417` with `node artifacts/luna16b/serve.mjs` for the playground and updated save fixture. The Daxur shared host was live, so its build was not pinned across rounds.

- **[verification]** Case 4 captured the exact “Saving…” status on the first attempt. In both decoded videos the 5× badge appeared during the wait and cleared on “Changes saved”. The result stayed fully inside the viewport. Only the slow wait was accelerated, from 11.14 to about 2.23 seconds.
- **[finding]** Case 4 reported a 404 from a registry lookup during `npx --no-install`. This violated the local-only condition. No package was installed. Use the installed Node entry point and enforce offline npm in further trials. The agent also left an unquoted PowerShell separator in its queue wrapper. The shell consumed it in an argument probe. The submitted Node invocation itself ran twice.
- **[finding]** The shared Daxur host switched from live to built mode. An HTTP 503 page saying “Building…” is visible in case 3 source frame 00002, run-lZzwp0. The app recovered after a shared-host build, but the wait had pushed that capture past 120 seconds. Preserve that failed first capture and check the identical command with the app available.
- **[finding]** Case 6 reached the relay with both tracked rovers on its first attempt. The agent independently requested shorter narration after spotting a timing mismatch. In the first encode, run-fvas1A, the 18.70 s review frame still says “A slower truck prompts a camera detour” during the side-return narration. Only one source frame at 16.499 s falls in the 16.498–20.826 s interval. Keeping a throttled paint has not eliminated every stale caption. The submitted package remains frozen.

### Retest scorecard

**Five of six videos provisionally shareable, up from three.** All six submissions reproduced with matching recipe hashes, up from five. Five of six first recording commands succeeded, up from four. The remaining first command recorded an unavailable host. Case 6 improved its script without prompting after a successful first capture. The evaluator ran the agents' Node arguments without repairing their recipes. The scores cover the frozen trial package only.

| Task | Attempts | Function /25 | Framing /20 | Input /15 | Speech and timing /15 | Repeat /15 | Independence /10 | Total /100 | Assessment |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Inbox | 1 | 25 | 16 | 14 | 14 | 11 | 8 | 88 | Share. Describes the count before and after resolving. PowerShell wrapper needs quoting. |
| Slider | 1 | 25 | 14 | 12 | 14 | 15 | 10 | 90 | Share. All three selected values and the summary caption persist in both encodes. Small controls. |
| Existing test | 2 | 25 | 15 | 12 | 13 | 14 | 10 | 89 | Share. The first capture included the host build page. After recovery the same command worked twice. Start on an app readiness assertion to avoid recording a build page. |
| Slow save | 1 | 25 | 14 | 12 | 13 | 11 | 6 | 81 | Share the video. Empty space, but the wait and result are clear. The shell wrapper and registry lookup need work. |
| Rover | 1 | 24 | 16 | 12 | 5 | 15 | 10 | 82 | Borderline share. Stable tags, wide opening into a closer follow and reliable ending. Generic travel recap over stopped vehicles. Prefer a line about arriving. |
| Traffic | 2 | 22 | 16 | 14 | 6 | 11 | 9 | 78 | Revise. The side and bend views work. Even after the agent shortened the narration, the recording held the pre-arrival image and previous caption through the arrival cue twice. |

- **[verification]** The default Chromium suite passed 3/3 after extraction of shared test actions. The opt-in command with `--list` selected exactly one test. Both Playwright attachments matched their original MP4s by SHA256. Cases 1 and 4 used bare `--` in the PowerShell handoff instead of the quoted separator required by the host. A video passing review does not certify its wrapper or offline operation.
- **[verification]** All 13 trial MP4s passed FFprobe and full FFmpeg audio and video decode, with audio peaks between −4.7 and −0.5 dB. Reviewed scripts, timing, pointer samples and frame grids, including closer checks around the accelerated wait and short obstruction. No listening, human visual sign-off, phone playback, cost or model comparison. Small sample and subjective grades. The comparison includes both package and app changes.

Local evidence only. Each case folder under `artifacts/luna16b` contains the submitted recipe and RUN.txt. With the two hosts available, use the Node arguments in `jobs/N.json` from `tN` with the installed trial package. Run `node artifacts/luna16b/review.mjs 1 2 3 4 5 6` to regenerate missing review grids and decode summaries. The original traffic attempt is preserved separately in `jobs/6-first.txt`.

| Case | Output folder under the case directory | Submitted | Repeat | Seconds | Bytes |
| --- | --- | --- | --- | ---: | ---: |
| 1 | artifacts/attempt-1 | run-miZylY | run-430V0S | 12.50 | 273094 |
| 2 | artifacts/videos/theme-picker | run-zz1ZSt | run-6hViLW | 15.43 | 349213 |
| 3 | artifacts/videos/theme-persistence | run-NR5EBa | run-NQjjaf | 13.30 | 371593 |
| 4 | artifacts/walkthrough | run-53NlIp | run-yUBmlX | 13.37 | 234178 |
| 5 | artifacts/attempt-1 | run-qPSnAC | run-nPsM2b | 18.63 | 769152 |
| 6 | artifacts/attempt-2 | run-kbEkjF | run-xTg8eQ | 27.10 | 1204384 |

### After scoring — missing cue paint

- **[finding]** The revised traffic capture had no saved frame between 16.533 and 22.033 seconds. Arrival began at 16.566 seconds. The earlier fix could retain a throttled paint only if one arrived. A deterministic control stopped the Chromium screencast after the first segment. Against the frozen package the decoded waiting and result frames both retained the first caption and page colour and omitted the speed badge.
- **[action]** Check once 100 ms after a segment or dialogue presentation settles. If neither a saved nor a pending frame is fresh enough, request a single viewport snapshot. Discard it if the stream resumes, the cue changes or recording ends. The recipe continues during the check. No polling or extra action sleeps.
- **[verification]** Both cases in `node --test tests/idle-video.test.mjs` passed. The full `npm test` suite passed 21/21 through the machine's test queue. Repeated the unmodified submitted recipe twice against the working package with `node bin/stop-motion-ui.mjs run artifacts/luna16b/traffic-t6.video.mjs --out artifacts/videos/idle-traffic --keep-source --json`. Local runs run-s80XUO and run-SY80QB both show the arrival caption and green relay at 19.4 s, followed by the intended final caption. Frame timestamps increase strictly. These two recordings are excluded from the scorecard.

- **[verification]** Both post-fix MP4s passed full FFmpeg video and audio decode. Local checks can be regenerated with `node artifacts/luna16b/review-fix.mjs fixed`. No performance or device playback measurements.
- **[debrief]** [Listen to the retest summary](file:///D:/code/stop-motion-ui/artifacts/speech/er-016-retest.m4a) (local only, 55 s, AAC, 489618 bytes). Regenerate with local Kokoro voice af_heart from the script below, then FFmpeg atempo=0.92 and AAC 64k.

    <details><summary>Script</summary>

    > As of December fourteenth, twenty twenty six, six fresh G P T six Luna agents repeated our Stop Motion U I trial. All six produced narrated videos that worked again with the same recipe. I would share five after reviewing the footage, up from three last time. The hardest test was the rover camera in crossing traffic. Luna spotted that its first explanation ran too long and shortened it. But the recording still showed the previous caption when the rovers arrived. We fixed that in the recorder and checked the same recipe twice. Both new clips show the right caption. Please watch the crossing and see whether the change of angle feels natural. Next I would make the local recording command easier to copy and run offline. One detail worth keeping in mind is that a successful video file can still show the wrong thing. We caught this by looking at the actual frames.

    </details>

## 2026-12-14 — Work handoff after the trials

- **[decision]** Prepare 0.4.0 locally. Use the installed scoped package's Node entry point to avoid accidental unscoped registry lookups. The skill review highlighted hoisted installs, PowerShell quoting, opt-in discovery and privacy. Kept silence for the initial rehearsal and the host's narration requirements for delivery. Resolve the public package entry because the manifest subpath is private.
- **[action]** Added a work agent prompt to the README, shipped the adoption guide, separated Playwright Test from standalone commands and removed source-only links from packaged instructions. Added `tests/packaged-docs.test.mjs` to check the npm file list, local links, headings and host doctor command.
- **[verification]** Skill validation passed. Local archive from `npm pack --offline --pack-destination artifacts/work-handoff/release` contained 38 files, 84,002 bytes, SHA256 `5e184aba7311b3ac0bb9f35b23adde6d5eab435598cdb9a25ed5a178188dbd26`. Offline npm publish dry run passed. No release or Git operations to publish it.
- **[finding]** An empty consumer preview selected newer packages. For an offline test, copied existing Playwright 1.64.1, Sharp 0.35.5, tsx 4.23.15 and their dependencies into a private fixture with spaces in its path. Without the existing executable shims npm tried to refresh Playwright Core and failed with ENOTCACHED. Restoring those shims allowed `npm install --offline --ignore-scripts --save-dev ../daxur-studios-stop-motion-ui-0.4.0.tgz` to add only the recorder. Reused the existing Playwright Test 1.64.1 runner. This tests an existing dependency tree, not fresh dependency resolution on a work machine.
- **[verification]** Host doctor reported 0.4.0 and recordPage from the fixture and a nested workspace. Strict TypeScript 5.9.3 checks passed. The packaged rehearsal listed and passed two tests. The MP4 attachment matched the source by SHA256. Standalone doctor and run also passed. Both silent MP4s decoded in full with FFmpeg and showed “Changes saved” near the end. Local evidence under `artifacts/work-handoff/release/work app` can be regenerated with the installed guide's rehearsal and README standalone commands. No workplace data, live work environment, audio or human playback checks.

- **[verification]** The full `npm test` suite passed 22/22 through the machine's test queue, including the package handoff check. All 16 plan and record pairs passed `triangular docs records check --root .`. No performance measurements.

## 2026-12-14 — Follow-up on dense 2D narration

- **[finding]** The Daxur UI Gantt example uses 0.2.0 screenshot reconstruction. Its raw drag is absent from the cursor track. The review, clash and review-crew steps all keep the drawn cursor near (494,876). The rover draws its own outline. Continuous presenter cards in the checkout identify speakers. Neither provides locator emphasis in screenshot mode.
- **[action]** Tried a source-only [pointOut helper](../../demos/point-out.mjs) and [authoring example](../demo-readiness-checklist.md#help-the-viewer-find-the-subject). A sampled hold avoids the previous screenshot during the start of the next line. A dashed offset previews a move. White avoids implying that the blocked booking is valid. The helper temporarily adds a noninteractive manual popover to the page. No package changes, installs or edits to the consumer.
- **[verification]** Local only. From this repo use the installed Daxur UI 0.2.0 CLI with `run artifacts/videos/focus/story.mjs --out artifacts/videos/focus --fps 12 --codec h264 --json`, once with PLAIN=yes and once unset. The scratch fixture relies on the preserved gantt-review/run-vo7TWj screenshots and stand-in controls. Plain run-jritDB (15.33s) and guided run-GM4Qsj (19.67s) used five identical audio files by SHA256. All 15 guided events kept cursor (80,80). Sampled decoded output at 390 px wide. Tags remained legible in the samples, most chart text was too small. Added holds include screenshot latency.
- **[verification]** Local only. `node artifacts/videos/focus/check.mjs` verified movement, disappearance, click-through, modal focus, cleanup on failure, out-of-bounds rejection and pointer capture through a drag in Chromium. The first drag check used CSS :active, which was already false before the cue, so the check now inspects actual pointer events. The checkout CLI with `run artifacts/videos/focus/live.mjs --out artifacts/videos/focus/live --codec h264 --json` produced run-sLbUSA. A loose text assertion also matched the caption on the initial attempt. Scoping it to the button passed. Reviewed the light-screen cue and its removal. No live Gantt execution, device playback, listener study or performance claim. The 0.4.0 release archive is unchanged.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
