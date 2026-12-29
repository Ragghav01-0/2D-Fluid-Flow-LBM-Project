import { h } from '../ui.mjs';
import { icon } from '../icons.mjs';
import { gsap, ScrollTrigger } from '../vendor/gsap.mjs';
import { FlowView, SMAX } from '../flow.mjs';

gsap.registerPlugin(ScrollTrigger);
export const when = id => {
  const m = /(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(id) || /demo-(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(id);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : id;
};
export { runName } from './experiment.mjs';

// Home is one scroll: still fluid, a push that brings it up to speed, four obstacles, then the headline.
const PUSH = 1.7, SPAN = 1.5, END = 1.15;                   // lengths in screens
const ACTS = [['narrow', 'Less room. More speed.', 'Narrowed Channel'], ['cyl', 'Split it, and a slow wake forms.', 'Cylinder'], ['step', 'Drop away, and it turns back on itself.', 'Step'], ['wing', 'Tilt a wing. The top runs faster.', 'Tilted Wing']], LAST = PUSH + ACTS.length * SPAN, LONG = LAST + END;
const REST = .5;                                          // seconds an obstacle stays at full size before the page goes on
const stopAt = n => PUSH + (n + .6) * SPAN;               // where obstacle n is at full size
const ease = t => .5 - .5 * Math.cos(Math.PI * t), cl = v => Math.min(1, Math.max(0, v)), env = p => p < .04 ? 0 : p < .5 ? ease((p - .04) / .46) : p < .76 ? 1 : p < .97 ? 1 - ease((p - .76) / .21) : 0;

export function mount(el, ctx) {
  const { S } = ctx, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches, lastRun = S.history[0];
  const view = new FlowView({ cx: .54, callout: false, label: 'Fluid in a channel. It speeds up and meets obstacles as you scroll.' }); window.__view = view;
  const tall = matchMedia('(max-aspect-ratio: 4/5)'); view.scrim = tall.matches ? 0 : 1;      // on tall phones the channel is a band and the words sit below it, so nothing needs darkening
  const num = h('output', {}, '0.0'), line = h('p', {}, 'The fluid is still. Scroll to push it.');
  const now = h('div', { class: 'live' }, h('div', { class: 'live-n' }, num, h('small', {}, 'cm/s top speed')), line), hint = h('div', { class: 'push', 'aria-hidden': 'true' }, h('i'));
  const intro = h('p', { class: 'intro' }, 'A fluid-flow simulator for learning physics.');
  const hold = h('button', { class: 'btn icon motion', 'aria-label': 'Pause the motion', 'aria-pressed': 'false', onclick: () => { view.paused = !view.paused; journey.classList.toggle('held', view.paused); hold.setAttribute('aria-pressed', String(view.paused)); hold.replaceChildren(icon(view.paused ? 'play' : 'pause', 18)); } }, icon('pause', 18));
  const end = h('div', { class: 'finale' }, h('h1', { class: 'display' }, 'See how fluids move'), h('div', { class: 'row' }, h('a', { class: 'btn primary lg', href: '#/experiment' }, 'Start an experiment'), h('a', { class: 'btn ghost lg', href: lastRun ? `#/summary/${lastRun.id}` : '#/guide' }, lastRun ? 'See your last result' : 'How it works')));
    const shade = view.gl ? null : h('div', { class: 'shade', 'aria-hidden': 'true' }), journey = h('section', { class: 'journey', style: `--long:${LONG}` }, h('div', { class: 'scene' }, view.el, shade, intro, hold, now, hint, end));
  const top = n => trig.start + stopAt(n) / LONG * (trig.end - trig.start), acts = ACTS.map(([, , name], n) => h('button', { onclick: () => { jump = n; goal = stopAt(n); reach(n); window.scrollTo({ top: top(n), behavior: 'instant' }); } }, h('span', {}, String(n + 1)), h('span', { class: 'name' }, ` - ${name}`)));
  journey.firstChild.append(h('nav', { class: 'acts', 'aria-label': 'Obstacles' }, acts));
  el.append(journey, h('p', { class: 'small muted foot' }, 'The flow on this page is a stand-in from a small test calculation, not the main solver. A simplified two-dimensional model: read the trends, not the exact numbers.'));

  // the page ends at obstacle n (past the last one: at its real end), so no wheel, flick, key or scrollbar can go past it
  const main = document.getElementById('main'), reach = n => { if (n === room) return; room = n; main.style.maxHeight = ACTS[n] ? `${top(n) + innerHeight - main.offsetTop}px` : ''; };
  let room = -1, rest = 0, goal = 0, x = 0, pace = 0, shown = '', first = true, seen = { k: 'clear', v: 0, u: 0, live: false }, wantV = 0, wantK = 'clear', jump = -1;      // jump: the obstacle picked in the menu, until it is shown; it comes at once, without the ones in between
  view.onstep = dt => {
    const n = Math.floor((x - PUSH) / SPAN), full = ACTS[n] && seen.k === ACTS[n][0] && seen.v > .9; rest = full ? rest + dt : 0;
    if (jump >= 0 && (Math.floor((goal - PUSH) / SPAN) !== jump || (full && n === jump))) jump = -1;
    reach(jump >= 0 ? jump : Math.max(0, rest > REST || x > stopAt(n) + .1 ? n + 1 : n));      // the way on opens once this obstacle has been on screen for a moment
    const d = goal - x, move = reduce ? d : jump >= 0 ? d * (1 - Math.exp(-dt * 20)) : Math.sign(d) * Math.min(Math.abs(d) * (1 - Math.exp(-dt * 7)), 5 * dt), fast = reduce ? 0 : Math.abs(move) / Math.max(dt, .001);
    if (!first && Math.abs(d) < .0004 && seen.k === wantK && seen.v === wantV) return; first = false; x += Math.abs(d) < .0004 ? d : move; pace += (fast - pace) * (1 - Math.exp(-dt * 6)); at(x, fast, dt);
  };
  const say = t => { if (t === shown) return; shown = t; gsap.killTweensOf(line); reduce ? line.textContent = t : gsap.timeline().to(line, { opacity: 0, y: -8, duration: .14, ease: 'power2.out' }).add(() => { line.textContent = t; }).fromTo(line, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: .36, ease: 'expo.out' }); };
  const trig = ScrollTrigger.create({ trigger: journey, start: 'top top', end: 'bottom bottom', onRefresh: t => { goal = t.progress * LONG; room = -1; }, onUpdate: t => { goal = t.progress * LONG; } });
  view.settled = () => Math.abs(goal - x) < .002 && seen.k === wantK && Math.abs(seen.v - wantV) < .01;
  function at(x, fast, dt) {
    const n = Math.floor((x - PUSH) / SPAN), act = x >= PUSH && x < LAST ? ACTS[n] : null, p = act ? (x - PUSH) / SPAN - n : 0, w = ease(cl((x - .06) / (PUSH - .25))), f = cl((x - LAST - .1) / (END * .5));
    wantK = act ? act[0] : 'clear'; wantV = !act ? 0 : reduce ? +(p > .05 && p < .95) : env(p);
    // a shape keeps its own time: it only starts once the scroll has slowed down on it, then swells in and eases out on a spring (well under a second), however fast the page moves
    const calm = reduce || (jump >= 0 ? n === jump : pace < 1.75); if (seen.k !== wantK) seen.live = false; else if (calm) seen.live = true;
    const to = seen.live ? wantV : 0, W = jump >= 0 ? 20 : 6, q = seen.v - to, m = (seen.u + W * q) * dt, e = Math.exp(-W * dt); seen.v = cl(to + (q + m) * e); seen.u = (seen.u - W * m) * e;
    if (reduce || (Math.abs(seen.v - to) < (to ? .0005 : .015) && Math.abs(seen.u) < .1)) { seen.v = to; seen.u = 0; }
    if (!seen.live && seen.v === 0) { seen.k = calm ? wantK : 'clear'; if (reduce) { seen.v = wantV; seen.live = true; } } const { k, v } = seen;
    view.fade = f; if (shade) shade.style.setProperty('--f', f.toFixed(3)); view.set({ power: w, ...(k === 'wing' ? { kind: k, g: Math.min(1, v / .35), s: 15 * Math.max(0, (v - .35) / .65) } : { kind: k, g: 1, s: k === 'clear' ? 0 : v * SMAX[k] }) }); num.textContent = (view.now.peak * 10.5 * w).toFixed(1);
    // the caption belongs to the shape on screen; none is announced while one is on its way
    if (v > .1) say(ACTS.find(a => a[0] === k)[1]); else if (!(calm && wantV > .1)) say(x < .12 ? 'The fluid is still. Scroll to push it.' : x < PUSH || fast >= 2.2 ? 'A push gets it moving. The middle runs fastest.' : 'An open channel again.');
    // so does the mark in the menu: it fades out and in with the shape
    acts.forEach((b, i) => { const on = ACTS[i][0] === k ? v : 0; b.setAttribute('aria-current', String(on > .1)); b.style.setProperty('--on', on.toFixed(3)); });
    end.classList.toggle('on', f > .25); now.classList.toggle('off', f > .05); hint.classList.toggle('off', x > .12); intro.classList.toggle('off', x > .12);
  }
  return () => { trig.kill(); main.style.maxHeight = ''; gsap.killTweensOf(line); view.destroy(); };
}
