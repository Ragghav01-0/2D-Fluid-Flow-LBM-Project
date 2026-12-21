import { h, fmtTime, fmtNum, fmtClock, sparkline, clamp, radios } from '../ui.mjs';
import { icon } from '../icons.mjs';
import { FlowView } from '../flow.mjs';
import { current, toView, nameOf, unitsFor, rememberUnits } from './experiment.mjs';

// Run the simulator: the settings from Experiment, solved by the real solver on this computer and drawn live.
const REPO = 'https://github.com/Ragghav01-0/2D-Fluid-Flow-LBM-Project';
const NODES = 1084 * 256, RATE = 700;                         // grid size; steps a second before this computer has been timed
const BUSY = ['preparing', 'running', 'paused', 'measuring'], ACTIVE = BUSY.slice(0, 3);
const LENGTHS = [['quick', 'Quick', 'Good for watching. The numbers will still be well off.'], ['medium', 'Medium', 'The speed gets close. The pressure can still be well off.'], ['long', 'Long', 'Close to settled, so the numbers are close too.'],
  ['converge', 'Until it settles', 'Stops by itself once the flow stops changing. The best answer.'], ['manual', 'Until I stop it', 'Good for watching.']];
const PHASES = [[0, 'Starting up', 'The fluid starts from rest. Early numbers do not mean much yet.'], [.15, 'Pressure builds', 'The push travels down the channel and the flow picks up speed.'],
  [.4, 'Finding its way', 'The flow is bending around whatever is in the channel.'], [.9, 'Taking shape', 'Fast streams and slow pockets are forming.'], [1.6, 'Settling down', 'The pattern is nearly steady. Only small changes are left.']];
let length = 'long';                                           // kept while you visit other pages

