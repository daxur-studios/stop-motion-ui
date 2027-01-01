import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { captureDemo } from '../lib/capture.mjs';
import { command } from '../lib/system.mjs';
import { placement } from '../lib/windows/batch.mjs';

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'menu rehearsal '));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  await command(path.join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo', '/target:winexe', '/out:' + path.join(dir, 'Parcel.exe'),
      fileURLToPath(new URL('../examples/Parcel.cs', import.meta.url))]);
  await writeFile(path.join(dir, 'Start parcel.bat'), '@echo off\r\nstart "" ".\\Parcel.exe" Dispatch --legacy-dpi\r\n');
  return async (options, run) => {
    const scenario = path.join(dir, 'scenario');
    await captureDemo({ mode: 'windows', executable: 'Parcel.exe', ...options, run }, scenario,
      { recipeDir: dir, signal: new AbortController().signal, narration: 'off' });
    return JSON.parse(await readFile(path.join(scenario, 'manifest.json')));
  };
}

const windows = { skip: process.platform !== 'win32', timeout: 30000 };

test('native menu follows a right-click and selects the last command', windows, async t => {
  const record = await fixture(t);
  await record({}, async ({ demo }) => {
    await demo.capture({ id: 'start' });
    const menu = await demo.rightClick({ x: 160, y: 135 }, { id: 'menu', ready: f => !!f.menu });
    assert.ok(Math.abs(menu.menu.x - 160) < 16 && Math.abs(menu.menu.y - 135) < 16);
    await demo.chooseMenu('Cancel selection', {
      id: 'cancel', ready: f => f.controls.some(c => c.text === 'Cancelled'),
    });
  });
});

test('a legacy app paints the entire client after a batch launch and anchors a native menu', windows, async t => {
  const record = await fixture(t);
  const ocr = process.env.TEST_WINDOWS_OCR === '1';
  const viewport = { width: 800, height: 600 };
  const batch = { root: '.', file: 'Start parcel.bat', viewport };
  let expected;
  const manifest = await record({ batch, ocr }, async ({ demo }) => {
    await demo.capture({ id: 'start' });
    const app = await demo.click('Start parcel.bat', { id: 'open', ready: f => f.title === 'Dispatch' });
    assert.deepEqual([app.width, app.height], [641, 321]);
    const corner = await sharp(app.png).extract({ left: 630, top: 310, width: 1, height: 1 }).raw().toBuffer();
    assert.ok(corner[0] > 200, 'legacy app must paint the lower right corner');
    const target = ocr ? { ocr: 'Morning' } : { x: 180, y: 140 };
    await assert.rejects(demo.rightClick(target, { id: 'unsafe-menu' }), /ready check/);
    const frame = await demo.rightClick(target, { id: 'menu', ready: f => !!f.menu });
    const word = app.words?.find(w => w.text === 'Morning');
    const x = word ? word.x + word.width / 2 : target.x;
    const y = word ? word.y + word.height / 2 : target.y;
    assert.ok(Math.abs(frame.menu.x - x) < 12 && Math.abs(frame.menu.y - y) < 12);
    assert.equal(frame.menu.items.find(i => i.text === 'Slot details').enabled, true);
    await assert.rejects(demo.click({ x: 140, y: 135 }, { id: 'behind', ready: () => true }), /chooseMenu/);
    for (const caption of ['Unavailable', 'Missing'])
      await assert.rejects(demo.chooseMenu(caption, { id: caption, ready: () => true }), /enabled menu item/);
    const result = await demo.chooseMenu('Slot details', {
      id: 'details', ready: f => f.controls.some(c => c.text === 'Morning details'),
    });
    assert.equal(result.menu, null);
    const item = frame.menu.items.find(i => i.text === 'Slot details');
    const box = placement(frame, viewport);
    expected = { x: box.left + item.x * box.width / frame.width, y: box.top + item.y * box.height / frame.height };
  });
  const { cursor } = manifest.events.at(-1);
  assert.deepEqual({ x: cursor.x, y: cursor.y }, expected);
});
