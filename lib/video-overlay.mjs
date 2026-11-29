/** Browser-rendered overlays need no platform font files or FFmpeg text escaping. */

function mountVideoOverlay({ x, y, caption, captionSpeaker, captionAccent, speed, fit, stage, animate = true }) {
  let host = document.getElementById('__stop-motion-video');
  if (!host) {
    if (!document.documentElement) return;
    host = document.createElement('div');
    host.id = '__stop-motion-video';
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{pointer-events:none!important;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;interpolate-size:allow-keywords}
      *{box-sizing:border-box}
      #pointer{position:absolute;z-index:30;width:24px;height:30px;background:#fff4cc;clip-path:polygon(0 0,0 85%,24% 65%,43% 100%,60% 91%,42% 59%,78% 59%);filter:drop-shadow(1px 2px 2px #000)}
      #pointer.pressed{background:#a9e7a6}
      #caption,#speed{position:absolute;z-index:20;color:#f8fafc;background:rgba(13,18,28,0.88);border:1px solid rgba(148,163,184,0.22);box-shadow:0 12px 32px rgba(0,0,0,0.42);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-radius:12px;padding:11px 18px;font:600 18px/1.4 system-ui,-apple-system,sans-serif;white-space:pre-wrap}
      #caption{bottom:22px;left:24px;right:24px;width:fit-content;max-width:calc(100% - 48px);margin:0 auto;text-align:center;opacity:1;transform:translateY(0);transition:right .42s cubic-bezier(0.16,1,0.3,1),left .42s cubic-bezier(0.16,1,0.3,1),max-width .42s cubic-bezier(0.16,1,0.3,1),opacity .36s cubic-bezier(0.16,1,0.3,1),transform .38s cubic-bezier(0.16,1,0.3,1)}
      #caption.entering{opacity:0;transform:translateY(14px);transition:none}
      #caption.stage-pill{right:236px;max-width:calc(100% - 260px)}
      #caption.stage-avatar{right:180px;max-width:calc(100% - 204px)}
      #caption.stage-card{right:296px;max-width:calc(100% - 320px)}
      #caption.stage-left.stage-pill{left:236px;right:24px}
      #caption.stage-left.stage-avatar{left:180px;right:24px}
      #caption.stage-left.stage-card{left:296px;right:24px}
      .caption-speaker{font-weight:700}
      #speed{right:24px;top:22px;color:#e6edc9;font-size:15px;padding:8px 14px;border-radius:9px}
      #stage{position:absolute;z-index:15;bottom:22px;right:24px;display:flex;flex-direction:column;align-items:flex-end;gap:14px;max-height:calc(100% - 44px)}
      #stage.left{right:auto;left:24px;align-items:flex-start}
      .presenter{--accent:#38bdf8;position:relative;display:flex;background:rgba(15,21,34,0.9);border:1.5px solid rgba(148,163,184,0.24);color:#f8fafc;box-shadow:0 14px 36px rgba(0,0,0,0.45);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);overflow:hidden;will-change:transform,opacity;transform-origin:bottom right;transition:transform .52s cubic-bezier(0.16,1,0.3,1),opacity .44s cubic-bezier(0.16,1,0.3,1),width .42s cubic-bezier(0.16,1,0.3,1),padding .42s cubic-bezier(0.16,1,0.3,1),border-radius .42s cubic-bezier(0.16,1,0.3,1),border-color .36s ease,box-shadow .36s ease}
      #stage.left .presenter{transform-origin:bottom left}
      .presenter.active{border-color:var(--accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 55%,transparent),0 0 26px color-mix(in srgb,var(--accent) 34%,transparent),0 14px 36px rgba(0,0,0,0.48);opacity:1;transform:translateY(0) scale(1)}
      .presenter.idle{opacity:0.68;transform:translateY(0) scale(0.94);border-color:rgba(148,163,184,0.22);box-shadow:0 10px 24px rgba(0,0,0,0.34)}
      .presenter.entering{opacity:0;transform:translateY(34px) scale(0.88);transition:none}
      .presenter.morphing{opacity:0.5;transform:translateY(12px) scale(0.9);transition:none}
      .presenter.leaving{opacity:0;transform:translateY(24px) scale(0.9)}
      .presenter.size-pill{flex-direction:row;align-items:center;gap:10px;padding:7px 14px 7px 8px;border-radius:999px;min-height:50px}
      .presenter.size-avatar{flex-direction:column;align-items:center;gap:8px;padding:12px 14px;border-radius:18px;width:136px}
      .presenter.size-card{flex-direction:column;align-items:stretch;width:248px;border-radius:20px;padding:14px 14px 12px}
      .avatar-frame{position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;background:radial-gradient(circle at 30% 25%,color-mix(in srgb,var(--accent) 38%,#1e293b),#0f172a);transition:width .34s cubic-bezier(0.22,1,0.36,1),height .34s cubic-bezier(0.22,1,0.36,1),border-radius .34s cubic-bezier(0.22,1,0.36,1)}
      .size-pill .avatar-frame{width:34px;height:34px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 60%,rgba(255,255,255,0.2))}
      .size-avatar .avatar-frame{width:76px;height:76px;border-radius:50%;border:2px solid color-mix(in srgb,var(--accent) 65%,rgba(255,255,255,0.18))}
      .size-card .avatar-frame{width:100%;height:156px;border-radius:14px;border:1px solid rgba(255,255,255,0.08)}
      .avatar-img{width:100%;height:100%;object-fit:cover;display:block}
      .avatar-initials{position:relative;z-index:1;font-weight:700;color:#f8fafc;letter-spacing:0.04em;user-select:none}
      .avatar-ring{position:absolute;inset:14%;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 34%,rgba(255,255,255,0.12));pointer-events:none}
      .size-pill .avatar-ring{display:none}
      .size-pill .avatar-initials{font-size:13px}
      .size-avatar .avatar-initials{font-size:26px}
      .size-card .avatar-initials{font-size:46px}
      .meta{display:flex;align-items:center;gap:8px;min-width:0}
      .size-avatar .meta{flex-direction:column;gap:5px;width:100%;text-align:center}
      .size-card .meta{flex-direction:column;align-items:center;gap:8px;margin-top:10px}
      .badge{display:inline-flex;align-items:center;gap:6px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .size-card .badge{padding:5px 12px;border-radius:999px;background:rgba(15,23,42,0.72);border:1px solid rgba(148,163,184,0.25)}
      .presenter.active.size-card .badge{border-color:color-mix(in srgb,var(--accent) 60%,rgba(255,255,255,0.15));background:color-mix(in srgb,var(--accent) 14%,rgba(15,23,42,0.82))}
      .name{font-size:15px;font-weight:700;color:#f8fafc;overflow:hidden;text-overflow:ellipsis}
      .role{font-size:13px;font-weight:500;color:#cbd5e1}
      .dot{color:#64748b;font-weight:700}
      .wave{display:flex;align-items:center;justify-content:center;gap:3px;height:18px;flex-shrink:0}
      .size-card .wave{height:22px;gap:3.5px}
      .wave span{display:block;width:2.5px;height:4px;border-radius:999px;background:var(--accent);opacity:0.35;transition:opacity .2s ease}
      .presenter.active .wave span{opacity:0.95;animation:sm-wave 0.9s ease-in-out infinite}
      .presenter.idle .wave{display:none}
      .wave span:nth-child(1){animation-delay:-0.8s}.wave span:nth-child(2){animation-delay:-0.65s}
      .wave span:nth-child(3){animation-delay:-0.5s}.wave span:nth-child(4){animation-delay:-0.35s}
      .wave span:nth-child(5){animation-delay:-0.2s}.wave span:nth-child(6){animation-delay:-0.45s}
      .wave span:nth-child(7){animation-delay:-0.7s}.wave span:nth-child(8){animation-delay:-0.3s}
      .wave span:nth-child(9){animation-delay:-0.55s}
      @keyframes sm-wave{0%,100%{height:4px}50%{height:18px}}
      @media (max-width:760px){
        #caption{font-size:15px;padding:9px 14px}
        #caption.stage-card{right:210px;max-width:calc(100% - 234px)}
        .presenter.size-card{width:176px;padding:10px}
        .size-card .avatar-frame{height:106px}
      }
      [hidden]{display:none!important}
    </style><div id="pointer"></div><div id="stage" hidden></div><div id="caption" hidden></div><div id="speed" hidden></div>`;
    document.documentElement.append(host);
    const cursor = root.getElementById('pointer');
    document.addEventListener('pointermove', e => { cursor.style.left = `${e.clientX}px`; cursor.style.top = `${e.clientY}px`; }, true);
    document.addEventListener('pointerdown', () => cursor.classList.add('pressed'), true);
    document.addEventListener('pointerup', () => cursor.classList.remove('pressed'), true);
  }
  const root = host.shadowRoot;
  if (!root) return;
  const cursor = root.getElementById('pointer');
  cursor.style.left = `${x}px`;
  cursor.style.top = `${y}px`;

  const stageEl = root.getElementById('stage');
  const presenters = Array.isArray(stage?.presenters) ? stage.presenters : [];
  const side = stage?.side === 'left' ? 'left' : 'right';
  stageEl.className = side === 'left' ? 'left' : '';

  const existingById = new Map();
  for (const el of stageEl.querySelectorAll('.presenter')) {
    const key = el.dataset.speaker || '';
    if (key) existingById.set(key, el);
  }

  const nextIds = new Set(presenters.map(p => String(p.id || '')));
  for (const [id, el] of existingById.entries()) {
    if (nextIds.has(id)) continue;
    if (animate) {
      if (!el.classList.contains('leaving')) {
        el.classList.add('leaving');
        const timer = setTimeout(() => {
          el.remove();
          if (stageEl.querySelectorAll('.presenter').length === 0) stageEl.hidden = true;
        }, 440);
        el.__leaveTimer = timer;
      }
    } else {
      clearTimeout(el.__leaveTimer);
      el.remove();
    }
  }

  if (presenters.length > 0) stageEl.hidden = false;
  else if (!animate || stageEl.querySelectorAll('.presenter').length === 0) stageEl.hidden = true;

  let maxSizeRank = 0;
  const sizeRank = { pill: 1, avatar: 2, card: 3 };
  const newlyEntered = [];
  const newlyMorphed = [];

  for (const p of presenters) {
    const speakerId = String(p.id || '');
    const size = p.size === 'pill' || p.size === 'avatar' || p.size === 'card' ? p.size : 'card';
    if (sizeRank[size] > maxSizeRank) maxSizeRank = sizeRank[size];

    let card = existingById.get(speakerId);
    const isNew = !card;
    const prevSize = card?.dataset.size || '';
    const sizeChanged = !isNew && prevSize && prevSize !== size;
    if (card) {
      clearTimeout(card.__leaveTimer);
      card.classList.remove('leaving');
    } else {
      card = document.createElement('div');
      card.dataset.speaker = speakerId;
      const frame = document.createElement('div');
      frame.className = 'avatar-frame';
      const meta = document.createElement('div');
      meta.className = 'meta';
      const wave = document.createElement('div');
      wave.className = 'wave';
      const badge = document.createElement('div');
      badge.className = 'badge';
      meta.append(badge, wave);
      card.append(frame, meta);
    }

    const baseClasses = `presenter size-${size} ${p.active ? 'active' : 'idle'}`;
    if (isNew && animate) card.className = `${baseClasses} entering`;
    else if (sizeChanged && animate) card.className = `${baseClasses} morphing`;
    else card.className = baseClasses;
    card.dataset.size = size;
    card.dataset.state = p.active ? 'speaking' : 'idle';
    if (p.accent) card.style.setProperty('--accent', p.accent);
    else card.style.removeProperty('--accent');

    const frame = card.querySelector('.avatar-frame');
    const imageSrc = p.image || '';
    const initialsText = (() => {
      const parts = String(p.name || '?').trim().split(/\s+/);
      return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0].slice(0, 2)).toUpperCase();
    })();
    if (frame.dataset.renderedImage !== imageSrc || frame.dataset.renderedInitials !== (imageSrc ? '' : initialsText)) {
      frame.textContent = '';
      if (imageSrc) {
        const img = document.createElement('img');
        img.className = 'avatar-img';
        img.src = imageSrc;
        img.alt = p.name || '';
        frame.append(img);
        frame.dataset.renderedImage = imageSrc;
        frame.dataset.renderedInitials = '';
      } else {
        const ring = document.createElement('span');
        ring.className = 'avatar-ring';
        const initials = document.createElement('span');
        initials.className = 'avatar-initials';
        initials.textContent = initialsText;
        frame.append(ring, initials);
        frame.dataset.renderedImage = '';
        frame.dataset.renderedInitials = initialsText;
      }
    }

    const meta = card.querySelector('.meta');
    const wave = card.querySelector('.wave');
    const badge = card.querySelector('.badge');
    const barCount = size === 'card' ? 9 : 5;
    if (wave.children.length !== barCount) {
      wave.textContent = '';
      for (let i = 0; i < barCount; i++) wave.append(document.createElement('span'));
    }

    badge.textContent = '';
    const nameEl = document.createElement('span');
    nameEl.className = 'name';
    nameEl.textContent = p.name || '';
    badge.append(nameEl);
    if (p.role && size === 'card') {
      const dot = document.createElement('span');
      dot.className = 'dot';
      dot.textContent = '·';
      const roleEl = document.createElement('span');
      roleEl.className = 'role';
      roleEl.textContent = p.role;
      badge.append(dot, roleEl);
    }

    if (size === 'card') {
      if (meta.firstChild !== wave) meta.append(wave, badge);
    } else if (meta.firstChild !== badge) {
      meta.append(badge, wave);
    }

    stageEl.append(card);
    if (isNew && animate) newlyEntered.push(card);
    else if (sizeChanged && animate) newlyMorphed.push(card);
  }

  if (newlyEntered.length > 0 || newlyMorphed.length > 0) {
    void stageEl.offsetWidth;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const card of newlyEntered) card.classList.remove('entering');
        for (const card of newlyMorphed) card.classList.remove('morphing');
      });
    });
  }

  const label = root.getElementById('caption');
  const wasCaptionHidden = label.hidden;
  const stageSizeClass = maxSizeRank === 3 ? 'stage-card' : maxSizeRank === 2 ? 'stage-avatar' : maxSizeRank === 1 ? 'stage-pill' : '';
  const captionClasses = [stageSizeClass, stageSizeClass && side === 'left' ? 'stage-left' : ''].filter(Boolean).join(' ');
  label.textContent = '';
  if (caption) {
    const prefix = captionSpeaker ? `${captionSpeaker}: ` : '';
    if (prefix && caption.startsWith(prefix)) {
      const speakerSpan = document.createElement('span');
      speakerSpan.className = 'caption-speaker';
      if (captionAccent) speakerSpan.style.color = captionAccent;
      speakerSpan.textContent = prefix;
      label.append(speakerSpan, document.createTextNode(caption.slice(prefix.length)));
    } else {
      label.textContent = caption;
    }
    label.hidden = false;
    if (wasCaptionHidden && animate) {
      label.className = [captionClasses, 'entering'].filter(Boolean).join(' ');
      void label.offsetWidth;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => { label.className = captionClasses; });
      });
    } else {
      label.className = captionClasses;
    }
  } else {
    label.className = captionClasses;
    label.hidden = true;
  }

  const badge = root.getElementById('speed');
  badge.textContent = fit ? 'FAST FORWARD' : `${speed}× SPEED`;
  badge.hidden = !fit && speed === 1;
}

function isNavigationContextError(error) {
  const message = error?.message || '';
  return /Execution context was destroyed|Cannot find context|frame was detached/i.test(message);
}

/**
 * Stateful, navigation-resilient overlay controller for continuous video capture.
 * Re-attaches the Shadow DOM overlay automatically across full page navigations
 * while preserving the latest pointer position, presenter stage, caption, and speed badge.
 */
export function createVideoOverlay(page, initialPointer) {
  const state = {
    x: initialPointer.x,
    y: initialPointer.y,
    caption: '',
    captionSpeaker: '',
    captionAccent: '',
    speed: 1,
    fit: false,
    stage: { side: 'right', presenters: [] },
  };
  let closed = false;

  async function sync({ waitFrame = false, animate = true } = {}) {
    if (closed) return;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.evaluate(mountVideoOverlay, { ...state, animate });
        if (waitFrame) {
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        }
        return;
      } catch (error) {
        if (closed || !isNavigationContextError(error) || attempt === 2) throw error;
        await page.waitForLoadState('domcontentloaded').catch(() => {});
      }
    }
  }

  const onDomContentLoaded = () => { if (!closed) void sync({ animate: false }).catch(() => {}); };
  const onFrameNavigated = frame => { if (!closed && frame === page.mainFrame()) void sync({ animate: false }).catch(() => {}); };

  return {
    async install() {
      await page.addInitScript(({ fnSource, initial }) => {
        const mount = eval(`(${fnSource})`);
        const run = () => mount(initial);
        if (document.documentElement) run();
        else document.addEventListener('DOMContentLoaded', run, { once: true });
      }, { fnSource: mountVideoOverlay.toString(), initial: { ...state, animate: false } });
      page.on('domcontentloaded', onDomContentLoaded);
      page.on('framenavigated', onFrameNavigated);
      await sync({ waitFrame: true, animate: false });
    },
    setPointer(point) {
      if (Number.isFinite(point?.x) && Number.isFinite(point?.y)) {
        state.x = point.x;
        state.y = point.y;
      }
    },
    async setPresentation({ caption, captionSpeaker, captionAccent, speed, fitSeconds, stage }) {
      state.caption = caption || '';
      state.captionSpeaker = captionSpeaker || '';
      state.captionAccent = captionAccent || '';
      state.speed = speed ?? 1;
      state.fit = fitSeconds !== undefined;
      if (stage !== undefined) state.stage = stage;
      await sync({ waitFrame: true, animate: true });
    },
    async setCaption({ caption, captionSpeaker, captionAccent, speed, fitSeconds }) {
      state.caption = caption || '';
      state.captionSpeaker = captionSpeaker || '';
      state.captionAccent = captionAccent || '';
      state.speed = speed ?? 1;
      state.fit = fitSeconds !== undefined;
      await sync({ waitFrame: true, animate: true });
    },
    async ensure() {
      await sync({ waitFrame: false, animate: false });
    },
    dispose() {
      closed = true;
      page.off('domcontentloaded', onDomContentLoaded);
      page.off('framenavigated', onFrameNavigated);
    },
  };
}

export async function installVideoOverlay(page, pointer) {
  const overlay = createVideoOverlay(page, pointer);
  await overlay.install();
  return overlay;
}

export async function setVideoCaption(page, { caption, speed, fitSeconds }) {
  await page.evaluate(({ fnSource, next }) => {
    const mount = eval(`(${fnSource})`);
    const root = document.getElementById('__stop-motion-video')?.shadowRoot;
    const cursor = root?.getElementById('pointer');
    const x = cursor ? Number.parseFloat(cursor.style.left) || 80 : 80;
    const y = cursor ? Number.parseFloat(cursor.style.top) || 80 : 80;
    mount({ x, y, ...next });
  }, { fnSource: mountVideoOverlay.toString(), next: { caption: caption || '', speed: speed ?? 1, fit: fitSeconds !== undefined } });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}
