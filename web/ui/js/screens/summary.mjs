import { h, fmtTime, fmtNum } from '../ui.mjs';
import { icon } from '../icons.mjs';
import { FlowStage } from '../stage.mjs';
import { FlowView, estimate } from '../flow.mjs';
import { toView, nameOf, savedUnits } from './experiment.mjs';

const WHY = { converged: ['The flow settled. ', 'ok', 'It stopped changing, so this is a steady picture.'],
  steps: ['Ran for the length you chose. ', 'ok', 'The flow is close to settled. For the best answer, run it until it settles.'],
  early: ['Still settling. ', 'warn', 'This run was too short for the flow to settle, so the speed is rough and the pressure cannot be read yet. Choose Long or “Until it settles” for better ones.'],
  cap: ['Reached the safety limit. ', 'warn', 'The flow kept changing, so treat the numbers as rough.'] };
const times = v => `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}×`;
/** before about 4.5 crossings the pressure still swings widely (even below zero), so it is not shown */
const settledEnough = s => s.reason === 'converged' || s.flow_throughs >= 4.5;
export const results = s => ({ speed: times(s.speed_up), pressure: settledEnough(s) ? times(s.effort_ratio) : null });

/** A window on a finished run. Runs from the older site can have shapes the new drawing does not know; they keep the older window. */
export function windowFor(run, label) {
  const v = toView(run.settings.clot), ux = run.settings.ux_target;
  if (v) { const w = new FlowView({ cx: .42, callout: false, label }); w.set({ ...v, g: 1 }); return { el: w.el, view: w, show: f => w.live(f, ux), destroy: () => w.destroy() }; }
  const w = new FlowStage({ mode: 'frames', ink: true, view: [0, 1], compact: true }); w.setClot(run.settings.clot); return { el: w.el, show: (f, vmax) => w.setFrame(f, vmax), destroy: () => w.destroy() };
}

