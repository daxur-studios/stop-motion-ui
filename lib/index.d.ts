import type { Page, Locator } from 'playwright';
/** Register this object by name in the browser before calling recordCanvas. */
export interface CanvasDriver {
  canvas: HTMLCanvasElement;
  /** Certifies that the canvas includes all desired UI and step waits for readiness. */
  completeFrame?: boolean;
  /** Draw the full frame, including UI. timeMs is the end of this simulation interval. */
  step(frame: { index: number; fps: number; timeMs: number; dtMs: number }): void | Promise<void>;
}
/** ASAP capture on a prepared Chromium page. Omit maxSpeed to run without pacing. */
export function recordCanvas(page: Page, options: {
  driver: string;
  /** New MP4 path. Existing files are preserved. */
  video: string;
  frames: number;
  fps?: number;
  maxSpeed?: number;
  bitrate?: number;
  audio?: string;
  signal?: AbortSignal;
}): Promise<{
  video: string; frames: number; fps: number; durationMs: number;
  captureMs: number; totalMs: number; captureSpeed: number; speed: number;
  stepMs: number; waitMs: number;
}>;

export interface StepOptions {
  /** Stable unique ID; used in diagnostics and audio asset filenames. */
  id: string;
  narration?: string;
  /** Audio file relative to the recipe. */
  audio?: string;
  durationMs?: number;
  ready?: (page: Page) => Promise<unknown>;
  radius?: number;
  /** Include this step in GIF exports and optionally override its caption and hold. */
  gif?: {
    caption?: string;
    /** Display time in milliseconds, a multiple of 10. Defaults to 1500. */
    holdMs?: number;
  };
}
export interface FocusOptions {
  label?: string;
  tone?: 'green' | 'neutral';
  side?: 'above' | 'left';
  /** Preview a destination relative to the locator in CSS pixels. */
  offset?: { x?: number; y?: number };
}
export interface Demo {
  /** Park the simulated pointer and hold a labelled still for this step. */
  focus(locator: Locator, options: StepOptions & FocusOptions): Promise<void>;
  capture(options: StepOptions): Promise<void>;
  click(locator: Locator, options: StepOptions): Promise<void>;
  circle(locator: Locator, options: StepOptions): Promise<void>;
  scrollTo(y: number, options: StepOptions): Promise<void>;
  /** Captures endpoints around a real readiness wait; does not record continuous motion. */
  waitFor(ready: (page: Page) => Promise<unknown>, options: StepOptions): Promise<void>;
}
export interface DemoContext { page: Page; demo: Demo; signal: AbortSignal }
export interface SpeechRequest {
  text: string;
  options: Record<string, unknown>;
  /** Absolute temporary audio destination. The recorder normalizes the clip to WAV. */
  outputPath: string;
  signal: AbortSignal;
}
export interface AudioProvider {
  id: string;
  version: string;
  options?: Record<string, unknown>;
  /** Write to outputPath or return another local clip. Honor cancellation. */
  synthesize(request: SpeechRequest): Promise<string>;
}
/** Direct ElevenLabs TTS. preflight() checks local settings without sending text or spending credits. */
export function elevenLabsSpeech(options?: {
  /** Defaults to ELEVENLABS_VOICE_ID. */
  voice?: string;
  model?: string;
  timeoutMs?: number;
}): AudioProvider & { preflight(): void };
/**
 * Write a WAV using the configured local CLI. Defaults to STOP_MOTION_TTS_COMMAND, then the Æ voice (no effect) of
 * the agent session making the recording, then Daxur Kokoro. An explicit command or voice always wins.
 */
export function cliSpeech(options?: {
  /** Full argument array including the executable, {text}, {output} and optionally {voice}. */
  command?: string[];
  voice?: string;
  timeoutMs?: number;
}): AudioProvider;
/** Uses the installed Daxur CLI; credentials and provider caching stay in Daxur. */
export function daxurSpeech(options?: {
  voice?: string;
  model?: string;
  /** Executable and prefix args, without a shell. Windows: Node + CLI JS entrypoint. */
  command?: string[];
  timeoutMs?: number;
}): AudioProvider;
/** Like cliSpeech(), but an explicit command supplies only the executable and prefix before tts. */
export function kokoroSpeech(options?: { voice?: string; command?: string[]; timeoutMs?: number }): AudioProvider;
export interface DemoDefinition {
  run(context: DemoContext): Promise<void>;
  baseURL?: string;
  viewport?: { width: number; height: number };
  seed?: number;
  actionTimeoutMs?: number;
  narration?: 'off' | 'short' | 'long';
  ready?: (page: Page) => Promise<unknown>;
  webServer?: { command: string[]; url: string; timeoutMs?: number; reuseExistingServer?: boolean };
  audioProvider?: AudioProvider;
}
export function defineDemo(definition: DemoDefinition | DemoDefinition['run']): DemoDefinition;

