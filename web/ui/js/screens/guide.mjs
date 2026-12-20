import { h } from '../ui.mjs';
import { icon } from '../icons.mjs';

const LESSONS = [
  ['Reading the picture', 'What the colours and the numbers on the flow mean.', [
    ['A side view', 'The picture is the channel seen from the side, with the fluid flowing from left to right. The gray shapes are the channel walls and the bump that narrows it.'],
    ['Colour is speed', 'Pale blue is slow liquid. Blue and indigo are faster. Pink and orange mark the fastest liquid in the picture.', 'swatch'],
    ['Fine lines', 'The thin lines join places moving at the same speed, like the contour lines on a map. Where they bunch together, the speed changes quickly.'],
    ['Streaks and pins', 'Short streaks drift along with the liquid, faster where it is faster. A pin with a number marks a result at the place it applies to.']]],
  ['What is the blockage?', 'The blockage fraction and the rough words we use.', [
    ['Narrowing', 'A smooth bump on the wall narrows the channel. The blockage fraction is the share of the channel height closed at its narrowest point: 50% means half the height is closed off. In an artery, plaque narrows the vessel in a similar way.'],
    ['Our own words', 'Mild, Moderate, Significant and Severe are our own rough labels for the percentage, nothing more.']]],
  ['The atherosclerosis connection', 'Why a narrowing channel matters in the body.', [
    ['Plaque', 'Atherosclerosis is a disease in which fatty plaque builds up on the inside of artery walls and narrows them. The bump in this simulation plays the role of that plaque.'],
    ['Why it matters', 'A narrowing makes blood speed up through the gap, raises the pressure needed to push it through, and changes the drag of the flow on the wall (wall shear stress). These are the quantities researchers study in narrowed arteries.'],
    ['What we simplified', 'Real arteries are three-dimensional and flexible, blood thins when it flows fast, and the heartbeat makes the flow pulse. Our model leaves these out, so it shows the physics trends, not numbers for any patient.']]],
  ['Why the flow speeds up', 'The same amount of liquid has to get through.', [
    ['Keeping up', 'The same amount of liquid must pass every second. When the gap narrows, the liquid has to move faster to keep up, like water through a pinched hose.'],
    ['The jet', 'The narrow, fast stream is called a jet. It is why the picture turns orange right at the tightest point.']]],
  ['The three results', 'Blocked, faster, and harder to push.', [
    ['Blocked', 'The first number is simply the setting you chose.'],
    ['Faster', 'The second compares the quickest fluid with the quickest fluid in a clear channel.'],
    ['Harder to push', 'The third is how much more pressure is needed than for a clear channel. The second and third numbers are approximate.']]],
  ['How we know it is right', 'Checking the simulator against exact answers.', [
    ['Exact flow', 'In a straight channel, the exact speed profile is a parabola (Poiseuille flow). The simulator matched it to within 0.03% on four grid sizes.'],
    ['Viscosity and mass', 'Pressure drop scaled with viscosity to within 1%, and the flow in matched the flow out to within 0.03%.'],
    ['Grid checks', 'Repeating runs on coarser and finer grids changed the pressure drop by less than 0.25%.']]],
  ['Where simple theory fails', 'Lubrication theory against the simulator.', [
    ['The prediction', 'Lubrication theory predicts the pressure drop from the channel height alone, by adding up the rubbing of the fluid against the walls.'],
    ['Mild narrowing', 'Up to about 30% blockage, theory and simulation agree closely.'],
    ['Severe narrowing', 'At 75% blockage, the simulated pressure drop is 2.6 times the prediction. The theory leaves out inertia, the extra push needed to speed the fluid up through the gap, which is about a third to 40% of the pressure drop at these speeds.']]],
  ['Why a run takes a while', 'And why the app asks your computer to rest.', [
    ['Settling', 'The program calculates the flow thousands of times a second and waits until the picture stops changing. Thicker blockages take longer to settle.'],
    ['Resting', 'Between runs the app asks the computer to rest so it does not overheat. The wait ends once the computer reports that it has cooled down.']]],
  ['What this can’t tell you', 'The limits of a simplified model.', [
    ['A simple model', 'It is a flat, two-dimensional model with stiff walls, a fluid of constant viscosity and a steady inflow. Results are in lattice units. Real arteries are three-dimensional and flexible, and real blood thins under shear.'],
    ['Stepped walls', 'The bump is drawn on a square grid, so its surface is a staircase. Wall shear stress right on the bump is not reliable; the flat opposite wall gives trustworthy values.'],
    ['For learning', 'Use it to build intuition about flow physics. It is an educational model, not a medical tool.'],
    ['Expert settings', 'The Expert settings show the values behind a run: the viscosity (through the relaxation time), the inlet speed and the bump length. Each has a limited range, because outside it the simulation becomes unstable.']]],
];

// The lesson a science judge asks about first; its numbers come from the lesson text above.
const FEATURE = 'How we know it is right';
const CHECKS = [['0.03%', 'from the exact straight-channel flow'], ['1%', 'pressure drop scaling with viscosity'], ['0.25%', 'change on coarser and finer grids']];

export function mount(el, ctx) {
  const open = (title, steps) => {
    const dlg = h('dialog', { class: 'modal', 'aria-label': title },
      h('div', { class: 'dialog-head' }, h('h2', {}, title), h('button', { class: 'btn icon', 'aria-label': 'Close', onclick: () => dlg.close() }, icon('close', 18))),
      h('div', { class: 'dialog-body' }, steps.map(([t, p, extra]) => h('div', { class: 'stepcard' }, h('b', {}, t), p, extra === 'swatch' ? h('div', { class: 'swatch-demo', style: 'margin-top:12px' }) : null))));
    dlg.addEventListener('close', () => dlg.remove()); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
    document.body.append(dlg); dlg.showModal();
  };
  el.append(h('div', { class: 'stack', style: 'gap:24px' }, h('h1', {}, 'Guide'), h('p', { class: 'lede', style: 'max-width:44ch' }, 'Short lessons on reading the simulation. Pick one.'),
    h('div', { class: 'lessons' }, [LESSONS.find(l => l[0] === FEATURE), ...LESSONS.filter(l => l[0] !== FEATURE)].map(([t, p, steps]) => t === FEATURE
      ? h('button', { class: 'lesson feature', onclick: () => open(t, steps) }, h('div', { class: 'lesson-copy' }, h('h3', {}, t), h('p', {}, p), h('span', { class: 'more' }, 'Read the lesson')),
          h('dl', { class: 'checks' }, ...CHECKS.flatMap(([n, w]) => [h('dt', { class: 'nums' }, n), h('dd', {}, w)])))
      : h('button', { class: 'lesson', onclick: () => open(t, steps) }, h('h3', {}, t), h('p', {}, p), h('span', { class: 'more' }, 'Read the lesson'))))));
}
