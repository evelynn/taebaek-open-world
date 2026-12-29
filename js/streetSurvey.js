// Kakao skyview and street panoramas, see resource/kakao-road-review.csv.
// North is up. Coordinate pairs are east and south in metres.
export function surveyStreets(w) {
  // 화전동. The four lanes continue past the wash bays with only a gentle bend.
  // Keep the junction IDs and move the ends of the side streets with them.
  const axis = new Map([
    [3, -595.7], [1040, -595.24], [1142, -587.25], [10, -580.8],
    [1456, -570.65], [15, -568.75], [20, -561.7], [608, -553.6]
  ]);
  const main = new Set([543,1280,1373,462,1678,209,205]);
  for (const [id,x] of axis) w.nodes[id][0] = x;
  w.roads.filter(r => !r.dk).forEach((r,i) => {
    if (main.has(i)) {
      r.p = [...w.nodes[r.a], ...w.nodes[r.b]];
      r.w = 6.65;
      r.walkWidth = 2.9;
      r.north = true;
    } else {
      if (axis.has(r.a)) r.p.splice(0,2,...w.nodes[r.a]);
      if (axis.has(r.b)) r.p.splice(-2,2,...w.nodes[r.b]);
      if (i === 1679) r.p = [...w.nodes[r.a], -578,-1937, ...w.nodes[r.b]];
      if (i === 457) r.p = [...w.nodes[r.a], -572,-1914.2, ...r.p.slice(12,24), ...w.nodes[r.b]];
    }
    // Stone retaining wall opposite the blue canopy. Follow the wall around the bend.
    if (i === 1164) r.p.splice(2,6, -756,1193.5, -762.9,1187.65, -769,1180.7);
    // End of the access behind the frontage. There is no through carriageway.
    if (i === 124) {
      r.w = .74;
      w.nodes[r.b] = [74.62,1055.14];
      r.p.splice(12,2,...w.nodes[r.b]);
    }
    // Follow the shop row on the outside of each curve.
    if (i === 240) r.p.splice(12,10,-627.6,-1679,-628.15,-1675.8,-628.18,-1672.7,-628,-1669.6,-627.45,-1666.5);
    if (i === 495) r.p.splice(12,10,418,158.81,419.5,158.1,421,157.65,422.8,157.85,424.5,158.25);
    if (i === 890) r.p.splice(2,6,697.6,-890.24,696.25,-888.54,695.25,-886.7);
    if (i === 392) r.p.splice(4,8,291.7,-1258.5,289.5,-1256.55,287.45,-1254.38,285.85,-1251.85);
    if (i === 404) r.p.splice(2,6,743.9,-383.1,755.45,-362.45,757.45,-359.3,759.97,-356.42);
    if (i === 434) r.p.splice(8,10,123.5,1054.6,122.46,1056.3,121.64,1058.2,121.1,1060.18,120.9,1062.2);
    if (i === 780) r.p.splice(12,0,-965,-862.7);
    if (i === 489) {
      for (const k of [1,2,3,4,5,6]) r.p[2*k] -= .7;
      for (const k of [10,11,12,13,14]) {
        r.p[2*k] -= .55;
        r.p[2*k+1] += .5;
      }
    }
    // Red walking street beside the white gable, 절골1길.
    if (i === 528) r.p.splice(12,12,-447,-1217.2,-451.3,-1215.2,-455.4,-1212.8,
      -459,-1210.1,-462.25,-1207.2,-465,-1204.35);
  });
}