export interface WindowsWord {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface WindowsMenu {
  /** Caption that opened this level, or null for the root. Positions use main-client pixels. */
  parent: string | null;
  x: number; y: number; width: number; height: number;
  items: Array<{ text: string; enabled: boolean; submenu: boolean; x: number; y: number }>;
}
export interface WindowsFrame {
  /** With ocr enabled, words in the active client, measured from the main client origin. */
  words?: readonly WindowsWord[];
  /** PNG includes any overflowing native menu, padded right/bottom to even dimensions. */
  capture: { left: number; top: number; width: number; height: number };
  /** Add capture.left/top to client points to locate them in this PNG. */
  png: Buffer;
  width: number;
  height: number;
  pid: number;
  title: string;
  dialog: boolean;
  /** All visible native menus, from the root to the active level. */
  menus: WindowsMenu[];
  /** Active menu, or null when closed. */
  menu?: WindowsMenu | null;
  controls: Array<{ text: string; button: boolean; enabled: boolean; x: number; y: number }>;
}
export type WindowsReady = (frame: WindowsFrame) => boolean;
export type WindowsStep = Omit<StepOptions, 'ready' | 'radius'> & { ready?: WindowsReady };
export interface WindowsDemo {
  inspect(): Promise<WindowsFrame>;
  rightClick(target: string | { x: number; y: number } | { ocr: string; where?: (word: WindowsWord) => boolean },
    options: WindowsStep & { ready: WindowsReady }): Promise<WindowsFrame>;
  /** Open one enabled branch in the active menu without invoking a command. */
  openSubmenu(caption: string, options: WindowsStep & { ready: WindowsReady }): Promise<WindowsFrame>;
  /** Invoke one enabled leaf command in the active menu. */
  chooseMenu(caption: string, options: WindowsStep & { ready: WindowsReady }): Promise<WindowsFrame>;
  capture(options: WindowsStep): Promise<WindowsFrame>;
  click(target: string | { x: number; y: number }, options: WindowsStep): Promise<WindowsFrame>;
  /** Single-click one exact word from the last stable frame, after optional filtering. */
  click(target: { ocr: string; where?: (word: WindowsWord) => boolean },
    options: WindowsStep & { ready: WindowsReady }): Promise<WindowsFrame>;
}
export interface WindowsDefinition extends Pick<DemoDefinition, 'seed' | 'actionTimeoutMs' | 'narration' | 'audioProvider'> {
  /** Launch a fresh instance on an inactive desktop. Paths are recipe-relative. */
  executable: string;
  /** Start with a private folder view. file is root-relative. executable is the expected new app.
   * Omit args and cwd. Click each path component by name and supply ready on the final click. */
  batch?: { root: string; file: string; viewport?: { width: number; height: number } };
  args?: string[];
  cwd?: string;
  /** Read visible words with the local Windows OCR engine. Off by default. */
  ocr?: boolean;
  ready?: WindowsReady;
  run(context: { demo: WindowsDemo; signal: AbortSignal }): Promise<void>;
}
export function defineWindowsDemo(definition: WindowsDefinition): WindowsDefinition & { mode: 'windows' };

export type PresenterSize = 'hidden' | 'pill' | 'avatar' | 'card';

export type PresenterVisualizer = 'orb' | 'bars' | 'wave';

export type PresenterAnchor = 'corner' | 'cursor';

export interface PresenterRendererContext {
  container: HTMLElement;
  speaker: { id: string; name: string; role?: string; accent: string };
  size: PresenterSize;
  state: 'speaking' | 'idle';
  /** Smoothed instantaneous loudness, 0..1. */
  level: number;
  /** Smoothed 5-band speech magnitudes, each 0..1. */
  bands: number[];
  elapsedMs: number;
  durationMs: number;
  /** Normalized progress within the current turn, 0..1. */
  progress: number;
  text: string;
}

export interface PresenterRendererHandle {
  update?(ctx: PresenterRendererContext): void;
  unmount?(): void;
}

export interface SpeakerVisual {
  /** Static image path (relative to recipe) or URL. */
  image?: string;
  /** Built-in audio-reactive voice visualization widget (`orb`, `bars`, or `wave`). */
  visualizer?: PresenterVisualizer;
  /** Pre-rendered video clip path (relative to recipe) or URL. */
  video?: string;
  /** Custom browser DOM/SVG/Canvas/Three.js renderer mount function evaluated inside the overlay Shadow DOM. */
  renderer?: (ctx: PresenterRendererContext) => PresenterRendererHandle | (() => void) | void;
}

export interface SpeakerDefinition {
  /** Display name shown in presenter badge and multi-speaker captions. */
  name: string;
  /** Optional role or subtitle (e.g. "Host", "Reviewer"). */
  role?: string;
  /** Optional accent color (CSS color string). */
  accent?: string;
  /** Preferred corner slot for this speaker. */
  slot?: 'top-right' | 'bottom-right' | 'top-left' | 'bottom-left';
  /** Anchor mode (`corner` stack or `cursor` dwell popup). Default `corner`. */
  anchor?: PresenterAnchor;
  /** Default presenter size when speaking if not overridden on a turn. */
  defaultSize?: PresenterSize;
  /** Presenter visual asset configuration. */
  visual?: SpeakerVisual;
  /** Optional speaker-specific audioProvider (overrides recipe audioProvider). */
  audioProvider?: AudioProvider;
  /** Optional per-speaker options merged into audioProvider.options (e.g. `{ voice: 'Kore' }`). */
  audioOptions?: Record<string, unknown>;
}

export interface DialogueTurn {
  /** Speaker ID from `definition.speakers`. */
  speaker?: string;
  /** Spoken text for TTS synthesis and captions. */
  text?: string;
  /** Supplied speech path relative to the recipe, taking priority over synthesis. */
  audio?: string;
  /** Optional caption override (defaults to `text`, prefixed with speaker name when >1 speaker). */
  caption?: string;
  /** Presenter size for this speaker during this turn. */
  size?: PresenterSize;
  /** Optional anchor override (`corner` or `cursor`) for this turn. */
  anchor?: PresenterAnchor;
  /** Optional pause in ms after this turn before the next turn. */
  pauseAfterMs?: number;
}

/** A contiguous piece of source footage. Speech and pointer input require 1x. */
export interface VideoSegment {
  id: string;
  caption?: string;
  /** Footage speed, 1–20; does not change simulation speed. Default 1. */
  speed?: number;
  /** Fit this segment's footage into this many output seconds: speed is chosen after capture (1–20x, never slower than real time). Exclusive with `speed`; shows a FAST FORWARD badge. */
  fitSeconds?: number;
  narration?: string;
  /** Supplied speech path relative to the recipe, taking priority over synthesis. */
  audio?: string;
  /** Optional speaker ID for single-narration shorthand when `speakers` is defined. */
  speaker?: string;
  /** Optional presenter size for single-narration shorthand. */
  presenterSize?: PresenterSize;
  /** Optional anchor override (`corner` or `cursor`) for single-narration segments. */
  presenterAnchor?: PresenterAnchor;
  /** Cursor dwell delay in ms before showing `anchor: 'cursor'` presenters. */
  cursorDwellMs?: number;
  /** Clear any presenters carried over from the previous segment before starting dialogue. */
  clearStage?: boolean;
  /** Sequential multi-turn dialogue for this segment. Exclusive with `narration` and `audio`. */
  dialogue?: DialogueTurn[];
}
export type VideoCaptureMode = 'realtime' | 'stepped';
export interface Video<TLocator = Locator> {
  /** Current capture clock in seconds (virtual seconds in `stepped` mode, epoch seconds in `realtime` mode). */
  now?(): number;
  /** Run every declared segment once, in order. Always await this call. */
  segment(id: string, run: () => Promise<unknown>): Promise<void>;
  /** Run a declared 1x segment with a tracking cue, through its narration hold. */
  focus(id: string, locator: TLocator, options?: FocusOptions, run?: () => Promise<unknown>): Promise<void>;
  /** Drag between visible centers or by a displacement from the source center. */
  drag(source: TLocator, destination: TLocator | { offset: { x?: number; y?: number } },
    options?: { beforeDrop?: () => Promise<unknown> }): Promise<void>;
  /** Drag between exact viewport points, including inside iframes. */
  dragAt(from: { x: number; y: number }, to: { x: number; y: number }): Promise<void>;
  /** Glide to a visible control on this page or in an iframe, verify its hit target, then press. */
  click(locator: TLocator): Promise<void>;
  /** Glide to a viewport point then press, e.g. a projected scene target. */
  clickAt(x: number, y: number): Promise<void>;
  moveTo(x: number, y: number): Promise<void>;
  /** Authored presentation time, not an application readiness condition. */
  hold(milliseconds: number): Promise<void>;
  /** Advance frames (stepped or realtime) until predicate returns truthy, bounded by maxFrames and timeoutMs. */
  advanceUntil(predicate: (page: Page) => Promise<unknown> | unknown,
    options?: { maxFrames?: number; timeoutMs?: number }): Promise<number>;
}
export interface VideoContext { page: Page; video: Video; signal: AbortSignal }
export interface VideoDefinition extends Omit<DemoDefinition, 'run' | 'seed'> {
  run(context: VideoContext): Promise<void>;
  /** Navigate and prepare the app before capture. Full navigations during capture also retain the overlay. */
  ready: (page: Page) => Promise<unknown>;
  /** Predeclared in playback order so speech resolves before recording begins. */
  segments: VideoSegment[];
  /** Optional named cast of speakers for single- or multi-speaker demos. */
  speakers?: Record<string, SpeakerDefinition>;
  /** Default presenter anchor (`corner` stack or `cursor` dwell popup). Default `corner`. */
  presenterAnchor?: PresenterAnchor;
  /** Default cursor rest dwell delay in ms before showing cursor-anchored popups. Default 400. */
  cursorDwellMs?: number;
  /** Default pause in ms between consecutive dialogue turns. Default 350. */
  turnPauseMs?: number;
  /** Maximum source sample rate, 1–30. Default 30 for guided steps, 24 for manual segments. */
  captureFps?: number;
  /** Defaults to `'stepped'` (fixed recording clock). Choose `'realtime'` to capture wall-clock waits via CDP. */
  captureMode?: VideoCaptureMode;
  /** Optional per-frame hook invoked in `'stepped'` mode before each screenshot with virtual `dtMs = 1000 / captureFps`. */
  stepFrame?: (page: Page, dtMs: number) => Promise<unknown> | unknown;
  /** In `'stepped'` mode, hold the page's own requestAnimationFrame loops once `ready` resolves and run one per captured frame. Needs no app hook. JS timers still run in real time. Recorder-owned pages only. */
  stepPageFrames?: boolean;
  /** Whether `'stepped'` mode steps CSS/Web Animations via `document.getAnimations()`. Defaults to `true` on CLI-owned pages and `false` on borrowed `recordPage` pages. */
  stepAnimations?: boolean;
  pointer?: { x: number; y: number };
  /** Hide the pointer until a pointer helper needs it, then pop it out after `idleMs` at rest (default 1200). `size` scales the arrow (default 1). */
  pointerPop?: boolean | { idleMs?: number; size?: number };
  /** Optional Chromium launch settings for a game needing installed Chrome/WebGPU. Always headless. */
  browser?: { channel?: string; args?: string[] };
}
/** Continuous browser-page capture, separate from screenshot reconstruction. */
export function defineVideo(definition: VideoDefinition): VideoDefinition & { mode: 'continuous-browser-page' };
/** Single timed observation. Uses a completeFrame driver when available, otherwise a stepped hold. */
export function defineVideo(definition: Omit<VideoDefinition, 'run' | 'captureMode'> & {
  captureMode?: 'stepped';
  canvasShot: { driver: string; durationMs: number; maxSpeed?: number };
}): VideoDefinition & { mode: 'continuous-browser-page' };
export function defineVideo(definition: Omit<VideoDefinition, 'run' | 'segments'> & {
  steps: GuidedStep[];
}): VideoDefinition & { mode: 'continuous-browser-page' };

// Host and recorder may resolve different Playwright releases. Infer callback
// types from the page instead of comparing two entire, recursive Page APIs.
type HostPage = Pick<Page, 'isClosed' | 'viewportSize' | 'mouse' | 'waitForTimeout' | 'url'> & {
  locator(selector: string): Pick<Locator, 'boundingBox' | 'waitFor' | 'isEnabled' | 'scrollIntoViewIfNeeded'>;
};

type Target<P extends HostPage> = ReturnType<P['locator']> | ((page: P) => ReturnType<P['locator']>);
type ResultCheck<P extends HostPage> = (page: P, video: Video<ReturnType<P['locator']>>) => Promise<unknown>;
/** One spoken thought. A click or drag needs a check for the resulting app state. */
export type GuidedStep<P extends HostPage = Page> =
  Pick<VideoSegment, 'id' | 'narration' | 'audio' | 'caption' | 'speaker'> &
  Omit<FocusOptions, 'offset'> & {
    pace?: Partial<Record<'leadMs' | 'hoverMs' | 'dropMs' | 'resultMs' | 'readMs', number>>;
  } & (
    | { target?: Target<P>; point?: boolean; click?: never; drag?: never; ready?: ResultCheck<P> }
    | { target: Target<P>; click: true; drag?: never; ready: ResultCheck<P> }
    | { target: Target<P>; click?: never; drag: Target<P> | { offset: { x?: number; y?: number } };
        beforeDrop?: ResultCheck<P>; ready: ResultCheck<P> }
  );

/** Record a host-owned Chromium page. The caller owns navigation, authentication,
 * timeouts, viewport and teardown. Use a dedicated demo test with deviceScaleFactor 1. */
export function recordPage<P extends HostPage>(page: P,
  recipe: Omit<VideoDefinition, 'ready' | 'run' | 'segments' | 'browser' | 'webServer' | 'baseURL' | 'actionTimeoutMs'> & {
    ready?: (page: P) => Promise<unknown>;
  } & ({ steps: GuidedStep<P>[] } | {
    segments: VideoSegment[];
    run(context: { page: P; video: Video<ReturnType<P['locator']>>; signal: AbortSignal }): Promise<void>;
  }),
  options?: {
    out?: string;
    /** Base for relative media paths. Defaults to the working directory. */
    recipeDir?: string;
    keepSource?: boolean;
    fps?: number;
    codec?: 'hevc' | 'h264';
    narration?: 'off' | 'short' | 'long';
    signal?: AbortSignal;
    log?: (message: string) => void;
  }
): Promise<{
  ok: true;
  video: string;
  runDir: string;
  resultPath: string;
  continuity?: string;
  scenarioDir: string;
  sourceRetained: boolean;
  contactSheet: string;
  /** Full encoded video duration in seconds. */
  durationSeconds: number;
  /** Number of narration clips mixed into the output. */
  audioClips: number;
  /** Path to timeline.json with outputStart, outputDuration and audioDuration in seconds per segment. */
  mapping: string;
  transcript: string;
  reviewFrames: { id: string; frame: number; seconds: number; file: string }[];
}>;

export interface FlickerCheckOptions {
  /** Also scan for compact disappearing details. */
  regions?: boolean;
  /** Write motion-aligned PNG triplets here when regions is enabled. */
  evidenceDir?: string;
  /** Target width for fast CPU scan (default 640, capped at source width). */
  analysisWidth?: number;
  /** Minimum max-channel RGB jump (0–255) on both A->B and B->A transitions (default 8). */
  minJump?: number;
  /** Maximum |C-A| / min(|B-A|, |C-B|) return ratio to classify as A->B->A oscillation (default 0.5). */
  returnRatio?: number;
  /** Percentage of frame pixels oscillating in one frame to flag flickerDetected (default 1.0). */
  failPercent?: number;
  /** Optional destination path for a magenta-overlay PNG of the peak flicker frame. */
  heatmapPath?: string;
  /** When true, only write heatmapPath if flickerDetected is true. */
  onlyWriteHeatmapOnFlicker?: boolean;
  signal?: AbortSignal;
}

export interface FlickerSpike {
  index: number;
  timeSeconds: number;
  pixels: number;
  percent: number;
}

export interface FlickerCheckResult {
  verdict?: 'review' | 'inconclusive' | 'no-alerts';
  suggestions?: string[];
  limitations?: string;
  local?: {
    candidates: number;
    regions: Array<{
      index: number; timeSeconds: number; dx: number; dy: number;
      score: number; solid: number; pixels: number; evidence: string | null;
      bbox: { x: number; y: number; width: number; height: number };
    }>;
  };
  ok: true;
  video: string;
  fps: number;
  framesAnalyzed: number;
  analysisSize: { width: number; height: number };
  thresholds: { minJump: number; returnRatio: number; failPercent: number };
  flickerDetected: boolean;
  peakFrame: (FlickerSpike & { bbox: { x: number; y: number; width: number; height: number } | null }) | null;
  spikes: FlickerSpike[];
  heatmap: string | null;
  elapsedMs: number;
}

/** Detect high-frequency A->B->A frame-to-frame flicker or z-fighting in an MP4 video. */
export function checkFlicker(videoPath: string, options?: FlickerCheckOptions): Promise<FlickerCheckResult>;
