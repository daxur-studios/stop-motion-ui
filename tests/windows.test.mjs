import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { defineWindowsDemo } from '../lib/index.mjs';
import { captureDemo } from '../lib/capture.mjs';
import { command } from '../lib/system.mjs';
import { gridBlock } from '../examples/windows-grid.mjs';
import { checkOcrFrame, checkWindows, quote, resolveTarget } from '../lib/windows/driver.mjs';
import example from '../examples/windows.demo.mjs';

test('Windows targets reject ambiguous, disabled and off-client clicks', () => {
  const ok = { text: 'OK', button: true, enabled: true, x: 24, y: 20 };
  const frame = { width: 100, height: 75, controls: [ok, { ...ok, button: false }] };
  assert.deepEqual(resolveTarget('OK', frame), { x: 24, y: 20 });
  assert.deepEqual(resolveTarget({ x: 0, y: 74 }, frame), { x: 0, y: 74 });
  for (const bad of [null, '', 'ok', { x: 1.1, y: 2 }, { x: -1, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 75 }])
    assert.throws(() => resolveTarget(bad, frame));
  frame.controls.push(ok);
  assert.throws(() => resolveTarget('OK', frame), /one enabled/);
  assert.throws(() => resolveTarget('OK', { ...frame, controls: [{ ...ok, enabled: false }] }), /one enabled/);
});

test('OCR targets require one exact match within a synchronous filter', () => {
  const word = { text: 'LEE', x: 10, y: 15, width: 30, height: 12 };
  const frame = { width: 200, height: 100, words: [word, { ...word, x: 110 }] };
  assert.deepEqual(resolveTarget({ ocr: 'LEE', where: w => w.x > word.x }, frame), { x: 125, y: 21 });
  assert.throws(() => resolveTarget({ ocr: 'LEE' }, frame), /found 2/);
  assert.throws(() => resolveTarget({ ocr: 'LEE', where: async () => true }, frame), /found 0/);
  for (const ocr of ['lee', 'LE', '', null]) assert.throws(() => resolveTarget({ ocr }, frame));
  assert.throws(() => resolveTarget({ ocr: 'LEE' }, { ...frame, words: [{ ...word, x: 190 }] }), /inside/);
});

test('stale OCR cannot authorize a click on changed pixels or a different window', () => {
  const previous = { window: 1, png: Buffer.from('a') };
  checkOcrFrame(previous, 1, Buffer.from('a'));
  assert.throws(() => checkOcrFrame(previous, 2, previous.png), /changed/);
  assert.throws(() => checkOcrFrame(previous, 1, Buffer.from('b')), /changed/);
});

test('grid filters scope repeated words using the current row and column headings', () => {
  const word = (text, x, y) => ({ text, x, y, width: 10, height: 10 });
  const columns = [word('B', 150, 0), word('A', 50, 0)];
  const rows = [word('Mon', 0, 20), word('Tue', 0, 70)];
  const words = [word('LEE', 50, 30), word('LEE', 150, 30), word('LEE', 150, 80)];
  const scope = { columns, rows, column: 'B', row: 'Mon' };
  assert.deepEqual(words.filter(gridBlock(scope)), [words[1]]);
  assert.deepEqual(words.filter(gridBlock({ ...scope, row: 'Tue' })), [words[2]]);
  assert.throws(() => gridBlock({ ...scope, row: 'Wed' }), /Missing/);
  assert.throws(() => gridBlock({ ...scope, columns: [...columns, columns[0]] }), /distinct/);
});

test('Windows launch requires a .exe and quotes arguments individually', async () => {
  assert.equal(quote(''), '""');
  assert.equal(quote('a b\\'), '"a b\\\\"');
  assert.equal(quote('say "ok"'), '"say \\"ok\\""');
  await assert.rejects(checkWindows({ executable: 'demo.cmd' }, '.'),
    process.platform === 'win32' ? /executable/ : /Windows host/);
});

test('the packaged Windows example records an inactive app and cleans up on success and failure',
  { skip: process.platform !== 'win32', timeout: 60000 }, async t => {
    const recipeDir = await mkdtemp(path.join(tmpdir(), 'windows example '));
    t.after(() => rm(recipeDir, { recursive: true, force: true, maxRetries: 5 }));
    const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
    await command(compiler, ['/nologo', '/target:winexe', '/out:' + path.join(recipeDir, 'Parcel.exe'),
      fileURLToPath(new URL('../examples/Parcel.cs', import.meta.url))]);
    const title = 'A "quoted" parcel\\';
    let pid;
    async function record(name, run, controller = new AbortController(), actionTimeoutMs = 5000, ocr = false) {
      const dir = path.join(recipeDir, name);
      pid = undefined;
      try {
        await captureDemo(defineWindowsDemo({ ...example, args: [title], actionTimeoutMs, ocr,
          async run(context) {
            const frame = await context.demo.inspect();
            pid = frame.pid;
            assert.equal(frame.title, title);
            await run(context);
          },
        }), dir, { recipeDir, narration: 'off', signal: controller.signal });
        return JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
      } finally {
        if (pid) {
          for (let i = 0; i < 50; ++i) {
            try { process.kill(pid, 0); } catch { break; }
            await delay(40);
          }
          assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
        }
      }
    }
    const manifest = await record('scenario', async ({ demo }) => {
      await demo.capture({ id: 'start' });
      await demo.click({ x: 420, y: 140 }, { id: 'morning' });
      await demo.click('Confirm', { id: 'confirm' });
      await demo.click('Done', { id: 'return' });
    });
    assert.equal(manifest.backend, 'windows');
    assert.deepEqual(manifest.viewport, { width: 642, height: 322 });
    assert.deepEqual(manifest.events.map(e => e.type), ['navigate', 'click', 'click', 'click']);
    assert.deepEqual(manifest.events.map(e => e.id), ['start', 'morning', 'confirm', 'return']);
    assert.equal(manifest.events[1].cursor.x, 420);
    if (process.env.TEST_WINDOWS_OCR === '1') {
      const text = await record('ocr', example.run, undefined, 15000, example.ocr);
      assert.deepEqual(text.events.map(e => e.id), manifest.events.map(e => e.id));
      assert.ok(text.events[1].cursor.x < 200);
      await assert.rejects(record('no-check', async ({ demo }) => {
        await demo.capture({ id: 'start' });
        await demo.click({ ocr: 'Morning' }, { id: 'bad' });
      }, undefined, 15000, true), /require a ready/);
    }
    await assert.rejects(record('disabled', async ({ demo }) => {
      await demo.capture({ id: 'start' });
      await demo.click('Confirm', { id: 'bad' });
    }), { step: 'bad', message: /one enabled/ });
    await assert.rejects(record('unchanged', async ({ demo }) => {
      await demo.capture({ id: 'start' });
      await demo.click({ x: 5, y: 5 }, { id: 'empty' });
    }, undefined, 3000), { step: 'empty', message: /timed out/ });
    const controller = new AbortController();
    await assert.rejects(record('cancel', async ({ demo }) => {
      await demo.capture({ id: 'cancel', ready: () => { controller.abort(); return false; } });
    }, controller), { name: 'AbortError' });
  });
