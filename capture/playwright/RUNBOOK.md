# Playwright capture runbook

Run the [public recipe workflow](../../docs/agent-cli.md) from the consuming repo. The old gallery and screenshot script have retired. This directory retains the shared CaptureSession re-export and historical dry-run evidence.

For a local rehearsal build with `npm run build:package` and `npm run build:playground` from the root. Run `npm run check:playground` and `npm run demo:inbox` or `npm run demo:rover` through the local browser queue. See [playground setup](../../playground/README.md) for the external narration provider, optional game dependencies and unattended routes.

Use [the readiness checklist](../../docs/demo-readiness-checklist.md). Review result.json, decoded frames and the final MP4 separately from the app assertions. A failed capture may leave a failure screenshot and diagnostics in its scenario folder.
