---
type: EngineeringRecord
title: "Configurable local speech commands"
description: "Dated decisions, findings and evidence for Configurable local speech commands."
timestamp: 2026-12-18T00:00:00Z
tags: [engineering-records]
record_id: er-019
scope_history_schema: 1
plans:
  - /docs/plans/019_local-speech-commands.md
performance: []
---

# Engineering Record 019: Configurable local speech commands

Plan: [PLAN-019](/docs/plans/019_local-speech-commands.md).

## 2026-12-18 — Starting

**Goal.** Run the same narrated recipe with a different local speech CLI on each machine.

**Open decisions and assumptions.** See the current scoped review in [the plan](/docs/plans/019_local-speech-commands.md).

## History

**[finding]** The built-in Kokoro helper searches PATH for Daxur and always supplies its arguments. The recorder accepts any audio provider. Two packaged examples duplicate the Daxur invocation.

**[decision]** Keep explicit commands ahead of per-machine settings. Preserve the personal default, isolate command caches and keep hosted speech separate. Treat executable and argument templates as trusted configuration. Pass narration as data without a shell.

**[decision]** Keep Kokoro as the simple recipe entry point. The existing AudioProvider accepts a file returned by CLI or API integrations. The recorder measures audio length and maps segments, including speaker turns. The user supplied only the approximate work command shape. Verify a substitute CLI and document timing fields without requiring provider-specific metadata.

**[action]** Added the cliSpeech command template and STOP_MOTION_TTS_COMMAND override. Reused the speech provider contract in three examples and documented how to choose an executable, use an API client and read timing fields.

**[verification]** The offline package build and pack succeeded. All 37 tests passed with FFmpeg 9.1 through the machine's test queue. The three focused command tests also passed after tightening environment cleanup. TypeScript declaration and record checks passed.

**[verification]** The packed recordPage API used the same two segments with Daxur and a second installed local Kokoro CLI with Daxur off PATH. Both files had 2.083333 s HEVC and AAC streams and 1.450667 s of speech, with separate cache files. The packed run command also produced a 1.75 s HEVC/AAC file using the second command. A stand-in tested the alternate tts executable name. No private work CLI, hosted provider or human listening test was available for this check.

## Scope history

<!-- tri:scope-history -->
<!-- tri:scope-baseline state="unconfirmed" -->
<!-- /tri:scope-baseline -->
<!-- /tri:scope-history -->
