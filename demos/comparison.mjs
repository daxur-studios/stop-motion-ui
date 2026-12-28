import assert from 'node:assert/strict';
import { kokoroSpeech } from '@daxur-studios/stop-motion-ui';
import { advanceDrive, host } from './host.mjs';

export async function verifyDrive(page, video, pair, paths, dips) {
  await advanceDrive(video, index => {
    const state = window.comparison();
    return state.pair === index && state.panels.every(p => p.finished);
  }, pair);
  const { panels } = await page.evaluate(() => window.comparison());
  assert.deepEqual(panels.map(p => p.shots), paths);
  assert.deepEqual(panels.map(p => p.dips), dips);
  for (const panel of panels) {
    assert.ok(!panel.clipped && panel.clear);
    assert.ok(panel.maxElevation <= 31.01, 'Unexpected climb during a glide');
  }
  return panels;
}

export function comparison(live = false) {
  return {
    ...host,
    stepPageFrames: true,
    viewport: { width: 1280, height: 680 },
    pointer: { x: 930, y: 72 },
    browser: process.env.ROVER_CHROME === '1'
      ? { channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] }
      : undefined,
    captureFps: 30,
    audioProvider: kokoroSpeech(),
    async ready(page) {
      await page.goto(live ? '/compare.html?live' : '/compare.html');
      await page.waitForFunction(() => window.comparison?.().panels.every(p => p.clear && p.shots[0] === 'side'));
    },
  };
}

export async function introduce(page, video) {
  const start = page.getByRole('button', { name: 'Start drive' });
  await video.segment('intro', async () => {
    const box = await start.boundingBox();
    assert.ok(box);
    await video.moveTo(box.x + box.width * 0.86, box.y + box.height * 0.7);
  });
  return start;
}
