// Home page: every obstacle is shown however fast the page is scrolled, and the obstacle menu goes straight to one.
//     node web/tests/test_home_scroll.mjs
// Runs the real home.mjs with the page, the drawing and the scroll library replaced by stand-ins.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const KINDS = ['narrow', 'cyl', 'step', 'wing'], NAMES = ['Narrowed Channel', 'Cylinder', 'Step', 'Tilted Wing'];
const page = {};
globalThis.window = globalThis; globalThis.page = page;
globalThis.matchMedia = () => ({ matches: false }); globalThis.innerHeight = 0;
const main = { style: {}, offsetTop: 0 }, limit = () => parseFloat(main.style.maxHeight || 1);      // how far down the page goes right now (0..1)
globalThis.document = { getElementById: () => main };
globalThis.scrollTo = o => { page.target = o.top; page.instant = o.behavior === 'instant'; };
const stubs = `
const node = (tag, attrs, kids) => ({ tag, attrs, kids, firstChild: kids[0], style: { setProperty() {} }, classList: { toggle() {} }, setAttribute(k, v) { attrs[k] = v; }, removeAttribute(k) { delete attrs[k]; }, toggleAttribute() {}, append() {}, replaceChildren() {} });
const h = (tag, attrs = {}, ...kids) => { const e = node(tag, attrs, kids.flat()); if (tag === 'button') page.buttons.push(e); return e; }, icon = () => node('svg', {}, []);
const SMAX = { narrow: 1, cyl: 1, step: 1, wing: 1 };
class FlowView { constructor() { this.now = { peak: 1 }; this.gl = 1; this.el = node('div', {}, []); page.view = this; } set(o) { this.o = o; } destroy() {} }
const tl = { to: () => tl, add: () => tl, fromTo: () => tl }, gsap = { registerPlugin() {}, killTweensOf() {}, timeline: () => tl };
const ScrollTrigger = { create(o) { page.trig = o; return { start: 0, end: 1, kill() {} }; } };
`;
const src = readFileSync(new URL('../ui/js/screens/home.mjs', import.meta.url), 'utf8').replace(/^import .*$/gm, '').replace(/^export \{.*$/gm, '');
const { mount } = await import('data:text/javascript,' + encodeURIComponent(stubs + src));

let at = 0, close;
const open = () => { close?.(); assert.equal(main.style.maxHeight || '', '', 'leaving Home frees the page'); page.buttons = []; at = 0; close = mount({ append() {} }, { S: { history: [] } }); };
/** scroll to `to` (0..1 of the page) at `speed` pages per second, then wait; returns the obstacles that reached near full size, in order.
 *  Like a browser, never past the end of the page; and the page may not leave an obstacle behind that has not been shown */
function scroll(to, speed, seconds = 15) {
  const shown = [];
  for (let k = 0; k < seconds * 60; k++) {
    const goal = Math.min(to, limit()), d = goal - at; if (d) { at += Math.sign(d) * Math.min(Math.abs(d), speed / 60); page.trig.onUpdate({ progress: at, direction: Math.sign(d) }); }
    page.view.onstep(1 / 60); const { kind, s, g } = page.view.o;
    const lit = menu().findIndex(b => b.attrs['aria-current'] === 'true'); assert.ok(lit < 0 || KINDS[lit] === kind, `the menu marks ${KINDS[lit]} while ${kind} is on screen`);
    if ((kind === 'wing' ? g >= 1 && s > 12 : s > .85) && !shown.includes(kind)) shown.push(kind);
    if (to === 1) assert.ok(at * 8.85 <= 1.7 + (shown.length + .7) * 1.5 || shown.length === 4, `page at ${at.toFixed(2)} with only ${shown} shown`);
  }
  return shown;
}
const menu = () => page.buttons.filter(b => /^\d$/.test(b.kids[0]?.kids?.[0]));

for (const [name, speed] of [['flick', 2], ['fast', .35], ['normal', .135], ['slow', .068]]) {
  open(); assert.deepEqual(scroll(1, speed, 20), KINDS, `${name} scroll`); assert.equal(page.view.fade, 1, `${name} scroll ends on the headline`);
}

open();
assert.deepEqual(menu().map(b => b.kids.map(k => k.kids.join('')).join('')), NAMES.map((n, i) => `${i + 1} - ${n}`));
/** click a menu entry: the page follows the way the browser would, at once or smoothly */
const pick = (i, seconds) => { menu()[i].attrs.onclick(); if (page.instant) { at = page.target; page.trig.onUpdate({ progress: at, direction: 1 }); } return scroll(page.target, 1, seconds); };
for (const i of [3, 0, 2, 1]) {      // forward and back, past the ones in between
  assert.deepEqual(pick(i, .7).at(-1), KINDS[i], `${KINDS[i]} is there within 0.7 s of the click`); scroll(at, 1, 3);
  assert.equal(page.view.o.kind, KINDS[i], `menu stops on ${KINDS[i]}`); assert.deepEqual(menu().map(b => b.attrs['aria-current'] === 'true'), KINDS.map((_, j) => j === i));
}
open(); assert.deepEqual(pick(3, 6), ['wing'], 'the menu does not play the obstacles in between');
scroll(0, 1, 6); assert.deepEqual(scroll(1, 2), KINDS, 'scrolling waits again after a menu jump');
open(); pick(3, .1); assert.deepEqual(scroll(0, 2, 6).includes('wing'), false, 'scrolling away cancels a jump'); assert.deepEqual(scroll(1, 2), KINDS);
console.log('home scroll: ok');