export function mount(el, ctx) {
  const { S, A } = ctx, view = new FlowView({ cx: .42, label: 'The channel in the simulator.' }); window.__view = view;
  const veil = h('div', { class: 'veil' }, h('div', {}, h('b'), h('p', { class: 'small muted' }))), phase = h('span', { class: 'stage-phase' }), source = h('p', { class: 'small muted', style: 'margin-top:12px' });
  view.el.append(veil); const panel = h('div', { class: 'panel' });
  el.append(h('a', { class: 'crumb', href: '#/experiment' }, icon('back', 18), 'Experiment'), h('div', { class: 'split exp' }, h('div', { class: 'stage-slot' }, view.el, h('div', { class: 'stage-bar' }, phase), h('div', { class: 'legend' }, h('span', {}, 'still'), h('div', { class: 'bar flowbar' }), h('span', {}, '2.2× or more')), source), panel));
  let mode = '', tick = () => {}, ux = .05, units = null;
  const list = rows => h('dl', { class: 'summary' }, ...rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));
  const health = () => { const sys = S.system; return sys && sys.level !== 'ok' ? h('div', { class: `notice ${sys.level === 'critical' ? 'bad' : 'warn'}` }, sys.messages.join(' ')) : null; };

  // ---- before a run
  function ready() {
    const c = current(), rate = S.tel?.mlups ? S.tel.mlups * 1e6 / NODES : RATE, time = id => `about ${fmtTime(S.hello.lengths[id] * 1024 / c.ux_target / rate)}`;
    view.live(null); view.paused = false; view.set({ ...c.view, g: 1, re: c.re, pace: c.units.speed / 7 }); veil.hidden = true; phase.textContent = `${c.name}, estimated`;
    source.textContent = A.mode === 'demo' ? 'This is the estimate from the Experiment page.' : 'This is the estimate from the Experiment page. Once you press Run, the picture comes from the solver.';
    const btn = h('button', { class: 'btn primary lg block' }), note = h('p', { class: 'small muted', style: 'text-align:center' }), info = h('div', { style: 'display:grid;gap:10px' });
    const rows = list([['In the channel', c.name], ['Fluid', `${c.units.speed.toFixed(1)} cm/s, ${c.units.visc.toFixed(1)} mPa·s, ${Math.round(c.units.dens)} kg/m³`], ['Reynolds number', String(Math.round(c.re))]]);
    const head = [h('h1', { class: 'panel-title', style: 'margin:0' }, 'Run the simulator'), h('div', {}, h('div', { class: 'row between', style: 'margin-bottom:8px' }, h('div', { class: 'field-label', style: 'margin:0' }, 'Your settings'), h('a', { href: '#/experiment' }, 'Change')), rows)];
    if (A.mode === 'demo') { tick = () => {}; return panel.replaceChildren(...head, h('div', { class: 'notice' }, h('b', {}, 'The solver runs on a computer, not on this website. '), 'You need a Mac, Windows or Linux computer with Python 3.12 or older. On a Chromebook, use the Experiment page instead.'),
      h('ol', { class: 'steps-list' }, h('li', {}, 'Download the project from GitHub.'), h('li', {}, 'Open a terminal in its folder and type ', h('code', {}, './install.sh'), ' once.'), h('li', {}, 'Type ', h('code', {}, './run.sh web'), '. This site opens with the simulator switched on. On Windows, use ', h('code', {}, 'install.bat'), ' and ', h('code', {}, 'run.bat web'), '.')),
      h('a', { class: 'btn primary lg block', href: REPO, target: '_blank', rel: 'noopener' }, 'Get it on GitHub')); }
    const pick = radios(h('div', { class: 'group choice-list', role: 'radiogroup', 'aria-label': 'Run length' }, LENGTHS.map(([id, n, b]) => h('button', { class: 'choice', role: 'radio', 'aria-checked': String(id === length), onclick: () => { length = id; [...pick.children].forEach((x, i) => x.setAttribute('aria-checked', String(LENGTHS[i][0] === id))); } },
      h('span', {}, n, h('small', {}, b)), h('span', { class: 't' }, id === 'converge' ? '5 to 10 min' : id === 'manual' ? 'no limit' : time(id))))));
    tick = () => { const cool = S.cooldown.active, measuring = S.state.state === 'measuring', lost = A.mode !== 'live'; btn.disabled = cool || lost || !!c.problem;
      btn.replaceChildren(...(lost ? ['Solver not connected'] : cool ? [`Resting… ${fmtClock(ctx.remainingCooldown())}`] : [icon('play'), 'Run']));
      note.textContent = lost ? 'It has closed. Start it again, then reload this page.' : cool ? S.cooldown.reason || 'Runs are spaced out so your computer can cool down.' : measuring ? 'The solver is still measuring a clear channel for your last result. Starting a new run stops that.' : 'It runs on this computer and uses all of its power for a while.'; };
    btn.onclick = () => { btn.disabled = true; S.failure = null; rememberUnits(c.units); A.startRun({ ...c.clot, tau_s: c.tau_s, ux_target: c.ux_target, stop: length === 'converge' || length === 'manual' ? { mode: length } : { mode: 'steps', size: length } }); };
    const h_ = health(); if (c.problem) info.append(h('div', { class: 'notice warn' }, c.problem)); if (h_) info.append(h_);
    panel.replaceChildren(...head, h('div', {}, h('div', { class: 'field-label' }, 'How long should it run?'), pick), info, h('div', { style: 'display:grid;gap:10px' }, btn, note)); tick();
  }

  // ---- during a run
  let paint = () => {};
  function running() {
    const set = S.state.settings, v = toView(set.clot), name = nameOf(set.clot); ux = set.ux_target; units = unitsFor(set);
    view.live(null); view.set({ ...(v || { kind: 'clear', s: 0 }), g: 1, pace: 1 }); if (S.frame) view.live(S.frame, ux);
    const n = h('div', { class: 'n' }, '—'), w = h('div', { class: 'w' }, 'fastest fluid'), word = h('p', { class: 'lede', style: 'font-size:17px;max-width:none' }), bar = h('i'), pct = h('span', {}), eta = h('span', {}), warn = h('div', { style: 'display:grid;gap:10px' });
    const dp = h('canvas', { class: 'spark' }), res = h('canvas', { class: 'spark' }), step = h('b', { class: 'nums' }, '—'), across = h('b', { class: 'nums' }, '—'), score = h('b', { class: 'nums' }, '—'); let mlups = 0;
    const pause = h('button', { class: 'btn', onclick: () => A.command(S.state.state === 'paused' ? 'resume' : 'pause') }), stop = h('button', { class: 'btn danger', onclick: () => { A.command('stop'); stop.disabled = true; eta.textContent = 'Stopping…'; } }, icon('stop'), 'Stop and see the result');
    const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim(), title = h('h1', { class: 'panel-title', style: 'margin:0' });
    panel.replaceChildren(title, h('div', { class: 'bigval' }, n, w), word, h('div', { style: 'display:grid;gap:8px' }, h('div', { class: 'bar' }, bar), h('div', { class: 'row between small muted nums' }, pct, eta)), warn,
      h('div', { class: 'sparks' }, h('div', { class: 'card' }, h('div', { class: 'small muted' }, 'Pressure needed'), dp), h('div', { class: 'card' }, h('div', { class: 'small muted' }, 'Still changing'), res)),
      h('div', { class: 'score' }, h('div', {}, h('div', { class: 'name' }, 'Solver speed'), h('span', { class: 'tech' }, 'Million grid cells updated every second')), h('div', {}, score, ' MLUPS')),
      h('p', { class: 'small muted' }, step, ' steps. The fluid has crossed the channel ', across, ' times.'), h('div', { class: 'panel-foot' }, pause, stop));
    source.textContent = 'Live from the solver on this computer. Streaks are left out where the fluid is too slow to tell its direction.';
    tick = () => {};
    paint = () => { const st = S.state.state, t = S.tel, stopRule = set.stop || {}; title.textContent = st === 'paused' ? 'Paused' : st === 'preparing' ? 'Getting ready' : 'Running'; phase.textContent = `${name}, ${st === 'paused' ? 'paused' : 'live'}`;
      veil.hidden = st !== 'preparing' || !!S.frame; veil.querySelector('b').textContent = 'Getting ready'; veil.querySelector('p').textContent = 'The solver takes a few seconds to warm up.'; view.paused = st === 'paused';
      pause.replaceChildren(icon(st === 'paused' ? 'play' : 'pause'), st === 'paused' ? 'Resume' : 'Pause'); pause.disabled = st === 'preparing'; const hw = health(); warn.replaceChildren(...[hw, S.warnings.length ? h('div', { class: 'notice warn' }, 'Part of the flow is getting very fast. The result may be less reliable.') : null].filter(Boolean));
      if (S.frame) n.replaceChildren(...(units ? [(S.frame.vmax / ux * 1.5 * units.speed).toFixed(1), h('small', {}, ' cm/s')] : [`${(S.frame.vmax / ux).toFixed(1)}×`, h('small', {}, ' the open channel')]));
      if (!t) return; if (t.mlups && st === 'running') { mlups = mlups ? mlups * .9 + t.mlups * .1 : t.mlups; score.textContent = Math.round(mlups); } word.textContent = PHASES.findLast(p => t.ft >= p[0])[2]; step.textContent = t.step.toLocaleString(); across.textContent = t.ft.toFixed(1); sparkline(dp, S.series.dp, css('--accent')); sparkline(res, S.series.res, css('--ink-3'));
      const share = stopRule.mode === 'steps' ? t.step / stopRule.steps : stopRule.mode === 'converge' ? clamp((-.4 - Math.log10(Math.max(t.residual, 1e-12))) / 4.6, 0, .99) : null; bar.style.width = share == null ? '100%' : `${share * 100}%`; bar.style.opacity = share == null ? .3 : 1;
      pct.textContent = share == null ? 'Runs until you stop it' : stopRule.mode === 'converge' ? `Settling, roughly ${Math.round(share * 100)}%` : `${Math.round(share * 100)}%`; if (!stop.disabled) eta.textContent = stopRule.mode === 'steps' && t.mlups ? `${fmtTime((stopRule.steps - t.step) * NODES / t.mlups / 1e6)} left` : ''; };
    paint();
  }

  // ---- it broke
  function failed() {
    const f = S.failure, t = f.technical || {}; veil.hidden = true; tick = () => {}; phase.textContent = 'Stopped'; source.textContent = 'The last picture before the solver stopped.';
    const raw = [['error code', t.code], ['step', t.step], ['where (x, y)', t.x != null ? `${t.x}, ${t.y}` : null], ['density ρ', fmtNum(t.rho, 5)], ['speed² (u²)', fmtNum(t.u2, 5)]].filter(([, v]) => v != null && v !== '—');
    panel.replaceChildren(h('h1', { class: 'panel-title', style: 'margin:0' }, f.title), h('p', { class: 'lede', style: 'font-size:17px' }, f.message), h('div', { class: 'row' }, h('a', { class: 'btn primary', href: '#/experiment' }, 'Change the settings'), h('button', { class: 'btn', onclick: () => { S.failure = null; sync(); } }, 'Try again')),
      h('details', { class: 'adv' }, h('summary', {}, 'Technical details'), h('div', { class: 'pad' }, t.log ? h('pre', { class: 'small', style: 'white-space:pre-wrap;margin:0' }, t.log) : list(raw.map(([k, v]) => [k, String(v)])))));
  }
  function sync() { const next = S.failure ? 'failed' : ACTIVE.includes(S.state.state) ? 'running' : 'ready'; if (next !== mode) { mode = next; ({ failed, running, ready })[next](); } else if (next === 'running') paint(); else tick(); }
  sync();
  const offs = [A.on('ui:state', sync), A.on('ui:failed', sync), A.on('ui:system', sync), A.on('ui:warning', sync), A.on('connection', sync), A.on('ui:telemetry', () => mode === 'running' && paint()),
    A.on('ui:frame', f => { if (mode === 'running') { view.live(f, ux); if (!veil.hidden) paint(); } }), A.on('ui:rejected', m => { ctx.toast(m.problems?.[0] || m.message || 'That run could not start.'); sync(); })], timer = setInterval(() => tick(), 1000);
  return () => { offs.forEach(f => f()); clearInterval(timer); view.destroy(); };
}
