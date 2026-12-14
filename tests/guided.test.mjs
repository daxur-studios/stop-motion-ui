import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { tsImport } from 'tsx/esm/api';
import { defineVideo, recordPage } from '@daxur-studios/stop-motion-ui';
import { checkContinuity, guided } from '../lib/guided.mjs';
import { createPacedMouse } from '../lib/paced-mouse.mjs';

function fixture(kind = 'drag') {
  const trace = { id: 'move', kind, down: 11.4, up: 13.2, verified: 13.3,
    pace: { hoverMs: 360, dropMs: 650, resultMs: 650 } };
  const capture = {
    origin: 10, captureFps: 30, segments: [{ id: 'move', start: 0, end: 4 }],
    frames: Array.from({ length: 81 }, (_, i) => ({ capturedAt: 10 + i / 20 })),
    pointerTrack: [
      ...Array.from({ length: 11 }, (_, i) => ({ x: i * 50, y: 20, at: 10 + i / 10 })),
      ...Array.from({ length: 11 }, (_, i) => ({ x: 500 - i * 7.2, y: 20, at: 11.6 + i / 10 })),
    ],
  };
  if (kind === 'point') {
    delete trace.down;
    capture.pointerTrack.splice(11);
  }
  return { trace, capture, check: () => checkContinuity([trace], capture) };
}

test('continuity rejects jumps during pointing and dragging even with continuous paints', () => {
  assert.equal(fixture().check()[0].drag, 1);
  for (const [kind, index] of [['point', 1], ['drag', 12]]) {
    const { capture, check } = fixture(kind);
    capture.pointerTrack.splice(index, 9);
    assert.throws(check, /jump/);
  }
});

test('continuity needs intermediate frames, destination dwell and a verified result', () => {
  const { capture, check, trace } = fixture();
  trace.verified = 13.9;
  assert.throws(check, /verified result/);
  trace.verified = 13.3;
  trace.up = 12.7;
  assert.throws(check, /destination/);
  trace.up = 13.2;
  capture.frames = capture.frames.filter(f => f.capturedAt < 11.6 || f.capturedAt > 12.6);
  assert.throws(check, /too few frames during drag/);
});

test('a parked opening sample at the capture origin is outside the approach', () => {
  const { capture, trace, check } = fixture('click');
  capture.origin = 9.6;
  capture.segments[0].end += .4;
  capture.pointerTrack.unshift({ x: 0, y: 20, at: capture.origin });
  trace.started = 9.95;
  assert.equal(check()[0].approach.duration, 1);
});

test('rushed click fails except for an intentional short hover', () => {
  const { trace, check } = fixture('click');
  trace.down = 11.02;
  assert.throws(check, /immediately/);
  trace.pace.hoverMs = 20;
  assert.ok(check()[0].hover < .03);
});

test('the standalone recipe keeps continuity checks across the CLI loader boundary', async () => {
  const recipe = (await tsImport(new URL('../examples/flight.video.mjs', import.meta.url).href, import.meta.url)).default;
  assert.equal(recipe[guided], true);
  assert.equal(recipe.captureFps, 30);
});

test('guided steps reject ambiguous recipes and missing result checks before input', () => {
  const recipe = step => defineVideo({ steps: [{ id: 'save', ...step }] });
  assert.throws(() => recipe({ click: true, drag: {} }), /split/);
  assert.throws(() => recipe({ click: true, target: {} }), /ready/);
  assert.throws(() => recipe({ point: true }), /target/);
  assert.throws(() => recipe({ pace: { resultMs: -1 } }), /pace/);
  assert.throws(() => defineVideo({ steps: [], run() {} }), /Choose/);
  assert.equal(recipe({}).captureFps, 30);
  assert.equal(defineVideo({ steps: [{ id: 'test' }], captureFps: 12 }).captureFps, 12);
});

test('host steps use live intermediate states, clear on press, wait after verification and leave the page usable', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 920, height: 620 } });
  await page.setContent(await readFile(new URL('../examples/flight.html', import.meta.url), 'utf8'));
  await page.addStyleTag({ content: 'dialog { margin: auto auto 20px }' });
  const out = await mkdtemp(path.join(tmpdir(), 'guided-'));
  const flight = page.getByTestId('flight');
  const dialog = page.getByRole('dialog');
  const result = await recordPage(page, { steps: [
    { id: 'quiet', target: flight, pace: { readMs: 150 } },
    { id: 'move', target: flight, drag: { offset: { x: -200 } }, label: '07:50',
      async beforeDrop() {
        assert.match(await flight.innerText(), /07:50/);
        assert.equal(await page.locator('#__stop-motion-video canvas').count(), 0);
        assert.ok(await page.locator('#__stop-motion-video #press').isVisible());
      },
      ready: () => page.getByRole('status').filter({ hasText: 'Sam is busy' }).waitFor() },
    { id: 'review', target: page.getByRole('button', { name: 'Review crew' }), click: true,
      ready: () => dialog.waitFor() },
    // The row above the modal remains visible, just as a row beside a review sheet does.
    { id: 'background', target: flight, label: '07:50', side: 'left',
      async ready() {
        assert.equal(await page.locator('#__stop-motion-video:popover-open canvas').count(), 1);
        assert.ok(await dialog.isVisible());
      } },
  ] }, { out, codec: 'h264' });
  const [drag, click] = JSON.parse(await readFile(result.continuity));
  assert.ok(drag.frames >= 6 && drag.destination >= .6 && drag.hover >= .6);
  assert.ok(click.hover >= .33 && click.result >= .6);
  assert.equal(await page.locator('#__stop-motion-video').count(), 0);
  assert.ok(await dialog.isVisible());
  await dialog.getByRole('button', { name: /Ben Lee/ }).click();
  assert.ok(await dialog.getByRole('button', { name: 'Apply change' }).isEnabled());
});

test('a control covered during hover must never receive a press', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<button style="position:absolute;left:60px;top:60px;width:40px;height:40px">go</button>');
  const mouse = await createPacedMouse(page);
  await page.evaluate(() => {
    window.presses = 0;
    document.onpointerdown = () => window.presses++;
    setTimeout(() => {
      const cover = document.createElement('div');
      cover.style.cssText = 'position:fixed;inset:0';
      document.body.append(cover);
    }, 70);
  });
  await assert.rejects(mouse.click(page.locator('button'), { hoverMs: 200 }), /covered/);
  assert.equal(await page.evaluate(() => window.presses), 0);
});
