export async function withFocus(page, target, { label = '', tone = 'green', offset, side = 'above', clearOnPress, observe }, run) {
  if (target.page() !== page) throw new Error('Focus requires a locator on the recorded page');
  if (typeof label !== 'string') throw new Error('Expected a text focus label');
  if (!['green', 'neutral'].includes(tone)) throw new Error('Unknown focus tone');
  if (!['above', 'left'].includes(side)) throw new Error('Unknown focus label side');
  const { x = 0, y = 0 } = offset ?? {};
  if (![x, y].every(Number.isFinite)) throw new Error('Expected a finite preview offset');
  await target.waitFor({ state: 'visible' });
  const layer = await target.evaluateHandle((element, { label, tone, x, y, side, clearOnPress, observe }) => {
    if (window !== window.top) throw new Error('Focus requires a main-frame locator');
    const overlay = document.getElementById('__stop-motion-video')?.shadowRoot;
    const canvas = document.createElement('canvas');
    if (!overlay) canvas.popover = 'manual';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'all:initial;position:fixed;inset:0;z-index:1;margin:0;border:0;padding:0;pointer-events:none!important;background:transparent';
    const ctx = canvas.getContext('2d');
    const ink = '#071421', color = tone === 'neutral' ? '#fff' : '#a2ff8c';
    // A side dialog can leave a relevant row visible on the inert board.
    // Only a stationary observation may point outside an already open modal.
    const sideDialog = observe && document.querySelector('dialog:modal');
    function blockedByDialog(rect) {
      const modal = document.querySelector('dialog:modal');
      if (!modal || element.closest('dialog:modal')) return false;
      if (modal !== sideDialog) return true;
      const bounds = modal.getBoundingClientRect();
      const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
      return cx >= bounds.left && cx <= bounds.right && cy >= bounds.top && cy <= bounds.bottom;
    }
    let last;
    function draw() {
      if (!canvas.isConnected) return;
      const rect = element.getBoundingClientRect();
      const left = Math.round(rect.left + x), top = Math.round(rect.top + y);
      const w = Math.round(rect.width), h = Math.round(rect.height);
      if (!element.isConnected || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
          || blockedByDialog(rect)
          || !w || !h || left + w <= 0 || top + h <= 0 || left >= innerWidth || top >= innerHeight) {
        canvas.remove();
        return;
      }
      requestAnimationFrame(draw);
      const key = [left, top, w, h, innerWidth, innerHeight].join();
      if (last === key) return;
      last = key;
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      const u = Math.max(1, innerWidth / 720);
      const pad = Math.ceil(4 * u);
      const a = Math.max(0, left - pad), b = Math.max(0, top - pad);
      const right = Math.min(innerWidth, left + w + pad), bottom = Math.min(innerHeight, top + h + pad);
      const width = right - a, height = bottom - b;
      // Paint a high-contrast keyline on both sides, even over white controls.
      ctx.fillStyle = 'rgba(3,10,22,.34)';
      ctx.beginPath();
      ctx.rect(0, 0, innerWidth, innerHeight);
      ctx.rect(a, b, width, height);
      ctx.fill('evenodd');
      const preview = x !== 0 || y !== 0;
      if (preview) ctx.setLineDash([7 * u, 4 * u]);
      for (const [stroke, size] of [[ink, 6], [color, 3]]) {
        ctx.lineWidth = size * u;
        ctx.strokeStyle = stroke;
        ctx.strokeRect(a, b, width, height);
      }
      ctx.setLineDash([]);
      if (!label) return;
      const size = Math.round(u * 19), bar = Math.round(u * 28);
      ctx.font = 'bold ' + size + 'px Arial, sans-serif';
      const span = Math.min(innerWidth, Math.ceil(ctx.measureText(label).width) + 16 * u);
      const beside = side === 'left' && a >= span;
      const l = beside ? a - span : Math.min(a, innerWidth - span);
      const t = beside ? Math.max(0, Math.min(b + (height - bar) / 2, innerHeight - bar))
        : b >= bar ? b - bar : Math.min(bottom, innerHeight - bar);
      ctx.fillStyle = color;
      ctx.fillRect(l, t, span, bar);
      ctx.fillStyle = ink;
      ctx.textBaseline = 'middle';
      ctx.fillText(label, l + 8 * u, t + bar / 2 + 1, span - 16 * u);
    }
    (overlay ?? document.body).append(canvas);
    try {
      if (!overlay) canvas.showPopover();
      draw();
      if (!canvas.isConnected) throw new Error('Focus target outside viewport');
      if (clearOnPress) {
        const clear = () => canvas.remove();
        document.addEventListener('pointerdown', clear, { capture: true, once: true });
        canvas.cancelCue = () => document.removeEventListener('pointerdown', clear, true);
      }
      return canvas;
    } catch (error) { canvas.remove(); throw error; }
  }, { label, tone, x, y, side, clearOnPress, observe });
  try {
    return await run();
  } finally {
    // A navigation also destroys the old document and its cue.
    try { await layer.evaluate(node => { node.cancelCue?.(); node.remove(); }); }
    catch (error) { if (!/Execution context was destroyed|has been closed/.test(error.message)) throw error; }
    finally { await layer.dispose(); }
  }
}
