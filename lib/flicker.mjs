import { regionScan } from './regions.mjs';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { mediaBinary, probe } from './system.mjs';

const DEFAULT_ANALYSIS_WIDTH = 640;
const DEFAULT_MIN_JUMP = 8;
const DEFAULT_RETURN_RATIO = 0.5;
const DEFAULT_FAIL_PERCENT = 1.0;
const DEFAULT_FPS = 30;
const RGB_CHANNELS = 3;
const MAX_REPORTED_SPIKES = 5;
const HEATMAP_COLOR_R = 255;
const HEATMAP_COLOR_G = 0;
const HEATMAP_COLOR_B = 255;

function parseFrameRate(raw) {
  if (!raw || typeof raw !== 'string') return DEFAULT_FPS;
  const parts = raw.split('/').map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) return parts[0] / parts[1];
  const single = Number(raw);
  return Number.isFinite(single) && single > 0 ? single : DEFAULT_FPS;
}

function roundEven(value) {
  return Math.max(2, Math.round(value / 2) * 2);
}

/**
 * Detect high-frequency A->B->A frame-to-frame flicker or z-fighting in a video.
 * Compares 3 consecutive frames (prev, curr, next): normal monotonic motion moves
 * away from `prev`, whereas flicker jumps on `curr` and returns near `prev` on `next`.
 */
