---
type: EngineeringRecord
title: "Native ElevenLabs narration and offline preflight"
description: "Dated decisions, findings and evidence for Native ElevenLabs narration and offline preflight."
timestamp: 2026-12-20T00:00:00Z
tags: [engineering-records]
record_id: er-020
scope_history_schema: 1
plans:
  - /docs/plans/020_elevenlabs-narration.md
performance: []
---

# Engineering Record 020: Native ElevenLabs narration and offline preflight

Plan: [PLAN-020](/docs/plans/020_elevenlabs-narration.md).

## 2026-12-20 — Starting

**[decision]** Use native fetch and the existing audio normalization and cache. Keep credentials out of recipe options. Only a requested ElevenLabs narration uses the hosted API.

**[finding]** The old speech generator in ADR-013 is retired. The current package ships the entire skill directory. A separate reference keeps the default reading path short.

**[action]** Added the public provider, per-speaker configuration and checks for declared continuous speech. Screenshot recipes supply steps dynamically, so their authors can call the provider preflight explicitly.

**[verification]** The four focused tests passed with a stubbed HTTP response, Chromium and FFmpeg. Two repeated steps produced one request and two clips. Decoding the MP4 measured a non-silent signal. The fixture was a test tone, with no live account or listening check.

**[decision]** A continuous recipe selecting ElevenLabs with only captions needs explicit silence or at least one spoken step. Silent rehearsals and supplied clips bypass credentials. Check dynamic screenshot settings with the provider's preflight before running.

**[verification]** npm test passed all 43 tests, including request cancellation, response redaction, configuration failures, timing, audio mixing and package file and link checks. The separate reference example passed a strict TypeScript consumer check. No dependency or manifest changes. The tests used offline fixtures for speech, so hosted voice availability, quality and billing remain unverified.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
