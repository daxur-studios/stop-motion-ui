/**
 * Installs before page scripts so a stepped recording can advance the app's own requestAnimationFrame loop.
 * Until recording starts everything runs natively. After that, only callbacks that belong to the app's loops
 * wait for a step: those requested earlier, from inside a held callback, or using a function already seen in one.
 * Recorder overlay and Playwright callbacks stay native, because holding those would deadlock capture.
 * Self-contained: Playwright serializes this function into the page.
 */
export function installPageFrames() {
  if (window.__stopMotionFrames) return;
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  const realNow = performance.now.bind(performance);
  const realDateNow = Date.now.bind(Date);
  const held = new Map();
  const loops = new WeakSet();
  let armed = false, stepping = false, virtualNow = 0, dateOffset = 0;

  // App code inside a stepped frame must see the same clock as its frame timestamp.
  performance.now = () => (stepping ? virtualNow : realNow());
  Date.now = () => (stepping ? Math.round(dateOffset + virtualNow) : realDateNow());

  window.requestAnimationFrame = callback => {
    if (typeof callback !== 'function') return request(callback);
    if (!armed || stepping) loops.add(callback);
    const id = request(time => {
      // Requested before recording started and only firing now: keep it for the next step.
      if (armed && loops.has(callback)) held.set(id, callback);
      // A new callback still runs natively, but on the stepped clock. An app that starts timing here continues in held frames.
      else callback(armed ? virtualNow : time);
    });
    if (armed && loops.has(callback)) {
      cancel(id);
      held.set(id, callback);
    }
    return id;
  };
  window.cancelAnimationFrame = id => { held.delete(id); cancel(id); };

  window.__stopMotionFrames = {
    /** Hold the app's loops from now on. Resolves once any already-requested frame has been collected. */
    arm() {
      if (armed) return undefined;
      armed = true;
      virtualNow = realNow();
      dateOffset = realDateNow() - virtualNow;
      return new Promise(resolve => request(() => request(() => resolve())));
    },
    /** A driver calling the engine directly owns the render loop. Keep async work on real time. */
    draw(dtMs, callback) {
      if (!armed || stepping) throw new Error('Expected a held page between frames');
      virtualNow += dtMs;
      stepping = true;
      try { return callback(virtualNow); }
      finally { stepping = false; }
    },
    /**
     * Run one frame of every held loop, exactly dtMs after the previous one. Browsers settle promise work between
     * callbacks, and frameworks rely on it: without the pause Angular counts every frame as one endless update (NG0103).
     */
    async step(dtMs) {
      virtualNow += dtMs;
      for (const [id, callback] of [...held]) {
        // An earlier callback in this frame may have cancelled this one.
        if (!held.delete(id)) continue;
        stepping = true;
        try { callback(virtualNow); } catch (error) { reportError(error); }
        finally { stepping = false; }
        await null;
      }
    },
  };
}

/** Hold the app's loops. Call before adding anything of the recorder's own to the page. */
export async function holdPageFrames(page) {
  await page.evaluate(() => window.__stopMotionFrames.arm());
}

/** Advance the page's held loops by one frame, holding them first after a navigation. */
export async function stepPageFrame(page, dtMs) {
  await page.evaluate(async dt => {
    await window.__stopMotionFrames.arm();
    await window.__stopMotionFrames.step(dt);
  }, dtMs);
}
