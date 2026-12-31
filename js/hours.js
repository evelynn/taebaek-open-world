// Fictional shop hours shared by street activity, signs and player interactions.
const daytime = [8.5,19.5], always = [0,24];
const hours = {
  food:[9.5,22], market:[7,20.5], goods:[7,20.5], play:[11,24],
  stay:always, heal:always, car:always
};
const clock = n => String(Math.floor(n)).padStart(2,'0') + (n%1 ? ':30' : ':00');
function schedule(s) {
  if (s.type !== 'shop' || s.kind==='goods' && /편의점|세븐일레븐|이마트24|^CU|^GS25/i.test(s.name)) return always;
  return Object.hasOwn(hours,s.kind) ? hours[s.kind] : daytime;
}
export function openAt(s,h) {
  const [start,end]=schedule(s);
  return h>=start && h<end;
}
export function shopHours(s,h) {
  const [start,end]=schedule(s);
  return {open:openAt(s,h),start,tomorrow:h>=end,
    label:start===0 && end===24 ? '24시간' : clock(start)+'–'+clock(end),
    next:(h>=end ? '내일 ' : '오늘 ')+clock(start)};
}

// Interpolate the existing hourly vehicle targets so midnight and rush hour
// change gradually even while the camera remains in the same district.
const demand=[.25,.2,.2,.2,.25,.35,.55,.85,1,.9,.85,.9,1,.95,.9,.9,.95,1,1,.9,.75,.6,.45,.3];
export function trafficTarget(limit,h) {
  const i=Math.floor(h)%24, fraction=h%1;
  return Math.round(limit*(demand[i]*(1-fraction)+demand[(i+1)%24]*fraction));
}
