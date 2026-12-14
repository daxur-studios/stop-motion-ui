---
type: Plan
title: "Video-first demo playground and agent workflow"
description: "Separate capture from replay and exercise real 2D and 3D recipes."
timestamp: 2026-12-12T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/009_video-first-playground.md
map_schema: 1
document_id: plan-009
initiative_id: "video-first-playground"
performance: []
---

# Plan 009: Video-first demo playground and agent workflow

Status: **done**. Evidence and decisions: [ER 009](/docs/engineering-records/009_video-first-playground.md).

<!-- tri:scope -->

## Intended outcome

Build a local example app that exercises the same public Playwright APIs agents use in other repositories. A ticket inbox demonstrates a work flow and a rover demonstrates scene control. Export standalone MP4s with externally prepared narration. Keep the recorder free of engine and Angular runtime dependencies. Preserve screenshot MP4 and GIF recipes. No publishing, changes to Triangular testing, or new hosted speech service.

## Phases and acceptance

- **recorder** — Replace the replay UI with a private export-only canvas and retire the old player, settings, speech servers and alternate exporters. Acceptance: build without Angular, rerender a screenshot scenario, retain cursor continuity and GIF tests and run a continuous recipe.
- **playground** — Implement the approved design with normal and clean capture routes, a ticket flow and a Triangular DemoKit rover. Acceptance: both examples reset on reload, expose stable targets and readiness, work on narrow and desktop screens, display their actual recipes and export using the public package. Verify subject selection, camera changes and framing. Engine assets stay outside the published tool.
- **agent-workflow** — Share Playwright actions and assertions between tests and demos, improve discovery, check the final MP4 per segment and document narration and retention. Acceptance: a packed consumer can follow the guide with no source imports, and short segments have labeled output frame evidence.
- **host-integration** — Support a caller-owned Chromium page and prove it keeps the host context and setup intact, including failure cleanup. Acceptance: reuse an existing authenticated test fixture, cover interrupted runs and validate in a separate host. Iterate on gestures after the first examples.

## Relationships

- related-to: [Plan 005](/docs/plans/005_reusable-continuous-video.md)
- related-to: [Plan 008](/docs/plans/008_compact-gif-export.md)
<!-- /tri:scope -->

## Current phase status

| Phase | State |
| --- | --- |
| recorder | done |
| playground | done |
| agent-workflow | done |
| host-integration | done |

<!-- tri:review version="1" scope-hash="13e8b1dad2b5358edadddd0bcbf8d492a24007785c47d3b5491de291cc7bc310" reviewed="2026-12-12" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

2026-12-12 — Started from the approved interactive mockup. A release number and publication remain separate decisions.

2026-12-12 — Delivered both [playground examples](../../playground/README.md), the private screenshot renderer, the [agent guide](../agent-cli.md) and the existing-page recording API. All 16 tests passed. The packed consumer exercised a simulated authenticated session. Human playback review and a trial with safe data in a workplace project remain follow-ups. The local prerelease label is 0.4.0-dev.0. Nothing was published.

2026-12-12 — Follow-up adoption pilot passed with the existing Daxur UI theme-picker test. The [packaged example](../../examples/playwright/) now demonstrates opt-in recording and report attachments. Verified mixed Playwright versions and host-specific preflight. See ER 009 for the 18-test gate and the limits of the local rehearsal.
