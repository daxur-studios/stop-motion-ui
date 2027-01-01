#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { mkdir, mkdtemp, readFile, writeFile, appendFile, copyFile, access, rm } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { tsImport } from 'tsx/esm/api';
import { chromium } from 'playwright';
import { renderScenario, rendererDir } from '../lib/render.mjs';
import { renderGif } from '../lib/render-gif.mjs';
import { preflightNarration } from '../lib/audio.mjs';
import { recordingBrowser } from '../lib/browser.mjs';
import { checkWindows } from '../lib/windows/driver.mjs';
import { captureDemo } from '../lib/capture.mjs';
import { captureVideo, defaultCaptureFps, defaultCaptureMode } from '../lib/video.mjs';
import { guided } from '../lib/guided.mjs';
import { renderVideo } from '../lib/render-video.mjs';
import { checkFlicker } from '../lib/flicker.mjs';
import { command, mediaBinary } from '../lib/system.mjs';
import { startApp } from '../lib/app-server.mjs';

const usage = `Usage: stop-motion-ui <doctor|run|capture|render|check-flicker> [recipe-or-scenario] [options]
  doctor [recipe.mjs|ts]    Check dependencies, encoder and optional trusted recipe prerequisites.
  doctor --host-page        Check MP4 tools for recordPage. Host Playwright supplies Chromium.
  run <recipe.mjs|ts>        Capture and render an agent-authored demo.
  capture <recipe.mjs|ts>    Capture only; retain scenario for later rendering.
  render <scenario-dir>     Render an existing local manifest and assets.
  check-flicker <video.mp4> Scan a video for A->B->A frame-to-frame flicker or z-fighting.
  --out <directory>         Parent directory for isolated runs (artifacts/videos/stop-motion or artifacts/gifs/stop-motion).
                           For render only, may be a new .mp4 or .gif path matching the format.
                           For check-flicker, optional .png path or directory for the peak-flicker heatmap.
  --format mp4|gif          Default mp4. GIF is silent and uses screenshot steps.
  --gif-cursor-frames 0|3   Intermediate frames per GIF cursor move (default 0).
  --narration off|short|long Explicitly select silent video or supplied audio.
  --speech-provider <id>    Use this agent's Æ voice: claude, codex, agy or opencode.
                           Normally detected automatically. Use this to override it.
  --fps <1-60>              Default 30. --codec hevc|h264 (default hevc).
  --timeout-ms <ms>         Whole job limit; default 600000 (10 minutes).
  --keep-source             Retain continuous run/render frames for later rerendering.
  --check-flicker           Run opt-in A->B->A flicker QA pass after MP4 render.
  --regions                 Include local disappearance review (implies --check-flicker on run/render).
  --min-jump <1-255>        Flicker min RGB jump threshold (default 8).
  --fail-percent <0-100>    Flicker peak frame % threshold (default 1.0).
  --json                    One result object on stdout; logs on stderr.
  --help                    Show this help.
Recipes import { defineDemo } or { defineVideo } from '@daxur-studios/stop-motion-ui'.
Start narrated UIs with defineVideo({ ready, steps }) and examples/flight.video.mjs.
Use recordPage(page, { steps }) on a prepared host page. See examples/continuous.demo.mjs for manual segments.
Read node_modules/@daxur-studios/stop-motion-ui/skills/adopt-stop-motion-capture/SKILL.md.`;

