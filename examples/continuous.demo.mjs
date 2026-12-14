import { defineVideo } from '@daxur-studios/stop-motion-ui';

// Copy fixture-server.mjs alongside this recipe. Use the same command as defineDemo:
// node ./node_modules/@daxur-studios/stop-motion-ui/bin/stop-motion-ui.mjs run demos/continuous.demo.mjs --out artifacts/videos/save --json
export default defineVideo({
  baseURL: 'http://127.0.0.1:4237',
  webServer: {
    command: [process.execPath, 'demos/fixture-server.mjs'],
    url: 'http://127.0.0.1:4237',
  },
  narration: 'off',
  segments: [
    { id: 'intro', caption: 'A continuous walkthrough' },
    { id: 'save', caption: 'The pointer arrives before pressing' },
    // A fixed speed (speed: 3) or, better when the wait length varies, fitSeconds: the recorder
    // picks the speed after capture so this part lasts about 2 seconds however long the real wait was.
    { id: 'wait', caption: 'The real wait, fitted into 2 seconds', fitSeconds: 2 },
    { id: 'result', caption: 'Saved' },
  ],
  async ready(page) { await page.goto('/?saveDelayMs=3000'); await page.getByRole('button', { name: 'Save changes' }).waitFor(); },
  async run({ page, video }) {
    await video.segment('intro', async () => { await video.hold(900); });
    await video.segment('save', async () => { await video.click(page.getByRole('button', { name: 'Save changes' })); });
    await video.segment('wait', async () => {
      await page.getByText('Changes saved', { exact: true }).waitFor();
    });
    await video.segment('result', async () => { await video.hold(1200); });
  },
});
