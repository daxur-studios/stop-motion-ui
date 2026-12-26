import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readdirSync } from 'node:fs';
import { rm } from 'node:fs/promises';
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
/**
 * With `onStdoutLine`, output is streamed and `stallTimeout` can replace the total `timeout`: the limit then restarts
 * whenever `onStdoutLine` returns true, so slow work may finish while stuck work still stops.
 */
export async function command(file, args, options = {}) {
  if (typeof options.onStdoutLine === 'function') {
    const { onStdoutLine, timeout = 120_000, stallTimeout, signal, ...spawnOptions } = options;
    return await new Promise((resolve, reject) => {
      const child = spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...spawnOptions });
      let stdout = '';
      let stderr = '';
      let pending = '';
      let settled = false;
      let stopped, timer, killTimer;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(killTimer);
        signal?.removeEventListener('abort', onAbort);
        if (error) reject(error);
        else resolve(value);
      };
      // Report the failure once the process has closed: until then Windows keeps its working folder and files locked,
      // and the caller's cleanup would fail and hide the real reason.
      const stop = reason => {
        if (stopped || settled) return;
        stopped = new Error(`${file} failed: ${reason}`);
        clearTimeout(timer);
        killTimer = setTimeout(() => finish(stopped), 5_000);
        child.kill();
      };
      const onAbort = () => stop('aborted');
      const startTimer = () => {
        clearTimeout(timer);
        if (stopped || settled) return;
        timer = setTimeout(() => stop(stallTimeout ? `no progress for ${stallTimeout}ms` : `timed out after ${timeout}ms`), stallTimeout ?? timeout);
        timer.unref?.();
      };
      const readLine = line => { if (onStdoutLine(line) === true && stallTimeout) startTimer(); };
      if (signal?.aborted) onAbort();
      else signal?.addEventListener('abort', onAbort, { once: true });
      startTimer();
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => {
        stdout += chunk;
        pending += chunk;
        const lines = pending.split(/\r?\n/);
        pending = lines.pop() ?? '';
        for (const line of lines) readLine(line);
      });
      child.stderr.setEncoding('utf8');
      child.stderr.on('data', chunk => { stderr += chunk; });
      child.on('error', error => finish(new Error(`${file} failed: ${error.message}`, { cause: error })));
      child.on('close', code => {
        if (pending) readLine(pending);
        if (stopped) finish(stopped);
        else if (code === 0) finish(null, { stdout, stderr });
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
/**
 * Run an FFmpeg encode for as long as it keeps producing frames. The job's own limit (`signal`) bounds the total time;
 * the stall limit stops a hung encode, including for hosts that pass no deadline.
 */
export async function encodeVideo(args, { stallTimeout = 120_000, onFrame = () => {}, ...options } = {}) {
  let latest = 0;
  return await command(mediaBinary('ffmpeg'), ['-y', '-hide_banner', '-loglevel', 'error', '-nostats', '-progress', 'pipe:1', ...args], {
    ...options,
    stallTimeout,
    onStdoutLine: line => {
      if (!line.startsWith('frame=')) return false;
      const encoded = Number.parseInt(line.slice(6).trim(), 10);
      if (!Number.isFinite(encoded) || encoded < 0) return false;
      onFrame(encoded);
      // FFmpeg repeats the same count while stuck, so only a higher one is progress.
      const advanced = encoded > latest;
      latest = Math.max(latest, encoded);
      return advanced;
    },
  });
}
/** Remove temporary render files. A failure is logged, never thrown, so it cannot replace the render's own error. */
export async function removeWork(directory, log = () => {}) {
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    .catch(error => log(`Could not remove temporary files in ${directory}: ${error.message}`));
}
export async function probe(file, signal) {
  const { stdout } = await command(mediaBinary('ffprobe'), ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { signal });
  return JSON.parse(stdout);
}
