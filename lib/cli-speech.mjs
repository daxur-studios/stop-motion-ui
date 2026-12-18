import { createHash } from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { command } from './system.mjs';

// Run npm's Windows entrypoint directly. Never send narration through cmd.exe.
export async function speechExecutable(name) {
  if (process.platform !== 'win32') return [name];
  const directories = /[\\/]/.test(name) ? [path.dirname(name)] : (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const file = path.basename(name);
  for (const directory of directories) {
    if (!/\.cmd$/i.test(file)) {
      const exe = path.resolve(directory, /\.exe$/i.test(file) ? file : file + '.exe');
      try { await access(exe); return [exe]; } catch {}
    }
    const shim = path.resolve(directory, /\.cmd$/i.test(file) ? file : file + '.cmd');
    let contents;
    try { contents = await readFile(shim, 'utf8'); } catch { continue; }
    const relative = contents.match(/"%dp0%[\\/]([^"\r\n]+\.(?:cjs|mjs|js))"/i)?.[1];
    if (!relative) throw new Error('Unsupported speech command shim ' + shim + '. Use Node and the CLI entrypoint as separate arguments.');
    const entrypoint = path.resolve(directory, relative);
    await access(entrypoint);
    return [process.execPath, entrypoint];
  }
  throw new Error('Speech executable "' + name + '" not found. Check PATH or supply a command in the speech provider.');
}

const kokoroArgs = ['tts', '--engine', 'kokoro', '--voice', '{voice}', '--out', '{output}', '--', '{text}'];
const personalDefault = ['daxur', ...kokoroArgs];

function localCommand() {
  const setting = process.env.STOP_MOTION_TTS_COMMAND?.trim();
  if (setting === undefined) return personalDefault;
  if (!setting) throw new Error('STOP_MOTION_TTS_COMMAND needs an executable name or JSON argument array');
  if (!setting.startsWith('[')) return [setting, ...kokoroArgs];
  try { return JSON.parse(setting); }
  catch { throw new Error('STOP_MOTION_TTS_COMMAND must be a valid JSON argument array'); }
}

function checkCommand(args) {
  if (!Array.isArray(args) || !args.length || args.some(arg => typeof arg !== 'string' || !arg.trim()))
    throw new Error('Speech command must be [executable, ...args]');
}

/** A CLI writes one audio file per request. Each placeholder is a single literal argument. */
export function cliSpeech({ command: invocation = localCommand(), voice = 'af_heart', timeoutMs = 180_000 } = {}) {
  checkCommand(invocation);
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0) throw new Error('timeoutMs must be a positive integer');
  const [name, ...args] = invocation;
  if (!args.includes('{text}') || !args.includes('{output}'))
    throw new Error('Speech command needs {text} and {output} as separate arguments');
  // Preserve existing personal caches, but never share speech across different command layouts.
  const key = JSON.stringify(invocation);
  const id = key === JSON.stringify(personalDefault) ? 'daxur-kokoro'
    : 'cli-speech-' + createHash('sha256').update(key).digest('hex');
  return {
    id, version: '1', options: { voice },
    async synthesize({ text, outputPath, signal, options = {} }) {
      signal?.throwIfAborted();
      const speaker = options.voice ?? voice;
      if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw new Error('Speech requires 1–2000 characters');
      if (args.includes('{voice}') && (typeof speaker !== 'string' || !speaker.trim())) throw new Error('Speech requires a voice');
      if (!path.isAbsolute(outputPath)) throw new Error('Speech requires an absolute outputPath');
      const [executable, ...prefix] = await speechExecutable(name);
      const values = new Map([['{text}', text], ['{output}', outputPath], ['{voice}', speaker]]);
      await command(executable, [...prefix, ...args.map(arg => values.get(arg) ?? arg)], { signal, timeout: timeoutMs });
      const output = await stat(outputPath).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (!output?.isFile() || !output.size) throw new Error('Speech command produced no audio at ' + outputPath);
      return outputPath;
    },
  };
}

/** Compatibility with recipes that supply an executable and prefix arguments only. */
export function kokoroSpeech({ command: prefix, ...options } = {}) {
  if (prefix === undefined) return cliSpeech(options);
  checkCommand(prefix);
  return cliSpeech({ ...options, command: [...prefix, ...kokoroArgs] });
}