export function mount(el, ctx, _n, [id]) {
  const { S, A } = ctx, run = S.history.find(r => r.id === id);
  if (!run) { el.append(h('div', { class: 'stack' }, h('h2', {}, 'Result not found'), h('p', { class: 'lede' }, 'Only your last seven runs are kept.'), h('a', { class: 'btn primary lg', href: '#/run', style: 'align-self:flex-start' }, 'Run a new one'))); return; }
  const sum = run.summary, set = run.settings, c = set.clot, v = toView(c), u = savedUnits(id), R = results(sum), settled = settledEnough(sum), [title, kind, why] = settled ? WHY[sum.reason] || WHY.steps : WHY.early, other = S.history.find(r => r.id !== id), dl = A.downloadUrl(id), win = windowFor(run, 'The final flow.'); window.__view = win.view;
  const unit = (a, b) => h('div', { class: 'big' }, a, h('small', {}, b)), plain = sum.speed_up < 1.05, re = Math.round(sum.reynolds);
  const guess = v && estimate(v.kind, v.s, sum.reynolds).peak, pa = u && sum.dp / (2 / 3 * set.ux_target) ** 2 * u.dens * (u.speed / 100) ** 2, cm = s => `${(s * 1.5 * u.speed).toFixed(1)} cm/s`;
  const base = sum.effort_ratio, top = Math.max(1, base), row = (l, x, cls) => h('div', { class: `vs-row ${cls}` }, h('span', {}, l), h('div', { class: 'vs-track' }, h('i', { style: `width:${Math.max(2, x / top * 100)}%` })), h('b', { class: 'nums' }, u ? (pa * x / base).toFixed(1) : times(x)));
  const measuring = h('div', { class: 'notice' }, 'The solver is now measuring a clear channel with the same fluid, so the pressure comparison is accurate. Until it finishes, that comparison is a rough estimate.'), wait = () => { measuring.hidden = !(S.state.state === 'measuring' && sum.effort_basis !== 'measured' && settled); }; wait();
  el.append(h('div', { class: 'stack sim', style: 'gap:24px' },
    h('div', { class: 'result-head' }, h('h1', {}, nameOf(c)), other ? h('a', { class: 'btn ghost', href: `#/compare/${id}/${other.id}` }, icon('compare'), 'Compare runs') : null),
    h('div', { class: 'stage-wide' }, win.el, h('div', { class: 'stage-bar' }, h('span', { class: 'stage-phase' }, 'Final flow, from the solver')), h('div', { class: 'legend' }, h('span', {}, 'still'), h('div', { class: 'bar flowbar' }), h('span', {}, '2.2× the open channel'))),
    h('div', { class: `notice ${kind}` }, h('b', {}, title), why), measuring,
    h('section', { class: 'result-grid three', style: 'margin-top:0', 'aria-label': 'Results' },
      h('div', { class: 'result-cell' }, u ? unit((sum.speed_up * 1.5 * u.speed).toFixed(1), ' cm/s') : unit(R.speed, ''), h('p', {}, plain ? 'is the fastest fluid, the same as an open channel.' : u ? `is the fastest fluid, ${R.speed} the open channel.` : 'the open channel’s speed, at the fastest point.'), h('span', { class: 'tag' }, guess && settled ? `The Experiment page estimated ${u ? cm(guess) : times(guess)}` : 'approximate')),
      !settled ? h('div', { class: 'result-cell' }, unit('—', ''), h('p', {}, 'The pressure is still swinging. Run longer to get a value you can trust.'), h('span', { class: 'tag' }, 'pressure')) :
      h('div', { class: 'result-cell' }, u ? unit(pa.toFixed(1), ' Pa') : unit(R.pressure, ''), h('p', {}, u ? `pushes the fluid along 4 cm of channel, ${R.pressure} the open channel.` : 'the pressure an open channel needs.'), h('div', { class: 'vs', role: 'group', 'aria-label': 'Pressure compared with an open channel' }, row('Open channel', 1, ''), row('This run', base, 'sim')), h('span', { class: 'tag' }, sum.effort_basis === 'measured' ? 'approximate' : 'rough estimate')),
      h('div', { class: 'result-cell' }, unit(String(re), ''), h('p', {}, re < 30 ? 'Thickness wins: the fluid creeps smoothly around the shape.' : re < 100 ? 'Both matter: the flow stays smooth, and slow pockets can form behind shapes.' : 'Momentum wins: fast streams reach further and slow pockets grow.'), h('span', { class: 'tag' }, 'Reynolds number, ρvH/μ'))),
    h('div', { class: 'summary-cols' },
      h('dl', { class: 'summary' }, ...[...(u ? [['Speed', `${u.speed.toFixed(1)} cm/s`], ['Thickness', `${u.visc.toFixed(1)} mPa·s`], ['Density', `${Math.round(u.dens)} kg/m³`]] : []), ['Steps run', sum.steps.toLocaleString()], ['Times across the channel', sum.flow_throughs.toFixed(1)], ['Took', fmtTime(sum.elapsed_s)], ['Solver speed', sum.avg_mlups ? `${Math.round(sum.avg_mlups)} MLUPS` : '—']].flatMap(([k, x]) => [h('dt', {}, k), h('dd', {}, x)])),
      h('div', { class: 'stack', style: 'gap:16px' }, h('div', { class: 'group' }, h('div', { class: 'row-item' }, h('div', {}, h('div', { class: 'name' }, 'Download the data'), h('span', { class: 'tech' }, 'Settings, results, speed profile and the final flow.')), h('a', { class: 'btn sm', href: dl }, icon('down'), 'Download'))), h('a', { class: 'btn primary lg block', href: '#/experiment' }, 'Try something else'))),
    h('details', { class: 'adv' }, h('summary', {}, 'Raw solver numbers'), h('div', { class: 'pad' }, h('dl', { class: 'summary', style: 'background:none' }, ...[['τ (relaxation time)', fmtNum(set.tau_s, 4)], ['inlet speed', fmtNum(set.ux_target, 4)], ['closed at the tightest point', `${Math.round(sum.severity * 100)}%`], ['peak speed', fmtNum(sum.peak_speed, 5)], ['pressure drop Δp', fmtNum(sum.dp, 6)], [`clear-channel Δp (${sum.effort_basis})`, fmtNum(sum.dp_baseline, 6)], ['last change between checks', fmtNum(sum.residual, 7)]].flatMap(([k, x]) => [h('dt', {}, k), h('dd', {}, String(x))])))),
    h('p', { class: 'small muted' }, 'A simplified two-dimensional model: read the trends, not the exact numbers. For learning, not a medical or engineering tool.')));
  A.finalFrame(id).then(f => f && win.show(f, f.vmax)); const off = A.on('ui:state', wait);
  return () => { off(); win.destroy(); };
}
