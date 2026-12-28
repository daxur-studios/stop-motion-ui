import test from 'node:test';
import assert from 'node:assert/strict';
import { recordingBrowser } from '../lib/browser.mjs';

const GPU = ['--enable-gpu', '--force-high-performance-gpu'];

test('recordings ask for the fast GPU by default', () => {
  assert.deepEqual(recordingBrowser(), { args: GPU, headless: true });
});

test('recipe options are kept, without duplicates or mutation', () => {
  const browser = { channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] };
  assert.deepEqual(recordingBrowser(browser), {
    channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--force-high-performance-gpu'], headless: true,
  });
  assert.equal(browser.args.length, 2);
});

test('an explicit software or GPU choice wins', () => {
  for (const arg of ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu', '--force-low-power-gpu'])
    assert.deepEqual(recordingBrowser({ args: [arg] }).args, [arg]);
});
