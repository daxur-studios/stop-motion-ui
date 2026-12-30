import { glideMs } from './paced-mouse.mjs';

// Keep locators, callbacks and presentation settings out of the serialized segments.
// The CLI imports the recipe through tsx, which loads its own copy of this module.
export const guided = Symbol.for('@daxur-studios/stop-motion-ui/guidedSteps');

function timing(step) {
  const values = { leadMs: 200, hoverMs: step.drag ? 670 : 360, dropMs: 650, resultMs: 650, readMs: 850 };
  for (const [name, value] of Object.entries(step.pace ?? {})) {
    if (!Object.hasOwn(values, name) || !Number.isFinite(value) || value < 0 || value > 120000)
      throw new Error(step.id + ': invalid pace.' + name);
    values[name] = value;
  }
  return values;
}

export function prepareSteps(recipe) {
  if (recipe.steps === undefined) return recipe;
  const { steps, ...base } = recipe;
  if (base.segments !== undefined || base.run !== undefined) throw new Error('Choose steps or segments with run');
  if (!Array.isArray(steps) || !steps.length || steps.length > 100) throw new Error('Expected 1–100 guided steps');
  const segments = steps.map(step => {
    const { id, target, click, point, drag, ready, beforeDrop, narration, audio, caption, speaker } = step;
    if (step.speed !== undefined || step.fitSeconds !== undefined || step.dialogue !== undefined)
      throw new Error(id + ': use manual segments for speed or dialogue');
    if (click && drag) throw new Error(id + ': split click and drag into separate steps');
    if ((click || drag) && (!target || typeof ready !== 'function')) throw new Error(id + ': actions need a target and ready result check');
    if (point && !target) throw new Error(id + ': point needs a target');
    if (point && (click || drag)) throw new Error(id + ': point is for observations only');
    if (drag !== undefined && !drag) throw new Error(id + ': missing drag destination');
    if (beforeDrop !== undefined && (!drag || typeof beforeDrop !== 'function')) throw new Error(id + ': beforeDrop requires a drag and callback');
    if (ready !== undefined && typeof ready !== 'function') throw new Error(id + ': ready must be a function');
    for (const flag of [click, point]) if (flag !== undefined && typeof flag !== 'boolean') throw new Error(id + ': click and point must be boolean');
    timing(step);
    return { id, narration, audio, caption, speaker };
  });
  return {
    ...base, captureFps: base.captureFps ?? 30, segments, [guided]: true,
    async run({ page, video }) {
      const traces = [];
      for (const step of steps) {
        const { id, label, side, click, drag, point, ready, beforeDrop } = step;
        const pace = timing(step);
        const resolve = value => typeof value === 'function' ? value(page) : value;
        const target = await resolve(step.target);
        const destination = await resolve(drag);
        if ((step.target && !target) || (drag && !destination)) throw new Error(id + ': missing locator');
        const action = Boolean(click || drag);
        const trace = { id, kind: drag ? 'drag' : click ? 'click' : 'point', pace };
        const perform = async () => {
          // The initial parked sample can share the recording origin's millisecond.
          // A stationary lead before the first action is not pointer travel.
          const nowSec = () => video.now?.() ?? (Date.now() / 1000);
          trace.started = nowSec();
          if (action || point) traces.push(trace);
          if (drag) {
            await video.drag(target, destination, {
              trace, hoverMs: pace.hoverMs, dropMs: pace.dropMs,
              beforeDrop: beforeDrop && (async () => {
                if (await beforeDrop(page, video) === false) throw new Error(id + ': beforeDrop returned false');
              }),
            });
          } else if (click) {
            await video.click(target, { trace, hoverMs: pace.hoverMs });
          } else if (point) {
            const box = await target.boundingBox();
            if (!box) throw new Error(id + ': missing pointer target');
            await video.moveTo(box.x + box.width / 2, box.y + box.height / 2);
          }
          if (await ready?.(page, video) === false) throw new Error(id + ': ready returned false');
          trace.verified = nowSec();
          await video.hold(action ? pace.resultMs : pace.readMs);
        };
        if (!target) await video.segment(id, perform);
        else await video.focus(id, target, {
          label, side, tone: step.tone ?? (action ? 'green' : 'neutral'),
          offset: destination?.offset, clearOnPress: action, observe: !action && !point, leadMs: pace.leadMs,
        }, perform);
      }
      return traces;
    },
  };
}

// Use completed Playwright input times and retained Chromium paints in the same clock.
// A held endpoint or a long voice track cannot substitute for travel frames.
export function checkContinuity(traces, { segments, frames, pointerTrack, origin, captureFps }) {
  return traces.map(({ id, kind, started, arrived, down, up, verified, pace }) => {
    const segment = segments.find(item => item.id === id);
    const start = origin + segment.start, end = origin + segment.end;
    const fail = reason => { throw Object.assign(new Error(id + ': ' + reason), { step: id }); };
    const entry = { id, kind };
    function travel(points, dragging) {
      const first = points[0], last = points.at(-1);
      const distance = first && Math.hypot(last.x - first.x, last.y - first.y);
      if (!dragging && (!distance || distance < 1)) return;
      const name = dragging ? 'drag' : 'approach';
      if (!distance || last.at - first.at < (dragging ? .55 : .3)) fail('missing or instantaneous ' + name);
      if (!dragging && last.at - first.at > Math.max(1.5, glideMs(distance) / 1000 + .4)) fail('slow pointer approach');
      if (points.some((p, i) => i && Math.hypot(p.x - points[i-1].x, p.y - points[i-1].y) > distance * .45))
        fail('pointer jump during ' + name);
      const paints = frames.filter(f => f.capturedAt > first.at && f.capturedAt < last.at);
      const times = [first.at, ...paints.map(f => f.capturedAt), last.at];
      const gap = Math.max(...times.slice(1).map((at, i) => at - times[i]));
      // Tiny moves may rasterize to just a few distinct pixels.
      const minimum = Math.max(1, Math.min(6, Math.ceil(distance), Math.floor(captureFps * (last.at - first.at) * .65)));
      if (paints.length < minimum || (distance >= 10 && gap > Math.max(.24, 2 / captureFps)))
        fail('too few frames during ' + name);
      return { duration: last.at - first.at, frames: paints.length, gap };
    }
    const approach = pointerTrack.filter(p => p.at >= (started ?? start) && p.at <= (down ?? end));
    entry.approach = travel(approach, false);
    if (kind === 'point') return entry;
    if (!(down >= start && up >= down && verified >= up && end >= verified)) fail('missing or out-of-order input');
    entry.hover = down - Math.max(arrived ?? start, approach.at(-1)?.at ?? start);
    entry.result = end - verified;
    if (entry.hover < Math.min(.22, pace.hoverMs / 1000) - .01) fail('pressed immediately on arrival');
    if (entry.result < Math.min(.5, pace.resultMs / 1000) - .01) fail('left before showing verified result');
    if (kind === 'drag') {
      const held = pointerTrack.filter(p => p.at > down && p.at <= up);
      const { duration, frames, gap } = travel(held, true);
      entry.destination = up - held.at(-1).at;
      if (entry.destination < Math.min(.35, pace.dropMs / 1000) - .01) fail('released before showing destination');
      Object.assign(entry, { drag: duration, frames, gap });
    }
    return entry;
  });
}
