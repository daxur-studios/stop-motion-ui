import type { Manifest } from '../shared/manifest-types';

// Private to the screenshot MP4 exporter. Playwright supplies the clock.
const TAIL_PAUSE_MS = 600; // hold on the final frame briefly before the timeline ends
const RIPPLE_MS = 420; // click-feedback ripple duration
const CIRCLE_LOOPS = 1.6; // how many times the cursor orbits during a 'circle' gesture

// Clamp the time between captured actions so rapid clicks stay visible and
// long waits don't stall the walkthrough. Narration can extend the interval.
const MOVE_MIN_MS = 500; // floor — every step reads as an intentional pause, not a snap-cut
const MOVE_MAX_MS = 2200; // ceiling — long real-world gaps compress to a normal-feeling cursor move

// Hold duration for an *animated* scroll (manifest event has a `frames`
// array — see ScrollAction in shared/manifest-types.ts and the "scroll
// showcase" entry in docs/roadmap.md) — cycles through `frames.length`
// screenshots instead of gliding straight to one, so it needs noticeably
// more time on screen than a plain move to read as a smooth scroll rather
// than a flicker. Scales with frame count (more frames implies a longer
// real scroll worth showing more of), clamped to a sensible band either way.
const SCROLL_ANIM_MS_PER_FRAME = 40;
const SCROLL_ANIM_MIN_MS = 500;
const SCROLL_ANIM_MAX_MS = 1800;

// Sanity-clamp band for an *explicit* `ScrollAction.frameDurationMs` (set via
// scrollToAndRecord()'s `opts.durationMs` in capture-demo.ts — e.g. "12
// frames over 750ms"). Deliberately wider than SCROLL_ANIM_MIN_MS/MAX_MS
// above, since a caller asking for an explicit duration is making a real
// creative choice, not relying on the frame-count-based default — this just
// guards against a stray 0 or absurdly large value in the manifest.
const SCROLL_ANIM_EXPLICIT_MIN_MS = 100;
const SCROLL_ANIM_EXPLICIT_MAX_MS = 10000;

// Estimated narration duration, used when a step has narration *text*
// (`narrationShort`/`narrationLong`) but no real TTS audio has been
// generated for it yet (`narrationAudioShort`/`narrationAudioLong` absent,
// or the file failed to load). Lets playback pace itself as if the eventual
// clip were already there — "whichever is longer, the UI action or the
// narration" — instead of silently ignoring narration timing whenever audio
// happens to be missing. Once a real clip exists for a step, its actual
// duration always wins over this estimate (see loadScenario()).
const ESTIMATED_NARRATION_WPM = 165; // average conversational TTS pace
const ESTIMATED_NARRATION_MIN_MS = 900; // floor so even a short phrase reads as a deliberate beat

function estimateNarrationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const ms = (words / ESTIMATED_NARRATION_WPM) * 60_000;
  return Math.max(ESTIMATED_NARRATION_MIN_MS, ms);
}

// Wobble tuning (see ADR-004) — kept small so the cursor still reads as
// precise/intentional, just not laser-straight.
const MOVE_WOBBLE_MAX_PX = 22; // extra control-point jitter on top of the deterministic arc offset
const CIRCLE_RADIUS_WOBBLE_FRAC = 0.08; // +/- 8% of radius
const CIRCLE_ANGLE_WOBBLE_RAD = 0.12; // +/- ~7 degrees, eased to 0 at both ends

type MoveJitter = { angle: number; mag: number };
type CircleJitter = {
  radiusAmp: number;
  radiusFreq: number;
  radiusPhase: number;
  angleAmp: number;
  angleFreq: number;
  anglePhase: number;
};

type NarrationInfo = { ms: number; el: HTMLAudioElement | null };

