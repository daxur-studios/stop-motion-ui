import assert from 'node:assert/strict';
import { copyFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import example from '../examples/windows-batch.demo.mjs';
import { captureDemo } from '../lib/capture.mjs';
import { command } from '../lib/system.mjs';
import { checkBatch, placement } from '../lib/windows/batch.mjs';

test('batch routes reject commands, traversal and ambiguous launch options', async () => {
  for (const file of ['../run.bat', 'sub/../run.bat', 'C:\\run.bat', 'a&b.cmd', '%X%.bat',
    'bad\nfile.bat', 'a.bat/a.bat', 'run.exe', 'x.cmd:extra.bat']) {
    await assert.rejects(checkBatch({ batch: { root: '.', file } }, '.'), /relative batch path/);
  }
  for (const extra of [{ args: [] }, { cwd: '.' }])
    await assert.rejects(checkBatch({ ...example, ...extra }, '.'), /Set arguments/);
});

test('batch replay fits each client on the same canvas', () => {
  assert.deepEqual(placement({ width: 960, height: 540 }, { width: 800, height: 600 }),
    { width: 800, height: 450, left: 0, top: 75 });
  assert.deepEqual(placement({ width: 360, height: 540 }, { width: 800, height: 600 }),
    { width: 400, height: 600, left: 200, top: 0 });
});

test('a batch hands off only to one expected new application on the private desktop',
  { skip: process.platform !== 'win32', timeout: 90000 }, async t => {
    const recipeDir = await mkdtemp(path.join(tmpdir(), 'batch demo '));
    t.after(() => rm(recipeDir, { recursive: true, force: true, maxRetries: 5 }));
    const exe = path.resolve(recipeDir, example.executable);
    const dir = path.dirname(exe);
    const file = path.join(dir, 'Start parcel.bat');
    const marker = path.join(dir, 'started.txt');
    await mkdir(dir, { recursive: true });
    await command(path.join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),
      ['/nologo', '/target:winexe', '/out:' + exe, fileURLToPath(new URL('../examples/Parcel.cs', import.meta.url))]);
    const viewport = { width: 800, height: 600 };
    const batch = { ...example.batch, viewport };
    const ocr = process.env.TEST_WINDOWS_OCR === '1';
    async function capture(name, script, run, options = {}) {
      await writeFile(file, '@echo off\r\necho started>>started.txt\r\n' + script + '\r\n');
      const scenario = path.join(recipeDir, name);
      await captureDemo({ ...example, batch, run, ocr: false, ...options }, scenario,
        { recipeDir, signal: new AbortController().signal, narration: 'off' });
      return scenario;
    }
    const launch = 'start "" ".\\Parcel.exe"';
    const pids = new Set();
    async function enter(demo) {
      const folder = await demo.capture({ id: 'start' });
      pids.add(folder.pid);
      await assert.rejects(demo.click({ x: 20, y: 20 }, { id: 'point' }), /next configured/);
      await assert.rejects(demo.click('Start parcel.bat', { id: 'skip' }), /next configured/);
      const next = await demo.click('Dispatch', { id: 'folder' });
      assert.equal(next.pid, folder.pid);
      await assert.rejects(demo.click('Start parcel.bat', { id: 'unsafe' }), /ready check/);
      return next;
    }
    const scenario = await capture('ok', launch, async ({ demo }) => {
      const folder = await enter(demo);
      const app = await demo.click('Start parcel.bat', { id: 'launch', ready: f => f.title === 'Dispatch' });
      assert.notEqual(app.pid, folder.pid);
      pids.add(app.pid);
      assert.equal(app.width, 641);
      const selected = await demo.click(ocr ? { ocr: 'Morning' } : { x: 420, y: 140 },
        { id: 'slot', ready: f => f.controls.some(c => c.text === 'Morning selected') });
      assert.equal(selected.pid, app.pid);
      assert.ok((await demo.click('Confirm', { id: 'dialog' })).dialog);
    }, { ocr });
    assert.equal((await readFile(marker, 'utf8')).trim(), 'started');
    const manifest = JSON.parse(await readFile(path.join(scenario, 'manifest.json')));
    assert.deepEqual(manifest.viewport, viewport);
    assert.deepEqual(manifest.events.map(e => e.id), ['start', 'folder', 'launch', 'slot', 'dialog']);
    for (const event of manifest.events) {
      const { width, height } = await sharp(path.join(scenario, event.screenshotRef)).metadata();
      assert.deepEqual({ width, height }, viewport);
    }
    const fail = async ({ demo }) => {
      await enter(demo);
      await demo.click('Start parcel.bat', { id: 'launch', ready: () => true });
    };
    await assert.rejects(capture('failed', 'exit /b 5', fail), { message: 'Batch failed with exit code 5.' });
    await assert.rejects(capture('empty', 'exit /b 0', fail), /without the expected application/);
    await assert.rejects(capture('duplicate', launch + '\r\n' + launch, fail), /Multiple matching/);
    await copyFile(exe, path.join(recipeDir, 'Parcel.exe'));
    await assert.rejects(capture('wrong-path', launch, fail, { executable: './Parcel.exe', actionTimeoutMs: 3000 }),
      /timed out/);
    if (ocr) await capture('example', launch, example.run, { ocr });
    await writeFile(file, launch + '\r\n');
    await checkDeniedChild(t, recipeDir, 'OpenProcess');
    await checkDeniedChild(t, recipeDir, 'QueryFullProcessImageName');
    for (const pid of pids) {
      for (let i = 0; i < 50; i++) {
        try { process.kill(pid, 0); } catch { break; }
        await delay(40);
      }
      assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    }
  });

async function checkDeniedChild(t, recipeDir, api) {
  // Simulate a denied child handle in a disposable worker without changing process permissions.
  const scratch = fileURLToPath(new URL('../ignore/', import.meta.url));
  await mkdir(scratch, { recursive: true });
  const dirCopy = await mkdtemp(path.join(scratch, 'denied-'));
  t.after(() => rm(dirCopy, { recursive: true, force: true, maxRetries: 5 }));
  await copyFile(new URL('../lib/system.mjs', import.meta.url), path.join(dirCopy, 'system.mjs'));
  await cp(new URL('../lib/windows', import.meta.url), path.join(dirCopy, 'windows'), { recursive: true });
  const source = path.join(dirCopy, 'windows/Batch.cs');
  const original = await readFile(source, 'utf8');
  const open = api === 'OpenProcess';
  const signature = open ? 'IntPtr OpenProcess(int access, bool inherit, int pid)'
    : 'bool QueryFullProcessImageName(IntPtr process, int flags, StringBuilder path, ref int length)';
  const declaration = 'static extern ' + signature + ';';
  assert.ok(original.includes(declaration));
  await writeFile(source, original.replace('CharSet = CharSet.Unicode, ', '').replace(declaration, [
    'static extern void SetLastError(int error);',
    'static ' + signature + ' { SetLastError(5); return ' + (open ? 'IntPtr.Zero' : 'false') + '; }',
  ].join('\n')));
  const { openWindows } = await import(pathToFileURL(path.join(dirCopy, 'windows/driver.mjs')));
  const driver = await openWindows({ ...example, ocr: false }, recipeDir, new AbortController().signal);
  try {
    await driver.act('Dispatch');
    await assert.rejects(driver.act('Start parcel.bat', () => true), error => {
      assert.match(error.message, /batch child PID \d+.*Win32 5\b/);
      assert.ok(error.message.includes(api));
      assert.doesNotMatch(error.message, /parcel|batch demo|dispatch/i);
      return true;
    });
  } finally {
    await driver.close();
  }
}
