import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { recordPage } from '@daxur-studios/stop-motion-ui';

test(
  'an authenticated host page survives recording, failure and cancellation without leftover overlays',
  { timeout: 120_000 },
  async () => {
    const browser = await chromium.launch();
    try {
      const out = await mkdtemp(path.join(tmpdir(), 'record-page-'));
      const options = { out, fps: 12, codec: 'h264', narration: 'off' };
      const context = await browser.newContext({ viewport: { width: 640, height: 400 } });
      const url = 'https://fixture.invalid/';
      await context.addCookies([{ name: 'session', value: 'fixture', url }]);
      await context.route('**/*', async (route) => {
        const authenticated = (await route.request().headerValue('cookie')) === 'session=fixture';
        await route.fulfill({
          contentType: 'text/html',
          body: authenticated ? '<button onclick="this.textContent=\'Saved\'">Save</button>' : 'Sign in',
        });
      });
      const page = await context.newPage();
      await page.goto(url);
      const listeners = () =>
        ['pageerror', 'domcontentloaded', 'framenavigated'].map((name) => page.listenerCount(name));
      const initial = listeners();
      async function verifyCleanup() {
        assert.deepEqual(listeners(), initial);
        assert.equal(await page.locator('#__stop-motion-video').count(), 0);
        assert.deepEqual(page.viewportSize(), { width: 640, height: 400 });
        await page.reload();
        assert.equal(await page.locator('#__stop-motion-video').count(), 0, 'no leftover init script');
        await page.getByRole('button', { name: 'Save' }).waitFor();
      }
      const recipe = (action) => ({
        segments: [{ id: 'save' }],
        run: (ctx) => ctx.video.segment('save', () => action(ctx)),
      });
      await assert.rejects(
        recordPage(
          page,
          recipe(async () => {
            throw new Error('intentional failure');
          }),
          options,
        ),
        /intentional failure/,
      );
      await verifyCleanup();
      const controller = new AbortController();
      await assert.rejects(
        recordPage(
          page,
          recipe(async () => controller.abort(new Error('cancelled'))),
          { ...options, signal: controller.signal },
        ),
        /cancelled/,
      );
      await verifyCleanup();
      const result = await recordPage(
        page,
        recipe(async (ctx) => {
          assert.equal(ctx.page, page);
          await assert.rejects(
            recordPage(
              page,
              recipe(async () => {}),
              options,
            ),
            /already being recorded/,
          );
          await ctx.video.click(page.getByRole('button', { name: 'Save' }));
          await page.getByText('Saved').waitFor();
          await ctx.video.hold(250);
        }),
        options,
      );
      await access(result.video);
      const recording = JSON.parse(await readFile(path.join(result.scenarioDir, 'recording.json'), 'utf8'));
      assert.equal(recording.captureMode, 'stepped');
      assert.deepEqual(
        result.reviewFrames.map((s) => s.id),
        ['save'],
      );
      assert.equal(await page.locator('button').textContent(), 'Saved');
      await verifyCleanup();
    } finally {
      await browser.close();
    }
  },
);
