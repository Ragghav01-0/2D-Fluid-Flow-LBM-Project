import { h, clamp, radios } from '../ui.mjs';
import { icon } from '../icons.mjs';
import { FlowView, RE, SMAX, clearDp } from '../flow.mjs';

// What you can change. Real units for a channel 1 cm tall.
const SHAPES = {
  clear: { n: 'Clear' },
  narrow: { n: 'Narrowing', q: 'How narrow is the gap?', tech: 'The share of the channel height closed at the narrowest point.', min: 0, max: 60, step: 1, def: 50, f: v => `${Math.round(v)}%`, s: v => v / 100, gap: v => 1 - v / 100 },
  cyl: { n: 'Cylinder', q: 'How wide is the post?', tech: 'Its diameter. The channel is 10 mm tall.', min: 0, max: 5, step: .1, def: 4, f: v => `${v.toFixed(1)} mm`, s: v => v / 10, gap: v => 1 - v / 10 },
  step: { n: 'Step', q: 'How tall is the step?', tech: 'Its height above the floor. The channel is 10 mm tall.', min: 0, max: 5, step: .1, def: 4, f: v => `${v.toFixed(1)} mm`, s: v => v / 10, gap: v => 1 - v / 10 },
  wing: { n: 'Wing', q: 'How far is the wing tilted?', tech: 'Slow, thick fluid in a narrow channel. Not a real aircraft.', min: 0, max: 15, step: 1, def: 10, f: v => `${Math.round(v)}°`, s: v => v },
};
const FLUID = [
  ['speed', 'How fast does it flow?', 'Average speed entering the channel', 3, 12, .5, 7, v => `${v.toFixed(1)} cm/s`],
  ['visc', 'How thick is the fluid?', 'Viscosity. Water is about 1, olive oil about 80', 6, 25, .5, 10, v => `${v.toFixed(1)} mPa·s`],
  ['dens', 'How heavy is the fluid?', 'Density. Water is about 1000', 800, 1200, 10, 900, v => `${Math.round(v)} kg/m³`],
];
const fresh = () => ({ shape: 'narrow', size: Object.fromEntries(Object.entries(SHAPES).map(([k, v]) => [k, v.def])), ...Object.fromEntries(FLUID.map(f => [f[0], f[6]])) });
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
/** the last settings, kept in this browser; anything unknown or out of range falls back to the default */
function restore() {
  const x = fresh(), o = read('enskog-experiment') || {}, ok = (v, a, b) => typeof v === 'number' && v >= a && v <= b;
  if (SHAPES[o.shape]) x.shape = o.shape; for (const [k, v] of Object.entries(SHAPES)) if (v.q && ok(o.size?.[k], v.min, v.max)) x.size[k] = o.size[k];
  for (const [k, , , a, b] of FLUID) if (ok(o[k], a, b)) x[k] = o[k]; return x;
}
let X = restore();
const save = () => write('enskog-experiment', X);

