// Ramp up for the first fifth, cruise, then brake for the last fifth.
// The peak speed is 1.25x average, so allow 1.25 ms/px for a 1000 px/s ceiling.
export function glideMs(distance, dragging = false) {
  return dragging ? Math.max(900, distance * 1.6) : Math.max(500, distance * 1.25);
}

function ease(t) {
  if (t < 0.2) return t * t / 0.32;
  if (t > 0.8) return 1 - (1 - t) ** 2 / 0.32;
  return (t - 0.1) / 0.8;
}

/** Timed real input. A Playwright step count alone has no presentation duration. */
export async function createPacedMouse(page, { x = 80, y = 80, onSample = () => {}, onMove = () => {}, onPress = () => {}, signal, clock } = {}) {
  const nowSec = clock?.nowSec ?? (() => Date.now() / 1000);
  const waitMs = clock?.waitMs ?? (ms => page.waitForTimeout(ms));
  const stepFrame = clock?.stepFrame;
  const frameStepMs = clock?.frameStepMs ?? 16;
  const stepped = Boolean(clock?.stepped);
  let position = { x, y };
  async function moveOnly(point) {
    signal?.throwIfAborted();
    await page.mouse.move(point.x, point.y);
    position = point;
    await onMove(point);
  }
  async function set(point) {
    await moveOnly(point);
    onSample({ ...point, at: nowSec() });
  }
  await set(position);
  function checkPoint(x, y) {
    const viewport = page.viewportSize();
    if (![x, y].every(Number.isFinite) || x < 0 || y < 0 || x >= viewport.width || y >= viewport.height) throw new Error('Pointer target must be inside the viewport');
  }
  async function glide(x, y, dragging = false) {
    checkPoint(x, y);
    const from = position, distance = Math.hypot(x - from.x, y - from.y);
    if (distance < 0.5) return;
    const duration = glideMs(distance, dragging);
    if (stepped && stepFrame) {
      const steps = Math.max(4, Math.ceil(duration / frameStepMs));
      for (let i = 1; i <= steps; i++) {
        const eased = ease(i / steps);
        const point = { x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased };
        await moveOnly(point);
        await stepFrame();
        onSample({ ...point, at: nowSec() });
      }
      return;
    }
    const start = performance.now();
    let fraction = 0;
    do {
      fraction = Math.min(1, (performance.now() - start) / duration);
      const eased = ease(fraction);
      await set({ x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased });
      if (fraction < 1) await waitMs(16); // Presentation pacing, never app readiness.
    } while (fraction < 1);
    await page.evaluate(() => new Promise(requestAnimationFrame));
  }
  const moveTo = (x, y) => glide(x, y);
  async function press(whileHeld, trace) {
    signal?.throwIfAborted();
    await page.mouse.down();
    if (trace) trace.down = nowSec();
    try {
      await onPress(true);
      await waitMs(whileHeld ? 260 : 120);
      await whileHeld?.();
    } finally {
      await page.mouse.up();
      if (trace) trace.up = nowSec();
      await onPress(false);
    }
    // Guided actions start their result hold only once the app confirms it.
    if (!trace) await waitMs(whileHeld ? 300 : 120);
  }
  async function checkLocator(locator, mainOnly = true) {
    if (locator?.page?.() !== page) throw new Error('Expected a locator on the recorded page');
    if (mainOnly && !await locator.evaluate(() => window === window.top))
      throw new Error('Expected a main-frame drag locator. For iframe drags use video.dragAt');
  }
  async function approach(locator, hoverMs = 0, trace, mainOnly = false) {
    await checkLocator(locator, mainOnly);
    await locator.waitFor({ state: 'visible' });
    await locator.scrollIntoViewIfNeeded();
    if (!(await locator.isEnabled())) throw new Error('Recording control is disabled');
    for (let attempt = 0; attempt < 3; attempt++) {
      const box = await locator.boundingBox();
      if (!box) throw new Error('Recording control has no bounds');
      await moveTo(box.x + box.width / 2, box.y + box.height / 2);
      if (trace) trace.arrived = nowSec();
      if (hoverMs) await waitMs(hoverMs);
      if (!await locator.isEnabled()) throw new Error('Recording control became disabled');
      const current = await locator.boundingBox();
      if (!current || Math.hypot(current.x + current.width / 2 - position.x, current.y + current.height / 2 - position.y) > 0.5) continue;
      const hit = await locator.evaluate((element, point) => {
        // Playwright gives us viewport coordinates. In a child document the real
        // mouse hover also checks occlusion by ancestors, across origins.
        if (window !== window.top) return element.matches(':hover');
        const target = element.ownerDocument.elementFromPoint(point.x, point.y);
        return target === element || element.contains(target);
      }, position);
      if (!hit) throw new Error('Recording control is covered at the pointer position');
      return;
    }
    throw new Error('Recording control kept moving during approach');
  }
  async function drag(source, destination, { beforeDrop, hoverMs, dropMs = 250, trace } = {}) {
    if (beforeDrop !== undefined && typeof beforeDrop !== 'function') throw new Error('beforeDrop must be a function');
    if (!destination?.offset) await checkLocator(destination);
    await approach(source, hoverMs, trace, true);
    let x, y;
    if (destination?.offset) {
      const { x: dx = 0, y: dy = 0 } = destination.offset;
      x = position.x + dx;
      y = position.y + dy;
    } else {
      const box = await destination.boundingBox();
      if (!box) throw new Error('Drop target must be visible');
      x = box.x + box.width / 2;
      y = box.y + box.height / 2;
      const hit = await destination.evaluate((el, point) => el.contains(document.elementFromPoint(point.x, point.y)), { x, y });
      if (!hit) throw new Error('Drop target is covered or outside the viewport');
      // A delayed drop locator must not turn the press into a click on an unrelated control.
      const ready = await source.isEnabled() && await source.evaluate((el, point) => {
        const rect = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(point.x, point.y)) &&
          Math.hypot(rect.x + rect.width / 2 - point.x, rect.y + rect.height / 2 - point.y) <= 0.5;
      }, position);
      if (!ready) throw new Error('Drag source moved or became covered before press');
    }
    await drop(x, y, { beforeDrop, dropMs, trace });
  }
  async function drop(x, y, { beforeDrop, dropMs = 250, trace } = {}) {
    checkPoint(x, y);
    if (Math.hypot(x - position.x, y - position.y) < 1) throw new Error('Drag needs a distinct destination');
    await press(async () => {
      await glide(x, y, true);
      await beforeDrop?.();
      await waitMs(dropMs);
    }, trace);
  }
  return {
    moveTo, drag,
    async dragAt(from, to) {
      checkPoint(to.x, to.y);
      await moveTo(from.x, from.y);
      await drop(to.x, to.y);
    },
    async click(locator, { hoverMs, trace } = {}) { await approach(locator, hoverMs, trace); await press(undefined, trace); },
    async clickAt(x, y) { await moveTo(x, y); await press(); },
  };
}
