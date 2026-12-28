// A built playground can run unattended. Set PLAYGROUND_URL to reuse ng serve.
const baseURL = process.env.PLAYGROUND_URL || 'http://127.0.0.1:4239';
export const host = {
  baseURL,
  viewport: { width: 1152, height: 720 },
  webServer: process.env.PLAYGROUND_URL
    ? undefined
    : {
        url: baseURL,
        command: [process.execPath, 'playground/serve.mjs'],
      },
};

// Keep recording the drive while checking a browser-side condition after each frame.
export function advanceDrive(video, predicate, arg) {
  return video.advanceUntil(page => page.evaluate(predicate, arg), { maxFrames: 1350, timeoutMs: 120_000 });
}