let runDir, stage = 'arguments', pendingLog = Promise.resolve();
const controller = new AbortController();
const signal = controller.signal;
const cancel = () => controller.abort(new Error('Job cancelled'));
process.once('SIGINT', cancel); process.once('SIGTERM', cancel);
let timer, stopApp = async () => {};
const printResult = (result, compact = true) => process.stdout.write(JSON.stringify(result, null, compact ? 0 : 2) + '\n');
async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    out: { type: 'string' }, narration: { type: 'string' }, 'speech-provider': { type: 'string' }, fps: { type: 'string' }, codec: { type: 'string' },
    format: { type: 'string' }, 'gif-cursor-frames': { type: 'string' }, 'host-page': { type: 'boolean' },
    json: { type: 'boolean' }, help: { type: 'boolean' }, 'timeout-ms': { type: 'string' }, 'keep-source': { type: 'boolean' },
    regions: { type: 'boolean' }, 'check-flicker': { type: 'boolean' }, 'min-jump': { type: 'string' }, 'fail-percent': { type: 'string' },
  } });
  const [action, input] = positionals;
  if (values.help || action === 'help' || !action) { console.log(usage); return; }
  if (values['speech-provider'] !== undefined) process.env.STOP_MOTION_SPEECH_PROVIDER = values['speech-provider'];
  const format = values.format ?? 'mp4';
  if (!['mp4', 'gif'].includes(format)) throw new Error('format must be mp4 or gif');
  if (values.codec !== undefined && !['hevc', 'h264'].includes(values.codec)) throw new Error('codec must be h264 or hevc');
  const gif = format === 'gif';
  const hostPage = values['host-page'];
  if (hostPage && (action !== 'doctor' || positionals.length !== 1 || gif))
    throw new Error('--host-page is for doctor with MP4 only. Omit the recipe or test path.');
  const cursorFrames = values['gif-cursor-frames'] ?? '0';
  if (!['0', '3'].includes(cursorFrames)) throw new Error('GIF cursor frames must be 0 or 3');
  if (!gif && values['gif-cursor-frames'] !== undefined) throw new Error('--gif-cursor-frames requires --format gif');
  if (gif && (values.fps !== undefined || values.codec !== undefined || (values.narration !== undefined && values.narration !== 'off'))) {
    throw new Error('GIF is silent and uses per-step holds. Omit --fps and --codec, and use --narration off if specifying narration.');
  }
  if (gif && action === 'capture') throw new Error('Capture saves a scenario. Use --narration off to capture silently, then render with --format gif.');
  if (values.json) {
    // Recipe diagnostics must not corrupt the single JSON result on stdout.
    console.log = console.error.bind(console);
    console.info = console.error.bind(console);
  }
  const timeout = Number(values['timeout-ms'] ?? 600_000);
  if (!Number.isFinite(timeout) || timeout < 100 || timeout > 3_600_000) throw new Error('timeout-ms must be between 100 and 3600000');
  timer = setTimeout(() => controller.abort(new Error(`Job exceeded ${timeout}ms`)), timeout);
  timer.unref();
  const log = message => {
    process.stderr.write(`${message}\n`);
    if (runDir) pendingLog = pendingLog.then(() => appendFile(path.join(runDir, 'run.log'), `${message}\n`));
  };
  if (action === 'doctor') {
    stage = 'doctor';
    if (positionals.length > 2) throw new Error(usage);
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    const loaded = input && await tsImport(pathToFileURL(path.resolve(input)).href, import.meta.url);
    const recipe = loaded?.default?.default ?? loaded?.default;
    if (input && typeof recipe?.run !== 'function') throw new Error('Expected a recipe with a run function');
    const continuous = recipe?.mode === 'continuous-browser-page';
    if (continuous && gif) throw new Error('GIF export requires a defineDemo screenshot recipe.');
    const checks = {};
    if (recipe?.mode === 'windows') {
      try {
        await checkWindows(recipe, path.dirname(path.resolve(input)));
        checks.windows = { ok: true, launched: false };
      } catch (error) { checks.windows = { ok: false, error: error.message }; }
    }
    if (continuous) {
      const narration = values.narration ?? recipe.narration ?? 'short';
      if (!['off', 'short', 'long'].includes(narration)) throw new Error('narration must be off, short or long');
      try {
        preflightNarration(recipe, narration);
        checks.narration = { ok: true, mode: narration, synthesized: false };
      } catch (error) { checks.narration = { ok: false, error: error.message }; }
    }
    if (!gif) {
      for (const name of ['ffmpeg', 'ffprobe']) {
        try { const { stdout } = await command(mediaBinary(name), ['-version'], { signal }); checks[name] = { ok: true, version: stdout.split('\n')[0] }; }
        catch (error) { checks[name] = { ok: false, error: error.message }; }
      }
      if (checks.ffmpeg.ok) {
        const encoder = values.codec === 'h264' ? 'libx264' : 'libx265';
        const { stdout } = await command(mediaBinary('ffmpeg'), ['-hide_banner', '-encoders'], { signal });
        const ok = stdout.split(/\s+/).includes(encoder);
        checks.encoder = { ok, encoder, ...(!ok && {error: 'FFmpeg lacks ' + encoder}) };
      }
      if (!continuous && !hostPage) {
        try {
          for (const asset of ['index.html','canvas.js']) await access(path.join(rendererDir, asset));
          checks.renderer = { ok: true };
        } catch { checks.renderer = { ok: false, error: 'Bundled renderer missing; rebuild/reinstall the package' }; }
      }
    }
    if (!hostPage) {
      let browser;
      try { browser = await chromium.launch(recordingBrowser(continuous ? recipe.browser : undefined)); checks.chromium = { ok: true, version: browser.version() }; }
      catch (error) { checks.chromium = { ok: false, error: `${error.message}\nCheck the approved Chromium build for this Playwright version or the channel selected by the recipe.` }; }
      finally { await browser?.close(); }
    }
    const result = { ok: Object.values(checks).every(c => c.ok), toolVersion: pkg.version,
      ...(hostPage && { browser: { owner: 'host', required: 'chromium', checked: false } }),
      features: ['defineVideo', 'defineDemo', 'defineWindowsDemo', 'windowsOcr', 'windowsBatch', 'windowsContextMenu', 'windowsSubmenus', 'recordPage', 'guidedSteps', 'video.focus', 'video.drag', 'video.dragAt', 'iframeCursor', 'video.advanceUntil', 'steppedCapture', 'recordCanvas', 'canvasShot', 'stepPageFrames', 'pointerPop', 'demo.focus', 'fitSeconds', 'dialogue', 'kokoroSpeech', 'cliSpeech', 'sessionVoice', 'elevenLabsSpeech', 'reviewFrames', 'gif', 'checkFlicker', 'flickerRegions'],
      defaults: { captureMode: defaultCaptureMode, captureFps: defaultCaptureFps, guidedCaptureFps: 30, fps: 30, codec: 'hevc' }, checks };
    printResult(result, values.json);
    if (!result.ok) process.exitCode = 1;
    return;
  }
  if (values.regions) values['check-flicker'] = true;
  if (action === 'check-flicker') {
    stage = 'check-flicker';
    if (!input || positionals.length !== 2) throw new Error(usage);
    const heatmapPath = values.out
      ? (values.out.toLowerCase().endsWith('.png') ? path.resolve(values.out) : path.join(path.resolve(values.out), 'flicker-heatmap.png'))
      : undefined;
    const flickerOptions = {
      signal,
      ...(heatmapPath && { heatmapPath }),
      regions: values.regions,
      evidenceDir: heatmapPath && path.dirname(heatmapPath),
      ...(values['min-jump'] !== undefined && { minJump: Number(values['min-jump']) }),
      ...(values['fail-percent'] !== undefined && { failPercent: Number(values['fail-percent']) }),
    };
    const report = await checkFlicker(input, flickerOptions);
    printResult(report, values.json);
    return;
  }
  if (!['run', 'capture', 'render'].includes(action) || !input || positionals.length !== 2) throw new Error(usage);
  if (values['check-flicker'] && (gif || action === 'capture')) {
    throw new Error('--check-flicker requires an MP4 run or render.');
  }
  const cwd = process.cwd();
  const source = path.resolve(input);
  const exactOutput = action === 'render' && values.out?.endsWith(`.${format}`) ? path.resolve(values.out) : null;
  if (exactOutput) { try { await access(exactOutput); throw new Error(`Refusing to overwrite ${exactOutput}`); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
  const output = exactOutput ? path.dirname(exactOutput) : path.resolve(values.out || (gif ? 'artifacts/gifs/stop-motion' : 'artifacts/videos/stop-motion'));
  await mkdir(output, { recursive: true });
  runDir = await mkdtemp(path.join(output, 'run-'));
  const resultPath = path.join(runDir, 'result.json');
  let definition;
  let scenarioDir = source;
  let narration = gif ? 'off' : values.narration || 'short';
  let captureMode = 'reconstructed-screenshots';
  const job = async () => {
    if (action !== 'render') {
      stage = 'recipe';
      const loaded = await tsImport(pathToFileURL(source).href, import.meta.url);
      // tsx returns a CJS namespace for .ts recipes in repositories without
      // type:module; tolerate that wrapper without changing the host package.
      definition = loaded.default?.default ?? loaded.default;
      if (!definition || typeof definition.run !== 'function') throw new Error('Recipe must default-export defineDemo, defineWindowsDemo or defineVideo with run: async (...) => ...');
      captureMode = definition.mode === 'continuous-browser-page' ? definition.mode : 'reconstructed-screenshots';
      if (gif && captureMode === 'continuous-browser-page') throw new Error('GIF export requires a defineDemo screenshot recipe.');
      narration = gif ? 'off' : values.narration || definition.narration || 'short';
      if (!['off', 'short', 'long'].includes(narration)) throw new Error('narration must be off, short or long');
      stage = 'narration-preflight';
      if (captureMode === 'continuous-browser-page') preflightNarration(definition, narration);
      stage = 'app-start';
      stopApp = await startApp(definition.webServer, { cwd, signal, log });
      stage = 'capture';
      scenarioDir = path.join(runDir, 'scenario');
      const capture = captureMode === 'continuous-browser-page' ? captureVideo : captureDemo;
      await capture(definition, scenarioDir, { recipeDir: path.dirname(source), cacheDir: path.join(output, '.audio-cache'), narration, signal, log });
      await stopApp(); stopApp = async () => {};
    }
    stage = 'render';
    if (action === 'render') {
      try { await access(path.join(scenarioDir, 'recording.json')); captureMode = 'continuous-browser-page'; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    if (gif && captureMode === 'continuous-browser-page') throw new Error('GIF export requires a retained screenshot scenario.');
    const render = captureMode === 'continuous-browser-page' ? renderVideo : renderScenario;
    let rendered = {};
    if (action !== 'capture') {
      rendered = gif
        ? await renderGif(scenarioDir, runDir, { cursorFrames: Number(cursorFrames), signal, log })
        : await render(scenarioDir, runDir, { fps: Number(values.fps ?? 30), narration, codec: values.codec || 'hevc', signal, log });
    }
    if (exactOutput) {
      const key = gif ? 'gif' : 'video';
      await copyFile(rendered[key], exactOutput, constants.COPYFILE_EXCL);
      rendered[key] = exactOutput;
    }
    if (values['check-flicker'] && rendered.video) {
      stage = 'check-flicker';
      rendered.flicker = await checkFlicker(rendered.video, {
        heatmapPath: path.join(runDir, 'flicker-heatmap.png'),
        onlyWriteHeatmapOnFlicker: true,
        regions: values.regions,
        evidenceDir: runDir,
        ...(values['min-jump'] !== undefined && { minJump: Number(values['min-jump']) }),
        ...(values['fail-percent'] !== undefined && { failPercent: Number(values['fail-percent']) }),
        signal,
      });
    }
    // Remove continuous source frames once a video is generated unless --keep-source is set.
    // Capture preserves source material for a subsequent render.
    const sourceRetained = action === 'capture' || captureMode !== 'continuous-browser-page' || Boolean(values['keep-source']);
    if (!sourceRetained) await rm(path.join(scenarioDir, 'frames'), { recursive: true, force: true });
    let revision = null, dirty = null;
    try {
      revision = (await command('git', ['rev-parse', 'HEAD'], { cwd, signal })).stdout.trim();
      dirty = Boolean((await command('git', ['status', '--porcelain'], { cwd, signal })).stdout.trim());
    } catch {}
    const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
    if (definition?.[guided]) rendered.continuity = path.join(runDir, 'continuity.json');
    return { ok: true, action, toolVersion: pkg.version, captureMode, source, revision, dirty, runDir, resultPath, scenarioDir, sourceRetained, ...rendered };
  };
  const aborted = new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  const result = await Promise.race([job(), aborted]);
  await writeFile(resultPath, JSON.stringify(result, null, 2));
  printResult(result, values.json);
}
try { await main(); }
catch (error) {
  controller.abort(error);
  const result = { ok: false, stage, step: error.step || null, error: error.message, runDir, diagnostics: runDir ? path.join(runDir, 'run.log') : null };
  if (runDir) await writeFile(path.join(runDir, 'result.json'), JSON.stringify(result, null, 2)).catch(() => {});
  printResult(result); process.exitCode = 1;
} finally {
  clearTimeout(timer);
  await stopApp();
  await pendingLog.catch(() => {});
  process.removeListener('SIGINT', cancel); process.removeListener('SIGTERM', cancel);
}
// Abort has already closed owned browsers/encoder and app processes. Avoid an
// uncooperative user recipe keeping the worker alive after its job deadline.
if (signal.aborted) { const exitTimer = setTimeout(() => process.exit(1), 1000); exitTimer.unref(); }
