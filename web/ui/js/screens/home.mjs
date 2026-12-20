import { h } from '../ui.mjs';
import { severityWord } from '../geometry.mjs';
import { FlowStage, snapshot } from '../stage.mjs';
import { results } from './summary.mjs';

export const when = id => {
  const m = /(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(id) || /demo-(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(id);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : id;
};
export const runName = r => `${Math.round(r.settings.clot.severity * 100)}% blocked, ${r.settings.clot.symmetric ? 'both walls' : 'one wall'}`;

export function mount(el, ctx) {
  const { S, A } = ctx, g = S.hello.grid;
  const stage = new FlowStage({ mode: 'hero', view: [.32, .36], tilt: true, float: true });
  const tag = h('div', { class: 'corner' }, h('span', { class: 'tagpill' }, 'Illustration only'));
  stage.el.append(tag);
  stage.callouts([{ x: .5, y: .25, figure: '2.0×', label: 'faster at the narrowest point' }]);
  const lastRun = S.history[0];

  // the visitor narrows the illustrated channel; the button carries the chosen value into a real run
  const max = Math.round(S.hello.limits.severity[1] * 100), target = Math.min(max, Math.round((S.draft?.severity ?? .5) * 100));
  const readout = h('span', { class: 'muted nums' });
  const dial = h('input', { type: 'range', min: 0, max, step: 1, value: target, 'aria-label': 'How much of the channel is blocked, in percent' });
  const run = h('a', { class: 'btn primary lg', href: '#/setup', onclick: () => { S.draft = { ...S.draft, severity: +dial.value / 100 }; } });
  const show = pct => {
    const sev = pct / 100;
    stage.setHero({ sev, ramp: 1 });
    stage.updateCallouts([{ x: .5, y: (1 - sev) / 2, figure: `${(1 / (1 - sev)).toFixed(1)}×`, label: 'faster at the narrowest point' }]);
    dial.style.setProperty('--p', `${pct / max * 100}%`);
    readout.textContent = `${Math.round(pct)}% · ${severityWord(sev)}`;
  };
  const pick = () => { const v = +dial.value; show(v); run.textContent = `Run the simulation at ${v}%`; };
  pick();

  const recent = S.history.length ? h('section', { class: 'recent' }, h('div', { class: 'section-head' }, h('h2', {}, 'Recent runs'), h('a', { class: 'btn ghost', href: '#/history' }, 'See all')),
    h('div', { class: 'group' }, S.history.map(r => {
      const img = h('img', { alt: '', width: 112, height: 28 }); A.finalFrame(r.id).then(f => { if (f && img.isConnected !== undefined) img.src = snapshot(f, { w: 448, hgt: 112, clot: r.settings.clot }); });
      const R = results(r.summary);
      return h('a', { class: 'recent-item', href: `#/summary/${r.id}` }, img, h('div', {}, h('div', { class: 'name' }, runName(r)), h('div', { class: 'when' }, when(r.id))), h('div', { class: 'val' }, R[1].big, h('small', {}, 'faster')));
    }))) : null;

  el.append(
    h('section', { class: 'hero-card' },
      h('div', { class: 'hero-copy hero-in' },
        h('span', { class: 'tagpill' }, 'Test case: atherosclerosis'),
        h('h1', { class: 'display' }, 'What happens to a flow when its channel narrows?'),
        h('p', { class: 'lede' }, 'Pick how much of a channel is blocked and watch a lattice Boltzmann simulation, checked against exact theory, show how the speed and pressure change.'),
        h('div', { class: 'row' }, run, lastRun ? h('a', { class: 'btn ghost lg', href: `#/summary/${lastRun.id}` }, 'See your last result') : h('a', { class: 'btn ghost lg', href: '#/guide' }, 'How it works'))),
      h('div', { class: 'hero-stage' }, stage.el,
        h('div', { class: 'hero-dial' }, h('div', { class: 'row between' }, h('label', { class: 'field-label' }, 'Drag to narrow the channel'), readout), dial))),
    h('section', { class: 'facts', 'aria-label': 'About this simulation' },
      fact((g.nx * g.ny).toLocaleString(), 'lattice nodes'), fact(`${g.nx.toLocaleString()} × ${g.ny}`, 'grid, left to right'), fact(S.hello.arch === 'Demo' ? 'Demo' : S.hello.arch, S.hello.cores ? `${S.hello.cores} cores on this computer` : 'simulated results'), fact(`${S.history.length} of 7`, 'recent runs kept')),
    h('section', { class: 'card', style: 'padding:clamp(24px,4vw,40px);display:grid;gap:14px;margin-bottom:clamp(44px,7vw,80px)', 'aria-label': 'Test case' },
      h('span', { class: 'tagpill', style: 'justify-self:start' }, 'Test case'),
      h('h2', { style: 'font-size:clamp(26px,3vw,38px);letter-spacing:-.03em' }, 'A narrowed artery'),
      h('p', { style: 'max-width:60ch;font-size:17px;line-height:1.45' }, 'In atherosclerosis, fatty plaque builds up inside an artery and narrows it. We use that as a test case for the simulator: the bump on the wall plays the role of plaque, and we measure how the flow speed, the pressure needed and the drag on the wall (wall shear stress) change as the narrowing grows from 0 to 75%.'),
      h('p', { style: 'max-width:60ch;font-size:17px;line-height:1.45' }, h('b', {}, 'What we found: '), 'up to about 30% narrowing, simple lubrication theory predicts the flow well. Beyond that, the fluid’s inertia matters, and at 75% the pressure needed is 2.6 times the theory’s prediction.'),
      h('div', { class: 'row', style: 'gap:8px' }, h('a', { class: 'btn primary', href: '#/setup', onclick: () => { S.draft = { ...S.draft, severity: 0.5 }; } }, 'Try a 50% narrowing'), h('a', { class: 'btn ghost', href: '#/guide' }, 'Read the lesson')),
      h('p', { class: 'small muted' }, 'A two-dimensional model with rigid walls and steady flow: a physics test case, not a medical tool.')),
    recent || '',                                   // native append would write "null"
    h('p', { class: 'small muted', style: 'max-width:56em' }, 'A two-dimensional D2Q9 lattice Boltzmann model with a two-relaxation-time collision operator: a rigid, straight channel and a fluid of constant viscosity, in lattice units. It is an educational physics model that shows trends. A narrowing like this is what happens in atherosclerosis, when plaque builds up inside an artery; the model gives a simplified view of that case and is not a medical tool.'));

  // one authored moment: the channel narrows from clear to the chosen value as the page opens; a touch takes over at once
  let raf; const t0 = performance.now(), D = 1400;
  const intro = now => { const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(2, -10 * k); show(k < 1 ? target * e : target); if (k < 1) raf = requestAnimationFrame(intro); };
  dial.oninput = () => { cancelAnimationFrame(raf); pick(); };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(intro);
  return () => { cancelAnimationFrame(raf); stage.destroy(); };
}
const fact = (v, l) => h('div', { class: 'fact' }, h('div', { class: 'value' }, v), h('div', { class: 'label' }, l));
