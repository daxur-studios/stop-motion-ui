import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { checkFlicker } from '../lib/index.mjs';
import { command, mediaBinary } from '../lib/system.mjs';

const execFileAsync = promisify(execFile);
const CLI_PATH = path.resolve(import.meta.dirname, '../bin/stop-motion-ui.mjs');

async function buildSyntheticVideo(dir, name, { flashFrame = -1 } = {}) {
  const width = 160;
  const height = 120;
  const totalFrames = 15;

  for (let f = 0; f < totalFrames; f++) {
    const raw = Buffer.alloc(width * height * 3);
    const barX = 10 + f * 6;
    for (let y = 0; y < height; y++) {
      const isGround = y >= height / 2;
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 3;
        if (!isGround) {
          // Smooth moving vertical bar on sky (monotonic motion, not flicker)
          const onBar = x >= barX && x < barX + 16;
          raw[idx] = onBar ? 230 : 120;
          raw[idx + 1] = onBar ? 110 : 170;
          raw[idx + 2] = onBar ? 80 : 210;
        } else if (f === flashFrame) {
          // Whole ground flashes bright tan for 1 frame (A->B->A)
          raw[idx] = 215;
          raw[idx + 1] = 195;
          raw[idx + 2] = 110;
        } else {
          raw[idx] = 65;
          raw[idx + 1] = 135;
          raw[idx + 2] = 70;
        }
      }
    }
    await sharp(raw, { raw: { width, height, channels: 3 } })
      .png()
      .toFile(path.join(dir, `${name}_${String(f).padStart(2, '0')}.png`));
  }

  const outMp4 = path.join(dir, `${name}.mp4`);
  await command(mediaBinary('ffmpeg'), [
    '-y',
    '-v', 'error',
    '-framerate', '30',
    '-i', path.join(dir, `${name}_%02d.png`),
    '-c:v', 'libx264',
    '-crf', '18',
    '-pix_fmt', 'yuv420p',
    outMp4,
  ]);
  return outMp4;
}

test('checkFlicker ignores smooth motion and flags A->B->A frame flash with heatmap', async () => {
  const work = await mkdtemp(path.join(tmpdir(), 'smui-flicker-'));
  try {
    const cleanMp4 = await buildSyntheticVideo(work, 'clean');
    const cleanHeatmap = path.join(work, 'clean-heatmap.png');
    const cleanReport = await checkFlicker(cleanMp4, {
      heatmapPath: cleanHeatmap,
      onlyWriteHeatmapOnFlicker: true,
    });
    assert.equal(cleanReport.ok, true);
    assert.equal(cleanReport.flickerDetected, false);
    assert.equal(cleanReport.heatmap, null);
    assert.ok((cleanReport.peakFrame?.percent ?? 0) < 1.0, `Expected <1%, got ${cleanReport.peakFrame?.percent}`);

    const flashMp4 = await buildSyntheticVideo(work, 'flash', { flashFrame: 7 });
    const flashHeatmap = path.join(work, 'flash-heatmap.png');
    const flashReport = await checkFlicker(flashMp4, { heatmapPath: flashHeatmap });
    assert.equal(flashReport.ok, true);
    assert.equal(flashReport.flickerDetected, true);
    assert.equal(flashReport.peakFrame?.index, 7);
    assert.ok(flashReport.peakFrame.percent >= 40, `Expected >=40%, got ${flashReport.peakFrame.percent}`);
    assert.ok(flashReport.peakFrame.bbox.y >= 55, `Expected ground bbox y>=55, got ${flashReport.peakFrame.bbox.y}`);
    assert.equal(flashReport.heatmap, flashHeatmap);
    await access(flashHeatmap);

    // CLI check-flicker subcommand
    const cliOutDir = path.join(work, 'cli-out');
    const { stdout } = await execFileAsync(process.execPath, [
      CLI_PATH,
      'check-flicker', '--regions',
      flashMp4,
      '--out', cliOutDir,
      '--json',
    ]);
    const parsed = JSON.parse(stdout.trim());
    assert.equal(parsed.ok, true);
    assert.equal(parsed.verdict, 'review');
    assert.equal(parsed.flickerDetected, true);
    assert.equal(parsed.peakFrame.index, 7);
    assert.equal(parsed.heatmap, path.join(cliOutDir, 'flicker-heatmap.png'));
    await access(parsed.heatmap);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
});
