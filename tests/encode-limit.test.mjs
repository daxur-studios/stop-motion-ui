import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { mkdtemp, mkdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { command, encodeVideo, probe, removeWork } from '../lib/system.mjs';

const isProgress = line => line === 'more';
// Like a hung FFmpeg, this keeps talking without getting anywhere.
const stuck = "setInterval(() => console.log('same'), 50)";

async function inWorkFolder(run) {
  const root = await mkdtemp(path.join(tmpdir(), 'smu-encode-'));
  const work = path.join(root, 'work');
  await mkdir(work);
  try { await run(work); } finally { await rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); }
}

test('a real encode may outlast the stall limit while it keeps producing frames', t => inWorkFolder(async work => {
  // Simulated time, so a slow or busy machine cannot decide the result: 900 of the 1000 ms pass before each new frame count.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let latest = 0, elapsed = 0;
  // -re paces the source, so FFmpeg reports several counts on the way.
  await encodeVideo(['-re', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=25:duration=4',
    '-c:v', 'libx264', '-preset', 'ultrafast', '-tune', 'zerolatency', '-pix_fmt', 'yuv420p', 'out.mp4'],
  { cwd: work, stallTimeout: 1_000, onFrame: frame => {
    if (frame <= latest) return;
    latest = frame;
    elapsed += 900;
    t.mock.timers.tick(900);
  } });
  assert.ok(elapsed > 1_000, 'the encode must outlast the limit for this test to mean anything');
  assert.equal(latest, 100);
  assert.ok(Math.abs(Number((await probe(path.join(work, 'out.mp4'))).format.duration) - 4) < 0.1);
}));

test('a stuck process stops at the stall limit and has released its folder', () => inWorkFolder(async work => {
  await assert.rejects(command(process.execPath, ['-e', stuck], { cwd: work, stallTimeout: 1_000, onStdoutLine: isProgress }),
    /no progress for 1000ms/);
  // No retries: this fails with EBUSY on Windows if the process still holds the folder.
  await rm(work, { recursive: true });
}));

test('a cancelled process reports the cancellation and has released its folder', () => inWorkFolder(async work => {
  const controller = new AbortController();
  setTimeout(() => controller.abort(), 500);
  await assert.rejects(command(process.execPath, ['-e', stuck], { cwd: work, stallTimeout: 30_000, signal: controller.signal, onStdoutLine: isProgress }),
    /aborted/);
  await rm(work, { recursive: true });
  await assert.rejects(command(process.execPath, ['-e', stuck], { signal: controller.signal, onStdoutLine: isProgress }), /aborted/);
}));

test('a plain total timeout still applies to streamed commands', async () => {
  await assert.rejects(command(process.execPath, ['-e', stuck], { timeout: 700, onStdoutLine: () => true }), /timed out after 700ms/);
});

test('failed cleanup is logged instead of replacing the original error', async () => {
  const messages = [];
  await removeWork('bad\0path', message => messages.push(message));
  assert.match(messages[0], /Could not remove temporary files/);
  await inWorkFolder(async work => { await removeWork(work); await assert.rejects(stat(work)); });
});
