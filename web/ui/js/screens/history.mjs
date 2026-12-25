import { h, clamp } from '../ui.mjs';
import { icon } from '../icons.mjs';
import { snapshot } from '../stage.mjs';
import { results, windowFor } from './summary.mjs';
import { when, runName } from './home.mjs';

export function mount(el, ctx, name, args) { return name === 'compare' ? compare(el, ctx, args) : list(el, ctx); }

function list(el, ctx) {
  const { S, A } = ctx, picked = new Set();
  const cmpBtn = h('button', { class: 'btn primary', disabled: true }, icon('compare'), 'Compare');
  const body = h('div');
  const sync = () => { cmpBtn.disabled = picked.size !== 2; };
  const draw = () => {
    if (!S.history.length) { body.replaceChildren(h('div', { class: 'card', style: 'padding:32px;display:grid;gap:12px;justify-items:start' }, h('h3', {}, 'No runs yet'), h('p', { class: 'muted' }, 'Finished runs are kept here, so you can set one shape next to another.'), h('a', { class: 'btn primary lg', href: '#/run' }, 'Run the simulator'))); return; }
    body.replaceChildren(h('div', { class: 'group' }, S.history.map(r => {
      const img = h('img', { alt: '', width: 160, height: 40 }); A.finalFrame(r.id).then(f => { if (f) img.src = snapshot(f, { w: 640, hgt: 160, vmax: 2.2 * r.settings.ux_target, clot: (r.settings.clot.shape || 'narrow') === 'narrow' ? r.settings.clot : null }); });
      const R = results(r.summary);
      const cb = h('input', { class: 'tick', type: 'checkbox', 'aria-label': `Select ${runName(r)} for comparison`, checked: picked.has(r.id), onchange: e => { e.target.checked ? picked.add(r.id) : picked.delete(r.id); if (picked.size > 2) { picked.delete([...picked][0]); draw(); } sync(); } });
      return h('div', { class: 'hist-row' }, cb, h('a', { href: `#/summary/${r.id}` }, img),
        h('a', { href: `#/summary/${r.id}`, style: 'color:inherit;display:block' }, h('div', { class: 'name' }, runName(r)), h('div', { class: 'when' }, `${when(r.id)} · ${R.speed} the speed${R.pressure ? ` and ${R.pressure} the pressure` : ''} of an open channel${R.pressure ? '' : ', still settling'} · Reynolds number ${Math.round(r.summary.reynolds)}${r.summary.avg_mlups ? ` · ${Math.round(r.summary.avg_mlups)} MLUPS` : ''}`)),
        h('div', { class: 'acts' }, h('a', { class: 'btn ghost sm', href: `#/summary/${r.id}` }, 'Open'), h('button', { class: 'btn ghost sm', style: 'color:var(--danger)', onclick: () => { if (!confirm(`Delete ${runName(r)}? This cannot be undone.`)) return; picked.delete(r.id); A.deleteRun(r.id); } }, 'Delete')));
    })));
  };
  cmpBtn.onclick = () => ctx.go(`#/compare/${[...picked].join('/')}`);
  el.append(h('div', { class: 'stack', style: 'gap:20px' }, h('div', { class: 'row between' }, h('h1', {}, 'History'), cmpBtn),
    h('p', { class: 'lede', style: 'max-width:48ch' }, 'Your last seven runs. Tick two to put them on one picture.'), body));
  draw();
  const off = A.on('ui:history', () => { for (const id of [...picked]) if (!S.history.some(r => r.id === id)) picked.delete(id); draw(); sync(); });
  return off;
}

