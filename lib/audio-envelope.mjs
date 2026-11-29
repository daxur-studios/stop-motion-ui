import { command, mediaBinary } from './system.mjs';

const ANALYSIS_SAMPLE_RATE = 8000;
const DEFAULT_BAND_FREQUENCIES = [180, 420, 900, 1800, 3200];
const NOISE_FLOOR = 0.02;
const SILENCE_RMS_THRESHOLD = 0.0025;

function percentile95(values) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return sorted[idx];
}

function goertzelMagnitude(pcm, startSample, endSample, freqHz, sampleRate) {
  const count = endSample - startSample;
  if (count <= 0) return 0;
  const omega = (2 * Math.PI * freqHz) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  let q1 = 0;
  let q2 = 0;
  for (let i = startSample; i < endSample; i++) {
    const sample = pcm.readInt16LE(i * 2) / 32768;
    const q0 = coeff * q1 - q2 + sample;
    q2 = q1;
    q1 = q0;
  }
  const power = Math.max(0, q1 * q1 + q2 * q2 - q1 * q2 * coeff);
  return Math.sqrt(power) / count;
}

function quantize(value) {
  if (!Number.isFinite(value) || value < NOISE_FLOOR) return 0;
  return Math.max(0, Math.min(100, Math.round(value * 100)));
}

/**
 * Extract a lightweight loudness and multi-band energy envelope from an audio file
 * before headless capture starts, so presenter widgets react to real speech cadence.
 */
export async function extractAudioEnvelope(audioPath, { rate = 30, bands = 5, signal } = {}) {
  if (!Number.isFinite(rate) || rate < 1 || rate > 120) {
    throw new Error('Envelope rate must be between 1 and 120 Hz');
  }
  if (!Number.isInteger(bands) || bands < 1 || bands > 16) {
    throw new Error('Envelope bands must be an integer between 1 and 16');
  }

  const { stdout: pcm } = await command(
    mediaBinary('ffmpeg'),
    ['-v', 'error', '-i', audioPath, '-ac', '1', '-ar', String(ANALYSIS_SAMPLE_RATE), '-f', 's16le', 'pipe:1'],
    { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024, signal },
  );

  const totalSamples = Math.floor(pcm.length / 2);
  const durationMs = Math.round((totalSamples / ANALYSIS_SAMPLE_RATE) * 1000);
  if (totalSamples === 0) {
    return { rate, durationMs: 0, levels: [], bands: [] };
  }

  const freqs = Array.from({ length: bands }, (_, i) => {
    if (i < DEFAULT_BAND_FREQUENCIES.length) return DEFAULT_BAND_FREQUENCIES[i];
    return Math.min(3800, 180 + i * 650);
  });

  const windowSamples = Math.max(1, Math.round(ANALYSIS_SAMPLE_RATE / rate));
  const rawLevels = [];
  const rawBands = [];

  for (let start = 0; start < totalSamples; start += windowSamples) {
    const end = Math.min(totalSamples, start + windowSamples);
    const count = end - start;
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const sample = pcm.readInt16LE(i * 2) / 32768;
      sumSq += sample * sample;
    }
    rawLevels.push(Math.sqrt(sumSq / count));
    rawBands.push(freqs.map(freq => goertzelMagnitude(pcm, start, end, freq, ANALYSIS_SAMPLE_RATE)));
  }

  const levelScale = Math.max(SILENCE_RMS_THRESHOLD, percentile95(rawLevels));
  const perBandValues = freqs.map((_, b) => rawBands.map(frame => frame[b]));
  const allBandValues = perBandValues.flat();
  const globalBandP95 = percentile95(allBandValues);
  const bandScales = perBandValues.map(vals =>
    Math.max(SILENCE_RMS_THRESHOLD * 0.5, 0.5 * percentile95(vals) + 0.5 * globalBandP95),
  );

  const levels = rawLevels.map(rms => (rms < SILENCE_RMS_THRESHOLD ? 0 : quantize(rms / levelScale)));
  const normalizedBands = rawBands.map((frame, frameIndex) => {
    if (rawLevels[frameIndex] < SILENCE_RMS_THRESHOLD) return freqs.map(() => 0);
    return frame.map((mag, b) => quantize(mag / bandScales[b]));
  });

  return {
    rate,
    durationMs,
    levels,
    bands: normalizedBands,
  };
}
