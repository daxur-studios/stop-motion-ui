import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { posix } from 'node:path';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');

test('the npm package includes the Playwright handoff and its local references', () => {
  // Use npm's actual file selection without rebuilding dist during parallel tests.
  const [pack] = JSON.parse(execSync('npm pack --offline --ignore-scripts --dry-run --json', {
    cwd: root, encoding: 'utf8',
  }));
  const files = new Set(pack.files.map(file => file.path));
  const cli = 'bin/stop-motion-ui.mjs';
  const skill = 'skills/adopt-stop-motion-capture/SKILL.md';
  const doctor = `node ./node_modules/${pack.name}/${cli} doctor --host-page --json`;
  for (const file of [cli, 'lib/elevenlabs-speech.mjs', 'lib/record-page.mjs', 'lib/index.d.ts', 'dist/capture-session.mjs',
    'lib/windows/Menu.cs', 'lib/windows/Ocr.cs', 'examples/windows-grid.mjs', 'lib/windows/Desktop.cs', 'lib/windows/Window.cs', 'lib/windows/driver.mjs',
    'examples/windows.demo.mjs', 'examples/Parcel.cs',
    'lib/windows/Folder.cs', 'lib/windows/Batch.cs', 'lib/windows/batch.mjs', 'examples/windows-batch.demo.mjs',
    'lib/focus.mjs', 'lib/guided.mjs', 'examples/flight.video.mjs', 'examples/flight.html',
    'examples/playwright/playwright.demo.config.ts', 'examples/playwright/save.demo.ts']) {
    assert.ok(files.has(file), `Missing from package: ${file}`);
  }

  for (const file of ['README.md', 'docs/ADOPTION-GUIDE.md', 'docs/agent-cli.md', skill,
    'skills/adopt-stop-motion-capture/references/windows.md', 'skills/adopt-stop-motion-capture/references/elevenlabs.md']) {
    assert.ok(files.has(file), `Missing from package: ${file}`);
    const text = read(file);
    if (file === skill || file === 'docs/agent-cli.md') assert.ok(text.includes(doctor), file);
    assert.doesNotMatch(text, /\bnpx\s+(?:--no-install\s+)?stop-motion-ui\b/);
    // Check relative Markdown links, excluding media embed examples and external URLs.
    for (const [, href] of text.matchAll(/(?<!!)\[[^\]]*\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(href)) continue;
      const [relative, anchor] = href.split('#');
      const target = relative ? posix.join(posix.dirname(file), relative) : file;
      const found = target.endsWith('/') ? [...files].some(f => f.startsWith(target)) : files.has(target);
      assert.ok(found, `${file} links outside the package: ${href}`);
      if (anchor) {
        const headings = [...read(target).matchAll(/^#+ (.+)$/gm)];
        assert.ok(headings.some(([, title]) => title.toLowerCase().replaceAll(' ', '-') === anchor),
          `${file} links to missing heading: ${href}`);
      }
    }
  }
});