export async function checkFlicker(videoPath, options = {}) {
  const started = performance.now();
  const resolved = path.resolve(videoPath);
  const analysisWidthOpt = Number(options.analysisWidth ?? DEFAULT_ANALYSIS_WIDTH);
  const minJump = Number(options.minJump ?? DEFAULT_MIN_JUMP);
  const returnRatio = Number(options.returnRatio ?? DEFAULT_RETURN_RATIO);
  const failPercent = Number(options.failPercent ?? DEFAULT_FAIL_PERCENT);
  const signal = options.signal;

  if (!Number.isFinite(analysisWidthOpt) || analysisWidthOpt < 32 || analysisWidthOpt > 4096) {
    throw new Error('analysisWidth must be between 32 and 4096');
  }
  if (!Number.isFinite(minJump) || minJump < 1 || minJump > 255) {
    throw new Error('minJump must be between 1 and 255');
  }
  if (!Number.isFinite(returnRatio) || returnRatio <= 0 || returnRatio >= 1) {
    throw new Error('returnRatio must be between 0 and 1');
  }
  if (!Number.isFinite(failPercent) || failPercent < 0 || failPercent > 100) {
    throw new Error('failPercent must be between 0 and 100');
  }

  const info = await probe(resolved, signal);
  const videoStream = (info.streams || []).find((s) => s.codec_type === 'video');
  if (!videoStream || !videoStream.width || !videoStream.height) {
    throw new Error(`No video stream found in ${resolved}`);
  }

  const fps = parseFrameRate(videoStream.avg_frame_rate || videoStream.r_frame_rate);
  const width = roundEven(Math.min(videoStream.width, analysisWidthOpt));
  const height = roundEven((videoStream.height * width) / videoStream.width);
  const pixelCount = width * height;
  const frameBytes = pixelCount * RGB_CHANNELS;

  const ff = spawn(
    mediaBinary('ffmpeg'),
    [
      '-v', 'error',
      '-i', resolved,
      '-vf', `scale=${width}:${height}`,
      '-f', 'rawvideo',
      '-pix_fmt', 'rgb24',
      '-',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  );

  const onAbort = () => {
    try { ff.kill('SIGTERM'); } catch {}
  };
  if (signal) {
    if (signal.aborted) {
      onAbort();
      throw signal.reason || new Error('Aborted');
    }
    signal.addEventListener('abort', onAbort, { once: true });
  }

  let prev = null;
  let curr = null;
  let frameIndex = 0;
  let peakFrameIdx = -1;
  let peakPixels = 0;
  let peakFrameBuf = null;
  let peakMask = null;
  const spikes = [];
  const local = options.regions ? regionScan(width, height, fps) : null;
  // Fill each frame once. Ranked triplets keep their buffers for evidence.
  let buffer = Buffer.allocUnsafe(frameBytes);
  let filled = 0;

  function analyzeTriple(next) {
    if (prev && curr) {
      const currIdx = frameIndex - 1;
      const mask = new Uint8Array(pixelCount);
      let count = 0;

      for (let p = 0, i = 0; p < pixelCount; p++, i += RGB_CHANNELS) {
        const d01 = Math.max(
          Math.abs(curr[i] - prev[i]),
          Math.abs(curr[i + 1] - prev[i + 1]),
          Math.abs(curr[i + 2] - prev[i + 2]),
        );
        local?.seed(p, d01);
        if (d01 < minJump) continue;

        const d12 = Math.max(
          Math.abs(next[i] - curr[i]),
          Math.abs(next[i + 1] - curr[i + 1]),
          Math.abs(next[i + 2] - curr[i + 2]),
        );
        if (d12 < minJump) continue;

        const minPairJump = d01 < d12 ? d01 : d12;
        const d02 = Math.max(
          Math.abs(next[i] - prev[i]),
          Math.abs(next[i + 1] - prev[i + 1]),
          Math.abs(next[i + 2] - prev[i + 2]),
        );

        if (d02 <= minPairJump * returnRatio) {
          mask[p] = 1;
          count++;
        }
      }

      local?.scan(prev,curr,next,currIdx);
      const percent = (count / pixelCount) * 100;
      if (percent >= failPercent) {
        spikes.push({
          index: currIdx,
          timeSeconds: Number((currIdx / fps).toFixed(3)),
          pixels: count,
          percent: Number(percent.toFixed(2)),
        });
      }

      if (count > peakPixels) {
        peakPixels = count;
        peakFrameIdx = currIdx;
        peakFrameBuf = Buffer.from(curr);
        peakMask = mask;
      }
    }

    prev = curr;
    curr = next;
    frameIndex++;
  }

  try {
    await new Promise((resolve, reject) => {
      let stderr = '';
      ff.stdout.on('data', (chunk) => {
        let offset = 0;
        while (offset < chunk.length) {
          const size = Math.min(frameBytes - filled, chunk.length - offset);
          chunk.copy(buffer, filled, offset, offset + size);
          filled += size;
          offset += size;
          if (filled === frameBytes) {
            analyzeTriple(buffer);
            buffer = Buffer.allocUnsafe(frameBytes);
            filled = 0;
          }
        }
      });
      ff.stderr.on('data', (d) => { stderr += d.toString(); });
      ff.on('error', reject);
      ff.on('close', (code) => {
        if (signal?.aborted) reject(signal.reason || new Error('Aborted'));
        else if (code !== 0) reject(new Error(`ffmpeg exited ${code}: ${stderr.trim()}`));
        else resolve();
      });
    });
  } finally {
    if (signal) signal.removeEventListener('abort', onAbort);
  }

  const peakPercent = pixelCount > 0 ? (peakPixels / pixelCount) * 100 : 0;
  const flickerDetected = peakPercent >= failPercent;

  let bbox = null;
  if (peakMask && peakPixels > 0) {
    let minX = width;
    let maxX = 0;
    let minY = height;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (peakMask[row + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    bbox = { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
  }

  let writtenHeatmap = null;
  const shouldWriteHeatmap =
    Boolean(options.heatmapPath) &&
    Boolean(peakFrameBuf && peakMask && peakPixels > 0) &&
    (!options.onlyWriteHeatmapOnFlicker || flickerDetected);

  if (shouldWriteHeatmap) {
    const targetHeatmap = path.resolve(options.heatmapPath);
    await mkdir(path.dirname(targetHeatmap), { recursive: true });
    const overlay = Buffer.from(peakFrameBuf);
    for (let p = 0, i = 0; p < pixelCount; p++, i += RGB_CHANNELS) {
      if (peakMask[p]) {
        overlay[i] = HEATMAP_COLOR_R;
        overlay[i + 1] = HEATMAP_COLOR_G;
        overlay[i + 2] = HEATMAP_COLOR_B;
      }
    }
    await sharp(overlay, { raw: { width, height, channels: RGB_CHANNELS } })
      .png()
      .toFile(targetHeatmap);
    writtenHeatmap = targetHeatmap;
  }

  const detail = await local?.report(options.evidenceDir);
  const insufficient = frameIndex < 3 || (detail && (width < 32 || height < 32));
  const review = flickerDetected || detail?.regions.length;
  spikes.sort((a, b) => b.pixels - a.pixels);

  return {
    ok: true,
    video: resolved,
    fps: Number(fps.toFixed(3)),
    framesAnalyzed: frameIndex,
    analysisSize: { width, height },
    thresholds: { minJump, returnRatio, failPercent },
    flickerDetected,
    peakFrame: peakFrameIdx >= 0
      ? {
          index: peakFrameIdx,
          timeSeconds: Number((peakFrameIdx / fps).toFixed(3)),
          pixels: peakPixels,
          percent: Number(peakPercent.toFixed(2)),
          bbox,
        }
      : null,
    spikes: spikes.slice(0, MAX_REPORTED_SPIKES),
    heatmap: writtenHeatmap,
    ...(detail && {
      local: detail,
      verdict: review ? 'review' : insufficient ? 'inconclusive' : 'no-alerts',
      suggestions: [
        ...(flickerDetected ? ['Inspect the global peak for a flash, cut or UI transition.'] : []),
        ...(detail.regions.length ? ['Compare the boxed frames. Check overlapping surfaces, depth precision and one-frame visibility changes. Rule out motion and intentional blinking.'] : []),
      ],
      limitations: 'Approximate constant-rate times. Local scan targets high-contrast one-frame disappearances in the interior with up to 3 px translation per frame. Fast motion, borders, fine detail and longer events may be missed. Up to eight ranked samples. No visual acceptance implied.',
    }),
    elapsedMs: Math.round(performance.now() - started),
  };
}
