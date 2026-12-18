import { stat } from 'node:fs/promises';
import path from 'node:path';
import { command } from './system.mjs';
import { speechExecutable } from './cli-speech.mjs';

/** External speech boundary: Daxur owns credentials, provider calls and its cache. */
export function daxurSpeech({ voice = 'Fola', model = 'gemini-3.8-flash-tts', command: invocation, timeoutMs = 120_000 } = {}) {
  if (typeof voice !== 'string' || !voice.trim() || typeof model !== 'string' || !model.trim()) throw new Error('Daxur voice and model must be nonempty strings');
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) throw new Error('Daxur timeoutMs must be a positive integer');
  if (invocation !== undefined && (!Array.isArray(invocation) || !invocation.length || invocation.some(arg => typeof arg !== 'string' || !arg))) throw new Error('Daxur command must be a nonempty argument array');
  return {
    id: 'daxur-gemini-speech', version: '1', options: { voice, model },
    async synthesize({ text, options = {}, outputPath, signal }) {
      signal.throwIfAborted();
      const targetVoice = options.voice ?? voice;
      const targetModel = options.model ?? model;
      if (typeof targetVoice !== 'string' || !targetVoice.trim() || typeof targetModel !== 'string' || !targetModel.trim()) throw new Error('Daxur voice and model must be nonempty strings');
      if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw new Error('Daxur narration must contain 1–2000 characters; split longer narration into steps');
      if (!outputPath || !path.isAbsolute(outputPath)) throw new Error('Daxur speech requires an absolute outputPath');
      const [executable, ...prefix] = invocation || await speechExecutable('daxur');
      const { stdout } = await command(executable, [...prefix, 'generate', 'gemini-speech', text, '--out', outputPath, '--voice', targetVoice, '--model', targetModel, '--agent'], { signal, timeout: timeoutMs });
      let result;
      try { result = JSON.parse(stdout); } catch { throw new Error('Daxur speech returned invalid agent JSON'); }
      if (result.status !== 'success' || typeof result.out !== 'string' || !path.isAbsolute(result.out)) throw new Error('Daxur speech did not report success with an absolute output path');
      if (path.resolve(result.out) !== path.resolve(outputPath)) throw new Error('Daxur speech returned an unexpected output path');
      const output = await stat(result.out);
      if (!output.isFile() || output.size === 0) throw new Error('Daxur speech output is empty or not a file');
      return result.out;
    },
  };
}
