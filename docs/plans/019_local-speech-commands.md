---
type: Plan
title: "Configurable local speech commands"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-18T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/019_local-speech-commands.md
map_schema: 1
document_id: plan-019
initiative_id: "local-speech-commands"
performance: []
---

# Plan 019: Configurable local speech commands

Completed locally. See [ER 019](/docs/engineering-records/019_local-speech-commands.md).

<!-- tri:scope -->

## Intended outcome

Let a project select its local speech command without writing a provider or installing a second CLI. Keep existing personal recipes, supplied audio, silent workflows and hosted speech working. Keep private CLI names and credentials outside the package.

## Phases and acceptance

- **speech-command** — Use the existing audio provider interface. Acceptance: tests cover literal arguments, voice selection, command-specific caching, Windows command resolution and the default invocation.
- **rehearsal** — Document configuration. Acceptance: the packaged CLI produces a narrated MP4 with a substitute command and no Daxur on PATH.

<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| speech-command | done |
| rehearsal | done |

<!-- tri:review version="1" scope-hash="eec8e4bd786e8a49f598cc0bb71742723725434e20e7381c6808cd650e6316dc" reviewed="2026-12-18" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

Two local CLIs rendered the same narrated recipe. The private work CLI still needs verification on the work laptop.
