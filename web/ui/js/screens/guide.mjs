import { h } from '../ui.mjs';
import { icon } from '../icons.mjs';

const LESSONS = [
  ['Reading the picture', 'What the colours and streaks mean.', [
    ['A side view', 'You see the channel from the side, with the fluid flowing from left to right. The dark shapes are solid.'],
    ['Colour is speed', 'Dark blue is nearly still. Bright blue is the top speed of an open channel. Purple, pink and orange are faster still.', 'swatch'],
    ['Streaks', 'Short streaks drift along with the fluid, faster where it is faster. On a live run they are left out where the fluid is too slow to tell its direction.'],
    ['Shape edges', 'The edge of each shape picks up the colour of the fluid beside it. That is only for looks.']]],
  ['The four shapes', 'What each one does to the flow.', [
    ['Narrowing', 'Both walls bulge inwards. The same fluid has to fit through a smaller gap, so it speeds up.'],
    ['Cylinder', 'A round post splits the flow in two and leaves a slow pocket, called a wake, behind it.'],
    ['Step', 'A block on the floor. The flow lifts over it, and behind it some fluid turns back on itself.'],
    ['Wing', 'A wing shape you can tilt. The fluid runs faster over the top than underneath. This is slow, thick fluid in a narrow channel, so it does not behave like a real aircraft.']]],
  ['Why the flow speeds up', 'The same amount of fluid has to get through.', [
    ['Keeping up', 'The same amount of fluid must pass every second. When the gap narrows, it has to move faster to keep up, like water through a pinched hose.'],
    ['The equation', 'In class this is A₁v₁ = A₂v₂. Halve the gap and the average speed doubles. The fastest fluid, in the middle, does not always double, because the fluid also rubs against the walls.']]],
  ['Speed, pressure and Reynolds number', 'The three results.', [
    ['Fastest fluid', 'The top speed anywhere in the channel, next to the top speed with nothing in the way.'],
    ['Pressure', 'How hard you have to push to keep the fluid moving. Squeezing it through a gap or around a shape takes more.'],
    ['Reynolds number', 'Compares the momentum of the fluid with its thickness: ρvH/μ. When it is low, thickness wins and the fluid creeps. When it is high, momentum wins and fast streams reach further.']]],
  ['Estimate or simulation?', 'Two ways to get an answer here.', [
    ['The Experiment page', 'It answers at once by blending flows that were worked out beforehand. For now those come from a small test calculation, so treat the numbers as approximate.'],
    ['The simulator', 'It works the flow out from scratch on your own computer. It takes longer, and its answer is the better one once the flow has settled.']]],
  ['How we know it is right', 'The simulator, checked against exact answers. The instant estimates are not checked this way.', [
    ['Exact flow', 'In a straight channel, the exact speed profile is a parabola (Poiseuille flow). On the finest of four grids, the simulated speeds were 0.25% off. Most of that comes from the fluid getting very slightly less dense along the channel. The shape of the profile alone matched to about 0.03% on every grid.'],
    ['Viscosity and mass', 'Pressure drop scaled with viscosity to within 1%, and the flow in matched the flow out to within 0.03%.'],
    ['Grid checks', 'Repeating runs on coarser and finer grids changed the pressure drop by less than 0.25%.']]],
  ['Where simple theory fails', 'Lubrication theory against the simulator.', [
    ['The prediction', 'Lubrication theory predicts the pressure drop from the channel height alone, by adding up the rubbing of the fluid against the walls.'],
    ['Mild narrowing', 'Up to about 30% blockage, theory and simulation agree closely.'],
    ['Severe narrowing', 'At 75% blockage, the simulated pressure drop is 2.6 times the prediction. The theory leaves out inertia, the extra push needed to speed the fluid up through the gap, which is about a third to 40% of the pressure drop at these speeds.']]],
  ['Why a run takes a while', 'And why the app asks your computer to rest.', [
    ['Settling', 'The simulator moves the fluid forward in tiny steps, hundreds of them every second, until the picture stops changing. If you stop early, the pressure can still be well off.'],
    ['MLUPS', 'The solver’s speed score: million lattice updates per second, or how many million grid cells it updates every second. This grid has about 278,000 cells, so 200 MLUPS is about 720 steps a second. It measures your computer’s speed, not how accurate the answer is.'],
    ['Resting', 'Between runs the app asks the computer to rest so it does not overheat. The wait ends once the computer reports that it has cooled down.']]],
  ['Where you meet this', 'Pipes, rivers and arteries.', [
    ['Everyday flow', 'The same ideas describe water in a pipe, a river around a bridge post and air around a wing.'],
    ['Arteries', 'In atherosclerosis, plaque narrows an artery, and the blood speeds up through the gap. Real arteries are three-dimensional and flexible, and the heartbeat makes the flow pulse, so this model shows the idea, not numbers for any patient.']]],
  ['What this can’t tell you', 'The limits of a simplified model.', [
    ['A simple model', 'It is flat and two-dimensional, with stiff walls, a fluid of constant thickness and a steady inflow.'],
    ['Stepped edges', 'The solver draws shapes on a square grid, so a curved edge is really a fine staircase. Numbers right at the surface are less reliable.'],
    ['For learning', 'Use it to build intuition about flow. It is not a medical or engineering tool.']]],
];

// The lesson a science judge asks about first; its numbers come from the lesson text above.
const FEATURE = 'How we know it is right';
const CHECKS = [['0.25%', 'from the exact straight-channel flow'], ['1%', 'pressure drop scaling with viscosity'], ['0.25%', 'change on coarser and finer grids']];

export function mount(el, ctx, _n, [which]) {
  const open = (title, steps) => {
    const dlg = h('dialog', { class: 'modal', 'aria-label': title },
      h('div', { class: 'dialog-head' }, h('h2', {}, title), h('button', { class: 'btn icon', 'aria-label': 'Close', onclick: () => dlg.close() }, icon('close', 18))),
      h('div', { class: 'dialog-body' }, steps.map(([t, p, extra]) => h('div', { class: 'stepcard' }, h('b', {}, t), p, extra === 'swatch' ? h('div', { class: 'swatch-demo', style: 'margin-top:12px' }) : null))));
    dlg.addEventListener('close', () => { dlg.remove(); if (location.hash !== '#/guide') history.replaceState(null, '', '#/guide'); }); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  };
  // each card is a real heading plus one button; the button's hit area covers the whole card
  const more = (t, steps) => h('button', { class: 'more', 'aria-label': `Read the lesson: ${t}`, onclick: () => open(t, steps) }, 'Read the lesson');
  el.append(h('div', { class: 'stack', style: 'gap:24px' }, h('h1', {}, 'Guide'), h('p', { class: 'lede', style: 'max-width:44ch' }, 'Short lessons on how fluids move. Pick one.'),
    h('div', { class: 'lessons' }, [LESSONS.find(l => l[0] === FEATURE), ...LESSONS.filter(l => l[0] !== FEATURE)].map(([t, p, steps]) => t === FEATURE
      ? h('article', { class: 'lesson feature' }, h('div', { class: 'lesson-copy' }, h('h2', {}, t), h('p', {}, p), more(t, steps)),
          h('dl', { class: 'checks' }, ...CHECKS.flatMap(([n, w]) => [h('dt', { class: 'nums' }, n), h('dd', {}, w)])))
      : h('article', { class: 'lesson' }, h('h2', {}, t), h('p', {}, p), more(t, steps))))));
  const deep = LESSONS[+which];      // #/guide/3 opens that lesson straight away
  if (deep) open(deep[0], deep[2]);
}