// ---- the same settings, as the solver wants them. Its channel is 254 cells tall and its inlet speed is the top speed of an open channel (1.5 times the average).
const BUMP = 381, SPOT = 1 / 3, UX = .05, TAU = [.7, 1.5], perSpeed = tau => 2 * 254 / (tau - .5);       // Reynolds number for each unit of inlet speed
export function current() {
  const sp = SHAPES[X.shape], size = X.size[X.shape], k = X.shape, s = sp.s ? sp.s(size) : 0, re = X.dens * X.speed / 100 * .01 / (X.visc / 1000), tau_s = clamp(.5 + 2 * 254 * UX / re, ...TAU), ux_target = re / perSpeed(tau_s);
  const limit = Math.min(.1, k === 'wing' ? .1 : .22 * (1 - s)), clot = { shape: k === 'clear' ? 'narrow' : k, severity: k === 'wing' ? 0 : s, tilt: k === 'wing' ? s : 0, symmetric: true, length: BUMP, location: SPOT };
  const problem = ux_target > limit ? `This is too fast for the solver: it can go up to a Reynolds number of about ${Math.floor(limit * perSpeed(tau_s))} for this shape. Slow the fluid down or make it thicker.` : '';
  return { re, tau_s, ux_target, clot, problem, name: nameOf(clot), view: toView(clot), units: { speed: X.speed, visc: X.visc, dens: X.dens } };
}
/** how the fluid window draws a run's shape; null for shapes only the older site could make */
export function toView(c) {
  const k = c.shape || 'narrow'; if (k === 'wing') return { kind: k, s: c.tilt }; if (k !== 'narrow') return { kind: k, s: c.severity };
  if (!c.severity) return { kind: 'clear', s: 0 }; return c.symmetric && c.length === BUMP && Math.abs(c.location - SPOT) < .001 && c.severity <= SMAX.narrow ? { kind: k, s: c.severity } : null;
}
export const nameOf = c => { const k = c.shape || 'narrow'; return k === 'wing' ? `Wing, ${Math.round(c.tilt)}°` : k !== 'narrow' ? `${SHAPES[k].n}, ${(c.severity * 10).toFixed(1)} mm` : !c.severity ? 'Clear channel' : `Narrowing, ${Math.round(c.severity * 100)}%${c.symmetric ? '' : ', one wall'}`; };
export const runName = r => nameOf(r.settings.clot);
// the solver only knows its own units, so this browser remembers the real ones a run was started with
export const rememberUnits = u => write('enskog-units-last', u), savedUnits = id => read('enskog-units')?.[id] || null;
export const unitsFor = set => { const u = read('enskog-units-last'); return u && Math.abs(u.dens * u.speed / u.visc / 10 / (perSpeed(set.tau_s) * set.ux_target) - 1) < .01 ? u : null; };
export const keepUnits = (id, set, history) => { const u = unitsFor(set), all = read('enskog-units') || {}; if (u) all[id] = u; write('enskog-units', Object.fromEntries(Object.entries(all).filter(([k]) => k === id || history.some(r => r.id === k)))); };

