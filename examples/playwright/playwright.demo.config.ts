import { defineConfig } from '@playwright/test';

// Standalone rehearsal only. In a real suite keep the host's fixtures and server.
const port = 4237;
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: '.',
  testMatch: ['save.check.ts', 'save.demo.ts'],
  workers: 1,
  retries: 0,
  reporter: 'list',
  use: { baseURL, browserName: 'chromium', video: 'off', trace: 'off' },
  webServer: {
    command: 'node ../fixture-server.mjs',
    env: { PORT: String(port) },
    url: baseURL,
    reuseExistingServer: false,
  },
});
