# Using Stop Motion UI in another repository

Follow [Agent video demos](agent-cli.md) and the [adoption skill](../skills/adopt-stop-motion-capture/SKILL.md). Start with continuous recording for both HTML apps and games.

For narrated UI actions, check for `guidedSteps` in doctor features and use [guided steps](agent-cli.md#guided-steps) with the host's existing locators and result checks. Manual segments remain useful when sharing imperative actions or recording a game.

Existing hosts producing a local manifest and screenshots can pass their scenario directory directly to `stop-motion-ui render <directory> --json`. Keep paths relative and contained in the scenario. Include the selected audio files or choose `--narration off`. The retired copy-in command, replay server and settings screen are unnecessary.

For an existing Playwright suite, keep fixtures and assertions in the host. Use [recordPage](agent-cli.md#existing-playwright-tests) in a dedicated demo test to keep the signed-in Chromium page. Extract reusable interactions into functions taking a page and an optional click function. Tests use normal locators. Demos call the same actions with a paced click. The standalone CLI starts a fresh page without the host's authentication, context settings or fixtures.
