import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, readFile } from 'node:fs/promises';
import { tickets } from '../demos/tickets.mjs';
import { startApp } from '../lib/app-server.mjs';

const baseURL = process.env.PLAYGROUND_URL || 'http://127.0.0.1:4240';
const dir = 'artifacts/playground-check';
await mkdir(dir, { recursive: true });
process.env.PLAYGROUND_PORT = '4240';
const stop = process.env.PLAYGROUND_URL
  ? async () => {}
  : await startApp(
      {
        command: [process.execPath, 'playground/serve.mjs'],
        url: baseURL,
      },
      { cwd: process.cwd(), signal: AbortSignal.timeout(30000), log: console.error },
    );
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ baseURL });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  async function checkFrame(camera) {
    await page.waitForFunction((mode) => {
      const state = window.roverDemo.read();
      return state.camera === mode && !state.transitioning;
    }, camera);
    const state = await page.evaluate(() => window.roverDemo.read());
    assert.ok(state.inside && state.actors.every((a) => a.tracked));
    assert.deepEqual(
      state.actors.map((a) => a.label),
      ['ROVER 01', 'SCOUT'],
    );
    const rects = await page
      .locator('canvas, .tracking, .tracking span, .relay:not([hidden]) span')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON()));
    const [canvas, box, tag, scout, name, event] = rects;
    const overlap = (a, b) => a.right > b.left && b.right > a.left && a.bottom > b.top && b.bottom > a.top;
    for (const r of rects.slice(1)) {
      assert.ok(
        r.left >= canvas.left && r.right <= canvas.right && r.top >= canvas.top && r.bottom <= canvas.bottom,
        camera + ' clipped ' + JSON.stringify(rects),
      );
    }
    for (const a of [box, tag])
      for (const b of [scout, name])
        assert.ok(!overlap(a, b), camera + ' collision ' + JSON.stringify(rects));
    if (event) {
      const leader = await page.getByTestId('relay').boundingBox();
      const pin = {
        left: leader.x - 6,
        right: leader.x + 8,
        top: leader.y + leader.height - 7,
        bottom: leader.y + leader.height + 7,
      };
      assert.ok(
        [box, tag, scout, name].every((r) => !overlap(r, event) && !overlap(r, pin)),
        'arrival label collision',
      );
    }
    await page.screenshot({ path: dir + '/' + camera + '-' + page.viewportSize().width + '.png' });
  }
  for (const width of [1152, 360]) {
    await page.setViewportSize({ width, height: 800 });
    for (const name of ['inbox', 'rover']) {
      await page.goto('/' + name);
      await page.locator('[data-ready=true], [role=alert]').first().waitFor();
      assert.deepEqual(await page.locator('[role=alert]').allTextContents(), []);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({ path: dir + '/' + name + '-' + width + '.png', fullPage: true });
      if (name === 'rover') {
        const focus = page.getByTestId('rover-box');
        await focus.waitFor();
        await checkFrame('side');
        assert.deepEqual(
          await focus.evaluate((el) => {
            const frame = getComputedStyle(el);
            const tag = getComputedStyle(el.querySelector('span'));
            return [
              frame.borderColor,
              frame.boxShadow,
              frame.borderRadius,
              tag.backgroundColor,
              tag.color,
              tag.textShadow,
            ];
          }),
          ['rgb(162, 255, 140)', 'none', '0px', 'rgb(162, 255, 140)', 'rgb(32, 51, 36)', 'none'],
        );
        assert.equal(await focus.textContent(), 'ROVER 01');
        const box = await focus.locator('span').boundingBox();
        const frame = await focus.boundingBox();
        // The tag overlaps the full top stroke to avoid a seam at fractional positions.
        const stroke = await focus.evaluate((el) => el.clientTop);
        assert.ok(
          box && frame && box.x === frame.x && box.y + box.height === frame.y + stroke,
          'tag joins the top-left corner',
        );
        const hud = await page.getByTestId('motion').boundingBox();
        assert.ok(
          box &&
            hud &&
            (box.y > hud.y + hud.height ||
              hud.y > box.y + box.height ||
              box.x > hud.x + hud.width ||
              hud.x > box.x + box.width),
          'camera status must clear the subject label',
        );
      }
      await page.getByRole('button', { name: 'View recipe' }).click();
      await page.locator('pre').filter({ hasText: 'defineVideo' }).waitFor();
      assert.equal(
        await page.locator('pre').textContent(),
        await readFile('demos/' + name + '.video.mjs', 'utf8'),
      );
      if (name === 'inbox') {
        const flow = tickets(page);
        await flow.open();
        await flow.assign();
        await flow.resolve();
      } else {
        await page.getByRole('button', { name: 'Chase', exact: true }).click();
        await checkFrame('chase');
        await page.getByRole('button', { name: 'Wide', exact: true }).click();
        await page.waitForFunction(() => window.roverDemo.read().transitioning);
        await page.getByRole('button', { name: 'Side follow' }).click();
        await checkFrame('side');
        await page.getByLabel('Track both').uncheck();
        await page.getByTestId('rover-box').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('.tracking:visible').count(), 0);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        const cut = await page.evaluate(() => {
          window.demoKit.set({ camera: 'chase', focusBox: true });
          return window.roverDemo.read();
        });
        assert.ok(cut.camera === 'chase' && !cut.transitioning && cut.actors.every((a) => a.tracked));
        await page.emulateMedia({ reducedMotion: 'no-preference' });
      }
      await page.goto('/capture/' + name);
      await page.locator('[data-ready=true]').waitFor();
      assert.equal(await page.locator('header,aside').count(), 0);
      if (name === 'inbox') assert.equal(await page.getByTestId('count').textContent(), '3 open');
      else {
        const state = await page.evaluate(() => window.roverDemo.read());
        assert.ok(state.inside && !state.selected && !state.distance);
        await page.mouse.click(state.target.x, state.target.y);
        await page.getByTestId('rover-box').waitFor();
        await page.locator('input[type=checkbox]:checked').waitFor();
        await checkFrame('free');
        await page.getByRole('button', { name: 'Drive rover' }).click();
        await page.waitForFunction(() => window.roverDemo.read().distance > 0.1);
        await page.getByRole('button', { name: 'Pause rover' }).click();
        const paused = await page.evaluate(() => window.roverDemo.read());
        assert.ok(!paused.driving && !paused.event);
        await page.getByRole('button', { name: 'Side follow' }).click();
        await checkFrame('side');
        assert.equal(await page.evaluate(() => window.roverDemo.read().distance), paused.distance);
        await page.getByRole('button', { name: 'Drive rover' }).click();
        await page.getByRole('button', { name: 'Chase', exact: true }).click();
        await checkFrame('chase');
        await page.getByRole('button', { name: 'Wide', exact: true }).click();
        await page.waitForFunction(() => window.roverDemo.read().event === 'relay-online', null, {
          timeout: 45000,
        });
        await checkFrame('free');
        await page.getByTestId('relay').getByText('Relay online').waitFor();
        await page.screenshot({ path: dir + '/arrival-' + width + '.png' });
        await page.getByRole('button', { name: 'Drive again' }).click();
        const reset = await page.evaluate(() => window.roverDemo.read());
        assert.ok(reset.driving && reset.distance < 2 && !reset.event);
        await page.goto('/rover');
        await page.locator('[data-ready=true]').waitFor();
        await page.getByLabel('Rock pass').check();
        await page.getByRole('button', { name: 'Drive rover' }).click();
        await page.waitForFunction(() => window.roverDemo.read().actors[1].visibility === 0);
        await page.getByRole('button', { name: 'Pause rover' }).click();
        const blocked = await page.evaluate(() => window.roverDemo.read());
        const scout = blocked.actors[1];
        assert.ok(!blocked.clear && blocked.inside && !scout.clickable && !scout.tracked);
        await page.getByLabel('Track both').uncheck();
        await page.mouse.click(scout.target.x, scout.target.y);
        assert.equal(await page.evaluate(() => window.roverDemo.read().selected), false);
        await page.getByLabel('Track both').check();
        await page.getByRole('button', { name: 'Auto', exact: true }).click();
        await checkFrame('auto');
        const recovered = await page.evaluate(() => window.roverDemo.read());
        assert.ok(recovered.clear && recovered.angle === 'trail' && recovered.distance === blocked.distance);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.getByRole('button', { name: 'Side follow' }).click();
        const manual = await page.evaluate(() => window.roverDemo.read());
        assert.ok(!manual.clear && manual.angle === 'side' && !manual.transitioning);
        await page.getByLabel('Rock pass').uncheck();
        await checkFrame('side');
        await page.emulateMedia({ reducedMotion: 'no-preference' });

        // Start a fresh drive with Auto already active. Check the rendered
        // landmark scores through the glide as well as at both endpoints.
        await page.reload();
        await page.locator('[data-ready=true]').waitFor();
        await page.getByRole('button', { name: 'Auto camera' }).click();
        await checkFrame('auto');
        await page.getByRole('button', { name: 'Drive rover' }).click();
        await page.waitForFunction(() => {
          const s = window.roverDemo.read();
          if (!s.clear) throw new Error('Auto lost sight at ' + s.distance);
          return s.arrived && !s.transitioning;
        }, null, { timeout: 45000 });
        const final = await page.evaluate(() => window.roverDemo.read());
        assert.ok(final.angle === 'side' && final.clear && final.rocks);
        await checkFrame('auto');

        await page.getByRole('button', { name: 'Crossing traffic' }).click();
        await checkFrame('auto');
        await page.getByRole('button', { name: 'View recipe' }).click();
        await page.locator('pre').filter({ hasText: 'defineVideo' }).waitFor();
        assert.equal(await page.locator('pre').textContent(), await readFile('demos/traffic.video.mjs', 'utf8'));
        const read = () => page.evaluate(() => window.roverDemo.read());
        const drive = () => page.getByRole('button', { name: /Drive rover|Drive again/ }).click();
        await drive();
        await page.waitForFunction(() => !window.roverDemo.read().clear);
        const crossing = await read();
        assert.ok(crossing.traffic && !crossing.rocks && crossing.angle === 'side' && !crossing.transitioning);
        await page.waitForFunction(() => window.roverDemo.read().distance >= 4);
        const past = await read();
        assert.ok(past.clear && past.angle === 'side' && !past.transitioning);
        await page.waitForFunction(() => {
          const s = window.roverDemo.read();
          if (!s.clear) throw new Error('Unexpected obstruction at ' + s.distance);
          return s.transitioning && ['bend', 'lift'].includes(s.angle);
        });
        await page.getByRole('button', { name: 'Pause rover' }).click();
        const held = await read();
        await checkFrame('auto');
        const still = await read();
        assert.ok(!still.driving && still.distance === held.distance && still.angle === held.angle && still.clear);
        await drive();
        await page.waitForFunction((fallback) => {
          const s = window.roverDemo.read();
          if (!s.clear || (s.angle !== fallback && s.angle !== 'side')) throw new Error('Lost crossing at ' + s.distance);
          if (s.angle === 'side' && s.distance < 11) throw new Error('Returned too early');
          return s.arrived && !s.transitioning;
        }, held.angle, { timeout: 45000 });
        assert.equal((await read()).angle, 'side');
        await checkFrame('auto');
        await drive();
        const replay = await read();
        assert.ok(replay.traffic && replay.driving && replay.angle === 'side' && replay.clear && replay.distance < 2);
        // Compare the same traffic with Auto disabled. Pause while the
        // slower carrier covers the scout and try to pick through its body.
        await page.getByRole('button', { name: 'Side follow' }).click();
        await page.waitForFunction(() => {
          const s = window.roverDemo.read();
          return s.distance > 5 && !s.actors[1].clickable;
        });
        await page.getByRole('button', { name: 'Pause rover' }).click();
        await page.getByLabel('Track both').uncheck();
        const behind = await read();
        assert.ok(behind.angle === 'side' && !behind.actors[1].clickable);
        const { x, y } = behind.actors[1].target;
        await page.mouse.click(x, y);
        assert.ok(!(await read()).selected);
        await page.getByRole('button', { name: 'Crossing traffic' }).click();
        await checkFrame('auto');
        const lifted = await read();
        assert.ok(lifted.clear && ['side', 'quarter', 'bend', 'lift'].includes(lifted.angle) && lifted.distance === behind.distance);
      }
      console.log(name, width, 'passed');
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await stop();
}
