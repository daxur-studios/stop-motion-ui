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
    { id: 'setup', narration: 'Two trucks are about to cross our view. Watch the scout.' },
    { id: 'fast', narration: 'The yellow truck passes quickly. The camera holds steady.' },
    { id: 'turn', narration: 'For the slower blue truck, the camera turns early.' },
    { id: 'pass', narration: 'Both vehicles stay in sight as the truck passes.' },
    { id: 'finish', narration: 'Once the lane stays clear, we glide back to the side.' },
  ],
  async ready(page) {
    await page.goto('/capture/rover');
    await page.waitForFunction(
      () => window.roverDemo?.read().inside || document.querySelector('[role=alert]'),
    );
    const error = await page.locator('[role=alert]').allTextContents();
    if (error.length) throw new Error(error.join(' '));
    await page.getByLabel('Traffic', { exact: true }).check();
    await page.getByLabel('Track both').check();
    await page.getByRole('button', { name: 'Auto', exact: true }).click();
    await page.waitForFunction(() => {
      const s = window.roverDemo.read();
      return s.traffic && s.camera === 'auto' && s.angle === 'side' && !s.transitioning && s.clear && s.selected;
    });
  },
  async run({ page, video }) {
    const drive = page.getByRole('button', { name: 'Drive rover' });
    await video.segment('setup', async () => {
      const box = await drive.boundingBox();
      if (!box) throw new Error('Drive button is hidden');
      await video.moveTo(box.x + box.width / 2, box.y + box.height / 2);
    });
    await video.segment('fast', async () => {
      await video.click(drive);
      await advanceDrive(video, () => !window.roverDemo.read().clear);
      await advanceDrive(video, () => {
        const s = window.roverDemo.read();
        if (s.angle !== 'side' || s.transitioning) throw new Error('Changed angle during the fast crossing');
        return s.clear && s.distance >= 4;
      });
    });
    await video.segment('turn', async () => {
      await advanceDrive(video, () => {
        const s = window.roverDemo.read();
        if (!s.clear) throw new Error('Late camera change');
        return ['bend', 'lift'].includes(s.angle) && !s.transitioning;
      });
    });
    await video.segment('pass', async () => {
      await advanceDrive(video, () => {
        const s = window.roverDemo.read();
        if (!s.clear || s.angle === 'side') throw new Error('Lost the crossing');
        return s.distance >= 10;
      });
    });
    await video.segment('finish', async () => {
      await advanceDrive(video, () => {
        const s = window.roverDemo.read();
        if (!s.clear) throw new Error('Lost the convoy on return');
        return s.angle === 'side' && !s.transitioning && s.event === 'relay-online';
      });
      await video.hold(1200);
    });
  },
});
