import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile, readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { mediaBinary } from '../lib/system.mjs';
import { checkFlicker } from '../lib/flicker.mjs';

const width = 192,
  height = 128;
function build(file, kind) {
  const frames = Buffer.alloc(width * height * 3 * 15);
  for (let f = 0; f < 15; f++) {
    const dx = kind === 'still' ? 0 : (f - 7) * 2;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const u = x - dx;
        let v = u >= 61 && u < 123 && y >= 44 && y < 82 ? 200 : 50;
        if (u >= 78 && u < 83 && y >= 52 && y < 74 && !(f === 7 && ['still', 'pan', 'blink'].includes(kind)))
          v = 20;
        if (u >= 87 && u <= 92 && y >= 47 && y <= 78) v = 90;
        if (kind === 'fade') v += f * 3;
        if (kind === 'cut' && f >= 7) v = 255 - v;
        if (kind === 'pointer' && Math.abs(x - 12 * f) < 5 && y >= 91 && y < 104) v = 240;
        const i = ((f * height + y) * width + x) * 3;
        frames.fill(v, i, i + 3);
      }
  }
  execFileSync(
    mediaBinary('ffmpeg'),
    [
      '-loglevel',
      'error',
      '-s',
      '192x128',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-i',
      '-',
      '-c:v',
      'mpeg4',
      '-q:v',
      '6',
      file,
    ],
    { input: frames, windowsHide: true },
  );
}

for (const kind of ['still', 'pan', 'clean', 'fade', 'cut', 'pointer', 'blink']) {
  test('compressed local review: ' + kind, async (t) => {
    const dir = await mkdtemp(path.join(tmpdir(), 'regions-'));
    t.after(() => rm(dir, { force: true, recursive: true }));
    const file = path.join(dir, 'demo.mp4');
    build(file, kind);
    const report = await checkFlicker(file, { regions: true, evidenceDir: dir });
    // An intentional one-frame blink has the same pixels as a defect.
    if (['still', 'pan', 'blink'].includes(kind)) {
      assert.equal(report.verdict, 'review');
      const hit = report.local.regions.find((h) => h.index === 7);
      assert.ok(hit);
      assert.ok(hit.bbox.x <= 82 && hit.bbox.x + hit.bbox.width > 78);
      assert.ok((await readFile(hit.evidence)).length > 0);
    } else assert.deepEqual(report.local.regions, []);
  });
}

const fixture = process.env.ROVER_FLICKER_VIDEO;
test('original full recording locates the known disappearance', { skip: !fixture }, async () => {
  assert.ok(
    createHash('sha256')
      .update(await readFile(fixture))
      .digest('hex')
      .startsWith('8886cdb08c16'),
  );
  const report = await checkFlicker(fixture, { regions: true });
  assert.equal(report.framesAnalyzed, 2353);
  assert.equal(report.flickerDetected, false);
  assert.ok(
    report.local.regions.some(
      ({ index, bbox: r }) =>
        index === 102 && r.x <= 262 && r.x + r.width > 260 && r.y <= 193 && r.y + r.height > 190,
    ),
  );
});

test('decision adapter keeps local evidence on disagreement and provider failure', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'review-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const video = path.join(dir, 'input.mp4'),
    cli = path.join(dir, 'mock.mjs');
  build(video, 'pan');
  await writeFile(
    cli,
    `
    const dryRun=process.argv.includes('--dry-run');
    const full=process.argv.includes('--preset');
    if(process.argv.includes('--allow-duplicate'))process.exit(2);
    console.log(JSON.stringify({ok:true,dryRun,costUsd:dryRun?0:0.001,estimatedCostUsd:0.002,
      answers:dryRun?{}:full?{verdict:{topChoice:'ship'},instability:{yes:false}}:{dropout:{yes:false}}}));
  `,
  );
  for (const mode of ['estimate', 'send', 'failure']) {
    if (mode === 'failure') await writeFile(cli, 'process.exit(2)');
    const result = spawnSync(
      process.execPath,
      [
        path.resolve(import.meta.dirname, '../examples/review-regions.mjs'),
        video,
        dir,
        cli,
        'game-3d',
        mode === 'estimate' ? mode : 'send',
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    assert.equal(result.status, 1);
    const report = JSON.parse(await readFile(result.stderr.split(/\r?\n/)[0], 'utf8'));
    assert.equal(report.verdict, 'review');
    assert.equal(
      report.provider,
      mode === 'failure' ? 'incomplete' : mode === 'send' ? 'complete' : 'estimate',
    );
    assert.equal(report.costUsd, mode === 'send' ? 0.002 : 0);
  }
});
