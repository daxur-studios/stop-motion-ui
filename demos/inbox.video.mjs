import { defineVideo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';
import { host } from './host.mjs';
import { tickets } from './tickets.mjs';

export default defineVideo({
  ...host,
  audioProvider: kokoroSpeech(),
  segments: [
    { id: 'open', narration: 'Owen is missing a receipt. Let’s open his request in the support inbox.' },
    { id: 'assign', narration: 'Assigning the ticket tells the team who is looking after it.' },
    {
      id: 'resolve',
      narration: 'Once the receipt has been sent, we can resolve the ticket. Two requests are still open.',
    },
  ],
  async ready(page) {
    await page.goto('/capture/inbox');
    await page.locator('[data-ready=true]').waitFor();
  },
  async run({ page, video }) {
    const ticket = tickets(page, (target) => video.click(target));
    await video.segment('open', ticket.open);
    await video.segment('assign', ticket.assign);
    await video.segment('resolve', async () => {
      await ticket.resolve();
      await video.hold(900);
    });
  },
});