const setbacks = [
  [313,0.061,-0.081], [316,0.032,0.193], [370,0.224,-0.153], [374,0.418,-0.227],
  [577,0.183,0.111], [730,0.513,0.348], [767,0.087,0.09], [801,0.137,0.147],
  [825,0.143,0.082], [865,0.057,0.059], [960,0.079,-0.145], [1005,0.25,-0.04],
  [1009,0.306,0.046], [1193,0.191,0.198], [1202,0.021,0.409], [1206,0.157,0.068],
  [1222,0.013,0.111], [1294,0.157,0.343], [1382,0.19,-0.159], [1416,0.035,0.224],
  [1428,-0.073,0.149], [1487,0.145,0.036], [1500,0,-0.124], [1606,-0.081,0.282],
  [1658,-0.065,-0.098], [1721,0.264,0.409], [1872,0.426,-0.108], [2007,0.192,0.157],
  [2192,0.232,-0.08], [2224,0.106,0.09], [2225,-0.006,0.139], [2272,0.263,0.11],
  [2336,0.097,0.123], [2342,0.162,0.036], [2348,0.192,0.039], [2394,0.127,0.055],
  [2428,-0.144,-0.208], [2452,0.488,-0.028], [2544,0.301,-0.033], [2545,0.045,0.102],
  [2553,0.38,0.371], [2562,0.078,0.073], [2567,0.178,0.176], [2692,0.314,0.189],
  [2720,-0.022,-0.136], [2733,0,-0.091], [2739,0.082,0.387], [2755,0.354,0.055],
  [2773,0.538,-0.012], [2873,0.24,0.058], [2878,-0.3,-0.322], [2917,-0.051,0.227],
  [2932,0.259,0.288], [2952,0.217,-0.106], [3009,-0.042,-0.464], [3041,0.19,0.017],
  [3077,0.565,-0.154], [3089,-0.256,0.381], [3091,0.175,-0.063], [3150,0.408,0.183],
  [3159,0.17,0.179], [3224,0.005,0.135], [3304,0.078,0.037], [3383,0.229,0.034],
  [3388,0.224,0.189], [3404,0.165,0.511], [3431,0.078,-0.667], [3457,0.081,0.126],
  [3522,0.328,0.433], [3523,0.108,-0.351], [3577,0.117,-0.015], [3605,0.157,0.093],
  [3622,0.18,-0.077], [3666,-0.023,0.31], [3901,0.232,0.614], [4006,0.096,0.356],
  [4049,-0.078,0.094], [4087,-0.046,0.239], [4210,-0.123,-0.208], [4232,-0.189,0.25],
  [4285,-0.068,0.109], [4405,0.02,0.096], [4419,0.094,0.022], [4507,0.247,0.326],
  [4631,0.21,0.17], [4667,0.192,-0.175], [4758,0.275,0.025], [4813,-0.467,0.518],
  [4943,-0.153,0.243], [4990,-0.084,0.174], [5034,-0.071,0.152], [5277,0.186,0.064],
  [5389,0.095,-0.031], [5415,0.29,0.011], [5430,-0.142,0.233], [5557,0.236,-0.246],
  [5658,0.213,-0.18], [5740,0.088,-0.382], [5914,-0.275,0.403], [5930,0.189,0.049],
  [6037,-0.047,0.14], [6276,-0.196,-0.2]
];
const corners = [
  [2392,[5,0.478,-0.452]], [3071,[2,-0.52,-0.153]], [494,[0,-0.011,0.042],[1,-0.056,0.092],[9,0.465,-0.23]], [1248,[2,-0.194,0.446],[3,-0.206,0.207]],
  [2995,[1,0.158,-0.072],[2,0.407,-0.186]], [3353,[1,-0.304,0.311],[2,-0.247,0.13]], [3294,[0,0.357,0.076]], [3588,[1,0.365,0.15],[2,0.216,0.079]],
  [3116,[2,0.307,0.129],[3,0.218,0.096]], [1950,[4,0.232,-0.221]], [3637,[1,0.097,0.053],[2,0.159,0.213]], [2704,[0,0.096,-0.046],[2,0.237,0.109]],
  [2190,[0,-0.164,0.182],[1,-0.024,0.026]], [2726,[2,0.002,0.074],[3,0.009,0.235]], [3805,[5,0.133,-0.161]], [3132,[5,0.168,0.081],[6,0.032,0.015]],
  [3111,[4,0.101,0.061]], [1527,[2,0.017,-0.065]]
];