export function mount(el, ctx) {
  const hosted = ctx.A.mode !== 'live';
  const view = new FlowView({ cx: .42, label: 'The channel with your settings.' }); window.__view = view;
  const slider = (min, max, val, label, text, fn) => { const i = h('input', { type: 'range', min, max, step: 'any', 'aria-label': label, 'aria-valuetext': text(val) }); i.value = val; const p = () => i.style.setProperty('--p', `${(i.value - min) / (max - min) * 100}%`); i.oninput = () => { p(); i.setAttribute('aria-valuetext', text(+i.value)); fn(+i.value); }; i.onkeydown = e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); i.value = +i.value + d * (max - min) / 50; i.oninput(); } }; p(); return i; };
  const phase = h('span', { class: 'stage-phase' }), pause = h('button', { class: 'btn sm', onclick: () => { view.paused = !view.paused; pause.replaceChildren(icon(view.paused ? 'play' : 'pause'), view.paused ? 'Play' : 'Pause'); } }, icon('pause'), 'Pause');
  const slot = h('div', { class: 'stage-slot' }, view.el, h('div', { class: 'stage-bar' }, phase, pause), h('div', { class: 'legend' }, h('span', {}, 'still'), h('div', { class: 'bar flowbar' }), h('span', {}, '2.2× or more')));
  const panel = h('div', { class: 'panel' }), big = k => ({ n: h('div', { class: 'big' }), p: h('p'), t: h('span', { class: 'tag' }) }), R = { v: big(), dp: big(), re: big() }, bars = h('div', { class: 'vs', role: 'group', 'aria-label': 'Pressure compared with an open channel' }), warn = h('div', { class: 'notice warn', hidden: true }), refuse = h('div', { class: 'notice warn', hidden: true }), said = h('p', { class: 'sr-only', 'aria-live': 'polite' });
  // the results sit right under the picture, so a change and its effect are seen together
  slot.append(h('section', { class: 'result-grid three', 'aria-label': 'Results' },
    h('div', { class: 'result-cell' }, R.v.n, R.v.p, R.v.t), h('div', { class: 'result-cell' }, R.dp.n, R.dp.p, bars, R.dp.t), h('div', { class: 'result-cell' }, R.re.n, R.re.p, R.re.t)),
    h('p', { class: 'small muted' }, 'An instant estimate, so treat it as approximate. It blends stand-in flows from a small test calculation. For the solver’s own answer, run the simulator.'), said);
  el.append(h('div', { class: 'split exp tune' }, slot, panel));

  function build() {
    const sp = SHAPES[X.shape], seg = radios(h('div', { class: 'seg full', role: 'radiogroup', 'aria-label': 'What is in the channel' }, Object.entries(SHAPES).map(([k, v]) => h('button', { role: 'radio', 'aria-checked': String(k === X.shape), onclick: () => { if (k === X.shape) return; X.shape = k; save(); build(); panel.querySelector('[aria-checked=true]').focus({ preventScroll: true }); } }, v.n)))), kids = [h('h1', { class: 'panel-title', style: 'margin:0' }, 'Change the channel'), seg];
    if (sp.q) { const n = h('div', { class: 'n' }, sp.f(X.size[X.shape])); kids.push(h('div', {}, h('div', { class: 'field-label' }, sp.q), h('div', { class: 'bigval' }, n), slider(sp.min, sp.max, X.size[X.shape], sp.q, sp.f, v => { X.size[X.shape] = v; save(); n.textContent = sp.f(v); }), h('p', { class: 'tech' }, sp.tech))); }
    else kids.push(h('p', { class: 'muted' }, 'Nothing in the way. Pick a shape to see what it does to the flow.'));
    for (const [k, q, tech, min, max, st, , f] of FLUID) { const o = h('span', { class: 'nums' }, f(X[k])); kids.push(h('div', { class: 'ctl' }, h('div', { class: 'row between' }, h('label', { class: 'field-label', style: 'margin:0' }, q), o), slider(min, max, X[k], q, f, v => { X[k] = v; save(); o.textContent = f(v); }), h('p', { class: 'tech' }, tech))); }
    // the hosted site cannot run the solver, so its main step is something to try here; the download is offered, not pushed
    const next = hosted ? [h('div', { class: 'notice challenge' }, h('b', {}, 'Try this. '), 'Close half the gap. The textbook says the average speed in the gap doubles. Does the fastest fluid double too?', h('button', { class: 'btn sm', onclick: () => { X = { ...fresh(), size: { ...X.size, narrow: 50 } }; save(); build(); } }, 'Set it up')), h('a', { class: 'btn lg block', href: '#/run' }, 'Get the full simulator')]
      : [refuse, h('a', { class: 'btn primary lg block', href: '#/run' }, icon('play'), 'Run the simulator')];
    kids.push(warn, ...next, h('div', { class: 'panel-foot' }, h('button', { class: 'btn', onclick: () => { const s = X.shape; X = { ...fresh(), shape: s }; save(); build(); } }, 'Reset'), h('a', { class: 'btn ghost', href: '#/guide/3' }, 'What do these mean?'))); panel.replaceChildren(...kids); idle = false;
  }
  // what is on screen glides towards the sliders; a new shape waits for the old one to ease away
  const at = { shape: X.shape, size: 0, on: 0, speed: X.speed, visc: X.visc, dens: X.dens }; let idle = false; const still = matchMedia('(prefers-reduced-motion: reduce)').matches; at.size = X.size[X.shape] || 0; at.on = 1;
  view.onstep = dt => { const g = k => still ? 1 : 1 - Math.exp(-dt * k); let moved = 0; const go = (k, to, r, tol, span) => { const d = to - at[k]; if (Math.abs(d) < tol) { if (d) moved = 1; at[k] = to; } else { at[k] += still ? d : Math.sign(d) * Math.min(Math.abs(d) * g(r), span * 5 * dt); moved = 1; } };
    if (at.shape !== X.shape) { go('on', 0, 16, .02, 1); if (at.on === 0) { at.shape = X.shape; at.size = X.size[X.shape] || 0; } moved = 1; } else { go('on', 1, 10, .002, 1); if (X.shape !== 'clear') go('size', X.size[X.shape], 16, .004, SHAPES[X.shape].max); }
    go('speed', X.speed, 16, .004, 9); go('visc', X.visc, 16, .01, 19); go('dens', X.dens, 16, .4, 400); if (moved || !idle) { idle = true; paint(); } };
  function paint() {
    const sp = SHAPES[at.shape], size = at.size, U = at.speed / 100, re = at.dens * U * .01 / (at.visc / 1000), out = re < RE[0] - .5 || re > RE[1] + .5, wing = at.shape === 'wing';
    view.set({ kind: at.shape, g: wing ? at.on : 1, s: sp.s ? Math.min(sp.s(size), SMAX[at.shape]) * (wing ? 1 : at.on) : 0, re, pace: at.speed / 7 }); const n = view.now, pa = d => d * at.dens * U * U, p0 = pa(clearDp(clamp(re, ...RE))), p = pa(n.dp), gap = sp.gap ? sp.gap(size) : 1;
    phase.textContent = sp.q ? `${sp.n}, ${sp.f(size)}` : 'Clear channel'; const unit = (a, b) => [a, h('small', {}, b)];
    R.v.n.replaceChildren(...unit((n.peak * 1.5 * at.speed).toFixed(1), ' cm/s')); R.v.p.textContent = at.shape === 'clear' ? 'is the fastest fluid, along the middle of the channel.' : `is the fastest fluid, ${n.peak.toFixed(1)}× the open channel.`; R.v.t.textContent = sp.gap ? `Average across the gap, from A₁v₁ = A₂v₂: ${(at.speed / gap).toFixed(1)} cm/s. The middle runs faster.` : at.shape === 'wing' ? `Over the top it is ${n.sides.toFixed(1)}× the speed underneath` : 'Exact for a straight channel: 1.5× the average speed';
    R.dp.n.replaceChildren(...unit(p.toFixed(1), ' Pa')); R.dp.p.textContent = at.shape === 'clear' ? 'of pressure pushes the fluid along 3.6 cm of channel.' : `of pressure is needed, ${(p / p0).toFixed(1)}× the open channel.`; R.dp.t.textContent = 'approximate'; const top = Math.max(p, p0), row = (l, v, c) => h('div', { class: `vs-row ${c}` }, h('span', {}, l), h('div', { class: 'vs-track' }, h('i', { style: `width:${Math.max(2, v / top * 100)}%` })), h('b', { class: 'nums' }, v.toFixed(1)));
    bars.replaceChildren(row('Open channel', p0, ''), row('This shape', p, 'sim')); bars.hidden = at.shape === 'clear';
    R.re.n.textContent = Math.round(re); R.re.p.textContent = re < 30 ? 'Thickness wins: the fluid creeps smoothly around the shape.' : re < 100 ? 'Both matter: the flow stays smooth, and slow pockets can form behind shapes.' : 'Momentum wins: fast streams reach further and slow pockets grow.'; R.re.t.textContent = 'Reynolds number, ρvH/μ';
    warn.hidden = !out; warn.textContent = `These settings give a Reynolds number of ${Math.round(re)}. The estimate covers ${RE[0]} to ${RE[1]}, so the picture shows the closest one.`;
    if (!hosted) { const pr = current().problem; refuse.hidden = !pr; refuse.textContent = pr; }
    // one short summary for screen readers once the picture has settled, not one per frame
    clearTimeout(tell); if (painted++) tell = setTimeout(() => { said.textContent = `${R.v.n.textContent}, fastest fluid. ${R.dp.n.textContent} of pressure. Reynolds number ${Math.round(re)}.`; }, 700);
  }
  let tell = 0, painted = 0;
  build(); return () => { view.destroy(); };
}
