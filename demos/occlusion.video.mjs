import { defineVideo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';
import { advanceDrive, host } from './host.mjs';

export default defineVideo({
  ...host,
  stepPageFrames: true,
  // Opt in to the installed Chrome GPU path on a Windows recording host.
  browser:
    process.env.ROVER_CHROME === '1'
      ? { channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] }
      : undefined,
  captureFps: 30,
  audioProvider: kokoroSpeech(),
  segments: [
    { id: 'pass', narration: 'The scout is in the near lane. Watch what happens at the rocks.' },
    { id: 'hidden', narration: 'The side camera loses the scout. Its label disappears too.' },
    { id: 'recover', narration: 'Auto swings behind the convoy, even while we’re paused.' },
    { id: 'drive', narration: 'Both vehicles stay in sight as the rover passes the outcrop.' },
    { id: 'finish', narration: 'The camera returns to the side as we reach the relay.' },
  ],
  async ready(page) {
    await page.goto('/capture/rover');
    await page.waitForFunction(
      () => window.roverDemo?.read().inside || document.querySelector('[role=alert]'),
    );
    const error = await page.locator('[role=alert]').allTextContents();
    if (error.length) throw new Error(error.join(' '));
    await page.getByRole('button', { name: 'Side follow' }).click();
    await page.getByLabel('Track both').check();
    await page.getByLabel('Rock pass').check();
    await page.waitForFunction(() => {
      const s = window.roverDemo.read();
      return s.rocks && s.camera === 'side' && !s.transitioning && s.clear && s.selected;
    });
  },
  async run({ page, video }) {
    const click = (name) => video.click(page.getByRole('button', { name, exact: true }));
    const read = () => page.evaluate(() => window.roverDemo.read());
    const check = async (angle = 'trail') => {
      const shot = await read();
      if (shot.angle !== angle || !shot.clear || !shot.actors.every((a) => a.tracked))
        throw new Error('Auto lost the convoy');
    };
    await video.segment('pass', async () => {
      await click('Drive rover');
      await advanceDrive(video, () => window.roverDemo.read().actors[1].visibility === 0);
      await click('Pause rover');
    });
    const paused = await read();
    await video.segment('hidden', async () => {
      if (paused.driving || paused.actors[1].visibility !== 0 || paused.actors[1].tracked)
        throw new Error('Expected the rock to hide the scout');
      await video.hold(2100);
    });
    await video.segment('recover', async () => {
      await click('Auto');
      await advanceDrive(video, () => {
        const s = window.roverDemo.read();
        return s.camera === 'auto' && !s.transitioning && s.clear;
      });
      await check();
      if ((await read()).distance !== paused.distance) throw new Error('Convoy moved during recovery');
    });
    await video.segment('drive', async () => {
      await click('Drive rover');
      await advanceDrive(video, () => window.roverDemo.read().distance >= 10);
      await check();
    });
    await video.segment('finish', async () => {
      await advanceDrive(video, () => {
        const s = window.roverDemo.read();
        if (!s.clear) throw new Error('Lost the convoy on return');
        return s.event === 'relay-online' && !s.transitioning;
      });
      await check('side');
      await video.hold(1200);
    });
  },
});
