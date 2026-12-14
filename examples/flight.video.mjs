import { defineVideo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';
import { readFile } from 'node:fs/promises';

// Run with --narration off for a silent rehearsal. Copy flight.html alongside this file.
export default defineVideo({
  viewport: { width: 920, height: 620 },
  pointer: { x: 780, y: 520 },
  audioProvider: kokoroSpeech(),
  segments: [
    { id: 'from', narration: 'Flight D X one oh five leaves at eight thirty.' },
    { id: 'to', narration: 'We want it here, at seven fifty.' },
    { id: 'move', narration: 'Grab the flight, drag it left, and release.' },
    { id: 'busy', narration: 'There’s a clash. Sam is still on the Madrid flight until eight oh three.' },
    { id: 'review', narration: 'Open the crew review.' },
    { id: 'crew', narration: 'Select Ben Lee. He’s available.' },
    { id: 'apply', narration: 'Now apply the change.' },
    { id: 'done', narration: 'Ben takes the flight at seven fifty.' },
  ],
  async ready(page) {
    await page.setContent(await readFile(new URL('./flight.html', import.meta.url), 'utf8'));
  },
  async run({ page, video }) {
    const flight = page.getByTestId('flight');
    const shift = { offset: { x: -40 * Number(await flight.getAttribute('data-pixels-per-minute')) } };
    await video.focus('from', flight, { label: 'DX 105 · 08:30' });
    await video.focus('to', flight, { ...shift, label: '07:50  ←  08:30' });
    await video.segment('move', async () => {
      await video.drag(flight, shift);
      await page.getByRole('status').filter({ hasText: 'Sam is busy' }).waitFor();
    });
    await video.focus('busy', page.getByTestId('busy'), { label: 'Sam busy until 08:03', tone: 'neutral' });
    const dialog = page.getByRole('dialog');
    const review = page.getByRole('button', { name: 'Review crew' });
    await video.focus('review', review, { label: 'Review crew' }, async () => {
      await video.click(review);
      await dialog.waitFor();
    });
    const ben = dialog.getByRole('button', { name: /Ben Lee/ });
    const apply = dialog.getByRole('button', { name: 'Apply change' });
    await video.focus('crew', ben, { label: 'Choose Ben Lee' }, async () => {
      await video.click(ben);
      await dialog.locator('button[aria-pressed=true]').filter({ hasText: 'Ben Lee' }).waitFor();
    });
    await video.focus('apply', apply, { label: 'Confirm' }, async () => {
      await video.click(apply);
      await dialog.waitFor({ state: 'hidden' });
      await flight.filter({ hasText: '07:50 · Ben Lee' }).waitFor();
    });
    await video.focus('done', flight, { label: '07:50 · Ben Lee' });
  },
});
