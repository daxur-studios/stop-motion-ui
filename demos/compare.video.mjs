import { defineVideo } from '@daxur-studios/stop-motion-ui';
import { advanceDrive } from './host.mjs';
import { comparison, introduce, verifyDrive } from './comparison.mjs';

export default defineVideo({
  ...comparison(),
  segments: [
    { id: 'intro', narration: 'Watch the scout in each view. Both cameras prefer the side.' },
    { id: 'cluster', narration: 'The right camera rises early to avoid a longer block.' },
    { id: 'passes', narration: 'On the left, each truck blocks the view for less than a second.' },
    { id: 'return', narration: 'After two clear seconds with room ahead, the right camera returns to the side.' },
    { id: 'gaps', narration: 'Now the trucks are slower. Both cameras turn to see past them.' },
    { id: 'short', narration: 'On the left, the next truck is too close for a safe return.' },
    { id: 'long', narration: 'The longer gap on the right leaves time to return, then turn again.' },
    { id: 'finish', narration: 'Neither camera climbs above thirty one degrees.' },
  ],
  async run({ page, video }) {
    const start = await introduce(page, video);
    await video.segment('cluster', async () => {
      await video.click(start);
      await advanceDrive(video, () => window.comparison().panels[0].dips >= 1);
    });
    await video.segment('passes', async () => {
      await advanceDrive(video, () => {
        const [left, right] = window.comparison().panels;
        return left.dips === 3 && right.shots.length === 3;
      });
    });
    await video.segment('return', () => verifyDrive(page, video, 0, [['side'], ['side', 'bend', 'side']], [3, 0]));
    await video.segment('gaps', async () => {
      await video.click(page.getByRole('button', { name: 'Compare gaps' }));
      await advanceDrive(video, () => {
        const { pair, panels } = window.comparison();
        return pair === 1 && panels.every(p => p.shots.length === 2);
      });
    });
    await video.segment('short', async () => {
      await advanceDrive(video, () => window.comparison().panels[1].shots.length === 3);
    });
    await video.segment('long', () => verifyDrive(page, video, 1, [['side', 'bend'], ['side', 'bend', 'side', 'bend']], [0, 0]));
    await video.segment('finish', () => video.hold(900));
  },
});
