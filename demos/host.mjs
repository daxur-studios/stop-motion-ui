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
