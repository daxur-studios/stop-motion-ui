/** Browser-rendered overlays need no platform font files or FFmpeg text escaping. */

function mountVideoOverlay({ x, y, pressed = false, stepped, pointerMoving = false, pointerScale = 1, caption, captionSpeaker, captionAccent, speed, fit, stage, animate = true }) {
  function unmountCard(card) {
    if (!card) return;
    clearTimeout(card.__leaveTimer);
    delete card.__stepLeave;
    const entry = card.__smCustomRenderer;
    if (entry?.handle?.unmount) {
      try { entry.handle.unmount(); } catch {}
    }
    card.__smCustomRenderer = null;
    const vid = card.querySelector('video.avatar-video');
    if (vid) {
      try { vid.pause(); } catch {}
    }
  }

  function createEngine(host, root) {
    let engineClosed = false;
    let rafId = 0;
    let pointerX = x;
    let pointerY = y;
    let isPointerMoving = Boolean(pointerMoving);
    let lastMoveAt = performance.now();
    let dwellMs = 400;
    let cursorVisible = false;
    let cursorHideTimer = 0;
    let cursorRevealSeq = 0;
    let activeTurn = null;
    let smoothedLevel = 0;
    let smoothedBands = [0, 0, 0, 0, 0];

    const cursorStage = root.getElementById('cursor-stage');
    const captionEl = root.getElementById('caption');

    function buildWavePath(level, bands, phase, amplitudeScale, freqCount) {
      const width = 120;
      const mid = 30;
      const step = 4;
      const amp = (1.5 + level * 20) * amplitudeScale;
      const points = [];
      for (let px = 0; px <= width; px += step) {
        const u = px / width;
        const windowEnv = Math.sin(Math.PI * u);
        const bLow = bands[1] ?? level;
        const bMid = bands[2] ?? level;
        const bHigh = bands[3] ?? level;
        const harmonic =
          Math.sin(u * Math.PI * freqCount + phase) * (0.55 + bMid * 0.45) +
          0.42 * Math.sin(u * Math.PI * (freqCount * 1.9) - phase * 1.35) * (0.4 + bHigh * 0.6) +
          0.25 * Math.cos(u * Math.PI * 1.5 + phase * 0.65) * (0.3 + bLow * 0.7);
        const py = mid + harmonic * amp * windowEnv;
        points.push(`${px === 0 ? 'M' : 'L'}${px} ${py.toFixed(2)}`);
      }
      return points.join(' ');
    }

    function positionCursorStage() {
      const vw = window.innerWidth || document.documentElement.clientWidth || 1280;
      const vh = window.innerHeight || document.documentElement.clientHeight || 720;
      const w = cursorStage.offsetWidth || 160;
      const h = cursorStage.offsetHeight || 54;
      const margin = 16;
      const left = Math.round(Math.max(margin, Math.min(vw - w - margin, pointerX - w / 2)));
      let maxBottom = vh - margin;
      if (captionEl && !captionEl.hidden) {
        const capRect = captionEl.getBoundingClientRect();
        if (capRect.height > 0 && capRect.top > margin + h) {
          maxBottom = Math.min(maxBottom, capRect.top - 12);
        }
      }
      let top = Math.round(pointerY + 38);
      if (top + h > maxBottom) {
        const flipped = Math.round(pointerY - h - 18);
        if (flipped >= margin) top = flipped;
        else top = Math.round(Math.max(margin, vh - h - margin));
      }
      cursorStage.style.left = `${left}px`;
      cursorStage.style.top = `${top}px`;
    }

    function updateCursorStageVisibility(forceImmediate = false) {
      const hasCursorPresenters = cursorStage.querySelectorAll('.presenter:not(.leaving):not([data-leaving-pending="1"])').length > 0;
      if (!hasCursorPresenters || isPointerMoving) {
        cursorRevealSeq++;
        if (cursorVisible || !cursorStage.hidden) {
          cursorVisible = false;
          cursorStage.classList.add('cursor-hidden');
          clearTimeout(cursorHideTimer);
          if (forceImmediate) {
            cursorStage.hidden = true;
          } else {
            cursorHideTimer = setTimeout(() => {
              if (!cursorVisible) cursorStage.hidden = true;
            }, 250);
          }
        }
        return;
      }

      const restedMs = performance.now() - lastMoveAt;
      if (restedMs < dwellMs) {
        return;
      }

      if (!cursorVisible) {
        cursorVisible = true;
        clearTimeout(cursorHideTimer);
        cursorStage.classList.add('cursor-hidden');
        cursorStage.hidden = false;
        positionCursorStage();
        if (forceImmediate) {
          cursorStage.classList.remove('cursor-hidden');
        } else {
          const seq = ++cursorRevealSeq;
          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              if (!engineClosed && cursorVisible && seq === cursorRevealSeq) {
                positionCursorStage();
                cursorStage.classList.remove('cursor-hidden');
              }
            });
          });
        }
      }
    }

    function updateCards(now) {
      const elapsedMs = activeTurn ? Math.max(0, Date.now() - (activeTurn.startedAtEpoch || Date.now())) : 0;
      let targetLevel = 0;
      let targetBands = [0, 0, 0, 0, 0];

      if (activeTurn && activeTurn.speakerId) {
        const env = activeTurn.envelope;
        if (env && Array.isArray(env.levels) && env.levels.length > 0) {
          const rate = env.rate || 30;
          const idx = Math.floor((elapsedMs / 1000) * rate);
          if (idx >= 0 && idx < env.levels.length) {
            targetLevel = (env.levels[idx] || 0) / 100;
            const rawBands = env.bands?.[idx];
            if (Array.isArray(rawBands) && rawBands.length > 0) {
              targetBands = [0, 1, 2, 3, 4].map(i => (rawBands[i] ?? Math.round(targetLevel * 100)) / 100);
            } else {
              targetBands = [targetLevel, targetLevel, targetLevel, targetLevel, targetLevel];
            }
          }
        } else if (!activeTurn.durationMs || elapsedMs <= activeTurn.durationMs) {
          const t = elapsedMs / 1000;
          targetLevel = 0.26 + 0.14 * Math.sin(t * 7.5);
          targetBands = [0, 1, 2, 3, 4].map(i => Math.max(0.08, Math.min(0.85, targetLevel + 0.14 * Math.sin(t * (5 + i * 1.9) + i))));
        }
      }

      const alphaLevel = targetLevel > smoothedLevel ? 0.5 : 0.28;
      smoothedLevel += (targetLevel - smoothedLevel) * alphaLevel;
      for (let i = 0; i < 5; i++) {
        const alphaBand = targetBands[i] > smoothedBands[i] ? 0.52 : 0.28;
        smoothedBands[i] += (targetBands[i] - smoothedBands[i]) * alphaBand;
      }

      const phase = now / 170;
      const cards = root.querySelectorAll('.presenter');
      for (const card of cards) {
        const isSpeaking = card.dataset.state === 'speaking' && !card.classList.contains('leaving');
        const level = isSpeaking ? smoothedLevel : smoothedLevel * 0.06;
        const bands = isSpeaking ? smoothedBands : [0, 0, 0, 0, 0];
        const size = card.dataset.size || 'card';

        const frame = card.querySelector('.avatar-frame');
        const vizKind = frame?.dataset.visualKind || '';

        if (vizKind === 'visualizer:orb') {
          const halo = frame.querySelector('.viz-orb-halo');
          const outer = frame.querySelector('.viz-orb-ring-outer');
          const inner = frame.querySelector('.viz-orb-ring-inner');
          const core = frame.querySelector('.viz-orb-core');
          const breathe = isSpeaking ? 0.04 * Math.sin(phase * 0.8) : 0.02 * Math.sin(phase * 0.4);
          if (halo) {
            halo.style.transform = `scale(${(0.84 + level * 0.44 + breathe).toFixed(3)})`;
            halo.style.opacity = (isSpeaking ? 0.35 + level * 0.55 : 0.16).toFixed(3);
          }
          if (outer) {
            outer.style.transform = `scale(${(0.86 + level * 0.28 + bands[1] * 0.12).toFixed(3)})`;
            outer.style.opacity = (isSpeaking ? 0.38 + level * 0.5 : 0.18).toFixed(3);
          }
          if (inner) {
            inner.style.transform = `scale(${(0.84 + level * 0.22 + bands[3] * 0.08).toFixed(3)})`;
            inner.style.opacity = (isSpeaking ? 0.55 + level * 0.4 : 0.28).toFixed(3);
          }
          if (core) {
            core.style.transform = `scale(${(0.76 + level * 0.34 + breathe).toFixed(3)})`;
            core.style.filter = `brightness(${(isSpeaking ? 1 + level * 0.35 : 0.8).toFixed(3)})`;
          }
        } else if (vizKind === 'visualizer:bars') {
          const bars = frame.querySelectorAll('.viz-bar');
          const weights9 = [
            bands[4] * 0.72,
            bands[2] * 0.84,
            bands[1] * 0.94,
            bands[0],
            Math.max(level, bands[2]),
            bands[0],
            bands[1] * 0.94,
            bands[2] * 0.84,
            bands[4] * 0.72,
          ];
          const weights5 = [bands[0] * 0.85, bands[1], Math.max(level, bands[2]), bands[3], bands[4] * 0.88];
          const weights = bars.length >= 9 ? weights9 : weights5;
          for (let i = 0; i < bars.length; i++) {
            const v = isSpeaking ? Math.max(0.12, Math.min(1, weights[i] ?? level)) : 0.1;
            bars[i].style.height = `${Math.round(v * 100)}%`;
            bars[i].style.opacity = (isSpeaking ? 0.5 + v * 0.5 : 0.3).toFixed(3);
          }
        } else if (vizKind === 'visualizer:wave') {
          const glow = frame.querySelector('.wave-glow');
          const back = frame.querySelector('.wave-back');
          const main = frame.querySelector('.wave-main');
          const waveLevel = isSpeaking ? Math.max(0.06, level) : 0.015;
          if (glow) glow.setAttribute('d', buildWavePath(waveLevel, bands, phase * 1.1, 1.08, 3.2));
          if (back) back.setAttribute('d', buildWavePath(waveLevel, bands, phase * 1.55 + 1.4, 0.78, 4.1));
          if (main) main.setAttribute('d', buildWavePath(waveLevel, bands, phase * 1.1, 1.0, 3.2));
        } else if (vizKind === 'renderer') {
          const customEntry = card.__smCustomRenderer;
          if (customEntry?.handle?.update) {
            const durationMs = activeTurn?.durationMs || 0;
            const progress = isSpeaking && durationMs > 0 ? Math.min(1, elapsedMs / durationMs) : (isSpeaking ? 0 : 1);
            try {
              customEntry.handle.update({
                container: customEntry.container,
                speaker: customEntry.speaker,
                size,
                state: isSpeaking ? 'speaking' : 'idle',
                level,
                bands: [...bands],
                elapsedMs: isSpeaking ? elapsedMs : 0,
                durationMs,
                progress,
                text: activeTurn?.text || '',
              });
            } catch {}
          }
        }

        const metaWave = card.querySelector('.wave');
        if (metaWave && !metaWave.hidden) {
          const spans = metaWave.children;
          for (let i = 0; i < spans.length; i++) {
            const b = bands[i % 5] ?? level;
            const h = isSpeaking ? Math.round(4 + b * (size === 'card' ? 16 : 12)) : 4;
            spans[i].style.height = `${h}px`;
            spans[i].style.opacity = isSpeaking ? (0.45 + b * 0.55).toFixed(2) : '0.35';
          }
        }
      }
    }

    function tick(now) {
      if (engineClosed || !host.isConnected) {
        engineClosed = true;
        return;
      }
      updateCursorStageVisibility(false);
      updateCards(now);
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);

    return {
      setPointer(nx, ny) {
        if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
        const moved = Math.hypot(nx - pointerX, ny - pointerY) > 2;
        pointerX = nx;
        pointerY = ny;
        if (moved) {
          lastMoveAt = performance.now();
          updateCursorStageVisibility(false);
        }
      },
      setPointerMoving(moving) {
        const nextMoving = Boolean(moving);
        if (nextMoving === isPointerMoving) return;
        isPointerMoving = nextMoving;
        if (!nextMoving) {
          lastMoveAt = performance.now();
        }
        updateCursorStageVisibility(false);
      },
      configure({ activeTurn: nextTurn, cursorDwellMs, animateCursor = true }) {
        if (Number.isFinite(cursorDwellMs)) dwellMs = Math.max(0, cursorDwellMs);
        if (nextTurn?.seq !== activeTurn?.seq) {
          activeTurn = nextTurn || null;
          if (!activeTurn) {
            smoothedLevel = 0;
            smoothedBands = [0, 0, 0, 0, 0];
          }
        } else if (nextTurn) {
          activeTurn = nextTurn;
        } else {
          activeTurn = null;
        }
        updateCursorStageVisibility(!animateCursor);
        updateCards(performance.now());
      },
      getActiveTurn() {
        return activeTurn;
      },
      getEnvelopeSample() {
        const elapsedMs = activeTurn ? Math.max(0, Date.now() - (activeTurn.startedAtEpoch || Date.now())) : 0;
        const env = activeTurn?.envelope;
        let targetLevel = 0;
        let targetBands = [0, 0, 0, 0, 0];
        if (env && Array.isArray(env.levels) && env.levels.length > 0) {
          const idx = Math.floor((elapsedMs / 1000) * (env.rate || 30));
          if (idx >= 0 && idx < env.levels.length) {
            targetLevel = (env.levels[idx] || 0) / 100;
            const rawBands = env.bands?.[idx];
            if (Array.isArray(rawBands)) {
              targetBands = [0, 1, 2, 3, 4].map(i => (rawBands[i] ?? Math.round(targetLevel * 100)) / 100);
            }
          }
        }
        return { level: targetLevel, bands: targetBands, elapsedMs };
      },
      stop() {
        engineClosed = true;
        cancelAnimationFrame(rafId);
        clearTimeout(cursorHideTimer);
        for (const card of root.querySelectorAll('.presenter')) {
          unmountCard(card);
        }
      },
    };
  }

  let host = document.getElementById('__stop-motion-video');
  if (!host) {
    if (!document.documentElement) return;
    host = document.createElement('div');
    host.id = '__stop-motion-video';
    host.style.cssText = 'position:fixed;inset:0;margin:0;padding:0;border:none;width:100%;height:100%;overflow:visible;background:transparent;pointer-events:none!important;z-index:2147483647';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      :host{pointer-events:none!important;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;interpolate-size:allow-keywords}
      *{box-sizing:border-box}
      #pointer{position:absolute;transform-origin:0 0;z-index:30;width:24px;height:30px;overflow:visible;fill:white;stroke:black;stroke-width:2;stroke-linejoin:round}
      #pointer.pressed{fill:#a9e7a6}
      #press{position:absolute;z-index:29;width:42px;height:42px;transform:translate(-50%,-50%);border-radius:50%;background:#a2ff8c55;border:3px solid #a2ff8c;box-shadow:0 0 0 2px #071421,inset 0 0 0 1px #071421}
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
      #cursor-stage{position:fixed;z-index:25;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:10px;opacity:1;transform:translateY(0) scale(1);transform-origin:top center;will-change:transform,opacity;transition:opacity .26s cubic-bezier(0.16,1,0.3,1),transform .3s cubic-bezier(0.16,1,0.3,1)}
      #cursor-stage.cursor-hidden{opacity:0;transform:translateY(10px) scale(0.9)}
      #cursor-stage .presenter{transform-origin:top center}
      .presenter{--accent:#38bdf8;position:relative;display:flex;background:rgba(15,21,34,0.9);border:1.5px solid rgba(148,163,184,0.24);color:#f8fafc;box-shadow:0 14px 36px rgba(0,0,0,0.45);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);overflow:hidden;will-change:transform,opacity;transform-origin:bottom right;transition:transform .52s cubic-bezier(0.16,1,0.3,1),opacity .44s cubic-bezier(0.16,1,0.3,1),width .42s cubic-bezier(0.16,1,0.3,1),padding .42s cubic-bezier(0.16,1,0.3,1),border-radius .42s cubic-bezier(0.16,1,0.3,1),border-color .36s ease,box-shadow .36s ease}
      #stage.left .presenter{transform-origin:bottom left}
      .presenter.active{border-color:var(--accent);box-shadow:0 0 0 1px color-mix(in srgb,var(--accent) 55%,transparent),0 0 26px color-mix(in srgb,var(--accent) 34%,transparent),0 14px 36px rgba(0,0,0,0.48);opacity:1;transform:translateY(0) scale(1)}
      .presenter.idle{opacity:0.68;transform:translateY(0) scale(0.94);border-color:rgba(148,163,184,0.22);box-shadow:0 10px 24px rgba(0,0,0,0.34)}
      .presenter.entering{opacity:0;transform:translateY(34px) scale(0.88);transition:none}
      .presenter.morphing{opacity:0.5;transform:translateY(12px) scale(0.9);transition:none}
      .presenter.leaving{opacity:0;transform:translateY(28px) scale(0.9);transition:transform .48s cubic-bezier(0.4,0,0.2,1),opacity .44s cubic-bezier(0.4,0,0.2,1)}
      .presenter.size-pill{flex-direction:row;align-items:center;gap:10px;padding:7px 14px 7px 8px;border-radius:999px;min-height:50px}
      .presenter.size-avatar{flex-direction:column;align-items:center;gap:8px;padding:12px 14px;border-radius:18px;width:136px}
      .presenter.size-card{flex-direction:column;align-items:stretch;width:248px;border-radius:20px;padding:14px 14px 12px}
      .avatar-frame{position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;background:radial-gradient(circle at 30% 25%,color-mix(in srgb,var(--accent) 32%,#1e293b),#0b1120);transition:width .34s cubic-bezier(0.22,1,0.36,1),height .34s cubic-bezier(0.22,1,0.36,1),border-radius .34s cubic-bezier(0.22,1,0.36,1)}
      .size-pill .avatar-frame{width:34px;height:34px;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 60%,rgba(255,255,255,0.2))}
      .size-avatar .avatar-frame{width:76px;height:76px;border-radius:50%;border:2px solid color-mix(in srgb,var(--accent) 65%,rgba(255,255,255,0.18))}
      .size-card .avatar-frame{width:100%;height:156px;border-radius:14px;border:1px solid rgba(255,255,255,0.08)}
      .avatar-img,.avatar-video{width:100%;height:100%;object-fit:cover;display:block}
      .avatar-custom{width:100%;height:100%;position:relative;display:flex;align-items:center;justify-content:center}
      .avatar-initials{position:relative;z-index:1;font-weight:700;color:#f8fafc;letter-spacing:0.04em;user-select:none}
      .avatar-ring{position:absolute;inset:14%;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 34%,rgba(255,255,255,0.12));pointer-events:none}
      .size-pill .avatar-ring{display:none}
      .size-pill .avatar-initials{font-size:13px}
      .size-avatar .avatar-initials{font-size:26px}
      .size-card .avatar-initials{font-size:46px}
      .viz-orb{position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center}
      .viz-orb-halo{position:absolute;width:72%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--accent) 68%,transparent),transparent 72%);filter:blur(6px);will-change:transform,opacity}
      .size-pill .viz-orb-halo{width:90%;filter:blur(3px)}
      .viz-orb-ring-outer{position:absolute;width:68%;aspect-ratio:1;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 55%,transparent);will-change:transform,opacity}
      .viz-orb-ring-inner{position:absolute;width:52%;aspect-ratio:1;border-radius:50%;border:1.5px solid color-mix(in srgb,var(--accent) 78%,rgba(255,255,255,0.45));will-change:transform,opacity}
      .viz-orb-core{position:relative;z-index:1;width:38%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 30%,#ffffff,var(--accent) 52%,color-mix(in srgb,var(--accent) 40%,#0f172a));box-shadow:0 0 18px color-mix(in srgb,var(--accent) 70%,transparent);will-change:transform,filter}
      .size-pill .viz-orb-core{width:54%}
      .size-pill .viz-orb-ring-outer{width:84%}
      .size-pill .viz-orb-ring-inner{width:68%}
      .size-card .viz-orb-halo{width:118px;height:118px}
      .size-card .viz-orb-ring-outer{width:110px;height:110px}
      .size-card .viz-orb-ring-inner{width:84px;height:84px}
      .size-card .viz-orb-core{width:60px;height:60px}
      .viz-bars{width:76%;height:62%;display:flex;align-items:center;justify-content:center;gap:4px}
      .size-pill .viz-bars{width:74%;height:66%;gap:2px}
      .size-card .viz-bars{width:78%;height:66%;gap:7px}
      .viz-bar{flex:1;max-width:11px;min-height:10%;border-radius:999px;background:linear-gradient(to top,color-mix(in srgb,var(--accent) 65%,#0f172a),var(--accent),#f8fafc);box-shadow:0 0 10px color-mix(in srgb,var(--accent) 45%,transparent);will-change:height,opacity}
      .size-pill .viz-bar{max-width:3px}
      .viz-wave{width:88%;height:72%;display:block;overflow:visible}
      .size-pill .viz-wave{width:92%;height:78%}
      .wave-glow{fill:none;stroke:var(--accent);stroke-opacity:0.32;stroke-width:6;stroke-linecap:round;stroke-linejoin:round}
      .wave-back{fill:none;stroke:var(--accent);stroke-opacity:0.62;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
      .wave-main{fill:none;stroke:#f8fafc;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 6px var(--accent))}
      .size-pill .wave-glow{stroke-width:4}
      .size-pill .wave-main{stroke-width:2.6}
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
      .presenter.idle .wave{display:none}
      @media (max-width:760px){
        #caption{font-size:15px;padding:9px 14px}
        #caption.stage-card{right:210px;max-width:calc(100% - 234px)}
        .presenter.size-card{width:176px;padding:10px}
        .size-card .avatar-frame{height:106px}
      }
      [hidden]{display:none!important}
    </style><div id="press" hidden></div><svg id="pointer" viewBox="0 0 24 30" aria-hidden="true">
      <path d="M0 0V24L6 18L11 28L16 25.5L11 16H20Z"/>
    </svg><div id="stage" hidden></div><div id="cursor-stage" class="cursor-hidden" hidden></div><div id="caption" hidden></div><div id="speed" hidden></div>`;
    document.documentElement.append(host);
    const cursor = root.getElementById('pointer');
    const press = root.getElementById('press');
    const engine = createEngine(host, root);
    host.__smEngine = engine;
    const listeners = new AbortController();
    host.__smListeners = listeners;
    const capture = { capture: true, signal: listeners.signal };
    host.__smPointer = ({ x, y, pressed }) => {
      if (x !== undefined) {
        press.style.left = cursor.style.left = `${x}px`;
        press.style.top = cursor.style.top = `${y}px`;
        engine.setPointer(x, y);
      }
      if (pressed !== undefined) {
        cursor.classList.toggle('pressed', pressed);
        press.hidden = !pressed;
      }
    };
    document.addEventListener('pointermove', e => host.__smPointer({ x: e.clientX, y: e.clientY }), capture);
    document.addEventListener('pointerdown', () => {
      host.__smPointer({ pressed: true });
      engine.setPointerMoving(true);
    }, capture);
    const release = () => host.__smPointer({ pressed: false });
    document.addEventListener('pointerup', release, capture);
    document.addEventListener('pointercancel', release, capture);
    // A native modal paints above every z-index. Keep the pointer and cues
    // together in a non-interactive manual popover while a dialog is open.
    const aboveModal = () => {
      if (!host.isConnected) return;
      if (document.querySelector('dialog:modal')) {
        if (host.matches(':popover-open')) host.hidePopover();
        host.popover = 'manual';
        host.showPopover();
      } else host.removeAttribute('popover');
    };
    const dialogs = new MutationObserver(records => {
      if (records.some(r => r.target instanceof HTMLDialogElement)) aboveModal();
    });
    dialogs.observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
    listeners.signal.addEventListener('abort', () => dialogs.disconnect());
    aboveModal();
  }
  const root = host.shadowRoot;
  if (!root) return;
  const engine = host.__smEngine;
  const cursor = root.getElementById('pointer');
  host.__smPointer({ x, y, pressed });
  cursor.style.scale = String(pointerScale);
  engine?.setPointerMoving(pointerMoving);

  const stageEl = root.getElementById('stage');
  const cursorStageEl = root.getElementById('cursor-stage');
  const allPresenters = Array.isArray(stage?.presenters) ? stage.presenters : [];
  const cornerPresenters = [];
  const cursorPresenters = [];
  for (const p of allPresenters) {
    if (p.anchor === 'cursor') cursorPresenters.push(p);
    else cornerPresenters.push(p);
  }

  const side = stage?.side === 'left' ? 'left' : 'right';
  stageEl.className = side === 'left' ? 'left' : '';

  const newlyEntered = [];
  const newlyMorphed = [];
  const newlyLeaving = [];
  const sizeRank = { pill: 1, avatar: 2, card: 3 };
  let maxCornerSizeRank = 0;

  function renderFrameVisual(card, p, size) {
    const frame = card.querySelector('.avatar-frame');
    const initialsText = (() => {
      const parts = String(p.name || '?').trim().split(/\s+/);
      return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : parts[0].slice(0, 2)).toUpperCase();
    })();
    let visualKey = '';
    let visualKind = 'initials';
    if (p.rendererSource) {
      visualKind = 'renderer';
      visualKey = `renderer:${p.rendererSource}`;
    } else if (p.video) {
      visualKind = 'video';
      visualKey = `video:${p.video}`;
    } else if (p.visualizer) {
      visualKind = `visualizer:${p.visualizer}`;
      visualKey = `visualizer:${p.visualizer}:${size === 'card' ? '9' : '5'}`;
    } else if (p.image) {
      visualKind = 'image';
      visualKey = `image:${p.image}`;
    } else {
      visualKind = 'initials';
      visualKey = `initials:${initialsText}`;
    }

    if (frame.dataset.renderedVisual !== visualKey) {
      const prevEntry = card.__smCustomRenderer;
      if (prevEntry?.handle?.unmount) {
        try { prevEntry.handle.unmount(); } catch {}
      }
      card.__smCustomRenderer = null;
      frame.textContent = '';
      frame.dataset.visualKind = visualKind;
      frame.dataset.renderedVisual = visualKey;

      if (visualKind === 'renderer') {
        const container = document.createElement('div');
        container.className = 'avatar-custom';
        frame.append(container);
        const mountFn = eval(`(${p.rendererSource})`);
        if (typeof mountFn === 'function') {
          const sample = engine?.getEnvelopeSample?.() || { level: 0, bands: [0, 0, 0, 0, 0], elapsedMs: 0 };
          const turn = engine?.getActiveTurn?.();
          const ctx = {
            container,
            speaker: {
              id: String(p.id || ''),
              name: p.name || '',
              ...(p.role ? { role: p.role } : {}),
              accent: p.accent || '#38bdf8',
            },
            size,
            state: p.active ? 'speaking' : 'idle',
            level: p.active ? sample.level : 0,
            bands: p.active ? [...sample.bands] : [0, 0, 0, 0, 0],
            elapsedMs: p.active ? sample.elapsedMs : 0,
            durationMs: turn?.durationMs || 0,
            progress: 0,
            text: turn?.text || '',
          };
          const rawHandle = mountFn(ctx);
          const handle = typeof rawHandle === 'function'
            ? { unmount: rawHandle }
            : (rawHandle && typeof rawHandle === 'object' ? rawHandle : {});
          card.__smCustomRenderer = {
            container,
            speaker: ctx.speaker,
            handle: {
              update: typeof handle.update === 'function' ? handle.update.bind(handle) : null,
              unmount: typeof handle.unmount === 'function' ? handle.unmount.bind(handle) : null,
            },
          };
        }
      } else if (visualKind === 'video') {
        const vid = document.createElement('video');
        vid.className = 'avatar-video';
        vid.src = p.video;
        vid.muted = true;
        vid.defaultMuted = true;
        vid.loop = true;
        vid.playsInline = true;
        vid.preload = 'auto';
        frame.append(vid);
      } else if (p.visualizer === 'orb') {
        const orb = document.createElement('div');
        orb.className = 'viz-orb';
        const halo = document.createElement('span');
        halo.className = 'viz-orb-halo';
        const outer = document.createElement('span');
        outer.className = 'viz-orb-ring-outer';
        const inner = document.createElement('span');
        inner.className = 'viz-orb-ring-inner';
        const core = document.createElement('span');
        core.className = 'viz-orb-core';
        orb.append(halo, outer, inner, core);
        frame.append(orb);
      } else if (p.visualizer === 'bars') {
        const bars = document.createElement('div');
        bars.className = 'viz-bars';
        const count = size === 'card' ? 9 : 5;
        for (let i = 0; i < count; i++) {
          const bar = document.createElement('span');
          bar.className = 'viz-bar';
          bars.append(bar);
        }
        frame.append(bars);
      } else if (p.visualizer === 'wave') {
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(svgNS, 'svg');
        svg.setAttribute('class', 'viz-wave');
        svg.setAttribute('viewBox', '0 0 120 60');
        svg.setAttribute('preserveAspectRatio', 'none');
        for (const cls of ['wave-glow', 'wave-back', 'wave-main']) {
          const pathEl = document.createElementNS(svgNS, 'path');
          pathEl.setAttribute('class', cls);
          pathEl.setAttribute('d', 'M0 30 L120 30');
          svg.append(pathEl);
        }
        frame.append(svg);
      } else if (visualKind === 'image') {
        const img = document.createElement('img');
        img.className = 'avatar-img';
        img.src = p.image;
        img.alt = p.name || '';
        frame.append(img);
      } else {
        const ring = document.createElement('span');
        ring.className = 'avatar-ring';
        const initials = document.createElement('span');
        initials.className = 'avatar-initials';
        initials.textContent = initialsText;
        frame.append(ring, initials);
      }
    }

    if (visualKind === 'video') {
      const vid = frame.querySelector('video.avatar-video');
      if (vid) {
        if (p.active) {
          if (vid.paused) void vid.play().catch(() => {});
        } else if (!vid.paused) {
          vid.pause();
        }
      }
    }
    return visualKind;
  }

  function reconcileContainer(container, items, { manageHidden, countSizeRank }) {
    const existingById = new Map();
    for (const el of container.querySelectorAll('.presenter')) {
      const key = el.dataset.speaker || '';
      if (key) existingById.set(key, el);
    }

    const nextIds = new Set(items.map(p => String(p.id || '')));
    for (const [id, el] of existingById.entries()) {
      if (nextIds.has(id)) continue;
      if (animate) {
        if (!el.classList.contains('leaving') && el.dataset.leavingPending !== '1') {
          el.dataset.leavingPending = '1';
          newlyLeaving.push({ el, container, manageHidden });
        }
      } else {
        unmountCard(el);
        el.remove();
      }
    }

    if (manageHidden) {
      if (items.length > 0) container.hidden = false;
      else if (!animate || container.querySelectorAll('.presenter').length === 0) container.hidden = true;
    }

    for (const p of items) {
      const speakerId = String(p.id || '');
      const size = p.size === 'pill' || p.size === 'avatar' || p.size === 'card' ? p.size : 'card';
      if (countSizeRank && sizeRank[size] > maxCornerSizeRank) maxCornerSizeRank = sizeRank[size];

      let card = existingById.get(speakerId);
      const isNew = !card;
      const prevSize = card?.dataset.size || '';
      const sizeChanged = !isNew && prevSize && prevSize !== size;
      if (card) {
        clearTimeout(card.__leaveTimer);
        delete card.__stepLeave;
        delete card.dataset.leavingPending;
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
      if (isNew && animate && manageHidden) card.className = `${baseClasses} entering`;
      else if (sizeChanged && animate && manageHidden) card.className = `${baseClasses} morphing`;
      else card.className = baseClasses;
      card.dataset.size = size;
      card.dataset.state = p.active ? 'speaking' : 'idle';
      if (p.accent) card.style.setProperty('--accent', p.accent);
      else card.style.removeProperty('--accent');

      const visualKind = renderFrameVisual(card, p, size);

      const meta = card.querySelector('.meta');
      const wave = card.querySelector('.wave');
      const badge = card.querySelector('.badge');
      const hideMetaWave = visualKind.startsWith('visualizer:') || visualKind === 'renderer';
      wave.hidden = hideMetaWave;
      if (!hideMetaWave) {
        const barCount = size === 'card' ? 9 : 5;
        if (wave.children.length !== barCount) {
          wave.textContent = '';
          for (let i = 0; i < barCount; i++) wave.append(document.createElement('span'));
        }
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

      container.append(card);
      if (isNew && animate && manageHidden) newlyEntered.push(card);
      else if (sizeChanged && animate && manageHidden) newlyMorphed.push(card);
    }
  }

  reconcileContainer(stageEl, cornerPresenters, { manageHidden: true, countSizeRank: true });
  reconcileContainer(cursorStageEl, cursorPresenters, { manageHidden: false, countSizeRank: false });

  if (newlyEntered.length > 0 || newlyMorphed.length > 0 || newlyLeaving.length > 0) {
    void stageEl.offsetWidth;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const card of newlyEntered) card.classList.remove('entering');
        for (const card of newlyMorphed) card.classList.remove('morphing');
        for (const item of newlyLeaving) {
          if (item.el.dataset.leavingPending !== '1' || !item.el.isConnected) continue;
          delete item.el.dataset.leavingPending;
          item.el.classList.add('leaving');
          const delay = item.manageHidden ? 560 : 300;
          const finish = () => {
            unmountCard(item.el);
            item.el.remove();
            if (item.manageHidden && item.container.querySelectorAll('.presenter').length === 0) item.container.hidden = true;
          };
          if (stepped) {
            let remaining = delay;
            item.el.__stepLeave = dt => {
              remaining -= dt;
              if (remaining <= 0) finish();
            };
          } else item.el.__leaveTimer = setTimeout(finish, delay);
        }
      });
    });
  }

  const label = root.getElementById('caption');
  const wasCaptionHidden = label.hidden;
  const stageSizeClass = maxCornerSizeRank === 3 ? 'stage-card' : maxCornerSizeRank === 2 ? 'stage-avatar' : maxCornerSizeRank === 1 ? 'stage-pill' : '';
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

  engine?.configure({
    activeTurn: stage?.activeTurn || null,
    cursorDwellMs: stage?.cursorDwellMs,
    animateCursor: animate,
  });
}

export function isNavigationContextError(error) {
  const message = error?.message || '';
  return /Execution context was destroyed|Cannot find context|frame was detached/i.test(message);
}

/**
 * Stateful, navigation-resilient overlay controller for continuous video capture.
 * Re-attaches the Shadow DOM overlay automatically across full page navigations
 * while preserving the latest pointer position, presenter stage, caption, and speed badge.
 */
export function createVideoOverlay(page, initialPointer, { borrowed = false, pointerPop, stepped = false } = {}) {
  const state = {
    stepped,
    pointerScale: pointerPop ? 0 : 1,
    x: initialPointer.x,
    y: initialPointer.y,
    pointerMoving: false,
    pressed: false,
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
      // Init scripts can outlive a borrowed page's recording. On that path
      // use only the removable navigation listeners and the initial sync.
      if (!borrowed) await page.addInitScript(({ fnSource, initial }) => {
        if (window !== window.top) return;
        const mount = eval(`(${fnSource})`);
        const run = () => mount(initial);
        if (document.documentElement) run();
        else document.addEventListener('DOMContentLoaded', run, { once: true });
      }, { fnSource: mountVideoOverlay.toString(), initial: { ...state, animate: false } });
      page.on('domcontentloaded', onDomContentLoaded);
      page.on('framenavigated', onFrameNavigated);
      await sync({ waitFrame: true, animate: false });
    },
    // Input inside an iframe never bubbles to the top document. Paint in
    // viewport coordinates before taking the sample, including the press ring.
    async paintPointer(change) {
      Object.assign(state, change);
      if (closed) return;
      try {
        const painted = await page.evaluate(update => {
          const host = document.getElementById('__stop-motion-video');
          if (!host?.__smPointer) return false;
          host.__smPointer(update);
          return true;
        }, change);
        if (painted) return;
      } catch (error) {
        if (!isNavigationContextError(error)) throw error;
        await page.waitForLoadState('domcontentloaded');
      }
      await sync({ animate: false });
    },
    async setPointerMoving(moving) {
      state.pointerMoving = Boolean(moving);
      if (closed) return;
      await page.evaluate(isMoving => {
        const engine = document.getElementById('__stop-motion-video')?.__smEngine;
        engine?.setPointerMoving(isMoving);
      }, state.pointerMoving).catch(() => {});
    },
    /** Scale the pointer in or out around its tip. A stepped recorder advances the paused animation itself. */
    async popPointer(show, ms, stepped) {
      const size = pointerPop.size;
      state.pointerScale = show ? size : 0;
      if (closed) return;
      await page.evaluate(({ show, size, ms, stepped }) => {
        const cursor = document.getElementById('__stop-motion-video')?.shadowRoot?.getElementById('pointer');
        if (!cursor) return;
        const now = getComputedStyle(cursor).scale;
        const from = now === 'none' ? 1 : Number(now);
        cursor.__smPop?.cancel();
        cursor.style.scale = String(show ? size : 0);
        const pop = cursor.__smPop = cursor.animate(show
          ? [{ scale: from, easing: 'ease-out' }, { scale: size * 1.4, offset: 0.6, easing: 'ease-in-out' }, { scale: size }]
          : [{ scale: from, easing: 'ease-out' }, { scale: from * 1.2, offset: 0.35, easing: 'ease-in' }, { scale: 0 }], { duration: ms });
        if (stepped) pop.pause();
      }, { show, size, ms, stepped });
    },
    async stepPointerPop(dtMs) {
      if (closed) return;
      await page.evaluate(dt => {
        const pop = document.getElementById('__stop-motion-video')?.shadowRoot?.getElementById('pointer')?.__smPop;
        if (pop?.playState === 'paused') pop.currentTime += dt;
      }, dtMs);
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
    async dispose() {
      closed = true;
      page.off('domcontentloaded', onDomContentLoaded);
      page.off('framenavigated', onFrameNavigated);
      await page.evaluate(() => {
        const host = document.getElementById('__stop-motion-video');
        if (!host?.__smEngine) return;
        host.__smListeners?.abort();
        try { host.__smEngine.stop(); } finally { host.remove(); }
      }).catch(() => {});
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
