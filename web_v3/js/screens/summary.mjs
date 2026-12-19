import { h, fmtTime, fmtNum, fmtClock } from '../ui.mjs';
import { icon } from '../icons.mjs';
import { FlowStage } from '../stage.mjs';
import { severityWord, lubricationRatio, NX } from '../geometry.mjs';
import { demoFrame } from '../demo.mjs';

const WHY = { converged: ['The flow settled', 'ok', 'The flow stopped changing, so this is a steady picture.'],
  steps: ['Ran for the chosen length', 'warn', 'It stopped at the length you chose. The flow may not be completely settled.'],
  stopped: ['You stopped it', 'warn', 'You stopped the run early, so the flow may not be completely settled.'],
  cap: ['Reached the safety limit', 'warn', 'The flow kept changing, so the run stopped at its safety limit. Treat the numbers as rough.'] };

export function results(sum) {
  const sev = Math.round(sum.severity * 100), e = sum.effort_ratio;
  return [
    { big: `${sev}%`, what: `of the channel is blocked at its tightest point. We call that ${severityWord(sum.severity).toLowerCase()}.`, tag: 'from your setting' },
    { big: `${sum.speed_up.toFixed(1)}×`, what: sum.speed_up > 1.15 ? 'faster at the tightest point than the fastest fluid in a clear channel, so the fluid is squeezed into a jet.' : 'about the same peak speed as a clear channel.', tag: 'approximate' },
    { big: e >= 10 ? `${e.toFixed(0)}×` : `${e.toFixed(1)}×`, what: e > 1.15 ? `more pressure is needed to push the fluid through than for a clear channel.${sum.severity >= 0.5 ? ' Simple lubrication theory underestimates this for severe narrowing, because it ignores inertia.' : ''}` : 'about the same pressure as a clear channel.', tag: sum.effort_basis === 'measured' ? 'approximate' : 'rough estimate' },
  ];
}

const article = n => (n === 8 || n === 11 || n === 18 || (n >= 80 && n < 90) ? 'an' : 'a');      // "an 8% blockage", "a 50% blockage"

