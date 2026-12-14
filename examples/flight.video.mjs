import { defineVideo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';
import { readFile } from 'node:fs/promises';

// Run with --narration off for a silent rehearsal. Copy flight.html alongside this file.
const flight = page => page.getByTestId('flight');
const dialog = page => page.getByRole('dialog');
export default defineVideo({
  viewport: { width: 920, height: 620 },
  pointer: { x: 780, y: 520 },
  audioProvider: kokoroSpeech(),
  async ready(page) {
    await page.setContent(await readFile(new URL('./flight.html', import.meta.url), 'utf8'));
    await flight(page).filter({ hasText: '08:30' }).waitFor();
  },
  steps: [
    {
      id: 'from', target: flight, point: true, label: 'DX 105 · 08:30',
      narration: 'Flight D X one oh five leaves at eight thirty.',
    },
    {
      id: 'move', target: flight, label: '07:50  ←  08:30',
      narration: 'Drag it left to seven fifty, then release.',
      drag: { offset: { x: -40 * 5 } }, // Forty minutes at five CSS pixels per minute.
      beforeDrop: page => flight(page).filter({ hasText: '07:50' }).waitFor(),
      ready: page => page.getByRole('status').filter({ hasText: 'Sam is busy' }).waitFor(),
    },
    {
      id: 'busy', target: page => page.getByTestId('busy'), label: 'Sam busy until 08:03',
      narration: 'There’s a clash. Sam is still on the Madrid flight until eight oh three.',
    },
    {
      id: 'review', target: page => page.getByRole('button', { name: 'Review crew' }),
      label: 'Review crew', narration: 'Open the crew review.', click: true,
      ready: page => dialog(page).waitFor(),
    },
    {
      id: 'crew', target: page => dialog(page).getByRole('button', { name: /Ben Lee/ }),
      label: 'Choose Ben Lee', narration: 'Select Ben Lee. He’s available.', click: true,
      ready: page => dialog(page).locator('button[aria-pressed=true]').filter({ hasText: 'Ben Lee' }).waitFor(),
    },
    {
      id: 'apply', target: page => dialog(page).getByRole('button', { name: 'Apply change' }),
      label: 'Confirm', narration: 'Now apply the change.', click: true,
      async ready(page) {
        await dialog(page).waitFor({ state: 'hidden' });
        await flight(page).filter({ hasText: '07:50 · Ben Lee' }).waitFor();
      },
    },
    {
      id: 'done', target: flight, label: '07:50 · Ben Lee',
      narration: 'Ben takes the flight at seven fifty.',
    },
  ],
});
