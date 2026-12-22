import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const execute = promisify(execFile);
export function mediaBinary(name) {
  if (process.env[name === 'ffmpeg' ? 'FFMPEG_PATH' : 'FFPROBE_PATH']) {
    return process.env[name === 'ffmpeg' ? 'FFMPEG_PATH' : 'FFPROBE_PATH'];
  }
  const base = path.join(homedir(), 'AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe');
  if (existsSync(base)) for (const entry of readdirSync(base)) {
    const candidate = path.join(base, entry, 'bin', `${name}.exe`);
    if (existsSync(candidate)) return candidate;
  }
  return name;
}
export async function command(file, args, options = {}) {
  if (typeof options.onStdoutLine === 'function') {
    const { onStdoutLine, timeout = 120_000, signal, ...spawnOptions } = options;
    return await new Promise((resolve, reject) => {
      const child = spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...spawnOptions });
      let stdout = '';
      let stderr = '';
      let pending = '';
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
        if (error) reject(error);
        else resolve(value);
      };
      const onAbort = () => {
        child.kill();
        finish(new Error(`${file} failed: aborted`));
      };
      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });
      const timer = setTimeout(() => {
        child.kill();
        finish(new Error(`${file} failed: timed out after ${timeout}ms`));
      }, timeout);
      timer.unref?.();
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        stdout += chunk;
        pending += chunk;
        const lines = pending.split(/\r?\n/);
        pending = lines.pop() ?? '';
        for (const line of lines) onStdoutLine(line);
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => { stderr += chunk; });
      child.on('error', error => finish(new Error(`${file} failed: ${error.message}`, { cause: error })));
      child.on('close', code => {
        if (pending) onStdoutLine(pending);
        if (code === 0) finish(null, { stdout, stderr });
        else finish(new Error(`${file} failed: ${stderr || `exited with code ${code}`}`));
      });
    });
  }
  try {
    return await execute(file, args, { timeout: 120_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true, ...options });
  } catch (error) {
    throw new Error(`${file} failed: ${error.stderr || error.message}`, { cause: error });
  }
}
export async function probe(file, signal) {
  const { stdout } = await command(mediaBinary('ffprobe'), ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { signal });
  return JSON.parse(stdout);
}