export function mount(el, ctx, _n, [id]) {
  const { S, A } = ctx;
  const run = S.history.find(r => r.id === id) || (S.finished && S.finished.run_id === id ? { id, settings: S.finished.settings, summary: S.finished.summary } : null);
  if (!run) { el.append(h('div', { class: 'stack' }, h('h2', {}, 'Result not found'), h('p', { class: 'lede' }, 'Only your last seven runs are kept.'), h('a', { class: 'btn primary lg', href: '#/setup', style: 'align-self:flex-start' }, 'Start a new one'))); return; }
  const sum = run.summary, set = run.settings, c = set.clot, sevPct = Math.round(sum.severity * 100), other = S.history.find(r => r.id !== id), [title, kind, why] = WHY[sum.reason] || WHY.steps, R = results(sum), dl = A.downloadUrl(id);
  const phone = matchMedia('(max-width: 600px)').matches;             // a phone starts in a taller close-up so the flow is not a thin strip
  let closeup = phone;
  const sp = phone ? .4 : .5, closeView = () => [Math.max(0, Math.min(1 - sp, c.location - sp / 2)), sp];
  const stage = new FlowStage({ mode: 'frames', ink: true, view: closeup ? closeView() : [0, 1], compact: true }); stage.setClot(c);
  // the same channel with no blockage: the exact straight-pipe flow the "faster" figure is measured against, on the same colour scale
  const clearFrame = demoFrame({ clot: { ...c, severity: 0 }, ux_target: set.ux_target });
  const clear = new FlowStage({ mode: 'frames', ink: true, view: closeup ? closeView() : [0, 1], compact: true }); clear.setClot({ ...c, severity: 0 });
  const tagA = h('span', { class: 'tagpill' }, 'With the blockage'), tagB = h('span', { class: 'tagpill' }, 'Clear channel, calculated');
  stage.el.append(h('div', { class: 'corner' }, tagA)); clear.el.append(h('div', { class: 'corner r' }, tagB));
  const wipe = h('div', { class: 'cmp-wrap drag' }, stage.el, clear.el, h('div', { class: 'cmp-handle' }, h('span', { class: 'grip' }, icon('compare', 18))));
  const cutAt = () => { const [x0, sp] = closeup ? closeView() : [0, 1]; return Math.max(55, Math.min(80, Math.round((c.location + c.length / NX / 2 + .04 - x0) / sp * 100))); };
  const range = h('input', { type: 'range', min: 0, max: 100, value: cutAt(), 'aria-label': 'Move the line between the blocked channel and a clear channel' });
  const cut = v => {
    range.value = v; range.style.setProperty('--p', `${v}%`); wipe.style.setProperty('--cut', `${v}%`);
    const w = wipe.offsetWidth;            // a side's tag shows only when that side is wide enough to hold it, so it is never cut in half
    tagA.classList.toggle('gone', w > 0 && v / 100 * w < tagA.offsetWidth + 32); tagB.classList.toggle('gone', w > 0 && (1 - v / 100) * w < tagB.offsetWidth + 32);
  };
  range.oninput = () => cut(+range.value); requestAnimationFrame(() => cut(+range.value));
  wipe.onpointerdown = e => { wipe.setPointerCapture(e.pointerId); drag(e); };
  const drag = e => { if (!wipe.hasPointerCapture(e.pointerId)) return; const r = wipe.getBoundingClientRect(); cut(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * 100)); };
  wipe.onpointermove = drag;
  const zoom = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'View' }, [['whole', 'Whole channel'], ['close', 'Close-up']].map(([v, l]) =>
    h('button', { role: 'radio', 'aria-checked': String((v === 'close') === closeup), onclick: () => { closeup = v === 'close'; [...zoom.children].forEach(x => x.setAttribute('aria-checked', String(x.textContent === l))); const [x0, sp] = closeup ? closeView() : [0, 1]; stage.setView(x0, sp); clear.setView(x0, sp); } }, l)));
  const bar = h('div', { class: 'stage-bar' }, h('span', { class: 'stage-phase' }, A.mode === 'demo' ? 'Demo: simulated, not from the solver' : 'Final flow'), zoom);
  const nextBtn = h('a', { class: 'btn primary lg block', href: '#/setup' }, 'Run another');
  const measuring = h('div', { class: 'notice', id: 'measuring' }, 'Measuring a clear channel at these settings so the pressure comparison is accurate. This takes about a minute; that number is a rough estimate until then.');
  measuring.hidden = !(S.state.state === 'measuring' && sum.effort_basis !== 'measured');
  const expert = h('details', { class: 'adv' }, h('summary', {}, 'Expert: raw numbers'), h('div', { class: 'pad' }, h('dl', { class: 'summary', style: 'background:none' }, ...[['τ (relaxation time)', set.tau_s], ['inlet speed', set.ux_target], ['bump length (nodes)', c.length], ['Reynolds number (throat)', fmtNum(sum.reynolds, 1)], ['open rows at throat', sum.open_rows_at_throat], ['peak speed', fmtNum(sum.peak_speed, 5)], ['peak speed at x =', sum.peak_speed_x], ['peak / inlet speed', fmtNum(sum.speed_over_inlet, 3)], ['pressure drop Δp', fmtNum(sum.dp, 5)], ['clear-channel Δp (' + (sum.effort_basis || '') + ')', fmtNum(sum.dp_baseline, 5)], ['last change between checks', fmtNum(sum.residual, 7)], ['solver speed (MLUPS)', fmtNum(sum.avg_mlups, 1)]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v))]))),
    sum.effort_basis === 'formula' ? h('p', { class: 'tech' }, 'The clear-channel pressure here comes from a formula that runs about 2× low on this grid, so this ratio is about 2× too high until the measured clear-channel value is ready.') : null);

  // simple theory next to the simulation, on one scale; only against a measured clear channel, where the ratio is like for like
  const theory = lubricationRatio(c), sim = sum.effort_ratio, top = Math.max(theory, sim);
  const tbar = (label, v, cls) => h('div', { class: `vs-row ${cls}` }, h('span', {}, label), h('div', { class: 'vs-track' }, h('i', { style: `width:${Math.max(2, v / top * 100)}%` })), h('b', { class: 'nums' }, `${v >= 10 ? v.toFixed(0) : v.toFixed(1)}×`));
  const vsTheory = sum.effort_basis === 'measured' && sevPct > 0 ? h('div', { class: 'vs', role: 'group', 'aria-label': 'Simple theory compared with the simulation' }, tbar('Simple theory', theory, 'theory'), tbar('Simulation', sim, 'sim')) : null;

  el.append(h('div', { class: 'stack', style: 'gap:24px' },
    h('div', { class: 'result-head' }, h('h2', {}, `What ${article(sevPct)} ${sevPct}% blockage did`), h('a', { class: 'btn ghost', href: other ? `#/compare/${id}/${other.id}` : '#/history' }, icon('compare'), 'Compare runs')),
    h('div', { class: 'stage-wide' }, wipe, range, bar, h('div', { class: 'legend' }, h('span', {}, 'slower'), h('div', { class: 'bar' }), h('span', {}, 'faster'))),
    h('div', { class: `notice ${kind}` }, h('b', {}, title + '. '), why), measuring,
    h('section', { class: 'result-grid', 'aria-label': 'Results' }, R.slice(1).map((r, i) => h('div', { class: 'result-cell' }, h('div', { class: 'big' }, r.big), h('p', {}, r.what), i === 1 ? vsTheory : null, h('span', { class: 'tag' }, r.tag)))),
    sevPct > 0 ? h('div', { class: 'notice' }, h('b', {}, 'Atherosclerosis test case. '), `The bump stands in for plaque that narrows an artery by ${sevPct}%. The faster jet and the extra pressure above are the kind of changes such plaque causes, shown here as simplified two-dimensional trends, not patient numbers.`) : null,
    h('div', { class: 'summary-cols' },
      h('dl', { class: 'summary' }, ...[['Steps run', sum.steps.toLocaleString()], ['Times across the channel', sum.flow_throughs.toFixed(1)], ['Took', fmtTime(sum.elapsed_s)], ['Shape', c.symmetric ? 'Both walls' : 'One wall'], ['Position', `${Math.round(c.location * 100)}% along`]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
      h('div', { class: 'stack', style: 'gap:16px' },
        h('div', { class: 'group' }, h('div', { class: 'row-item' }, h('div', {}, h('div', { class: 'name' }, 'Download the data'), h('span', { class: 'tech' }, 'Settings, results, velocity profile and final fields.')),
          dl ? h('a', { class: 'btn sm', href: dl }, icon('down'), 'Download') : h('button', { class: 'btn sm', disabled: true, title: 'Demo results are simulated and cannot be downloaded' }, icon('down'), 'Download'))),
        nextBtn)),
    expert,
    h('p', { class: 'small muted' }, 'A simplified 2D model in lattice units: read the trends, not the exact numbers. An educational physics model.')));

  A.finalFrame(id).then(f => {
    if (!f) { clear.setFrame(clearFrame); return; }
    const vm = Math.max(f.vmax, clearFrame.vmax); stage.setFrame(f, vm); clear.setFrame(clearFrame, vm);
    const pk = stage.peak(), below = c.symmetric || c.lopsided <= 0;
    const pins = [
      { x: pk ? pk.x : sum.peak_speed_x / NX, y: pk ? pk.y : .5, figure: R[1].big, label: 'faster than a clear channel' },
      { x: c.location, y: below ? .88 : .12, figure: R[0].big, label: 'of the channel blocked', dir: 'r' }];      // pressure has no single place, so it stays in the results below
    stage.callouts(phone ? pins.slice(0, 1) : pins);      // on a phone only the main pin: the other figures are in the result cells below
  });
  const gate = () => { const cd = ctx.remainingCooldown(), cooling = S.cooldown.active; nextBtn.replaceChildren(...(cooling ? [`Resting… ${fmtClock(cd)}`] : [icon('play'), 'Run another'])); nextBtn.title = cooling ? (S.cooldown.reason || '') : ''; nextBtn.setAttribute('aria-disabled', String(cooling)); };
  gate(); const t = setInterval(gate, 1000);
  const off = A.on('ui:state', () => { measuring.hidden = !(S.state.state === 'measuring' && sum.effort_basis !== 'measured'); });
  return () => { clearInterval(t); off(); stage.destroy(); clear.destroy(); };
}
