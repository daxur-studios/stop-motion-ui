import sharp from 'sharp';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';

const step = 6,
  radius = 12,
  travel = 3;
const limit = 8;

// Fit a constant translation to context, leaving the suspect detail out.
// Comparing both neighbors to the middle prevents chasing a passing edge.
function motion(a, b, c, p, w) {
  let best = Infinity,
    dx = 0,
    dy = 0;
  for (let y = -travel; y <= travel; y++)
    for (let x = -travel; x <= travel; x++) {
      const d = 3 * (x + y * w);
      let error = Math.abs(y) + Math.abs(x);
      for (let j = -radius; j <= radius && error < best; j += 3) {
        for (let i = -radius; i <= radius; i += 3) {
          if (Math.abs(i) <= 6 && Math.abs(j) <= 6) continue;
          const k = p + 3 * (i + j * w);
          error += Math.min(
            100,
            Math.abs(a[k - d] - b[k]) +
              Math.abs(c[k + d] - b[k]) +
              Math.abs(a[k + 1 - d] - b[k + 1]) +
              Math.abs(c[k + 1 + d] - b[k + 1]),
          );
        }
      }
      if (error < best) {
        best = error;
        dx = x;
        dy = y;
      }
    }
  return { dx, dy, error: best / 56 };
}

function measure(a, b, c, x, y, w) {
  const p = 3 * (x + y * w);
  const { dx, dy, error } = motion(a, b, c, p, w);
  if (error > 38) return;
  const d = 3 * (dx + dy * w);
  let left = 6,
    right = -6,
    top = 6,
    bottom = -6,
    pixels = 0,
    solid = 0;
  const rows = new Uint16Array(12);
  for (let j = -6; j < 6; j++)
    for (let i = -6; i < 6; i++) {
      const k = p + 3 * (i + j * w);
      for (let ch = k; ch < k + 3; ch++) {
        const before = a[ch - d],
          after = c[ch + d];
        if (Math.abs(before - after) > 35 || Math.min(Math.abs(before - b[ch]), Math.abs(after - b[ch])) < 80)
          continue;
        // The middle frame fills a missing feature with the surface on
        // both sides. Reject travelling edges and newly arriving objects.
        let filled = false;
        for (const offset of [6 * 3, 6 * 3 * w]) {
          if (
            Math.abs(b[ch - offset] - b[ch]) < 32 &&
            Math.abs(b[ch + offset] - b[ch]) < 32 &&
            Math.abs(a[ch - offset - d] - b[ch]) < 44 &&
            Math.abs(a[ch + offset - d] - b[ch]) < 44 &&
            Math.abs(c[ch - offset + d] - b[ch]) < 44 &&
            Math.abs(c[ch + offset + d] - b[ch]) < 44
          ) {
            filled = true;
            break;
          }
        }
        if (!filled) continue;
        pixels++;
        rows[j + 6] |= 1 << (i + 6);
        left = Math.min(left, i);
        right = Math.max(right, i);
        top = Math.min(top, j);
        bottom = Math.max(bottom, j);
        break;
      }
    }
  // Require area, not just scattered single-pixel edge residuals.
  for (let j = 1; j < 12; j++) {
    const pair = rows[j] & rows[j - 1];
    for (let bits = pair & (pair >> 1); bits; bits &= bits - 1) solid++;
  }

  if (solid < 5 || pixels < 12) return;
  return {
    dx,
    dy,
    pixels,
    solid,
    score: Math.round((10 * solid * Math.max(right - left + 1, bottom - top + 1)) / (40 + error)),
    bbox: { x: x + left, y: y + top, width: right - left + 1, height: bottom - top + 1 },
  };
}

/** Accumulate overlapping 12 px windows on a 6 px grid. Retain only ranked triplets. */
export function regionScan(w, h, fps) {
  const cols = Math.ceil(w / step);
  const bins = new Uint8Array(cols * Math.ceil(h / step));
  const hits = [];
  let candidates = 0;
  return {
    seed(p, jump) {
      if (jump >= 70) bins[Math.floor(p / w / step) * cols + Math.floor((p % w) / step)]++;
    },
    scan(a, b, c, index) {
      for (let y = h < 34 ? 16 : 18; y <= h - 16; y += step)
        for (let x = w < 34 ? 16 : 18; x <= w - 16; x += step) {
          const k = Math.round(y / step) * cols + Math.round(x / step);
          if (w > 32 && h > 32 && bins[k] + bins[k - 1] + bins[k - cols] + bins[k - cols - 1] < 14) continue;
          const found = measure(a, b, c, x, y, w);
          if (!found) continue;
          candidates++;
          const near = hits.find(
            (r) => Math.abs(r.index - index) <= 6 && Math.abs(r.x - x) <= 24 && Math.abs(r.y - y) <= 24,
          );
          if (near && near.score >= found.score) continue;
          if (near) hits.splice(hits.indexOf(near), 1);
          hits.push({ ...found, x, y, index, timeSeconds: +(index / fps).toFixed(3), frames: [a, b, c] });
          hits.sort((u, v) => v.score - u.score);
          hits.length = Math.min(limit, hits.length);
        }
      bins.fill(0);
    },
    async report(dir) {
      const regions = [];
      for (const { frames, x, y, ...hit } of hits) {
        const evidence = dir ? await strip(dir, frames, x, y, w, h, hit) : null;
        regions.push({ ...hit, evidence });
      }
      return { candidates, regions };
    },
  };
}

async function strip(dir, frames, x, y, w, h, hit) {
  await mkdir(dir, { recursive: true });
  const target = path.resolve(dir, 'region-' + hit.index + '-' + x + '-' + y + '.png');
  const width = Math.min(w - 8, 96),
    height = Math.min(h - 8, 64);
  const left = Math.min(w - width - 4, Math.max(4, x - Math.floor(width / 2)));
  const top = Math.min(h - height - 4, Math.max(4, y - Math.floor(height / 2)));
  const scale = 5,
    W = width * scale,
    H = height * scale;
  const r = hit.bbox;
  const parts = [];
  for (const [i, frame] of frames.entries()) {
    const input = await sharp(frame, { raw: { width: w, height: h, channels: 3 } })
      .extract({ left: left + (i - 1) * hit.dx, top: top + (i - 1) * hit.dy, width, height })
      .resize(W, H, { kernel: 'nearest' })
      .png()
      .toBuffer();
    parts.push({ input, left: 0, top: i * (H + 32) + 32 });
    const svg = `<svg width="${W}" height="${H + 32}">
      <text x="10" y="23" font-size="${W < 220 ? 10 : 18}" fill="white">${W < 220 ? '' : 'Frame '}${hit.index + i - 1}   /   ${['Before', 'Inspect', 'After'][i]}</text>
      <rect x="${(r.x - left - 2) * scale}" y="${32 + (r.y - top - 2) * scale}" width="${(r.width + 4) * scale}" height="${(r.height + 4) * scale}" fill="none" stroke="#ff38bd" stroke-width="2"/></svg>`;
    parts.push({ input: Buffer.from(svg), left: 0, top: i * (H + 32) });
  }
  await sharp({ create: { width: W, height: 3 * (H + 32), channels: 3, background: '#102135' } })
    .composite(parts)
    .png()
    .toFile(target);
  return target;
}
