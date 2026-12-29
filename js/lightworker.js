// lightworker.js — keeps tracing off the main thread: a slice of probes at a time, a fresh volume whenever a pass is complete
import { LightCore, CELLS } from './lightcore.js';
let C = null, at = 0, pass = 0, want = null, run = false, idle = 0; const R = 24, SL = 1500, ch = new MessageChannel(); ch.port1.onmessage = () => step();
const next = () => ch.port2.postMessage(0);
function step() { if (!C || !want) { run = false; return; }
  if (at === 0) { if (want.L) { C.set('L', want.L); C.set('S', want.S); C.sun(want.d, want.e); C.x.forget(want.cut ? 1 : 5); want.L = null; pass = Math.min(pass, 2); } if (C.place(want.x, want.z, want.sp)) pass = Math.min(pass, 1); }
  if (pass > 40) { run = false; return; } // converged: rest until something changes
  C.x.trace(at, at + SL, R, 14, 1); at += SL; if (at >= CELLS) { at = 0; pass++; const o = C.emit(); postMessage({ o, at: C.at }, [o.buffer]); } next(); }
onmessage = async e => { const m = e.data; if (m.scene) { C = await new LightCore().init(m.scene); postMessage({ ready: 1 }); } else { want = { ...(want || {}), ...m, L: m.L || (want && want.L), S: m.S || (want && want.S), cut: m.cut || (want && want.L && want.cut) }; if (!run) { run = true; if (pass > 40) pass = 38; next(); } } };
