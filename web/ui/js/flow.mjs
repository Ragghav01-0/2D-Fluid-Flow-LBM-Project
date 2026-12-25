// The channel window: recorded velocity fields, reshaped and blended on the GPU. Units: channel height = 1, speed 1 = the open channel's top speed.
// The recorded fields (data.js and data/<shape>.json) are stand-ins from a small test calculation, not from the project's solver; live() shows the solver's own frames.
import { h } from './ui.mjs';
const { w: FW, h: FH, x0: FX, len: FL, res: RES, k: RAW } = window.FLOW;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const still = matchMedia('(prefers-reduced-motion: reduce)'), KIND = { narrow: 1, cyl: 2, step: 3, wing: 4 };
export const RE = [RES[0], RES.at(-1)], SMAX = { narrow: .6, cyl: .5, step: .5, wing: 15 };
const clear = new Float32Array(FW * FH * 2); for (let j = 0; j < FH; j++) { const y = (j + .5) / FH; for (let i = 0; i < FW; i++) clear[(j * FW + i) * 2] = 4 * y * (1 - y); }
const dec = r => { if (!r.f) { const s = atob(r.d), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); r.f = Float32Array.from(new Int16Array(u.buffer), v => v / 8000); r.d = 0; } return r; };
export const clearDp = re => 12 * 3.6 / re * .954;           // straight channel, 3.6 heights long, in rho U^2; .954 = what these coarse placeholder runs give against the exact value
/** One recorded size at any Reynolds number in range: the same shape at two recorded values, blended. */
/** velocity plus stream function (the flow summed up from the floor), packed for the GPU */
function pack(f) { const o = new Float32Array(FW * FH * 4); for (let i = 0; i < FW; i++) { let t = 0; for (let j = 0; j < FH; j++) { const k = j * FW + i, u = f[k * 2]; t += u / FH / 2; o[k * 4] = u; o[k * 4 + 1] = f[k * 2 + 1]; o[k * 4 + 2] = t; t += u / FH / 2; } } return o; }
const memo = new Map(), clear4 = pack(clear), got = {}, wait = {};
/** each shape's fields come in their own file; until it arrives the shape is drawn around a plain flow */
export const ready = kind => got[kind] || !RAW[kind] ? Promise.resolve() : (wait[kind] ||= fetch(new URL(`../data/${kind}.json`, import.meta.url)).then(r => r.json()).then(a => { RAW[kind].forEach((x, i) => x.r.forEach((r, n) => { r.d = a[i][n]; })); got[kind] = true; }));
Object.keys(RAW).reduce((p, k) => p.then(() => ready(k)), Promise.resolve()).catch(e => console.warn('Flow data did not load:', e.message));
function frame(kind, i, re) {
  const L = RAW[kind]; if (i < 0) return { s: 0, peak: 1, top: 1, bot: 1, dp: clearDp(re), f: clear, id: 'c' };
  let n = 0; while (n < RES.length - 2 && re > RES[n + 1]) n++; const t = Math.round(clamp(Math.log(re / RES[n]) / Math.log(RES[n + 1] / RES[n]), 0, 1) * 240) / 240, id = `${kind}${i}${n}${t}`;
  if (!got[kind]) { const a = L[i].r[n], b = L[i].r[n + 1], m = k => a[k] * (1 - t) + b[k] * t; return { s: L[i].s, peak: m('peak'), top: m('top'), bot: m('bot'), dp: Math.exp(Math.log(a.dp) * (1 - t) + Math.log(b.dp) * t), f: clear, id: 'c' }; }
  if (!memo.has(id)) { if (memo.size > 24) memo.delete(memo.keys().next().value); const a = dec(L[i].r[n]), b = dec(L[i].r[n + 1]), m = k => a[k] * (1 - t) + b[k] * t, f = new Float32Array(a.f.length); for (let q = 0; q < f.length; q++) f[q] = a.f[q] * (1 - t) + b.f[q] * t; memo.set(id, { s: L[i].s, peak: m('peak'), top: m('top'), bot: m('bot'), dp: Math.exp(Math.log(a.dp) * (1 - t) + Math.log(b.dp) * t), f, id }); }
  return memo.get(id);
}
/** the two recorded sizes either side of s, and how far between them it is */
function pick(kind, s, re) {
  if (kind === 'clear') { const A = frame('clear', -1, re); return { A, B: A, mix: 0 }; }
  const off = kind === 'wing' ? 0 : 1, L = RAW[kind], at = i => i < off ? 0 : L[i - off].s; let i = 0; while (i < L.length + off - 2 && s > at(i + 1)) i++; const A = frame(kind, i - off, re), B = frame(kind, i + 1 - off, re); return { A, B, mix: clamp((s - A.s) / (B.s - A.s), 0, 1) };
}
export const estimate = (kind, s, re) => { const { A, B, mix } = pick(kind, s, clamp(re, ...RE)); return { peak: A.peak + (B.peak - A.peak) * mix }; };
const HEAD = `#version 300 es
precision highp float; uniform float asp,cx,s,g; uniform int kind; in vec2 uv; out vec4 o;
const float FX=${FX.toFixed(5)},FL=${FL.toFixed(5)};
float bump(float x){return abs(x)<.75?.5*(1.+cos(4.18879*x)):0.;} float es(float x){return smoothstep(-.75,-.3,x)-smoothstep(.3,.75,x);}
vec2 warp(vec2 p,float k){ float x=p.x,y=p.y;
  if(kind==1){float a=.5*s*bump(x),b=.5*k*bump(x);return vec2(x,b+(y-a)/(1.-2.*a)*(1.-2.*b));}
  if(kind==3){float m=es(x),a=s*m,b=k*m;return vec2(x,b+(y-a)/(1.-a)*(1.-b));}
  if(kind==2){if(k==0.||s==0.)return p;float d=length(p-vec2(0,.5)),f=mix(k/s,1.,smoothstep(.5,1.6,d/max(s,.05)*.5));return vec2(0,.5)+(p-vec2(0,.5))*f;}
  if(kind==4){vec2 q=p-vec2(0,.5);float d=length(q),t=radians(k-s)*exp(-d*d/.5),z=1./max(g,.15);q*=mix(z,1.,max(smoothstep(.3,1.3,d),smoothstep(.1,.42,abs(p.y-.5))));return vec2(0,.5)+vec2(q.x*cos(t)+q.y*sin(t),-q.x*sin(t)+q.y*cos(t));}
  return p;}
`;
const FS1 = HEAD + `uniform sampler2D A,B,C; uniform float mixv,sa,sb;
vec3 tx(sampler2D T,vec2 p){ vec2 sz=vec2(textureSize(T,0)),c=vec2((p.x+FX)/FL,clamp(p.y,0.,1.))*sz-.5,i=floor(c),f=c-i,f2=f*f,f3=f2*f;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.,g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0)/sz,h1=(i+1.5+w3/g1)/sz;
  return (texture(T,h0).rgb*g0.x+texture(T,vec2(h1.x,h0.y)).rgb*g1.x)*g0.y+(texture(T,vec2(h0.x,h1.y)).rgb*g0.x+texture(T,h1).rgb*g1.x)*g1.y;}
void main(){ vec2 p=vec2((uv.x-cx)*asp,uv.y); vec3 v=mix(tx(A,warp(p,sa)),tx(B,warp(p,sb)),mixv); if(kind==4)v=mix(tx(C,p),v,clamp(g*1.2-.2,0.,1.)); o=vec4(v,1.); }`;
const LIB = HEAD + `uniform sampler2D V; uniform float px,power;
float sd(vec2 p){ float x=p.x,y=p.y;
  if(kind==1){float h=.5*s*bump(x);return min(y-h,1.-h-y);} if(kind==2)return s>.004?length(p-vec2(0,.5))-s*.5:9.;
  if(kind==3){if(s<.004)return 9.;float r=min(.08,s*.6);vec2 q=vec2(abs(x)-.35+r,y-s+r);return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
  if(kind==4&&g>.02){float t=radians(s);vec2 d=(p-vec2(0,.5))/g,a=vec2(d.x*cos(t)-d.y*sin(t),d.x*sin(t)+d.y*cos(t));float c=clamp(a.x/1.1+.5,0.,1.),h=.825*(.2969*sqrt(c)-.126*c-.3516*c*c+.2843*c*c*c-.1036*c*c*c*c);vec2 m=vec2(abs(a.x)-.55,abs(a.y)-h);return (max(m.x,m.y)>0.?length(max(m,0.)):max(m.x,m.y))*g;} return 9.;}
vec3 ramp(float v){ vec3 c=mix(vec3(.022,.066,.172),vec3(.05,.15,.36),smoothstep(0.,.5,v)); c=mix(c,vec3(.07,.34,.78),smoothstep(.45,1.02,v)); c=mix(c,vec3(.04,.52,1.),smoothstep(1.,1.36,v)); c=mix(c,vec3(.49,.48,1.),smoothstep(1.3,1.62,v)); c=mix(c,vec3(1.,.39,.51),smoothstep(1.56,1.88,v)); return mix(c,vec3(1.,.62,.04),smoothstep(1.84,2.16,v)); }
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
`;
// the fluid alone: soft by nature, so it can be drawn small and stretched
const FS2 = LIB + `uniform sampler2D N; uniform float low,time,pace,scrim,fade;
void main(){ vec2 p=vec2((uv.x-cx)*asp,uv.y),v=texture(V,uv).rg; float d=sd(p),dim=1.;
  if(scrim>0.){ vec2 k=(uv-vec2(.2,-.04))/vec2(.62,.6); dim=(1.-.86*scrim*(1.-smoothstep(.3,1.,length(k))))*(1.-scrim*mix(.82,0.,smoothstep(0.,.42,uv.y)))*(1.-.62*fade)*(1.-.72*scrim*smoothstep(.84,1.,uv.y)); }      // calm ground for the words, kept in alpha for the obstacle
  if(d<-px*3.){ o=vec4(0.,0.,0.,dim); return; }      // hidden behind the obstacle
  float q=length(v)*smoothstep(0.,kind==4?.016:kind==2?min(.035,s*.1+.002):.035,d)*power;
  vec3 c=ramp(q);
  // dye in water: long unbroken threads along the fluid's own paths, each carried at the true local speed, so the middle slides past the edges.
  // Two copies half a cycle apart hide the moment each one starts again.
  vec3 V3=texture(V,uv).rgb; float h=V3.b,go=V3.r*power*pace*.556,f=0.,wide=1.-smoothstep(.5,1.6,length(V3.rg)*px*300.),l=smoothstep(.02,.7,q);
  float e2=0.; for(int i=0;i<2;i++){ float k=time/3.2+float(i)*.5,ph=fract(k),w=1.-abs(2.*ph-1.),id=floor(k)*7.3+float(i)*3.1,X=p.x-go*(ph-.5)*3.2+id,Y=p.x-go*ph*3.2+id*1.7; e2+=w*w;
    f+=w*((texture(N,vec2(X*.036,h*.80)).r-.5)*1.05*wide+(texture(N,vec2(X*.078+.3,h*1.02+.2)).r-.5)*.95*wide);          // wisps: a few channel heights long, between ribbons and flecks
    f+=w*(texture(N,vec2(Y*.0105,h*.022+.6)).r-.5)*.7; }      // soft fronts of dye: the middle runs ahead, so they bow downstream
  f=clamp(f/sqrt(e2),-1.,1.); c*=1.+f*.60*l; c+=max(f,0.)*max(f,0.)*l*l*.085*vec3(.6,.82,1.);      // depth in the gaps, a little light on the crests
  c+=vec3(.012,.030,.075)*(1.-.8*power)*exp(-2.2*dot(uv-vec2(.5,.62),uv-vec2(.5,.62))*4.);      // a little light in the resting fluid
  c=c*dim+(hash(uv*917.)-.5)/200.; o=vec4(c,dim); }`;
