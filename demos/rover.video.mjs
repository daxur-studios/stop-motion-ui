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
    {
      id: 'select',
      narration: 'Selecting the rover highlights both vehicles. The smaller one is our scout.',
    },
    { id: 'follow', narration: 'From the side, watch the scout pull ahead as we cross the valley.' },
    { id: 'chase', narration: 'Swinging in behind the rover, we can see the relay up ahead.' },
    { id: 'wide', narration: 'Pulling back, we can see both vehicles approaching the mast.' },
    { id: 'arrival', narration: 'The beacon turns green. The relay is online.' },
  ],
  async ready(page) {
    await page.goto('/capture/rover');
    await page.waitForFunction(
      () => window.roverDemo?.read().inside || document.querySelector('[role=alert]'),
    );
    const error = await page.locator('[role=alert]').allTextContents();
    if (error.length) throw new Error(error.join(' '));
  },
  async run({ page, video }) {
    const click = (name) => video.click(page.getByRole('button', { name, exact: true }));
    const check = async (camera) => {
      await advanceDrive(video, (mode) => {
        const shot = window.roverDemo.read();
        return shot.camera === mode && !shot.transitioning;
      }, camera);
      const state = await page.evaluate(() => window.roverDemo.read());
      if (!state.inside || state.actors.length !== 2 || !state.actors.every((actor) => actor.tracked))
        throw new Error('Rover framing failed in ' + camera);
    };
    await video.segment('select', async () => {
      const point = await page.evaluate(() => window.roverDemo.read().target);
      await video.clickAt(point.x, point.y);
      await check('free');
    });
    await video.segment('follow', async () => {
      await click('Side follow');
      await check('side');
      await click('Drive rover');
      await advanceDrive(video, () => window.roverDemo.read().distance > 3);
      await check('side');
    });
    await video.segment('chase', async () => {
      await click('Chase');
      await check('chase');
      await advanceDrive(video, () => window.roverDemo.read().distance > 8);
      await check('chase');
    });
    await video.segment('wide', async () => {
      await click('Wide');
      await check('free');
      await advanceDrive(video, () => window.roverDemo.read().event === 'relay-online');
    });
    await video.segment('arrival', async () => {
      await page.getByTestId('relay').getByText('Relay online').waitFor();
      await check('free');
      await video.hold(1800); // Leave the final annotation readable even in a silent run.
    });
  },
});
