import assert from 'node:assert/strict';
import { defineVideo } from '@daxur-studios/stop-motion-ui';
import { advanceDrive } from './host.mjs';
import { comparison, introduce, verifyDrive } from './comparison.mjs';

const detour = ['side', 'bend', 'side'];

async function verifyLive(page, video, pair) {
  const panels = await verifyDrive(page, video, pair, [pair ? detour : ['side'], detour], [1, 1]);
  for (const panel of panels) {
    const duration = panel.recoveredAt - panel.blockedAt;
    if (panel.shots.length === 1) {
      assert.ok(duration > 0 && duration < 1);
      continue;
    }
    const delay = panel.changes[1] - panel.blockedAt;
    assert.ok(delay >= 1 - 1e-9 && delay <= 1.12);
    assert.ok(duration > 1 && duration < 2.5);
    assert.ok(panel.changes[2] - panel.lastSideBlock >= 2);
  }
  if (pair) assert.ok(panels[1].changes[2] > panels[0].changes[2] + 1);
}

export default defineVideo({
  ...comparison(true),
  segments: [
    { id: 'intro', narration: 'These cameras can only see where the trucks are right now.' },
    { id: 'pass', narration: 'Watch the truck on the right hit the brakes.' },
    { id: 'rise', narration: 'After a second of cover, the camera lifts to see past it.' },
    { id: 'return', narration: 'The fast truck on the left never triggers a move.' },
    { id: 'again', narration: 'This time both trucks stop. Watch the side view indicators below.' },
    { id: 'wait', narration: 'Both cameras need two clear seconds before returning.' },
    { id: 'delay', narration: 'On the right, a second truck resets that timer.' },
    { id: 'finish', narration: 'Both cameras settle back at twenty degrees.' },
  ],
  async run({ page, video }) {
    const start = await introduce(page, video);
    await video.segment('pass', async () => {
      await video.click(start);
      await advanceDrive(video, () => window.comparison().panels[1].dips === 1);
    });
    await video.segment('rise', () => advanceDrive(video, () => window.comparison().panels[1].shots.length === 3));
    await video.segment('return', () => verifyLive(page, video, 0));
    await video.segment('again', async () => {
      await video.click(page.getByRole('button', { name: 'Add a truck' }));
      await advanceDrive(video, () => {
        const { pair, panels } = window.comparison();
        return pair === 1 && panels.every(p => p.shots.length === 2);
      });
    });
    await video.segment('wait', () => advanceDrive(video, () => window.comparison().panels[1].lastSideBlock > 6));
    await video.segment('delay', () => verifyLive(page, video, 1));
    await video.segment('finish', () => video.hold(900));
  },
});
