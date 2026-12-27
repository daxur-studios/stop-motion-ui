---
type: EngineeringRecord
title: "Frame readiness for ASAP recording"
description: "Dated decisions, findings and evidence for Frame readiness for ASAP recording."
timestamp: 2026-12-27T00:00:00Z
tags: [engineering-records]
record_id: er-024
scope_history_schema: 1
plans:
  - /docs/plans/024_asap-ready.md
performance: []
---

# Engineering Record 024: Frame readiness for ASAP recording

Plan: [PLAN-024](/docs/plans/024_asap-ready.md).

## 2026-12-27 — Starting

Use the existing CLI for one timed canvas shot with normal-speed audio and automatic stepped fallback.

Keep schema 1 for page shots. Store the verified H.264 stream as schema 2, preserve speech and review output, and copy matching video without a second lossy encode.

## History

**[verification]** Package build passed. The shared GPU queue ran canvas-shot, page-frames, record-canvas and stepped-capture tests. Eleven of twelve passed together. The borrowed animation test counted 1225 ms against a 480–900 ms window, including time outside capture. It passed unchanged in a focused rerun. No full suite or isolated benchmark. BSP Plan 053 exercised both direct engine stepping and the narrated 288-frame Angular shot.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