// the obstacle on top, always at the screen's own resolution so its outline stays sharp. Dark and matte, lit only by the fluid passing its edge
const FS3 = LIB + `uniform sampler2D F; uniform float css;
void main(){ vec2 p=vec2((uv.x-cx)*asp,uv.y); vec4 f=texture(F,uv); vec3 c=f.rgb; float d=sd(p);
  if(d<-.16)c=vec3(.030,.038,.056)*f.a;      // the plain middle
  else if(d<px){ vec2 n=vec2(sd(p+vec2(.002,0.))-sd(p-vec2(.002,0.)),sd(p+vec2(0.,.002))-sd(p-vec2(0.,.002))); float l=length(n); n/=max(l,1e-5); d/=max(l/.004,1.); float in_=max(-d,0.);      // true distance, so the line is as thick on a slope as on the flat
    vec3 near=vec3(0.); for(int k=0;k<4;k++){ vec2 w=p+n*(in_+.045+.035*float(k)); near+=ramp(length(texture(V,vec2(w.x/asp+cx,clamp(w.y,.02,.98))).rg)*power)*.25; }      // colour of the fluid passing beside this edge
    float line=1.-smoothstep(css*1.5-px*.6,css*1.5+px*.6,in_); vec3 body=vec3(.030,.038,.056)+near*.30*exp(-in_/.022)+vec3(.02,.035,.065)*exp(-in_/.045); body=mix(body,near*1.25+vec3(.12,.20,.34),line); c=mix(body*f.a+(hash(uv*917.)-.5)/200.,c,smoothstep(-px*.6,px*.6,d)); }
  o=vec4(c,1.); }`;
