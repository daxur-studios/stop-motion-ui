import { defineWindowsDemo, kokoroSpeech } from '@daxur-studios/stop-motion-ui';

const shows = text => frame => frame.controls.some(c => c.text === text);

export default defineWindowsDemo({
  batch: { root: './Demo files', file: 'Dispatch/Start parcel.bat' },
  executable: './Demo files/Dispatch/Parcel.exe',
  ocr: true,
  audioProvider: kokoroSpeech(),
  async run({ demo }) {
    await demo.capture({ id: 'files', narration: 'Start in the demo files folder.' });
    await demo.click('Dispatch', {
      id: 'folder', ready: shows('Start parcel.bat'), narration: 'Open the dispatch folder.',
    });
    await demo.click('Start parcel.bat', {
      id: 'launch', ready: shows('Select a delivery slot'),
      narration: 'Run the batch file to start the booking application.',
    });
    await demo.click({ ocr: 'Morning' }, {
      id: 'slot', ready: shows('Morning selected'), narration: 'Select the morning delivery slot.',
    });
  },
});
