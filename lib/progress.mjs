/** Minimum interval between throttled heartbeat events, in milliseconds. */
export const DEFAULT_HEARTBEAT_INTERVAL_MS = 1_000;

/** Minimum interval between throttled progress updates, in milliseconds. */
export const DEFAULT_PROGRESS_INTERVAL_MS = 1_000;

/** Decimal precision multiplier for simulated time values (two decimals). */
const SIM_TIME_PRECISION = 100;

/**
 * Default progress sink: emits single-line NDJSON events on stderr when stderr
 * is piped (non-TTY), keeping interactive terminals clean and leaving stdout
 * untouched for `--json` output.
 */
export function defaultProgressEmit(event) {
  if (process.stderr.isTTY) return;
  process.stderr.write(`${JSON.stringify(event)}\n`);
}

/**
 * Create a lightweight structured progress and heartbeat reporter for capture
 * and render jobs.
 */
export function createProgressReporter({
  emit = defaultProgressEmit,
  heartbeatIntervalMs = DEFAULT_HEARTBEAT_INTERVAL_MS,
  progressIntervalMs = DEFAULT_PROGRESS_INTERVAL_MS,
  now = () => Date.now(),
} = {}) {
  let lastHeartbeatAt = -Infinity;
  let lastThrottledProgressAt = -Infinity;
  let lastThrottledDone = -1;

  function progress(done, total, unit, message) {
    if (!Number.isFinite(done) || done < 0) return;
    const event = { type: 'progress', done };
    if (Number.isFinite(total) && total >= 0) event.total = total;
    if (typeof unit === 'string' && unit) event.unit = unit;
    if (typeof message === 'string' && message) event.message = message;
    emit(event);
  }

  function throttledProgress(done, total, unit, message) {
    if (!Number.isFinite(done) || done < 0) return;
    const at = now();
    const isTerminal = Number.isFinite(total) && total > 0 && done >= total;
    if (!isTerminal && (done === lastThrottledDone || at - lastThrottledProgressAt < progressIntervalMs)) return;
    lastThrottledProgressAt = at;
    lastThrottledDone = done;
    progress(done, total, unit, message);
  }

  function heartbeat(sim) {
    const at = now();
    if (at - lastHeartbeatAt < heartbeatIntervalMs) return;
    lastHeartbeatAt = at;
    const event = { type: 'heartbeat' };
    if (Number.isFinite(sim) && sim >= 0) {
      event.sim = Math.round(sim * SIM_TIME_PRECISION) / SIM_TIME_PRECISION;
    }
    emit(event);
  }

  return { progress, throttledProgress, heartbeat };
}