export function surveyBuildings(w) {
  // Long axis follows the riverside access. Keep the pavement clear of the bays.
  w.parking.push([-557.2,-1941.2,18,10,1.39]);
  // Offsets are in model metres, not measurements from panorama pixels.
  // Keep the upper storey and subsidiary roof rings registered with the ground floor.
  for (const [id,dx,dz] of setbacks) {
    const b = w.b[id];
    const move = ([x,z]) => [x+dx,z+dz];
    b.p = b.p.map(move);
    if (b.u) b.u = b.u.map(move);
    if (b.w) b.w = b.w.map(ring => ring.map(move));
  }
  // Where the back wall is already against another building, only the
  // street-facing corners move. Taper the displacement into the eaves.
  for (const [id,...edits] of corners) {
    const b = w.b[id];
    const fit = ([x,z]) => {
      let X=x, Z=z;
      for (const [i,dx,dz] of edits) {
        const p=b.p[i], t=Math.max(0,1-Math.hypot(x-p[0],z-p[1])/2);
        X+=dx*t; Z+=dz*t;
      }
      return [X,Z];
    };
    if (b.u) b.u=b.u.map(fit);
    if (b.w) b.w=b.w.map(ring=>ring.map(fit));
    for (const [i,dx,dz] of edits) b.p[i]=[b.p[i][0]+dx,b.p[i][1]+dz];
  }
  // Aerial colour estimates for buildings whose street face was obscured.
  for (const [id,colour] of [[42,'#52896c'],[44,'#598c72'],[52,'#609377'],
    [70,'#497d65'],[6069,'#76a4ad'],[39,'#466470'],[269,'#4e5a59'],[409,'#586157']])
    w.b[id].surveyRoof=colour;
  // Only assign finishes and roof profiles visible from the street.
  for (const [id,tint,k,r] of [
    [2336,'#ede9df','g','c'], [2165,'#cadbe6','g','k'],
    [3431,'#854c39','h','k'],
    [2392,'#94caca','h','t'], [825,'#e2e2d9','g','b'],
    [2544,'#cabbad','f','w'], [3132,'#934e3f','h','k'],
    [2873,'#995243','h','k'], [1950,'#e8e6e2','h','k'],
    [3116,'#e3dfd9','g','c'], [3805,'#cec8bb','f','c'],
    [3077,'#bb8054','h','c'], [370,'#deded7','g','c'],
    [730,'#dad7cb','f','c'], [3516,'#d6d3ca','f','n']
  ]) Object.assign(w.b[id],{tint,k,r});
  // Twin long walls of the tyre workshop and the stair end under the ridge.
  const shop = w.b[370];
  shop.w = [[shop.p[0],shop.p[1],shop.p[5],shop.p[6]]];
  // 전나무길: the short white gable is still present, set back behind the
  // crossing. Preserve the low outbuilding east of the bus stop too.
  for (const [id,p,tint,r] of [
    [3508,[[-575.8,-1883.6],[-570.1,-1884.8],[-568.7,-1878.4],[-574.4,-1877.2]],'#e6e3dc','b'],
    [4398,[[-548.4,-1875.9],[-544.55,-1876.55],[-543.8,-1872.3],[-547.65,-1871.65]],'#b7b6ae','c'],
    [4557,[[-555.1,-1906.4],[-550,-1907.1],[-548.8,-1901.6],[-554,-1900.6]],'#cec8bb','c']
  ]) {
    const b=w.b[id];
    delete b.w;
    Object.assign(b,{p,tint,r,k:id===3508?'g':'f'});
  }
  // The old base layer has houses along both carriageways and the riverside
  // pavement. These unnamed footprints have no roof in the aerial or street views.
  for (const id of [4909,4931,5487,5506,5265,5382,4946,5091,5005,5047,
    4204,4852,5470,5192,5716,4298,4157,4914]) {
    const b = w.b[id];
    if (!b.n && !b.sh && b.p[0][1] < -1860) Object.assign(b, {retired:true,extra:1});
  }
}
