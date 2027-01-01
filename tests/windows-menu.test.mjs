import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { captureDemo } from '../lib/capture.mjs';
import { command } from '../lib/system.mjs';
import { placement, saveWindowsFrames } from '../lib/windows/batch.mjs';

async function fixture(t, extra = '') {
  const dir = await mkdtemp(path.join(tmpdir(), 'menu rehearsal '));
  t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 }));
  await command(path.join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
    ['/nologo', '/target:winexe', '/out:' + path.join(dir, 'Parcel.exe'),
      fileURLToPath(new URL('../examples/Parcel.cs', import.meta.url))]);
  await writeFile(path.join(dir, 'Start parcel.bat'), '@echo off\r\nstart "" ".\\Parcel.exe" Dispatch --legacy-dpi' + extra + '\r\n');
  return async (options, run) => {
    const scenario = path.join(dir, 'scenario');
    await captureDemo({ mode: 'windows', executable: 'Parcel.exe', ...options, run }, scenario,
      { recipeDir: dir, signal: new AbortController().signal, narration: 'off' });
    const manifest = JSON.parse(await readFile(path.join(scenario, 'manifest.json')));
    for (const event of manifest.events) {
      const { width, height } = await sharp(path.join(scenario, event.screenshotRef)).metadata();
      assert.deepEqual({ width, height }, manifest.viewport);
    }
    return manifest;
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

test('the app can open a native menu far from the click on either side', windows, async t => {
  const record = await fixture(t);
  const steps = [
    { x: 120, caption: 'Slot details', status: 'Morning details' },
    { x: 490, caption: 'Cancel selection', status: 'Cancelled' },
  ];
  const manifest = await record({ args: ['Dispatch', '--legacy-dpi', '--offset-menu'] }, async ({ demo }) => {
    await demo.capture({ id: 'start' });
    for (const step of steps) {
      const click = { x: step.x, y: 140 };
      const { menu } = await demo.rightClick(click, { id: 'open' + step.x, ready: f => !!f.menu });
      assert.ok(step.x === 120 ? menu.x > click.x + 100 : menu.x + menu.width < click.x - 100);
      const item = menu.items.find(i => i.text === step.caption);
      await demo.chooseMenu(step.caption, {
        id: 'choose' + step.x, ready: f => !f.menu && f.controls.some(c => c.text === step.status),
      });
      step.expected = [click, { x: item.x, y: item.y }];
    }
  });
  assert.deepEqual(manifest.events.slice(1).map(({ cursor: { x, y } }) => ({ x, y })),
    steps.flatMap(step => step.expected));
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

for (const batch of [false, true]) {
  test('a tall menu extends the ' + (batch ? 'batch replay' : 'direct recording') + ' without moving the client', windows, async t => {
    const record = await fixture(t, ' --large-menu');
    const ocr = process.env.TEST_WINDOWS_OCR === '1';
    const viewport = { width: 864, height: 720 };
    const launch = batch ? { batch: { root: '.', file: 'Start parcel.bat', viewport } }
      : { args: ['Dispatch', '--legacy-dpi', '--large-menu'] };
    let menu, capture, item;
    const manifest = await record({ ...launch, ocr }, async ({ demo }) => {
      await demo.capture({ id: 'start' });
      if (batch) await demo.click('Start parcel.bat', { id: 'open', ready: f => f.title === 'Dispatch' });
      const frame = await demo.rightClick({ x: 105, y: 240 }, { id: 'menu', ready: f => !!f.menu });
      ({ menu, capture } = frame);
      assert.equal(menu.items.length, 18);
      assert.ok(menu.y < 0 || menu.y + menu.height > frame.height);
      assert.ok(menu.y + capture.top >= 0 && menu.y + capture.top + menu.height <= capture.height);
      assert.ok(menu.x + capture.left >= 0 && menu.x + capture.left + menu.width <= capture.width);
      item = menu.items.at(-1);
      if (ocr) assert.ok(frame.words.some(w => w.y >= menu.y && w.y < menu.y + menu.height));
      await demo.chooseMenu(item.text, { id: 'check', ready: f => f.controls.some(c => c.text === 'Status verified') });
    });
    const top = capture.top;
    const area = { width: capture.width, height: capture.height + (menu.y + menu.height > 321 ? 24 : 0) };
    const box = batch ? placement(area, viewport) : { left: 0, top: 0, ...area };
    if (batch) assert.deepEqual(manifest.viewport, viewport);
    else assert.equal(manifest.viewport.height, area.height + area.height % 2);
    for (const [event, target] of [[manifest.events.at(-2), { x: 105, y: 240 }], [manifest.events.at(-1), item]]) {
      assert.equal(event.cursor.x, box.left + target.x * box.width / area.width);
      assert.equal(event.cursor.y, box.top + (top + target.y) * box.height / area.height);
    }
  });
}

test('menus above, left and below the client keep one origin for every frame and click', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'menu replay '));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const shots = [];
  const client = { width: 100, height: 80, left: 0, top: 0 };
  for (const capture of [client, { width: 130, height: 100, left: 30, top: 20 },
    client, { ...client, width: 141, height: 121 }]) {
    const file = path.join(dir, shots.length + '.png');
    const { width, height, left, top } = capture;
    await sharp({ create: { width, height, channels: 3, background: 'black' } })
      .composite([{ input: { create: { width: 100, height: 80, channels: 3, background: 'red' } }, left, top }])
      .png().toFile(file);
    shots.push({ ...client, pid: 1, file, capture, event: { cursor: { x: 10, y: 15 } } });
  }
  shots[1].point = { x: 0, y: 0 };
  shots[2].point = { x: -12, y: -5 };
  shots[3].point = { x: 99, y: 79 };
  const viewport = {};
  await saveWindowsFrames(shots, { async saveScreenshot(png) {
    const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(info.width, 196);
    assert.equal(info.height, 166);
    assert.equal(data.indexOf(255), (20 * info.width + 30) * 3);
  } }, viewport, false);
  assert.deepEqual(shots.slice(1).map(s => s.event.cursor), [{ x: 30, y: 20 }, { x: 18, y: 15 }, { x: 129, y: 99 }]);
});
