// The ONLY file that talks to the server. `createAdapter()` returns the same interface for the live solver and for the
// Demo (the hosted site), where nothing can be run and the screens show estimates only. Events: hello, state, telemetry, frame, finished, failed, rejected,
// system, history, warning.
import { parseFrame } from './frame.mjs';

export function createAdapter() {
  const listeners = {};
  const on = (ev, fn) => { (listeners[ev] ||= []).push(fn); return () => { listeners[ev] = listeners[ev].filter(f => f !== fn); }; };
  const emit = (ev, data) => (listeners[ev] || []).forEach(fn => fn(data));
  const forceDemo = new URLSearchParams(location.search).has('demo');
  let ws = null;
  const A = { mode: 'connecting', on, emit };

  // ---------------------------------------------------------------- live
  function connectLive() {
    return new Promise(resolve => {
      // Hosted copies (https, not this computer) are Demo-only: a ws:// socket from an https page throws.
      if (forceDemo || !/^https?:$/.test(location.protocol) || !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return resolve(false);
      let settled = false;
      const sock = new WebSocket(`ws://${location.host}/`);
      sock.binaryType = 'arraybuffer';
      const timer = setTimeout(() => { if (!settled) { settled = true; sock.close(); resolve(false); } }, 1500);
      sock.onopen = () => { settled = true; clearTimeout(timer); ws = sock; A.mode = 'live'; resolve(true); };
      sock.onerror = () => {};
      sock.onclose = () => {
        if (!settled) { settled = true; clearTimeout(timer); return resolve(false); }
        if (A.mode === 'live') { A.mode = 'lost'; emit('connection', { lost: true }); }
      };
      sock.onmessage = ev => {
        if (typeof ev.data !== 'string') return emit('frame', parseFrame(ev.data));
        const m = JSON.parse(ev.data);
        emit(m.type, m);
      };
    });
  }

  // ---------------------------------------------------------------- demo
  const DEMO_LIMITS = { severity: [0, 0.75], tau: [0.7, 1.5], ux: [0.01, 0.1], length: [100, 600], throat_speed_max: 0.22, throat_speed_warn: 0.15 };
  function demoHello() {
    return { type: 'hello', limits: DEMO_LIMITS, defaults: { tau_s: 0.884, ux_target: 0.05, length: 450, location: 1 / 3 },
             grid: { nx: 1024, ny: 256 }, arch: 'Demo', cores: 0, lengths: { quick: 1, medium: 2.5, long: 5 },
             flow_through_steps: 20480, history: [], state: { type: 'state', state: 'idle', run_id: null, settings: null, step: 0 },
             system: { mem_used: 0.5, cpu: 10, throttle: 0, temp_c: null, level: 'ok', messages: [] }, cooldown: { active: false, remaining: 0, reason: '' } };
  }
  // ---------------------------------------------------------------- public interface
  A.connect = async () => {
    if (await connectLive()) return A.mode;
    A.mode = 'demo';
    setTimeout(() => { emit('hello', demoHello()); setInterval(() => emit('system', { type: 'system', system: demoHello().system }), 1000); }, 0);
    return A.mode;
  };
  const send = obj => ws && ws.readyState === 1 && ws.send(JSON.stringify(obj));
  A.startRun = settings => send({ type: 'run', settings });
  A.command = (cmd, extra = {}) => send({ type: 'command', cmd, ...extra });
  A.deleteRun = id => send({ type: 'delete_run', id });
  A.downloadUrl = id => (A.mode === 'live' ? `/download/${id}` : null);
  /** The saved final flow picture of a finished run. */
  A.finalFrame = async id => {
    const r = await fetch(`/download/${id}/final_frame.bin`);
    return r.ok ? parseFrame(await r.arrayBuffer()) : null;
  };
  return A;
}
