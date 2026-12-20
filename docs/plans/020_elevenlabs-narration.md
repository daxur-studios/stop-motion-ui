---
type: Plan
title: "Native ElevenLabs narration and offline preflight"
description: "Implementation goals and acceptance criteria."
timestamp: 2026-12-20T00:00:00Z
tags: [engineering-records]
record: /docs/engineering-records/020_elevenlabs-narration.md
map_schema: 1
document_id: plan-020
initiative_id: "elevenlabs-narration"
performance: []
---

# Plan 020: Native ElevenLabs narration and offline preflight

Status: **completed locally**. Evidence and decisions: [ER 020](/docs/engineering-records/020_elevenlabs-narration.md).

<!-- tri:scope -->

## Intended outcome

Enable opt-in ElevenLabs voiceovers through the package API without a new CLI, dependency or change to the default provider. Keep setup in a separate skill reference. Live paid synthesis and publishing are out of scope.

## Phases and acceptance

- **speech** — Accept a voice ID and environment key. Acceptance: local preflight detects missing configuration before continuous capture, silent runs skip the service and a simulated API response reaches the MP4.
- **adoption** — Document adoption. Acceptance: the package ships the skill link, separate setup guide and public types.

<!-- /tri:scope -->

## Current phase status

| Phase    | State   |
| -------- | ------- |
| speech | done |
| adoption | done |

<!-- tri:review version="1" scope-hash="fd17e75bfbe094896eb1a45afc7253d5957f330d42f26ab7af92ac49d91a8a41" reviewed="2026-12-20" reviewer="agent" -->
<!-- /tri:review -->

## Delivery progress

The adapter, preflight and package guide passed offline checks. See the linked Engineering Record for limitations.
