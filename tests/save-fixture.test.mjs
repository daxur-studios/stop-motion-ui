import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('save example keeps the saving text and revealed result in frame', async t => {
  const fixture = fileURLToPath(new URL('../examples/fixture-server.mjs', import.meta.url));
  const server = spawn(process.execPath, [fixture], { env: { ...process.env, PORT: '0' } });
  t.after(() => server.kill());
  const lines = createInterface({ input: server.stdout });
  const { value: ready } = await lines[Symbol.asyncIterator]().next();
  assert.match(ready, /^Fixture ready on http:\/\/127\.0\.0\.1:\d+$/);
  const url = ready.split(' ').at(-1);
  const browser = await chromium.launch();
  t.after(() => browser.close());

  for (const viewport of [{ width: 1280, height: 800 }, { width: 960, height: 640 }]) {
    const page = await browser.newPage({ viewport });
    await page.goto(`${url}/?saveDelayMs=12000`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    assert.equal(await page.getByRole('status').textContent(), 'Saving…');

    // Match the explicit scroll in the screenshot recipe and automatic scroll in video.
    if (viewport.width === 960) await page.evaluate(() => window.scrollTo(0, 600));
    const details = page.getByRole('button', { name: 'Show details' });
    await details.scrollIntoViewIfNeeded();
    await details.click();
    const box = await page.getByText('Project ready', { exact: true }).boundingBox();
    assert.ok(box && box.y >= 0 && box.y + box.height <= viewport.height - 80,
      'the whole result must fit above the caption area');
    await page.close();
  }
});
