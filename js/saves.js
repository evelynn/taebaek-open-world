// The title, slot picker and imports share one gate. Older saves lack optional fields.
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const numbers = (o, keys) => keys.every(k => o[k] == null || Number.isFinite(o[k]));
const strings = (o, keys) => keys.every(k => o[k] == null || typeof o[k] === 'string');

export function validSnapshot(d, inside, types) {
  if (!record(d) || !Number.isFinite(d.m) || !Number.isFinite(d.x) || !Number.isFinite(d.z) ||
      !inside(d.x,d.z,4) || !Array.isArray(d.s) || !Array.isArray(d.l)) return false;
  if (!d.s.every(k => typeof k === 'string') ||
      !d.l.every(i => Number.isInteger(i) && i >= 0 && i < 20)) return false;
  if (!numbers(d,['v','at','hp','q','y','yaw','cy','cp','view','h','day','sp','best']) ||
      !strings(d,['where','area']) ||
      (d.avatar != null && !['m','f'].includes(d.avatar)) ||
      (d.se != null && !['spring','summer','autumn','winter'].includes(d.se)) ||
      (d.w != null && !['clear','cloudy','rain','snow','fog'].includes(d.w))) return false;
  if (d.set != null && (!record(d.set) || !numbers(d.set,['sens','vol','mus']))) return false;
  if (d.lk != null && (!record(d.lk) || !strings(d.lk,['top','hair']))) return false;

  const vehicle = c => record(c) && typeof c.t === 'string' && Object.hasOwn(types,c.t) &&
    strings(c,['c']) && numbers(c,['k','hp','f','tu','gr','e','g']);
  const st = d.st;
  if (st != null) {
    if (!record(st) || !numbers(st,['m','rep'])) return false;
    if (st.cars != null && (!Array.isArray(st.cars) || st.cars.length > 8 || !st.cars.every(vehicle))) return false;
    for (const key of ['biz','race','shots','ach','n']) {
      const values = st[key];
      if (values != null && (!record(values) || !Object.values(values).every(Number.isFinite))) return false;
    }
  }
  if (d.car != null) {
    if (!vehicle(d.car)) return false;
    const i = d.car.own;
    if (i != null && (!Number.isInteger(i) || st?.cars?.[i]?.t !== d.car.t)) return false;
  }
  return true;
}
