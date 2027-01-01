import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { command } from '../system.mjs';
import { checkBatch } from './batch.mjs';

export const defineWindowsDemo = definition => ({ ...definition, mode: 'windows' });

// Quote a single argument for the Windows C runtime, including trailing slashes.
export const quote = arg => '"' + arg.replace(/(\\*)"/g, '$1$1\\"').replace(/\\+$/, '$&$&') + '"';

export async function checkWindows(definition, recipeDir) {
  if (process.platform !== 'win32') throw new Error('Windows capture requires a Windows host');
  const { executable, args = [], cwd = '.', actionTimeoutMs = 15000 } = definition;
  if (typeof executable !== 'string' || !/\.exe$/i.test(executable) || !Array.isArray(args) ||
      ![executable, cwd, ...args].every(a => typeof a === 'string' && !a.includes('\0')))
    throw new Error('Provide an executable .exe path, optional cwd and string args');
  if (!Number.isInteger(actionTimeoutMs) || actionTimeoutMs < 100 || actionTimeoutMs > 120000)
    throw new Error('actionTimeoutMs must be an integer between 100 and 120000');
  const compiler = path.join(process.env.SystemRoot, 'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
  const exe = path.resolve(recipeDir, executable);
  const directory = path.resolve(recipeDir, cwd);
  if (!(await stat(compiler)).isFile() || !(await stat(exe)).isFile() || !(await stat(directory)).isDirectory())
    throw new Error('Expected the .NET Framework compiler, application executable and working directory');
  const { ocr = false } = definition;
  if (typeof ocr !== 'boolean') throw new Error('Windows ocr must be a boolean');
  const references = [];
  if (ocr) {
    for (const name of ['Foundation', 'Graphics', 'Media', 'Storage', 'Globalization']) {
      const file = path.join(process.env.SystemRoot, 'System32/WinMetadata', 'Windows.' + name + '.winmd');
      if (!await stat(file).catch(() => false)) throw new Error('Missing Windows OCR metadata: ' + file);
      references.push('/r:' + file);
    }
    references.push('/define:OCR', '/r:System.Runtime.dll', '/r:System.Runtime.WindowsRuntime.dll');
  }
  const batch = await checkBatch(definition, recipeDir);
  return { compiler, exe, directory, args, actionTimeoutMs, references, batch };
}

export async function openWindows(definition, recipeDir, signal) {
  const { compiler, exe, directory, args, actionTimeoutMs, references, batch } = await checkWindows(definition, recipeDir);
  const work = await mkdtemp(path.join(tmpdir(), 'stop-motion-windows-'));
  let worker, closed, busy = false;
  const stop = () => worker?.kill();
  async function close() {
    signal.removeEventListener('abort', stop);
    stop();
    await closed;
    await rm(work, { recursive: true, force: true, maxRetries: 4 });
  }
  try {
    const binary = path.join(work, 'StopMotionWorker.exe');
    const sources = ['Desktop.cs', 'Window.cs', 'Menu.cs'].map(name => fileURLToPath(new URL(name, import.meta.url)));
    if (batch) {
      references.push('/define:BATCH', '/r:System.Windows.Forms.dll');
      for (const file of ['Folder.cs', 'Batch.cs']) sources.push(fileURLToPath(new URL(file, import.meta.url)));
    }
    if (definition.ocr) sources.push(fileURLToPath(new URL('Ocr.cs', import.meta.url)));
    await command(compiler, ['/nologo', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll',
      '/out:' + binary, ...references, ...sources], { cwd: work, signal }).catch(error => {
      throw new Error('Windows helper compilation failed: ' + (error.cause?.stdout || error.message));
    });
    signal.throwIfAborted();
    const launch = batch
      ? [binary, [binary, '--folder', batch.root, batch.parts.join('\\')].map(quote).join(' '), work, batch.file, batch.expected]
      : [exe, [exe, ...args].map(quote).join(' '), directory];
    worker = spawn(binary, launch,
      { cwd: work, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    closed = new Promise(resolve => worker.once('close', resolve));
    signal.addEventListener('abort', stop, { once: true });
    const replies = createInterface({ input: worker.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
    let failure;
    worker.on('error', error => { failure = error; });
    worker.stdin.on('error', error => { failure = error; stop(); });

    async function request(line) {
      signal.throwIfAborted();
      worker.stdin.write(line + '\n');
      const reply = await replies.next();
      signal.throwIfAborted();
      if (reply.done) throw failure ?? new Error('Windows helper stopped unexpectedly');
      const data = JSON.parse(reply.value);
      if (data.error) throw new Error(data.error);
      return data;
    }

    let last, route = 0;
    async function act(target, ready, action = 'click') {
      if (busy) throw new Error('Await each Windows action before starting another');
      busy = true;
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; stop(); }, actionTimeoutMs);
      try {
        let cursor, before, previous;
        const openingMenu = action === 'right';
        const inFolder = batch && route < batch.parts.length;
        if (inFolder && target !== undefined && target !== batch.parts[route])
          throw new Error('Click the next configured folder or batch file by exact name.');
        if (action !== 'click' && (inFolder || typeof ready !== 'function'))
          throw new Error('Menu actions require an application target and a ready check.');
        const branching = action === 'submenu';
        const choosing = branching || action === 'menu';
        if (choosing && !last?.menu) throw new Error('Inspect an open menu before choosing an item.');
        const launching = inFolder && target !== undefined && route === batch.parts.length - 1;
        if (launching && typeof ready !== 'function')
          throw new Error('Clicking the batch file requires an application ready check.');
        const ocrClick = target && typeof target === 'object' && 'ocr' in target;
        if (ocrClick && typeof ready !== 'function') throw new Error('OCR clicks require a ready check');
        if (ocrClick && !last?.words) throw new Error('Enable ocr: true and inspect or capture before targeting text');
        if (ocrClick) cursor = resolveTarget(target, last);
        const expected = last;
        while (true) {
          const { waiting, window, chainId, ...info } = await request('look');
          if (!waiting) {
            const png = await readFile(path.join(work, 'frame.png'));
            info.menu = info.menus.at(-1) ?? null;
            const frame = { ...info, png };
            if (target !== undefined && !before) {
              if (ocrClick) checkOcrFrame(expected, window, png);
              if (choosing) {
                if (expected.window !== window || expected.chainId !== chainId ||
                    !expected.png.equals(png) || expected.menu !== JSON.stringify(info.menus))
                  throw new Error('Menu changed since inspection.');
                const matches = info.menu.items.filter(i => i.text === target);
                if (matches.length !== 1 || !matches[0].enabled)
                  throw new Error('Expected one enabled menu item with that exact caption.');
                if (matches[0].submenu !== branching)
                  throw new Error(branching ? 'Expected a submenu, not a command.' : 'Use openSubmenu for a submenu.');
                cursor = { x: matches[0].x, y: matches[0].y };
              } else if (info.menu) throw new Error('Use chooseMenu or openSubmenu while a menu is open.');
              cursor ??= resolveTarget(target, frame);
              last = undefined;
              const label = typeof target === 'string' ? ' ' + Buffer.from(target).toString('base64') : '';
              await request([window, cursor.x, cursor.y, action].join(' ') + label);
              before = png;
            } else {
              // Require an observable change for clicks and two equal frames after readiness.
              const menuReady = branching
                ? info.menus.length === expected.depth + 1 && info.menu.parent === target &&
                  chainId.startsWith(expected.chainId + '/')
                : openingMenu ? info.menus.length === 1 : !choosing || !info.menu;
              if (info.menu && !openingMenu && !choosing && !last?.menu)
                throw new Error('Unexpected menu. Open a context menu using rightClick.');
              const accepted = menuReady && !before?.equals(png) && (definition.ocr || !ready || ready(frame) === true);
              if (accepted && previous?.equals(png)) {
                const { left, top } = info.capture;
                const pixels = await sharp(png).extract({ left, top, width: info.width, height: info.height })
                  .removeAlpha().raw().toBuffer();
                if (pixels.every((byte, i) => byte === pixels[i % 3]))
                  throw new Error('Blank PrintWindow capture. This app may require a visible surface.');
                for (const { x, y, width, height } of info.menus) {
                  // Apps may anchor a popup to a control or row anywhere on the form.
                  const crop = await sharp(png).extract({ left: x + left, top: y + top, width, height }).removeAlpha().raw().toBuffer();
                  if (crop.every((byte, i) => byte === crop[i % 3])) throw new Error('Blank native menu capture.');
                }
                const snapshot = (info.menu || definition.ocr) && { window, png: Buffer.from(png), width: info.width,
                  height: info.height, chainId, depth: info.menus.length, menu: info.menu && JSON.stringify(info.menus) };
                if (definition.ocr) {
                  const words = Object.freeze((await request('ocr')).map(w => Object.freeze({
                    ...w, x: w.x - info.capture.left, y: w.y - info.capture.top,
                  })));
                  snapshot.words = words;
                  frame.words = words;
                  if (ready && ready(frame) !== true) {
                    await delay(60, undefined, { signal });
                    continue;
                  }
                }
                last = snapshot;
                signal.throwIfAborted();
                if (timedOut) throw new Error('Timeout');
                if (inFolder && before) route++;
                return { frame, cursor };
              }
              previous = accepted ? png : undefined;
            }
          }
          await delay(60, undefined, { signal });
        }
      } catch (error) {
        if (timedOut) throw new Error('Windows action timed out waiting for a stable result. Check the target and ready condition.');
        throw error;
      } finally {
        clearTimeout(timer);
        busy = false;
      }
    }
    const { frame } = await act(undefined, definition.ready);
    const even = n => n + n % 2;
    return { act, close, work, viewport: batch?.viewport ?? { width: even(frame.width), height: even(frame.height) } };
  } catch (error) {
    await close();
    throw error;
  }
}

export function checkOcrFrame(expected, window, png) {
  if (window !== expected.window || !png.equals(expected.png))
    throw new Error('Window changed since OCR. Inspect the new frame before clicking.');
}

export function resolveTarget(target, { width, height, controls, words }) {
  let point = target;
  if (typeof target === 'string') {
    const matches = controls.filter(c => c.button && c.text === target);
    if (!target || matches.length !== 1 || !matches[0].enabled)
      throw new Error('Expected one enabled button with that exact caption');
    point = matches[0];
  } else if (target && typeof target === 'object' && 'ocr' in target) {
    const { ocr, where } = target;
    if (!words || typeof ocr !== 'string' || !ocr.trim() || (where !== undefined && typeof where !== 'function'))
      throw new Error('Expected an OCR word and optional synchronous where filter');
    const matches = words.filter(word => word.text === ocr && (where === undefined || where(word) === true));
    if (matches.length !== 1) throw new Error('Expected one matching OCR word, found ' + matches.length);
    const word = matches[0];
    point = { x: Math.round(word.x + word.width / 2), y: Math.round(word.y + word.height / 2) };
  }
  const { x, y } = point ?? {};
  if (![x, y].every(Number.isInteger) || x < 0 || y < 0 || x >= width || y >= height)
    throw new Error('Expected an integer point inside the application client');
  return { x, y };
}