/** soft, seamless noise: blurred twice so neighbouring samples agree and the combed threads stay smooth */
function silk() { const n = 256; let a = Float32Array.from({ length: n * n }, Math.random); for (let k = 0; k < 2; k++) { const b = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let t = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) t += a[((y + j + n) % n) * n + (x + i + n) % n] * (2 - Math.abs(i)) * (2 - Math.abs(j)); b[y * n + x] = t / 16; } a = b; } return Uint8Array.from(a, v => clamp((v - .5) * 2.6 + .5, 0, 1) * 255); }
/** One solver frame (speed only, walls included, row 0 at the top) as a field on our grid; `ux` is the open channel's top speed.
 *  Direction comes from where the flow has to go: lines that keep the same share of the flow beneath them. In slow pockets that is a guess, so streaks skip them. */
const LOC = 1024 / 3 / 254, CELLS = 254;                          // the shape's centre, in channel heights from the inlet (web/physics.py)
function fromFrame({ w, h: fh, data, vmax }, ux, n) {
  const sp = new Float32Array(FW * FH), psi = new Float32Array(FW * FH), f = new Float32Array(FW * FH * 2), f4 = new Float32Array(FW * FH * 4), at = (i, j) => { const v = data[clamp(j, 0, fh - 1) * w + clamp(i, 0, w - 1)]; return v === v ? v : 0; };
  for (let i = 0; i < FW; i++) { const a = ((i + .5) / FW * FL - FX + LOC) * CELLS * w / 1024 - .25, i0 = Math.floor(a), p = a - i0; let t = 0;
    for (let j = 0; j < FH; j++) { const b = fh - 1 - (j + .5) / FH * CELLS * fh / 256, j0 = Math.floor(b), q = b - j0, v = ((at(i0, j0) * (1 - p) + at(i0 + 1, j0) * p) * (1 - q) + (at(i0, j0 + 1) * (1 - p) + at(i0 + 1, j0 + 1) * p) * q) / ux; sp[j * FW + i] = v; psi[j * FW + i] = t + v / 2; t += v; }
    for (let j = 0; j < FH; j++) psi[j * FW + i] /= Math.max(t, 1e-6); col[i] = t / FH; }
  let top = 0, bot = 0;
  for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) { const k = j * FW + i, v = sp[k], dx = (psi[k + (i < FW - 1)] - psi[k - (i > 0)]) / ((+(i < FW - 1) + +(i > 0)) * FL / FW), V = clamp(-dx * col[i], -.95 * v, .95 * v); f[k * 2] = f4[k * 4] = Math.sqrt(v * v - V * V); f[k * 2 + 1] = f4[k * 4 + 1] = V; f4[k * 4 + 2] = psi[k] * 2 / 3; if (Math.abs((i + .5) / FW * FL - FX) < .55) j < FH / 2 ? bot = Math.max(bot, v) : top = Math.max(top, v); }
  return { peak: vmax / ux, top: Math.max(top, 1e-3), bot: Math.max(bot, 1e-3), dp: 0, f, f4, id: `live${n}` };
}
const col = new Float32Array(FW), PLAIN = [[0, 6, 17, 44], [.5, 13, 38, 92], [1, 18, 87, 199], [1.36, 10, 132, 255], [1.62, 125, 122, 255], [1.88, 255, 100, 130], [2.16, 255, 159, 10]];

