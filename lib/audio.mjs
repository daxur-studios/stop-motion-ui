import { mkdir, access, rm, rename, copyFile } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { command, mediaBinary, probe } from './system.mjs';
import { sessionVoice } from './cli-speech.mjs';

// Shared across tsx recipe imports. Avoid calling unrelated methods on user providers.
export const speechSetup = Symbol.for('@daxur-studios/stop-motion-ui/speechSetup');

/** Validate declared speech before any provider is called. Screenshot steps are dynamic. */
export function preflightNarration(definition, narration) {
  if (narration === 'off' || !Array.isArray(definition.segments)) return;
  let hasAudio = false;
  for (const segment of definition.segments) {
    const dialogue = Array.isArray(segment?.dialogue);
    for (const turn of dialogue ? segment.dialogue : [segment]) {
      if (turn?.audio) { hasAudio = true; continue; }
      const text = dialogue ? turn?.text : turn?.narration;
      if (!text) continue;
      hasAudio = true;
      const speaker = definition.speakers?.[turn.speaker ?? segment.speaker];
      const provider = speaker?.audioProvider ?? definition.audioProvider;
      if (!provider) throw new Error(missingSpeech(segment.id));
      if (provider[speechSetup] && (typeof text !== 'string' || !text.trim()))
        throw new Error(`Step ${segment.id} needs narration text`);
      provider[speechSetup]?.preflight(speaker?.audioOptions);
    }
  }
  if (!hasAudio && definition.audioProvider?.[speechSetup])
    throw new Error('Add narration text or audio to at least one step, or explicitly turn narration off');
}

const missingSpeech = id => `Step ${id} needs audio: supply audio, configure audioProvider, or select --narration off`;

/** Resolve speech before continuous capture; shared with screenshot steps. */
export async function prepareAudio(options, { definition, scenarioDir, recipeDir, cacheDir, narration, signal, speaker }) {
  if (narration === 'off') return null;
  const text = options.narration ?? options.text;
  const audioDir = path.join(scenarioDir, 'narration');
  let audio = options.audio && path.resolve(recipeDir, options.audio);
  let provider = speaker?.audioProvider ?? definition.audioProvider;
  if (!audio && text && provider) {
    provider = await provider[sessionVoice]?.(speaker?.audioOptions, signal) ?? provider;
    if (!provider.id || !provider.version || typeof provider.synthesize !== 'function') throw new Error('audioProvider requires id, version and synthesize');
    const effectiveOptions = { ...(provider.options || {}), ...(speaker?.audioOptions || {}) };
    const hash = createHash('sha256').update(JSON.stringify({ text, id: provider.id, version: provider.version, options: effectiveOptions })).digest('hex');
    await mkdir(cacheDir, { recursive: true });
    audio = path.join(cacheDir, `${hash}.wav`);
    try { await access(audio); } catch {
      await mkdir(audioDir, { recursive: true });
      const outputPath = path.join(audioDir, `.generated-${hash}.${provider[speechSetup]?.extension ?? 'wav'}`);
      const temporary = `${audio}.${randomUUID()}.tmp.wav`;
      try {
        const generated = await provider.synthesize({ text, options: effectiveOptions, outputPath, signal });
        await command(mediaBinary('ffmpeg'), ['-y', '-i', path.resolve(recipeDir, generated), '-vn', '-c:a', 'pcm_s16le', temporary], { signal });
        await rename(temporary, audio);
      } finally {
        await rm(temporary, { force: true });
        await rm(outputPath, { force: true });
      }
    }
  }
  if (text && !audio) throw new Error(missingSpeech(options.id));
  if (!audio) return null;
  const media = await probe(audio, signal);
  const duration = Number(media.format.duration);
  if (!media.streams.some(s => s.codec_type === 'audio') || !(duration > 0)) throw new Error(`Invalid narration clip for ${options.id}`);
  await mkdir(audioDir, { recursive: true });
  const ref = `narration/${options.id}${path.extname(audio)}`;
  await copyFile(audio, path.join(scenarioDir, ref));
  return { ref, duration };
}