function compare(el, ctx, ids) {
  const { S, A } = ctx, runs = ids.map(id => S.history.find(r => r.id === id)).filter(Boolean);
  if (runs.length !== 2) { el.append(h('div', { class: 'stack' }, h('h2', {}, 'Pick two runs to compare'), h('a', { class: 'btn primary lg', href: '#/history', style: 'align-self:flex-start' }, 'Back to History'))); return; }
  const [a, b] = runs, R = runs.map(r => results(r.summary));
  const mk = (r, side) => { const s = windowFor(r, runName(r)); s.el.append(h('div', { class: `corner${side === 'b' ? ' r' : ''}` }, h('span', { class: 'tagpill' }, `${side.toUpperCase()} · ${runName(r)}`))); return s; };
  const sa = mk(a, 'a'), sb = mk(b, 'b');
  const wrap = h('div', { class: 'cmp-wrap drag', style: '--cut: 50%' }, sa.el, sb.el, h('div', { class: 'cmp-handle' }, h('span', { class: 'grip' }, icon('compare', 18))));
  const range = h('input', { type: 'range', min: 0, max: 100, value: 50, 'aria-label': 'Slide to reveal run B over run A' }), [ta, tb] = [sa, sb].map(s => s.el.querySelector('.tagpill'));
  // a label hides while the line passes over it, so neither is cut in half
  const paint = () => { range.style.setProperty('--p', `${range.value}%`); wrap.style.setProperty('--cut', `${range.value}%`); const r = wrap.getBoundingClientRect(), x = r.left + r.width * range.value / 100;
    ta.classList.toggle('gone', x < ta.getBoundingClientRect().right + 12); tb.classList.toggle('gone', x > tb.getBoundingClientRect().left - 12); };
  // the line can also be dragged on the picture itself
  const to = e => { const r = wrap.getBoundingClientRect(); range.value = clamp((e.clientX - r.left) / r.width * 100, 0, 100); paint(); };
  wrap.onpointerdown = e => { wrap.setPointerCapture(e.pointerId); to(e); }; wrap.onpointermove = e => wrap.hasPointerCapture(e.pointerId) && to(e);
  range.oninput = paint; requestAnimationFrame(paint); const same = sa.view && sb.view;
  const rows = [['Shape', i => runName(runs[i])], ['Closed at the tightest point', i => `${Math.round(runs[i].settings.clot.severity * 100)}%`], ['Fastest fluid, against an open channel', i => R[i].speed], ['Pressure, against an open channel', i => R[i].pressure || 'still settling'], ['Solver speed', i => (runs[i].summary.avg_mlups ? `${Math.round(runs[i].summary.avg_mlups)} MLUPS` : '—')], ['Reynolds number', i => Math.round(runs[i].summary.reynolds)], ['Steps run', i => runs[i].summary.steps.toLocaleString()]];
  el.append(h('div', { class: 'stack sim', style: 'gap:20px' },
    h('div', { class: 'row between' }, h('h1', {}, 'Compare'), h('a', { class: 'btn', href: '#/history' }, icon('back'), 'History')),
    h('p', { class: 'lede', style: 'max-width:52ch' }, same ? 'Both runs share one size and one colour scale. Drag the line to reveal run B over run A.' : 'Drag the line to reveal run B over run A. One of these runs comes from an older version of the site, so it is drawn the older way, with its own colours.'),
    wrap, range, same ? h('div', { class: 'legend' }, h('span', {}, 'still'), h('div', { class: 'bar flowbar' }), h('span', {}, '2.2× or more')) : null,
    h('dl', { class: 'summary cmp-table' }, h('dt', {}), h('dd', { style: 'font-weight:600' }, 'A'), h('dd', { style: 'font-weight:600' }, 'B'),
      ...rows.flatMap(([n, f]) => [h('dt', {}, n), h('dd', {}, f(0)), h('dd', {}, f(1))])),
    h('p', { class: 'small muted' }, 'A simplified 2D model: read the trends, not the exact numbers.')));
  Promise.all(runs.map(r => A.finalFrame(r.id))).then(fr => { const vm = Math.max(...fr.filter(Boolean).map(f => f.vmax)); [sa, sb].forEach((s, i) => fr[i] && s.show(fr[i], vm)); });
  return () => { sa.destroy(); sb.destroy(); };
}
