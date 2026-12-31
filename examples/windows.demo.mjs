import { defineWindowsDemo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';

const shows = text => frame => frame.controls.some(control => control.text === text);

export default defineWindowsDemo({
  executable: './Parcel.exe',
  ocr: true,
  audioProvider: kokoroSpeech(),
  async run({ demo }) {
    await demo.capture({ id: 'start', narration: 'Choose a delivery slot.' });
    // The blue panel paints its own text. Stop if the word is missing or repeated.
    await demo.click({ ocr: 'Morning' }, {
      id: 'morning', ready: shows('Morning selected'),
      narration: 'Select the morning slot, from eight until ten.',
    });
    await demo.click('Confirm', {
      id: 'confirm', ready: shows('Morning delivery booked'),
      narration: 'Confirm the booking and check the delivery window.',
    });
    await demo.click('Done', {
      id: 'return', ready: shows('Booked'),
      narration: 'The status now reads booked.',
    });
  },
});
