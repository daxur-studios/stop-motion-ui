---
type: EngineeringRecord
title: "Multi-speaker presenter stage"
description: "Dated decisions, findings and evidence for Multi-speaker presenter stage."
timestamp: 2026-11-28T00:00:00Z
tags: [engineering-records]
record_id: er-007
scope_history_schema: 1
plans:
  - /docs/plans/007_multi-speaker-presenter-stage.md
performance: []
---

# Engineering Record 007: Multi-speaker presenter stage

Plan: [PLAN-007](/docs/plans/007_multi-speaker-presenter-stage.md).

## 2026-11-28 — Starting

**Goal.** Add a resizable, multi-speaker presenter stage and sequential Q&A conversation mode to `stop-motion-ui`, starting with navigation-safe overlays and static image avatars in `defineVideo`, then extending to SVG/Three.js renderers, video clips, and `defineDemo` parity.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/007_multi-speaker-presenter-stage.md).

**Checks.** Record commands and observable outcomes. Keep functional, performance and human visual evidence distinct.

## History

### 2026-11-28 — Concept art review and architectural check

- **Architecture check:** Inspected `lib/audio.mjs`, `lib/daxur-speech.mjs`, `lib/video.mjs`, and `lib/video-overlay.mjs`. Because `prepareAudio()` synthesizes and caches every clip before launching Chromium, sequential multi-speaker dialogue turns fit cleanly without live TTS latency or overlapping-audio mixing complexity.
- **Boundary with `brunos-video-editor`:** Confirmed via `D:/code/brunos-video-editor/ROADMAP.md` that `stop-motion-ui` owns single-take capture and live presentation overlays, while `brunos-video-editor` owns multi-clip cuts and post-production. Aligning speaker/turn fields in `timeline.json` keeps both tools compatible.
- **Visual direction approved by owner:** Generated three 16:9 concept mockups (compact bottom-right pill during clicks, expanded rounded card for longer explanations, and stacked right-side two-speaker Q&A with active highlight border and dimmed listener). Bruno confirmed the visual direction ("yeah that works") and requested drafting this Plan.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
