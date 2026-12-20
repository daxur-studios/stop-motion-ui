import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { preflightNarration } from './audio.mjs';
import { captureVideo } from './video.mjs';
import { guided, prepareSteps } from './guided.mjs';
import { renderVideo } from './render-video.mjs';

const activePages = new WeakSet();

/** A host test owns setup, login, timeouts and teardown. Only borrow its page. */
export async function recordPage(
  page,
  recipe,
  {
    out = 'artifacts/videos/stop-motion',
    recipeDir = process.cwd(),
    keepSource = false,
    fps = 30,
    codec = 'hevc',
    narration = recipe.narration ?? 'short',
    signal = new AbortController().signal,
    log,
  } = {},
) {
  signal.throwIfAborted();
  recipe = prepareSteps(recipe);
  if (activePages.has(page)) throw new Error('This page is already being recorded');
  if (page.isClosed()) throw new Error('Cannot record a closed page');
  if (page.context().browser()?.browserType().name() !== 'chromium')
    throw new Error('recordPage requires Chromium');
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('recordPage needs a fixed Playwright viewport');
  if (
    recipe.viewport &&
    (recipe.viewport.width !== viewport.width || recipe.viewport.height !== viewport.height)
  ) {
    throw new Error('Set the host viewport to match the recipe before recording');
  }
  if (recipe.mode && recipe.mode !== 'continuous-browser-page')
    throw new Error('recordPage requires a continuous recipe');
  if (typeof recipe.run !== 'function') throw new Error('recordPage requires an async run callback');
  if (!['off', 'short', 'long'].includes(narration)) throw new Error('Invalid narration mode');
  if (!['hevc', 'h264'].includes(codec) || !Number.isInteger(fps) || fps < 1 || fps > 60)
    throw new Error('Invalid video codec or fps');
  preflightNarration(recipe, narration);
  activePages.add(page);
  try {
    const output = path.resolve(out);
    await mkdir(output, { recursive: true });
    const runDir = await mkdtemp(path.join(output, 'run-'));
    const scenarioDir = path.join(runDir, 'scenario');
    const resultPath = path.join(runDir, 'result.json');
    let stage = 'capture';
    try {
      // A prepared fixture can omit ready(). Do not launch a browser or server.
      await captureVideo({ ...recipe, viewport, ready: recipe.ready ?? (async () => {}) }, scenarioDir, {
        existingPage: page,
        recipeDir: path.resolve(recipeDir),
        cacheDir: path.join(output, '.audio-cache'),
        narration,
        signal,
        log,
      });
      stage = 'render';
      signal.throwIfAborted();
      const rendered = await renderVideo(scenarioDir, runDir, { fps, narration, codec, signal, log });
      if (!keepSource) await rm(path.join(scenarioDir, 'frames'), { recursive: true, force: true });
      const result = {
        ok: true,
        captureMode: 'continuous-browser-page',
        runDir,
        scenarioDir,
        resultPath,
        ...(recipe[guided] ? { continuity: path.join(runDir, 'continuity.json') } : {}),
        sourceRetained: keepSource,
        ...rendered,
      };
      await writeFile(resultPath, JSON.stringify(result, null, 2));
      return result;
    } catch (error) {
      await writeFile(
        resultPath,
        JSON.stringify({ ok: false, stage, step: error.step, error: error.message }, null, 2),
      );
      throw new Error(`${error.message} (see ${resultPath})`, { cause: error });
    }
  } finally {
    activePages.delete(page);
  }
}