type ShowPhase = {
  kind: 'show';
  t0: number;
  t1: number;
  x: number;
  y: number;
  screenshot: string;
  narration?: HTMLAudioElement | null;
};
type MovePhase = {
  kind: 'move';
  t0: number;
  t1: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  screenshot: string;
  jitter: MoveJitter;
  /** Repositioning before a scroll/wait is not a click. */
  clickFeedback?: boolean;
  narration?: HTMLAudioElement | null;
};
type CirclePhase = {
  kind: 'circle';
  t0: number;
  t1: number;
  center: { x: number; y: number };
  radius: number;
  screenshot: string;
  jitter: CircleJitter;
  narration?: HTMLAudioElement | null;
};
// Animated scroll — cycles through an ordered sequence of screenshots over
// the phase's duration while the cursor stays parked at `x`/`y` (the
// upcoming target's post-scroll position) — the moving background already
// conveys the scroll, so animating the cursor on top of it too would be
// redundant. Non-animated scrolls don't get this phase kind at all anymore;
// see buildTimeline()'s 'scroll' handling, which gives them a regular
// MovePhase instead (rendered over the post-scroll screenshot). See
// sampleAt()'s 'scroll' branch for this phase's frame-selection math.
type ScrollPhase = {
  kind: 'scroll';
  t0: number;
  t1: number;
  x: number;
  y: number;
  frames: string[];
  narration?: HTMLAudioElement | null;
};
// Compressed real-wait phase for the AsyncWaitAction manifest type (see
// shared/manifest-types.ts) — cursor stays parked at `x`/`y` (no motion;
// it's already resting wherever the wait-triggering click landed) while the
// full-screen `screenshot` itself cycles through `frames` as frac advances —
// see sampleAt()'s 'asyncWait' branch. As of ADR-010 this is plain
// full-screen frame-swapping, not a region-cropped composite over a held
// base frame (that version's removed; see the ADR for why).
type SpeedupBadge = { label: string; corner: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' };
type AsyncWaitPhase = {
  kind: 'asyncWait';
  t0: number;
  t1: number;
  x: number;
  y: number;
  screenshot: string;
  frames: string[];
  // Set when real time-compression was applied and the badge isn't
  // suppressed — see buildTimeline()'s 'asyncWait' branch and ADR-011.
  speedup: SpeedupBadge | null;
  narration?: HTMLAudioElement | null;
};
type Phase = ShowPhase | MovePhase | CirclePhase | ScrollPhase | AsyncWaitPhase;

type Sample = {
  x: number;
  y: number;
  screenshot: string;
  orbit: { center: { x: number; y: number }; radius: number; frac: number } | null;
  speedup?: SpeedupBadge | null;
};

interface Timeline {
  phases: Phase[];
  totalDuration: number;
  baseDir: string;
}

class ScreenshotRenderer {
  private readonly canvas = document.querySelector<HTMLCanvasElement>('#stage')!;
  private readonly ctx = this.canvas.getContext('2d')!;
  private readonly images = new Map<string, HTMLImageElement>();
  private timeline!: Timeline;

  async load() {
    const baseDir = 'test-scenarios/input/';
    const response = await fetch(baseDir + 'manifest.json');
    if (!response.ok) throw new Error('Cannot load the scenario manifest: ' + response.status);
    const manifest: Manifest = await response.json();
    this.canvas.width = manifest.viewport.width;
    this.canvas.height = manifest.viewport.height;
    const mode = new URLSearchParams(location.search).get('narration') ?? 'off';
    const clips = new Map<string, NarrationInfo>();
    const refs = new Set<string>();
    for (const event of manifest.events) {
      refs.add(event.screenshotRef);
      if (event.type === 'scroll' || event.type === 'asyncWait') {
        for (const ref of event.frames ?? []) refs.add(ref);
      }
    }
    await Promise.all(Array.from(refs, async ref => {
      this.images.set(ref, await this.loadImage(baseDir + ref));
    }));
    if (mode !== 'off') {
      await Promise.all(manifest.events.map(async event => {
        const ref = mode === 'long' ? event.narrationAudioLong : event.narrationAudioShort;
        const text = mode === 'long' ? event.narrationLong : event.narrationShort;
        const el = ref ? await this.loadAudioMeta(baseDir + ref) : null;
        if (ref && (!el || !Number.isFinite(el.duration))) throw new Error('Cannot load narration for ' + event.id);
        if (el || text) clips.set(event.id, { el, ms: el ? el.duration * 1000 : estimateNarrationMs(text!) });
      }));
    }
    this.timeline = { ...this.buildTimeline(manifest, event => clips.get(event.id) ?? null), baseDir };
    const audioEvents = this.timeline.phases.flatMap(phase =>
      phase.narration ? [{ path: phase.narration.src, startMs: phase.t0 }] : []);
    return { totalDurationMs: this.timeline.totalDuration, audioEvents };
  }

  cursorTimeline() {
    return this.timeline.phases.map(phase => ({
      kind: phase.kind, t0: phase.t0, t1: phase.t1,
      start: this.sampleAt([phase], phase.t0),
      middle: this.sampleAt([phase], (phase.t0 + phase.t1) / 2),
      end: this.sampleAt([phase], phase.t1),
    }));
  }

  private easeInOutCubic(t: number): number {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  private clamp(v: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, v));
  }

  /**
   * mulberry32 — tiny deterministic PRNG (see ADR-004). Returns a function
   * that yields floats in [0, 1) on each call, fully determined by `seed`.
   * Chosen over Math.random() specifically because demos must be
   * reproducible: same manifest + same seed => same "natural" wobble every
   * time it's replayed.
   */
  private mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Quadratic bezier point at fraction t. */
  private quadBezier(
    p0: { x: number; y: number },
    c: { x: number; y: number },
    p1: { x: number; y: number },
    t: number
  ): { x: number; y: number } {
    const mt = 1 - t;
    return {
      x: mt * mt * p0.x + 2 * mt * t * c.x + t * t * p1.x,
      y: mt * mt * p0.y + 2 * mt * t * c.y + t * t * p1.y,
    };
  }

  /**
   * Deterministic perpendicular offset for a from->to move, so the cursor
   * arcs naturally instead of cutting a straight line. Direction/magnitude
   * are derived from the segment's own start time so repeated plays of the
   * same manifest always produce the same curve (and different segments
   * don't all bow the same way).
   */
  private controlPointFor(
    from: { x: number; y: number },
    to: { x: number; y: number },
    seedTime: number,
    jitter?: MoveJitter
  ): { x: number; y: number } {
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return { x: mx, y: my };

    // unit perpendicular
    const px = -dy / dist;
    const py = dx / dist;

    const sign = Math.floor(seedTime / 137) % 2 === 0 ? 1 : -1;
    const magnitude = this.clamp(dist * 0.18, 12, 90) * sign;

    let x = mx + px * magnitude;
    let y = my + py * magnitude;

    // Seeded "human" imperfection: a small extra offset on the control
    // point only. Bezier endpoints are always exactly `from`/`to` regardless
    // of the control point, so this never affects where the cursor actually
    // lands — only the shape of the arc on the way there.
    if (jitter) {
      x += Math.cos(jitter.angle) * jitter.mag;
      y += Math.sin(jitter.angle) * jitter.mag;
    }

    return { x, y };
  }

  /**
   * Seeded radius/angle wobble for a 'circle' phase, eased to exactly 0 at
   * both frac=0 and frac=1 (via a sin(frac*PI) envelope) so the gesture
   * still starts and ends precisely on the nominal circle — only the path
   * in between wobbles.
   */
  private circleWobble(jitter: CircleJitter | undefined, frac: number): { radiusMul: number; angleOffset: number } {
    if (!jitter) return { radiusMul: 1, angleOffset: 0 };
    const envelope = Math.sin(this.clamp(frac, 0, 1) * Math.PI);
    const radiusMul =
      1 + Math.sin(frac * jitter.radiusFreq * Math.PI * 2 + jitter.radiusPhase) * jitter.radiusAmp * envelope;
    const angleOffset =
      Math.sin(frac * jitter.angleFreq * Math.PI * 2 + jitter.anglePhase) * jitter.angleAmp * envelope;
    return { radiusMul, angleOffset };
  }

  /**
   * Point on the circle-gesture orbit at progress `frac` (0 = where the
   * gesture starts, 1 = where it ends) — same formula as sampleAt()'s
   * 'circle' branch, minus the jitter wobble. Safe to drop the wobble term
   * here because `circleWobble()`'s envelope (`sin(frac * PI)`) is exactly 0
   * at frac=0 and frac=1, the only two fracs this helper is ever called
   * with — used to anchor the move phases immediately before/after a circle
   * gesture to the orbit's actual edge, not the literal center. The circle
   * never visits its own center (radius is constant, only the angle
   * sweeps), so a move phase that glides to/from the center would always
   * end in a `radius`-sized snap the instant the circle phase starts/ends.
   * See buildTimeline()'s 'circle' handling.
   */
  private circleOrbitPoint(
    center: { x: number; y: number },
    radius: number,
    frac: number
  ): { x: number; y: number } {
    const angle = -Math.PI / 2 + this.easeInOutCubic(frac) * Math.PI * 2 * CIRCLE_LOOPS;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  }

  // ---------- timeline construction ----------

  /**
   * Builds a flat list of "phases" covering the whole manifest:
   *   { kind: 'move',   t0, t1, from, to, screenshot, jitter }
   *   { kind: 'circle', t0, t1, center, radius, screenshot, jitter }
   *   { kind: 'show',   t0, t1, x, y, screenshot, narration? }   // static hold (start/end/narration catch-up)
   *   { kind: 'scroll', t0, t1, x, y, frames }                   // cycles backgrounds, cursor static — opt-in animated scroll
   *
   * The screenshot on a phase is whatever should be on-screen for the
   * *duration* of that phase. A new screenshot only becomes visible once its
   * owning event's timestamp is reached.
   *
   * Each move phase's own (un-narrated) duration is a default estimate
   * clamped to [MOVE_MIN_MS, MOVE_MAX_MS] — never the raw real-world gap
   * between two captured events' timestamps. Real captures range from
   * near-zero gaps (e.g. two clicks captured back-to-back, like a dialog's
   * open immediately followed by its close) to tens of seconds (e.g. a long
   * async wait) — neither extreme plays back well as literal real time, so
   * both get pulled into a normal-feeling band by default. This is distinct
   * from the narration-driven stretch below, which DOES use a real (audio
   * clip) duration when one exists.
   *
   * `getNarration(ev)`, if provided, returns `{ ms, el }` (or null) for an
   * event: `ms` is that narration clip's raw duration in milliseconds (used
   * to decide whether to stretch the step), `el` is the <audio> element to
   * play when the step starts (or null if no audio is loaded for it yet).
   * Per the timing rule in docs/roadmap.md: a step's hold time is whichever
   * is LONGER of its visual action duration or its narration duration — if
   * narration runs long, an extra 'show' phase is appended right after the
   * step's own phase(s) to make up the difference, before the next step's
   * move begins.
   *
   * `'scroll'`-type events (see shared/manifest-types.ts's ScrollAction) do
   * still get a 'move' phase like any other step, but — unlike the default
   * case — it renders over the event's own (POST-scroll) screenshot rather
   * than the previous step's (PRE-scroll) one. Gliding across the
   * pre-scroll screenshot toward post-scroll coordinates was the original
   * click-misalignment bug this action type exists to fix; cutting straight
   * to a parked, ungliding snap was an earlier fix for that, but it
   * introduced a new problem — the cursor would visibly teleport with no
   * motion in between whenever a scroll preceded the next interaction.
   * Gliding over the already-correct post-scroll background avoids both.
   */
  private buildTimeline(
    manifest: Manifest,
    getNarration?: (ev: Manifest['events'][number]) => NarrationInfo | null
  ): { phases: Phase[]; totalDuration: number } {
    const events = manifest.events;
    if (!events || events.length === 0) {
      return { phases: [], totalDuration: 0 };
    }
    const narrationFor = getNarration || (() => null);
    const rng = this.mulberry32((manifest.seed ?? 0) | 0 || 0);

    const moveJitter = (): MoveJitter => ({ angle: rng() * Math.PI * 2, mag: rng() * MOVE_WOBBLE_MAX_PX });
    const circleJitter = (): CircleJitter => ({
      radiusAmp: CIRCLE_RADIUS_WOBBLE_FRAC * (0.5 + rng() * 0.5),
      radiusFreq: 2 + Math.floor(rng() * 2), // 2-3 wobble cycles across the gesture
      radiusPhase: rng() * Math.PI * 2,
      angleAmp: CIRCLE_ANGLE_WOBBLE_RAD * (0.5 + rng() * 0.5),
      angleFreq: 2 + Math.floor(rng() * 2),
      anglePhase: rng() * Math.PI * 2,
    });

    const phases: Phase[] = [];
    const first = events[0];

    // Hold on the very first frame from t=0 until the first event's own
    // timestamp (covers manifests where event[0].timestamp > 0). Stretched
    // if event[0] carries narration that runs longer than that natural gap.
    const firstNarration = narrationFor(first);
    // Defense in depth: a non-finite narration.ms (Infinity/NaN — see the
    // Content-Length fix in loadScenario()'s narration-loading loop for the
    // actual source of this) must never reach the timeline math below. One
    // bad value here makes firstHoldEnd, and therefore every later phase's
    // t0/t1, Infinity — which is exactly the "stuck after one clip, total
    // duration shows Infinity" bug.
    const firstNarrationMs = firstNarration && Number.isFinite(firstNarration.ms) ? firstNarration.ms : 0;
    const firstHoldEnd = Math.max(first.timestamp, firstNarrationMs);
    phases.push({
      kind: 'show',
      t0: 0,
      t1: firstHoldEnd,
      x: first.cursor.x,
      y: first.cursor.y,
      screenshot: first.screenshotRef,
      narration: firstNarration ? firstNarration.el : null,
    });

    // `prev.t` is *playback* time (stretched so far); `prevManifestEnd` is
    // the raw manifest-time end of the previous step (its timestamp, plus
    // its own duration if it was a circle) — used only to compute each new
    // step's natural, un-stretched visual duration.
    let prev = {
      x: first.cursor.x,
      y: first.cursor.y,
      t: firstHoldEnd,
      screenshot: first.screenshotRef,
    };
    let prevManifestEnd = first.type === 'circle' ? first.timestamp + first.duration : first.timestamp;

    for (let i = 1; i < events.length; i++) {
      const ev = events[i];
      let visualDuration = 0;
      let movePhaseRef: MovePhase | null = null;
      let circlePhaseRef: CirclePhase | null = null;
      let scrollPhaseRef: ScrollPhase | null = null;
      let asyncWaitPhaseRef: AsyncWaitPhase | null = null;

      // Sampled-background phases keep the pointer still, but their recorded
      // position may differ from the last displayed point (notably after a
      // circle, whose exit is on its circumference). Arrive before parking;
      // a stationary phase must never silently reset the pointer position.
      if ((ev.type === 'asyncWait' || (ev.type === 'scroll' && ev.frames && ev.frames.length > 1)) &&
          Math.hypot(ev.cursor.x - prev.x, ev.cursor.y - prev.y) > 0) {
        const moveDur = MOVE_MIN_MS;
        movePhaseRef = {
          kind: 'move', t0: prev.t, t1: prev.t + moveDur,
          from: { x: prev.x, y: prev.y }, to: { x: ev.cursor.x, y: ev.cursor.y },
          screenshot: prev.screenshot, jitter: moveJitter(), clickFeedback: false,
        };
        phases.push(movePhaseRef);
        prev = { ...prev, x: ev.cursor.x, y: ev.cursor.y, t: prev.t + moveDur };
        visualDuration += moveDur;
      }

      if (ev.type === 'asyncWait') {
        // The usual wait reuses its triggering click's position and needs no
        // move. A different requested position has already been reached above.
        // Never derive an approach duration from the long real wait itself.
        const t1 = prev.t + ev.frameDurationMs;
        // "Sped up" badge — only when real compression actually happened.
        // After CaptureSession.addAsyncWait()'s clamp, frameDurationMs can
        // never exceed realDurationMs, so a strict `>` here is exactly "was
        // anything actually compressed." Defaults to shown — see ADR-011.
        const isCompressed = ev.realDurationMs > ev.frameDurationMs;
        const showSpeedup = isCompressed && ev.speedupIndicator !== false;
        asyncWaitPhaseRef = {
          kind: 'asyncWait',
          t0: prev.t,
          t1,
          x: ev.cursor.x,
          y: ev.cursor.y,
          screenshot: ev.screenshotRef,
          frames: ev.frames,
          speedup: showSpeedup
            ? { label: `${Math.round(ev.realDurationMs / ev.frameDurationMs)}x`, corner: ev.speedupIndicatorCorner ?? 'top-right' }
            : null,
        };
        phases.push(asyncWaitPhaseRef);
        visualDuration += ev.frameDurationMs;
        prev = { x: ev.cursor.x, y: ev.cursor.y, t: t1, screenshot: ev.screenshotRef };
        prevManifestEnd = ev.timestamp;
      } else if (ev.type === 'scroll' && ev.frames && ev.frames.length > 1) {
        // Animated scroll (opted in at capture time — see scrollToAndRecord()
        // in capture-demo.ts and ScrollAction's `frames` field in
        // shared/manifest-types.ts) — the cursor stays parked at its
        // post-scroll position for this phase (unlike the non-animated
        // 'scroll' case below, which now glides the cursor), because the
        // *background* itself cycles through `ev.frames` to convey the
        // scroll motion — animating the cursor on top of an already-moving
        // background would be redundant motion, not a fix for anything. See
        // sampleAt()'s 'scroll' branch for how a given playback time picks a
        // frame index.
        //
        // `ev.frameDurationMs` (set via scrollToAndRecord()'s
        // `opts.durationMs` in capture-demo.ts) lets a capture call site
        // pin the exact replay duration (e.g. "12 frames over 750ms")
        // instead of leaving it to the frame-count-based default below —
        // still sanity-clamped so a stray manifest value can't produce a
        // zero-length or runaway-long hold. Falls back to the existing
        // frame-count estimate when omitted, so older/duration-less
        // manifests animate exactly as before this option existed.
        const animDuration = ev.frameDurationMs
          ? this.clamp(ev.frameDurationMs, SCROLL_ANIM_EXPLICIT_MIN_MS, SCROLL_ANIM_EXPLICIT_MAX_MS)
          : this.clamp(
              ev.frames.length * SCROLL_ANIM_MS_PER_FRAME,
              SCROLL_ANIM_MIN_MS,
              SCROLL_ANIM_MAX_MS
            );
        const animEnd = prev.t + animDuration;
        scrollPhaseRef = {
          kind: 'scroll',
          t0: prev.t,
          t1: animEnd,
          x: ev.cursor.x,
          y: ev.cursor.y,
          frames: ev.frames,
        };
        phases.push(scrollPhaseRef);
        prev = { x: ev.cursor.x, y: ev.cursor.y, t: animEnd, screenshot: ev.screenshotRef };
        visualDuration += animDuration;
        prevManifestEnd = ev.timestamp;
      } else if (ev.type === 'scroll') {
        // A 'scroll' event's `cursor`/`screenshotRef` are already the
        // *post-scroll* state (see ScrollAction's doc comment in
        // shared/manifest-types.ts and scrollToAndRecord() in
        // capture-demo.ts). Gliding the cursor across the *pre-scroll*
        // screenshot toward post-scroll coordinates was the original
        // click-misalignment bug (cursor visually arriving before the page
        // had visually caught up). The first fix for that avoided gliding
        // altogether — an instant cut straight to the post-scroll
        // background with the cursor pre-parked at its destination — but
        // that traded the misalignment bug for a new one: the cursor
        // teleports with zero visible motion every time a scroll precedes
        // the next interaction (reported: cursor jumping straight from one
        // step to the next, e.g. an async-result callout straight to a
        // dialog-open click, with nothing in between). Since the
        // post-scroll screenshot is already *correct, current* content,
        // there's no reason not to glide across it — same 'move' machinery
        // as the default case below, just with the post-scroll screenshot
        // as the background instead of the pre-scroll one. Gets both: no
        // stale content, and a real, visible cursor move instead of a snap.
        const rawGap = ev.timestamp - prevManifestEnd;
        const moveDur = this.clamp(Math.max(rawGap, 0), MOVE_MIN_MS, MOVE_MAX_MS);
        movePhaseRef = {
          kind: 'move',
          t0: prev.t,
          t1: prev.t + moveDur,
          from: { x: prev.x, y: prev.y },
          to: { x: ev.cursor.x, y: ev.cursor.y },
          screenshot: ev.screenshotRef,
          jitter: moveJitter(),
        };
        phases.push(movePhaseRef);
        prev = { x: ev.cursor.x, y: ev.cursor.y, t: prev.t + moveDur, screenshot: ev.screenshotRef };
        visualDuration += moveDur;
        prevManifestEnd = ev.timestamp;
      } else {
        // Glide from wherever we ended up to this event's cursor point, while
        // showing whatever screenshot was current *before* this event landed.
        // Duration is a default estimate clamped to [MOVE_MIN_MS, MOVE_MAX_MS]
        // — NOT the raw real-world gap — so a long real wait doesn't become
        // long dead air and two clicks captured back-to-back don't become an
        // instant flicker. If this step's narration needs more room than
        // MOVE_MAX_MS gives it, the "extra" hold phase below still extends
        // playback to the real narration length; this clamp only governs the
        // step's own un-narrated visual pacing.
        const rawGap = ev.timestamp - prevManifestEnd;
        // Always >= MOVE_MIN_MS (even when rawGap is 0 or negative), so two
        // events captured at the exact same instant still get a perceptible
        // step instead of a zero-length one.
        const moveDur = this.clamp(Math.max(rawGap, 0), MOVE_MIN_MS, MOVE_MAX_MS);
        // For a 'circle' event, the cursor doesn't actually rest at the
        // literal center once the gesture starts — sampleAt()'s 'circle'
        // branch always renders it offset by the full radius (the orbit's
        // angle sweeps, but the radius itself is constant; the wobble that
        // could shrink it toward 0 is itself eased to exactly 0 right at the
        // gesture's start). So gliding this move phase to the center, like
        // every other move target, would end in an instant `radius`-sized
        // snap the moment the circle phase takes over. Glide to the orbit's
        // actual starting point instead — see circleOrbitPoint().
        const moveTarget =
          ev.type === 'circle'
            ? this.circleOrbitPoint({ x: ev.cursor.x, y: ev.cursor.y }, ev.radius, 0)
            : { x: ev.cursor.x, y: ev.cursor.y };
        if (moveDur > 0) {
          movePhaseRef = {
            kind: 'move',
            t0: prev.t,
            t1: prev.t + moveDur,
            from: { x: prev.x, y: prev.y },
            to: moveTarget,
            screenshot: prev.screenshot,
            jitter: moveJitter(),
          };
          phases.push(movePhaseRef);
          prev = { x: prev.x, y: prev.y, t: prev.t + moveDur, screenshot: prev.screenshot };
          visualDuration += moveDur;
        }

        if (ev.type === 'circle') {
          const t1 = prev.t + ev.duration;
          circlePhaseRef = {
            kind: 'circle',
            t0: prev.t,
            t1: t1,
            center: { x: ev.cursor.x, y: ev.cursor.y },
            radius: ev.radius,
            screenshot: ev.screenshotRef,
            jitter: circleJitter(),
          };
          phases.push(circlePhaseRef);
          visualDuration += ev.duration;
          // Likewise, the gesture's *exit* point is wherever the orbit
          // actually ends (frac=1), not the center — the next move phase's
          // 'from' needs to match that so there's no snap on the way out
          // either. (`circleOrbitPoint(..., 1)` is exact, not an
          // approximation: easeInOutCubic(1) === 1 and the wobble envelope
          // is 0 there too, so this lands on precisely the same point
          // sampleAt() would have rendered as the gesture's last frame.)
          const exitPoint = this.circleOrbitPoint({ x: ev.cursor.x, y: ev.cursor.y }, ev.radius, 1);
          prev = { x: exitPoint.x, y: exitPoint.y, t: t1, screenshot: ev.screenshotRef };
          prevManifestEnd = ev.timestamp + ev.duration;
        } else {
          prev = { x: ev.cursor.x, y: ev.cursor.y, t: prev.t, screenshot: ev.screenshotRef };
          prevManifestEnd = ev.timestamp;
        }
      }

      // If this step's narration runs longer than its visual action, hold
      // on the arrived-at frame for the difference before moving on.
      const narration = narrationFor(ev);
      // Same non-finite guard as firstNarrationMs above.
      const narrationMs = narration && Number.isFinite(narration.ms) ? narration.ms : 0;
      const extra = Math.max(0, narrationMs - visualDuration);

      // Trigger narration at whichever phase starts this step (move — which
      // now also covers non-animated scrolls — else circle, else the
      // animated-scroll phase, else the asyncWait phase, else — if the step
      // has no visual duration at all — the extra hold phase below).
      const narrationOwner = movePhaseRef || circlePhaseRef || scrollPhaseRef || asyncWaitPhaseRef;
      if (narration && narration.el && narrationOwner) {
        narrationOwner.narration = narration.el;
      }

      if (extra > 0) {
        phases.push({
          kind: 'show',
          t0: prev.t,
          t1: prev.t + extra,
          x: prev.x,
          y: prev.y,
          screenshot: prev.screenshot,
          narration: narrationOwner ? null : narration ? narration.el : null,
        });
        prev = { x: prev.x, y: prev.y, t: prev.t + extra, screenshot: prev.screenshot };
      }
    }

    // Tail hold so playback doesn't snap to black the instant the last
    // action lands.
    phases.push({
      kind: 'show',
      t0: prev.t,
      t1: prev.t + TAIL_PAUSE_MS,
      x: prev.x,
      y: prev.y,
      screenshot: prev.screenshot,
    });

    const totalDuration = prev.t + TAIL_PAUSE_MS;
    return { phases, totalDuration };
  }

  private findPhaseIndex(phases: Phase[], t: number): number {
    for (let i = 0; i < phases.length; i++) {
      if (t < phases[i].t1 || i === phases.length - 1) return i;
    }
    return phases.length - 1;
  }

  private findPhase(phases: Phase[], t: number): Phase {
    return phases[this.findPhaseIndex(phases, t)];
  }

  /** Resolves cursor {x,y} and the active screenshot path for time t. */
  private sampleAt(phases: Phase[], t: number): Sample {
    const phase = this.findPhase(phases, t);
    const span = Math.max(1, phase.t1 - phase.t0);
    const frac = this.clamp((t - phase.t0) / span, 0, 1);

    if (phase.kind === 'show') {
      return { x: phase.x, y: phase.y, screenshot: phase.screenshot, orbit: null };
    }

    if (phase.kind === 'move') {
      const eased = this.easeInOutCubic(frac);
      const control = this.controlPointFor(phase.from, phase.to, phase.t0, phase.jitter);
      const pos = this.quadBezier(phase.from, control, phase.to, eased);
      return { x: pos.x, y: pos.y, screenshot: phase.screenshot, orbit: null };
    }

    if (phase.kind === 'scroll') {
      // Cursor stays parked (no glide — see ScrollPhase's doc comment);
      // only the background cycles through `frames` as frac advances.
      // `frac === 1` (the very end of the phase) intentionally lands on
      // the last frame, the same final post-scroll state `screenshotRef`
      // already pointed to before animation existed.
      const index = Math.min(phase.frames.length - 1, Math.floor(frac * phase.frames.length));
      return { x: phase.x, y: phase.y, screenshot: phase.frames[index], orbit: null };
    }

    if (phase.kind === 'asyncWait') {
      // Cursor stays parked (same reasoning as 'scroll' above); the
      // full-screen background itself cycles through `frames` as frac
      // advances — same mechanism as 'scroll' above, just with the
      // downsampled real-wait frames instead of scroll-animation frames.
      // Mirrors player.js's identical 'asyncWait' branch in sampleAt().
      const index =
        phase.frames.length > 0 ? Math.min(phase.frames.length - 1, Math.floor(frac * phase.frames.length)) : -1;
      return {
        x: phase.x,
        y: phase.y,
        screenshot: index >= 0 ? phase.frames[index] : phase.screenshot,
        orbit: null,
        speedup: phase.speedup,
      };
    }

    // circle
    // Ease the angular speed in/out so the orbit doesn't snap to full
    // speed instantly — accelerate into the gesture, decelerate out.
    const eased = this.easeInOutCubic(frac);
    const wobble = this.circleWobble(phase.jitter, frac);
    const angle = -Math.PI / 2 + eased * Math.PI * 2 * CIRCLE_LOOPS + wobble.angleOffset;
    const radius = phase.radius * wobble.radiusMul;
    const x = phase.center.x + Math.cos(angle) * radius;
    const y = phase.center.y + Math.sin(angle) * radius;
    return {
      x,
      y,
      screenshot: phase.screenshot,
      orbit: { center: phase.center, radius: phase.radius, frac },
    };
  }

  // ---------- asset loading ----------

  private loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image: ' + src));
      img.src = src;
    });
  }

  /**
   * Loads an <audio> element far enough to know its duration (metadata
   * load), without necessarily downloading the whole file. Resolves to null
   * (rather than rejecting) on error so a single missing/broken narration
   * clip doesn't block the rest of the scenario from loading — narration is
   * an enhancement, not a hard requirement for playback.
   */
  private loadAudioMeta(src: string): Promise<HTMLAudioElement | null> {
    return new Promise((resolve) => {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.addEventListener('loadedmetadata', () => resolve(audio), { once: true });
      audio.addEventListener('error', () => resolve(null), { once: true });
      audio.src = src;
    });
  }
  private drawCursor(x: number, y: number, sample: Sample): void {
    const ctx = this.ctx;

    // Orbit guide trail for circle gestures, drawn first so the cursor sits
    // on top of it.
    if (sample.orbit) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 210, 70, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(sample.orbit.center.x, sample.orbit.center.y, sample.orbit.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Soft shadow.
    ctx.save();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.arc(x + 1.5, y + 2.5, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Cursor pointer (simple arrow polygon, screen-style).
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 16);
    ctx.lineTo(4, 12.5);
    ctx.lineTo(7, 19);
    ctx.lineTo(9.5, 17.7);
    ctx.lineTo(6.7, 11.3);
    ctx.lineTo(11.5, 11.3);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawRipples(phases: Phase[], t: number): void {
    const ctx = this.ctx;
    // A ripple fires for any non-circle, non-initial-show phase boundary
    // we've just crossed (i.e. an arrival), to visually punctuate clicks.
    // Exception: a move phase whose very next phase is a 'circle' isn't an
    // arrival at a click target — it's the glide *into* a circle gesture
    // (see buildTimeline()'s 'circle' handling, which now targets the
    // orbit's edge, not the center, for exactly this kind of continuity).
    // A circle is "look here," not "click here," so it shouldn't get a
    // click-feedback ripple at its start — that was a leftover from before
    // 'move' phases were ever used to approach anything but a real click.
    for (let i = 0; i < phases.length; i++) {
      const phase = phases[i];
      if (phase.kind !== 'move' || phase.clickFeedback === false) continue;
      if (phases[i + 1]?.kind === 'circle') continue;
      const arrivalT = phase.t1;
      const age = t - arrivalT;
      if (age >= 0 && age <= RIPPLE_MS) {
        const frac = age / RIPPLE_MS;
        const r = 6 + frac * 22;
        const alpha = 1 - frac;
        ctx.save();
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(120, 200, 255, ' + (alpha * 0.8).toFixed(3) + ')';
        ctx.lineWidth = 2;
        ctx.arc(phase.to.x, phase.to.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  seekTo(currentTime: number): void {
    const ctx = this.ctx;
    const canvas = this.canvas;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (!this.timeline || this.timeline.phases.length === 0) return;


    const sample = this.sampleAt(this.timeline.phases, currentTime);
    const img = this.images.get(sample.screenshot);
    if (img) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    this.drawRipples(this.timeline.phases, currentTime);
    this.drawCursor(sample.x, sample.y, sample);
    this.drawSpeedupBadge(sample.speedup ?? null);

  }

  // Margin from the canvas edge for the sped-up badge, and its height —
  // kept as constants so drawSpeedupBadge()'s corner math stays consistent.
  private static readonly SPEEDUP_BADGE_MARGIN = 10;
  private static readonly SPEEDUP_BADGE_H = 22;

  /**
   * Draws a small pill badge (e.g. "14x") in one corner, shown only during
   * an asyncWait phase where real time-compression was applied — see
   * buildTimeline()'s 'asyncWait' branch for how `speedup` is computed, and
   * ADR-011 for why this badge is visible by default.
   */
  private drawSpeedupBadge(speedup: SpeedupBadge | null): void {
    if (!speedup) return;
    const ctx = this.ctx;
    const canvas = this.canvas;
    ctx.save();
    ctx.font = '600 13px system-ui, sans-serif';
    const textW = ctx.measureText(speedup.label).width;
    const padX = 8;
    const w = textW + padX * 2 + 14; // +14 for the fast-forward glyph
    const h = ScreenshotRenderer.SPEEDUP_BADGE_H;
    const m = ScreenshotRenderer.SPEEDUP_BADGE_MARGIN;
    let x: number, y: number;
    switch (speedup.corner) {
      case 'top-left': x = m; y = m; break;
      case 'bottom-left': x = m; y = canvas.height - m - h; break;
      case 'bottom-right': x = canvas.width - m - w; y = canvas.height - m - h; break;
      default: x = canvas.width - m - w; y = m; break; // 'top-right'
    }

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, h / 2);
    } else {
      ctx.rect(x, y, w, h);
    }
    ctx.fill();

    // Tiny fast-forward glyph: two right-pointing triangles.
    const fy = y + h / 2;
    ctx.fillStyle = '#fff';
    for (const dx of [0, 6]) {
      ctx.beginPath();
      ctx.moveTo(x + 8 + dx, fy - 5);
      ctx.lineTo(x + 8 + dx, fy + 5);
      ctx.lineTo(x + 13 + dx, fy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(speedup.label, x + 14 + 8 + padX - 8, fy + 1);
    ctx.restore();
  }
}

const renderer = new ScreenshotRenderer();
let ready: ReturnType<ScreenshotRenderer['load']> | undefined;
Object.assign(window, {
  __stopMotion: {
    waitForReady: () => ready ??= renderer.load(),
    seekTo: (ms: number) => renderer.seekTo(ms),
    cursorTimeline: () => renderer.cursorTimeline(),
  },
});
