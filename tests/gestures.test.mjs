import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import path from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { recordPage } from '@daxur-studios/stop-motion-ui';
import { createPacedMouse } from '../lib/paced-mouse.mjs';
import { withFocus } from '../lib/focus.mjs';
import { captureDemo } from '../lib/capture.mjs';
import { renderGif } from '../lib/render-gif.mjs';
import { command, mediaBinary } from '../lib/system.mjs';

const viewport = { width: 640, height: 400 };
const board = `<style>button{position:fixed;top:140px;width:100px;height:60px}</style>
  <button style="left:100px">Start</button><button style="left:400px">Finish</button>
  <dialog><button style="left:300px" onclick="this.closest('dialog').close()">Apply</button></dialog>
  <script>
    window.events = [];
    for (const name of ['pointermove','pointerdown','pointerup'])
      document.addEventListener(name, e => events.push([name,e.clientX,e.buttons]));
    document.querySelector('button').onpointerdown = e => e.target.setPointerCapture(e.pointerId);
  </script>`;
const makeDir = () => mkdtemp(path.join(tmpdir(), 'smui-gestures-'));

test('a host page records a real drag, delayed speech and a click through a modal cue', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport });
  await page.setContent(board);
  const out = await makeDir();
  const audio = path.join(out, 'test.wav');
  await command(mediaBinary('ffmpeg'), ['-y', '-f', 'lavfi', '-i', 'sine=frequency=550:duration=0.6', audio]);
  const source = page.getByRole('button', { name: 'Start' });
  const destination = page.getByRole('button', { name: 'Finish' });
  const result = await recordPage(page, {
    segments: [{ id: 'preview', audio }, { id: 'shift' }, { id: 'confirm' }],
    async run({ video }) {
      await video.focus('preview', source, { offset: { x: 300 }, label: 'Here' });
      assert.equal(await page.evaluate(() => events.some(e => e[1] !== 80)), false);
      await video.segment('shift', async () => {
        await video.drag(source, destination, { beforeDrop: async () => {
          assert.deepEqual(await page.evaluate(() => events.at(-1)), ['pointermove', 450, 1]);
          assert.equal(await page.locator('#__stop-motion-video #press').isVisible(), true);
        } });
        const events = await page.evaluate(() => window.events);
        assert.deepEqual(events.find(e => e[0] === 'pointerdown'), ['pointerdown', 150, 1]);
        assert.deepEqual(events.at(-1), ['pointerup', 450, 0]);
        assert.ok(new Set(events.filter(e => e[2] && e[1] > 150 && e[1] < 450).map(e => e[1])).size >= 5);
        await page.locator('dialog').evaluate(el => el.showModal());
      });
      const apply = page.getByRole('button', { name: 'Apply' });
      await video.focus('confirm', apply, { tone: 'neutral' }, async () => {
        assert.equal(await page.locator('#__stop-motion-video:popover-open canvas').count(), 1);
        assert.equal(await apply.evaluate(el => el === document.activeElement), true);
        await video.click(apply);
        assert.equal(await page.getByRole('dialog').count(), 0);
      });
    },
  }, { out, fps: 12, codec: 'h264' });
  const timeline = JSON.parse(await readFile(path.join(result.runDir, 'timeline.json')));
  const first = timeline.segments[0];
  assert.ok(first.audioOffset >= 0.15 && first.outputDuration >= first.audioOffset + 0.6);
  assert.equal(await page.locator('#__stop-motion-video').count(), 0);
});

test('cues track without hover and failed drags release the mouse', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport });
  await page.setContent(board);
  const mouse = await createPacedMouse(page);
  const start = page.getByRole('button', { name: 'Start' });
  await assert.rejects(mouse.drag(start, { offset: { x: 500 } }), /viewport/);
  assert.equal(await page.evaluate(() => events.some(e => e[2])), false);
  await assert.rejects(mouse.drag(start, { offset: { x: 100 } }, {
    beforeDrop: async () => { throw new Error('failed check'); },
  }), /failed check/);
  assert.deepEqual(await page.evaluate(() => events.at(-1)), ['pointerup', 250, 0]);
  const count = await page.evaluate(() => events.length);
  await assert.rejects(withFocus(page, start, {}, async () => {
    await start.evaluate(el => el.style.left = '320px');
    await page.waitForFunction(() => document.querySelector('canvas').getContext('2d').getImageData(316, 161, 1, 1).data[1] === 255);
    await start.evaluate(el => el.remove());
    await page.locator('canvas').waitFor({ state: 'detached' });
    throw new Error('end of cue');
  }), /end of cue/);
  assert.equal(await page.evaluate(() => events.length), count);
  assert.equal(await page.locator('canvas').count(), 0);
});

test('screenshot focus holds the current image without adding GIF steps', async () => {
  const dir = await makeDir();
  const signal = new AbortController().signal;
  await captureDemo({
    viewport, async run({ page, demo }) {
      await page.setContent(board);
      await demo.focus(page.getByRole('button', { name: 'Start' }), { id: 'start', label: 'Start' });
      assert.equal(await page.locator('canvas').count(), 0);
    },
  }, dir, { signal, narration: 'off' });
  const { events } = JSON.parse(await readFile(path.join(dir, 'manifest.json')));
  assert.deepEqual(events.map(e => e.id), ['start--lead', 'start', 'start--clear']);
  assert.equal(events[0].screenshotRef, events[1].screenshotRef);
  assert.notEqual(events[1].screenshotRef, events[2].screenshotRef);
  assert.equal((await renderGif(dir, dir, { signal })).frameCount, 1);
});
