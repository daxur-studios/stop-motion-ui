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
import { checkWindows, quote, resolveTarget } from '../lib/windows/driver.mjs';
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
    async function record(name, run, controller = new AbortController(), actionTimeoutMs = 5000) {
      const dir = path.join(recipeDir, name);
      pid = undefined;
      try {
        await captureDemo(defineWindowsDemo({ ...example, args: [title], actionTimeoutMs,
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
    const manifest = await record('scenario', example.run);
    assert.equal(manifest.backend, 'windows');
    assert.deepEqual(manifest.viewport, { width: 642, height: 322 });
    assert.deepEqual(manifest.events.map(e => e.type), ['navigate', 'click', 'click', 'click']);
    assert.deepEqual(manifest.events.map(e => e.id), ['start', 'morning', 'confirm', 'return']);
    assert.equal(manifest.events[1].cursor.x, 420);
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
