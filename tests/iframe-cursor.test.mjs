import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { defineVideo, captureVideo } from '../lib/video.mjs';

test('stepped capture paints each intermediate cursor position above an iframe', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'iframe-cursor-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const recipe = defineVideo({
    captureFps: 24,
    viewport: { width: 960, height: 180 },
    async ready(page) {
      await page.setContent(`<style>body{background:black}iframe{border:0;position:absolute;left:120px;top:20px;width:840px;height:160px}</style>
        <iframe srcdoc="<body style='margin:0;height:100vh;background:black' onclick='this.dataset.clicked=event.clientX'
          onpointerdown='this.dataset.down=event.clientX' onpointerup='this.dataset.up=event.clientX'>
          <button style='position:absolute;left:400px;top:40px;width:40px;height:40px;border:none;outline:none;background:black'></button>"></iframe>`);
      await page.frameLocator('iframe').locator('body').waitFor();
    },
    segments: [{ id: 'out' }, { id: 'back' }, { id: 'drag' }],
    async run({ page, video }) {
      await video.segment('out', () => video.clickAt(880, 80));
      const body = page.frameLocator('iframe').locator('body');
      assert.equal(await body.getAttribute('data-clicked'), '760');
      await video.segment('back', async () => {
        await video.moveTo(200, 80);
        await video.click(body.locator('button'));
        assert.equal(await body.getAttribute('data-clicked'), '420');
      });
      await video.segment('drag', () => video.dragAt({ x: 540, y: 80 }, { x: 400, y: 80 }));
      assert.equal(await body.getAttribute('data-down'), '420');
      assert.equal(await body.getAttribute('data-up'), '280');
      assert.equal(await page.frameLocator('iframe').locator('#__stop-motion-video').count(), 0);
    },
  });
  await captureVideo(recipe, dir, { recipeDir: dir, cacheDir: dir, narration: 'off', signal: new AbortController().signal });
  const { frames, pointerTrack, segments } = JSON.parse(await readFile(path.join(dir, 'recording.json')));
  assert.ok(pointerTrack.length >= 24);
  let previous = pointerTrack[0].x;
  for (const { x, sourceTime } of pointerTrack.slice(1)) {
    const frame = frames.find(f => f.sourceTime === sourceTime);
    // Read through the white arrowhead in the JPEG, independently of the DOM and track.
    const row = await sharp(path.join(dir, frame.file)).extract({ left: 0, top: 90, width: 960, height: 1 })
      .greyscale().raw().toBuffer();
    const dragging = sourceTime > segments[2].start;
    const painted = row.findIndex((v, i) => i >= x - 5 && v > 165);
    if (dragging) {
      assert.ok(row.slice(Math.floor(x) - 20, Math.ceil(x) - 14).some(v => v > 165), 'press ring follows drag');
    }
    assert.ok(Math.abs(painted - x) <= 3, `cursor at ${painted}, expected ${x} at ${sourceTime}s`);
    assert.ok(Math.abs(previous - x) <= 42, 'travel stays within 42px per frame at 24fps');
    previous = x;
  }
});