export class FlowView {
  constructor({ cx = .5, callout = true, label = '' } = {}) {
    Object.assign(this, { cx, kind: 'clear', s: 0, g: 1, re: 63, pace: 1, power: 1, time: 0, scrim: 0, fade: 0, paused: false, dirty: true, P: [], ms: [], good: 0, label, forced: new URLSearchParams(location.search).get('tier') });
    this.tier = this.forced === 'high' ? 1 : 0; this.simple = false;
    this.c1 = h('canvas', { 'aria-hidden': 'true' }); this.c2 = h('canvas', { 'aria-hidden': 'true' }); this.ink = this.c2.getContext('2d');
    this.fig = h('b'); this.sub = h('span'); this.call = h('div', { class: 'callout' }, h('i', { class: 'pin' }), h('div', { class: 'pill' }, this.fig, this.sub)); this.call.hidden = !callout;
    this.el = h('div', { class: 'stage flow', role: 'img' }, this.c1, this.c2, h('div', { class: 'callouts' }, this.call));
    try { this.gl = new URLSearchParams(location.search).has('nogl') ? null : this.init(); } catch (e) { console.warn('Simple drawing used:', e.message); this.gl = null; }
    this.ro = new ResizeObserver(() => this.size()); this.ro.observe(this.el); this.seen = true; this.io = new IntersectionObserver(e => { this.seen = e.at(-1).isIntersecting; }); this.io.observe(this.el);
    this.set({}); let last = performance.now(); const tick = now => { this.raf = requestAnimationFrame(tick); const raw = now - last; last = now; if (this.seen && !document.hidden) this.step(raw); }; this.raf = requestAnimationFrame(tick);
  }
  destroy() { this.gone = true; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); this.gl?.getExtension('WEBGL_lose_context')?.loseContext(); }
  init() {
    const gl = this.c1.getContext('webgl2', { antialias: false, powerPreference: 'low-power' }); if (!gl) return null; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; }, vs = '#version 300 es\nlayout(location=0) in vec2 p;out vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0,1);}';
    const prog = fs => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const U = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(p, i).name; U[n] = gl.getUniformLocation(p, n); } return { p, U }; };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const tex = (unit, wrap) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[10241, 9729], [10240, 9729], [10242, wrap], [10243, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    this.p1 = prog(FS1); this.p2 = prog(FS2); gl.useProgram(this.p1.p); this.tex = [0, 1, 2].map(i => { tex(i, 33071); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, FW, FH, 0, gl.RGBA, gl.FLOAT, clear4); gl.uniform1i(this.p1.U['ABC'[i]], i); return 'c'; });
    const vt = tex(3, 33071); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 448, 256, 0, gl.RGBA, gl.HALF_FLOAT, null); this.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, vt, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
    tex(4, 10497); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, silk()); gl.useProgram(this.p2.p); gl.uniform1i(this.p2.U.V, 3); gl.uniform1i(this.p2.U.N, 4);
    this.ft = tex(5, 33071); this.fb2 = gl.createFramebuffer(); this.p3 = prog(FS3); gl.useProgram(this.p3.p); gl.uniform1i(this.p3.U.V, 3); gl.uniform1i(this.p3.U.F, 5); return gl;
  }
  /** kind 'clear' | 'narrow' | 'cyl' | 'step' | 'wing'; s = its size (wing: degrees); g = how far the wing has grown; re; pace = streak speed */
  set(o) {
    Object.assign(this, o); const re = clamp(this.re, ...RE); if (this.frames) { this.A = this.B = this.frames; this.frames.s = this.s; this.mix = 0; this.dirty = true; this.pin(); return; }
    Object.assign(this, pick(this.kind, this.s, re)); const k = this.kind; if (RAW[k] && !got[k]) ready(k).then(() => { if (this.kind === k && !this.gone) this.set({}); });
    this.dirty = true; this.pin();
  }
  /** show a solver frame instead of the recorded flows; live(null) goes back */
  live(frame, ux) { this.frames = frame && fromFrame(frame, ux, this.count = (this.count || 0) + 1); this.set({ pace: 1 }); }
  get now() { const m = k => this.A[k] + (this.B[k] - this.A[k]) * this.mix, w = this.kind === 'wing' ? this.g : 1, d = clearDp(clamp(this.re, ...RE)); return { peak: 1 + (m('peak') - 1) * w, sides: 1 + (m('top') / m('bot') - 1) * w, dp: d + (m('dp') - d) * w }; }
  pin() { const { s, kind } = this, P = { clear: [0, .5], narrow: [.04, .5], cyl: [.04, .75 + s / 4], step: [.06, (1 + s) / 2], wing: [-.3, .8] }[kind], n = this.now; this.fig.textContent = `${(kind === 'wing' ? n.sides : n.peak).toFixed(1)}×`; this.sub.textContent = kind === 'wing' ? 'over the top, against underneath' : 'the open channel’s speed'; if (this.W) { this.call.style.left = `${(P[0] / this.asp + this.cx) * 100}%`; this.call.style.top = `${(1 - P[1]) * 100}%`; } this.el.setAttribute('aria-label', `${this.label} Fastest fluid: ${n.peak.toFixed(1)} times the open channel.`); }
  size() { const r = this.el.getBoundingClientRect(); if (!r.width) return; this.W = r.width; this.H = r.height; this.asp = this.W / this.H; const d = Math.min(devicePixelRatio || 1, 2), fit = n => Math.sqrt(n / (this.W * this.H)), k = this.tier ? Math.min(d, fit(2.2e6)) : Math.min(.8, fit(2.6e5)); for (const [c, q] of [[this.c1, this.slow ? k : d], [this.c2, this.tier ? d : 1]]) { c.width = Math.round(this.W * q); c.height = Math.round(this.H * q); }
    if (this.gl) { const { gl } = this; this.fw = Math.round(this.W * k); this.fh = Math.round(this.H * k); gl.activeTexture(gl.TEXTURE5); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.fw, this.fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb2); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.ft, 0); }
    const v = getComputedStyle(document.documentElement).getPropertyValue('--stage-wall').trim(); this.wall = [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16) / 255); this.seed(); this.pin(); this.dirty = true; }
  solid(x, y) { const { s, kind } = this; switch (kind) {
    case 'narrow': { const q = Math.abs(x) < .75 ? .25 * s * (1 + Math.cos(4.18879 * x)) : 0; return Math.min(y - q, 1 - q - y); }
    case 'cyl': return s ? Math.hypot(x, y - .5) - s / 2 : 9; case 'step': return s < .004 ? 9 : Math.max(Math.abs(x) - .35, y - s);
    case 'wing': { if (this.g < .02) return 9; const t = s * Math.PI / 180, X = x / this.g, Y = (y - .5) / this.g, a = X * Math.cos(t) - Y * Math.sin(t), b = X * Math.sin(t) + Y * Math.cos(t), c = clamp(a / 1.1 + .5, 0, 1); return Math.max(Math.abs(b) - .825 * (.2969 * Math.sqrt(c) - .126 * c - .3516 * c * c + .2843 * c ** 3 - .1036 * c ** 4), Math.abs(a) - .55) * this.g; } } return 9; }
  warp(x, y, k) { const { s, kind } = this; switch (kind) {
    case 'narrow': { const m = Math.abs(x) < .75 ? .5 * (1 + Math.cos(4.18879 * x)) : 0, a = .5 * s * m, b = .5 * k * m; return [x, b + (y - a) / (1 - 2 * a) * (1 - 2 * b)]; }
    case 'step': { const m = ss(-.75, -.3, x) - ss(.3, .75, x), a = s * m, b = k * m; return [x, b + (y - a) / (1 - a) * (1 - b)]; }
    case 'cyl': { if (!k || !s) return [x, y]; const f = k / s + (1 - k / s) * ss(.5, 1.6, Math.hypot(x, y - .5) / Math.max(s, .05) * .5); return [x * f, .5 + (y - .5) * f]; }
    case 'wing': { const d = Math.hypot(x, y - .5), t = (k - s) * Math.PI / 180 * Math.exp(-d * d / .5), z = 1 / Math.max(this.g, .15), f = z + (1 - z) * Math.max(ss(.3, 1.3, d), ss(.1, .42, Math.abs(y - .5))), X = x * f, Y = (y - .5) * f; return [X * Math.cos(t) + Y * Math.sin(t), .5 - X * Math.sin(t) + Y * Math.cos(t)]; } } return [x, y]; }
  vel(x, y) { const at = (f, p, c) => { const u = clamp((p[0] + FX) / FL * FW - .5, 0, FW - 1.001), v = clamp(p[1] * FH - .5, 0, FH - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * FW + i) * 2 + c, r = FW * 2; return (f[k] * (1 - a) + f[k + 2] * a) * (1 - b) + (f[k + r] * (1 - a) + f[k + r + 2] * a) * b; }, a = this.warp(x, y, this.A.s), b = this.warp(x, y, this.B.s), w = this.kind === 'wing' ? clamp(this.g * 1.2 - .2, 0, 1) : 1; return [0, 1].map(c => (at(this.A.f, a, c) * (1 - this.mix) + at(this.B.f, b, c) * this.mix) * w + (w < 1 ? at(clear, [x, y], c) * (1 - w) : 0)); }
  rnd() { return { x: (Math.random() - this.cx) * this.asp, y: .03 + Math.random() * .94, a: 0, l: 1.2 + Math.random() * 2.6, h: [] }; }
  seed() { this.P = Array.from({ length: Math.round((this.tier ? 340 : 110) * clamp(this.W / 700, .5, 1.4)) }, () => { const p = this.rnd(); p.a = Math.random() * p.l; return p; }); }
  step(raw) {
    if (!this.W) return; const dt = Math.min(.04, raw / 1000), move = !this.paused && !still.matches; this.onstep?.(Math.min(.1, raw / 1000)); if (move) this.time += dt * .9; if (move || this.dirty) { this.draw(); this.streaks(move ? dt : 0); this.dirty = false; }
    if (raw < 250) this.ms.push(raw);      // a longer gap is the tab coming back, not a slow computer
    if (this.ms.length >= 60) { const a = this.ms.reduce((x, y) => x + y) / 60; this.ms = []; this.fps = 1000 / a; if (!this.forced && this.gl) { if (!this.tier) { this.good = a < 17.5 ? this.good + 1 : 0; if (this.good >= 2) { this.tier = 1; this.slow = false; this.size(); } else if (a > 40 && !this.slow) { this.slow = true; this.size(); } } else if (a > 23) { this.tier = 0; this.good = -99; this.size(); } } }
  }
  draw() {
    const { gl, A, B } = this; if (!gl) return this.plain(); [A, B].forEach((f, i) => { if (this.tex[i] !== f.id) { gl.activeTexture(gl.TEXTURE0 + i); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, FW, FH, gl.RGBA, gl.FLOAT, f.f4 ||= f.f === clear ? clear4 : pack(f.f)); this.tex[i] = f.id; this.shape = 0; } });
    const all = { asp: this.asp, cx: this.cx, s: this.s, g: this.g, mixv: this.mix, sa: A.s, sb: B.s, px: 0, css: 1 / this.H, low: this.tier ? 0 : 1, scrim: this.scrim, fade: this.fade, pace: this.pace, power: this.power, time: this.time % 1000 }, put = ({ p, U }) => { gl.useProgram(p); for (const k in all) if (U[k]) gl.uniform1f(U[k], all[k]); gl.uniform1i(U.kind, KIND[this.kind] || 0); };
    const key = [this.kind, this.s, this.g, this.asp, this.mix].join(); if (key !== this.shape) { this.shape = key; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, 448, 256); put(this.p1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    const pass = (fb, w, hh, prog) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, hh); all.px = 1 / hh; put(prog); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    pass(this.fb2, this.fw, this.fh, this.p2); pass(null, this.c1.width, this.c1.height, this.p3);
  }
  plain() { const w = 200, hh = Math.round(w / this.asp), c = this.pc ||= h('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'), im = x.createImageData(w, hh);
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const X = ((i + .5) / w - this.cx) * this.asp, Y = 1 - (j + .5) / hh; let r = this.wall.map(v => v * 255); if (this.solid(X, Y) > 0) { const v = Math.hypot(...this.vel(X, Y)) * this.power; let n = 0; while (n < 5 && v > PLAIN[n + 1][0]) n++; const t = clamp((v - PLAIN[n][0]) / (PLAIN[n + 1][0] - PLAIN[n][0]), 0, 1); r = [1, 2, 3].map(q => PLAIN[n][q] + (PLAIN[n + 1][q] - PLAIN[n][q]) * t); } im.data.set([...r, 255], (j * w + i) * 4); }
    x.putImageData(im, 0, 0); const g = this.c1.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, this.c1.width, this.c1.height); }
  /** particles: they hang still as dots when the fluid rests, and stretch into bending streaks as it speeds up */
  streaks(dt) {
    const { ink, W, H, asp, cx, power } = this; ink.setTransform(this.c2.width / W, 0, 0, this.c2.height / H, 0, 0); ink.clearRect(0, 0, W, H); ink.lineCap = 'round'; const k = .5 * this.pace * power, q = a => [(a[0] / asp + cx) * W, (1 - a[1]) * H];
    this.P.forEach((p, i) => { if (dt) { const [u, v] = this.vel(p.x, p.y); p.h.unshift([p.x, p.y]); if (p.h.length > 11) p.h.pop(); p.x += u * dt * k; p.y += v * dt * k + Math.sin(this.time * 2 + p.l * 9) * .00009 * (1 - power); p.a += dt * (.25 + .75 * power); p.v = Math.hypot(u, v) * power; } const sx = p.x / asp + cx; if (p.a > p.l || sx > 1.02 || sx < -.02 || this.solid(p.x, p.y) < .006) { this.P[i] = this.rnd(); return; } if (!p.h.length) return;
      const yy = (1 - p.y) * H, al = (this.scrim ? ss(30, 96, yy) * (1 - .8 * ss(.7, .82, yy / H)) : 1) * Math.min(1, p.a * 3, (p.l - p.a) * 2) * (1 - .6 * this.fade) * (.2 + .5 * (1 - power) + .55 * Math.min(1, (p.v || 0) / 1.6)) * (this.frames ? ss(.12, .3, p.v || 0) : 1), b = p.w ||= .7 + (p.l * 7 % 1) * 1.5, m = q(p.h[p.h.length >> 1]), e = q(p.h.at(-1)), z = q([p.x, p.y]), dx = z[0] - e[0], dy = z[1] - e[1], len = Math.hypot(dx, dy), r = b * .5;
      ink.fillStyle = `rgba(238,246,255,${al.toFixed(2)})`; ink.beginPath(); if (len < 3) { ink.arc(z[0], z[1], r, 0, 7); } else { const nx = -dy / len * r, ny = dx / len * r; ink.moveTo(...e); ink.quadraticCurveTo(m[0] + nx * 2, m[1] + ny * 2, ...z); ink.quadraticCurveTo(m[0] - nx * 2, m[1] - ny * 2, ...e); } ink.fill(); });      // a spindle: soft at both ends
  }
}
