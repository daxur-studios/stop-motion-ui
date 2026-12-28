import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { recordPage } from '../lib/record-page.mjs';

test('idle MP4 holds show the current page, caption and speed badge without pointer input', async () => {
  await checkIdleHolds();
});

test('idle holds refresh even when Chromium sends no screencast paint for a cue', async t => {
  await checkIdleHolds(t);
});

async function checkIdleHolds(silentStreamTest) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    let session;
    if (silentStreamTest) {
      const context = page.context();
      const connect = context.newCDPSession.bind(context);
      silentStreamTest.mock.method(context, 'newCDPSession', async target => {
        session = await connect(target);
        return session;
      });
    }
    await page.setContent('<body style="background:white"><main style="width:60px;height:60px;background:red"></main>');
    // Put successive paints inside one sampling interval, then stop painting.
    const result = await recordPage(page, {
      captureMode: 'realtime',
      captureFps: 2,
      segments: [
        { id: 'before', caption: 'Start' },
        { id: 'waiting', caption: 'Waiting for the project to finish saving', fitSeconds: 0.5 },
        { id: 'after', caption: 'Project saved' },
      ],
      async run({ video }) {
        await video.segment('before', async () => {
          await video.hold(1400);
          // Reproduce a missing paint independently of Chrome's compositor timing.
          if (silentStreamTest) await session.send('Page.stopScreencast');
        });
        await video.segment('waiting', () => video.hold(900));
        await video.segment('after', async () => {
          await page.locator('main').evaluate(el => el.style.background = 'blue');
          await video.hold(900);
        });
      },
    }, { out: 'artifacts/videos/idle-test', codec: 'h264' });

    // reviewFrames are decoded from the midpoint of each encoded segment.
    const samples = [];
    for (const { file } of result.reviewFrames) {
      // Average small patches of the solid backgrounds, away from the text.
      const pixels = await sharp(file).resize(80, 45).removeAlpha().raw().toBuffer();
      const pixel = (x, y, channel = 0) => pixels[(y * 80 + x) * 3 + channel];
      const color = pixel(4, 4) - pixel(4, 4, 2);
      const caption = [40, 33, 25].filter(x => pixel(x, 38) < 150).length;
      samples.push({
        page: color > 150 ? 'red' : color < -150 ? 'blue' : 'unknown',
        badge: pixel(74, 3) < 150,
        caption: ['missing', 'short', 'medium', 'long'][caption],
      });
    }
    assert.deepEqual(samples, [
      { page: 'red', badge: false, caption: 'short' },
      { page: 'red', badge: true, caption: 'long' },
      { page: 'blue', badge: false, caption: 'medium' },
    ]);
  } finally { await browser.close(); }
}
