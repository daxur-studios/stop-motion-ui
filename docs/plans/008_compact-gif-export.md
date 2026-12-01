---
type: Plan
title: "Compact GIF export for screenshot demos"
description: "Export selected screenshots as silent, captioned GIFs with independent holds and optional cursor motion."
timestamp: 2026-12-01T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/008_compact-gif-export.md
map_schema: 1
document_id: plan-008
initiative_id: "compact-gif-export"
performance: []
---

# Plan 008: Compact GIF export for screenshot demos

Status: **done**. Evidence and decisions: [ER 008](/docs/engineering-records/008_compact-gif-export.md).

<!-- tri:scope -->

## Intended outcome

Export silent, looping GIFs from screenshot walkthroughs through the installed CLI. Authors can select steps, add on-screen captions, and set their display times independently of the real application wait. Cursor movement defaults to a jump with an option for three intermediate frames. Reuse the already installed encoder and keep MP4 as the default format.

## Phases and acceptance

- **export** — Capture and render captioned screenshot steps as a GIF. Acceptance: three distinct delays for three screenshot steps and three extra frames per cursor move at ordinary hold lengths. Existing captures remain renderable and GIF runs skip speech preparation.
- **package** — Document the workflow in the bundled skill and CLI guide. Acceptance: the packed package includes the renderer, the updated skill and a working screenshot recipe.
<!-- /tri:scope -->

## Current phase status

| Phase | State |
| --- | --- |
| export | done |
| package | done |

<!-- tri:review version="1" scope-hash="d7d8641b847460d5687ad3edb552c35099ef10bd36fd74c216b36bfcf252305f" reviewed="2026-12-01" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

The packaged CLI and adoption skill passed verification from a fresh consumer install. The work project's live Azure capture and playback destination remain to be checked.

Scope history in the Engineering Record is append-only. Confirm a specific baseline only after
explicit developer confirmation; document review and checked boxes do not imply confirmation.
