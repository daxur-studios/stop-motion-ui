/** Opt-in: keep the pointer out of sight until an action needs it, then pop it out once it rests. */
const IN_MS = 320, OUT_MS = 240;

export function readPointerPop(option) {
  if (option === undefined || option === false) return undefined;
  if (option !== true && (typeof option !== 'object' || option === null || Array.isArray(option))) throw new Error('pointerPop must be true or { idleMs, size }');
  const { idleMs = 1200, size = 1 } = option === true ? {} : option;
  if (!Number.isFinite(idleMs) || idleMs < 0 || idleMs > 10_000) throw new Error('pointerPop idleMs must be between 0 and 10000');
  if (!Number.isFinite(size) || size < 0.5 || size > 4) throw new Error('pointerPop size must be between 0.5 and 4');
  return { idleMs, size };
}

export function createPointerPop(overlay, { idleMs, nowSec, waitMs, stepped }) {
  let shown = false, hideAt, timer, left = 0;
  function cancelHide() { clearTimeout(timer); timer = hideAt = undefined; }
  async function pop(show) {
    shown = show;
    const ms = show ? IN_MS : OUT_MS;
    left = stepped ? ms : 0;
    await overlay.popPointer(show, ms, stepped);
  }
  return {
    /** Before a pointer action. Resolves once the pointer is fully visible. */
    async show() {
      cancelHide();
      if (shown) return;
      await pop(true);
      await waitMs(IN_MS);
    },
    /** After a pointer action. Another action within idleMs keeps the pointer visible. */
    rest() {
      cancelHide();
      if (stepped) hideAt = nowSec() + idleMs / 1000;
      else timer = setTimeout(() => { void pop(false).catch(() => {}); }, idleMs);
    },
    /** Stepped capture only: advance by one captured frame. */
    async step(dtMs) {
      if (hideAt !== undefined && nowSec() >= hideAt) { cancelHide(); await pop(false); }
      if (left <= 0) return;
      left -= dtMs;
      await overlay.stepPointerPop(dtMs);
    },
    dispose: cancelHide,
  };
}
