import { test } from '@playwright/test';
import { kokoroSpeech, recordPage } from '@daxur-studios/stop-motion-ui';
import { openProject, saveProject } from './save';

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, video: 'off' });

test('record a project save', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  await openProject(page);
  const spoken = process.env['DEMO_SPEECH'] === 'kokoro';
  const result = await recordPage(page, {
    narration: spoken ? 'short' : 'off',
    audioProvider: spoken ? kokoroSpeech() : undefined,
    segments: [
      { id: 'before', caption: 'Unsaved changes', narration: 'This project has unsaved changes.' },
      { id: 'save', caption: 'Save the project', narration: 'The status confirms that the changes were saved.' },
    ],
    async run({ video }) {
      await video.segment('before', () => video.hold(900));
      await video.segment('save', async () => {
        await saveProject(page, target => video.click(target));
        await video.hold(1000);
      });
    },
  }, { out: 'artifacts/videos/save' });

  console.log(result.resultPath);
  await testInfo.attach('Walkthrough', { path: result.video, contentType: 'video/mp4' });
});
