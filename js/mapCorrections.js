import {surveyStreets, surveyBuildings} from './streetSurvey.js';
import {alignRoads} from './roadAlignment.js';
import { estateRoads, estateBuildings } from './estates.js';
// Local survey corrections in metres (east, south). See MAP-AUDIT.md for sources.
// Apply before corner smoothing, spatial indexing, terrain grading and routing.
export function correctStreets(w) {
  const find = (a, b) => w.roads.find(r => r.a === a && r.b === b);
  const via = (a, b, ...points) => {
    const r = find(a, b);
    r.p = [...w.nodes[a], ...points, ...w.nodes[b]];
  };

  // 번영로. Remove the 1 m reversal just south of the intersection.
  // End each slip road where it reaches the main road's width, before
  // its OSM centre line would run on top of the through lanes.
  w.nodes[493] = [217.8, 1108];
  w.nodes[498] = [224.2, 1139];
  via(483, 493, 211.5, 1081);
  via(493, 498);
  via(498, 1050, 229.4, 1163.6);
  via(481, 493, 244, 1075, 237.6, 1084.9, 231.5, 1094.6, 228, 1102);
  via(490, 498, 168, 1106, 181, 1111.2, 192.1, 1115.2, 202, 1122.4, 210, 1131);
  w.slipMerges = new Set([493, 498]);

  // The two-lane street along 황지연못 had swallowed the shop-side
  // pavement. Match the adjacent 3.1 m and 3.5 m half-widths.
  find(271, 278).w = 3.35;

  // OSM 1585830114 continues through the car park. The old spur ended inside a house.
  const link = find(1189, 1188);
  link.a = 1594;
  link.w = find(1594, 1593).w;
  via(1594, 1188, 685, -414.1);

  // 먹거리길 65. Move all four approaches with the junction, keeping the corner shop.
  w.nodes[1052] = [313, -1166];
  const west = find(853, 1052);
  west.p.splice(-2, 2, 305.5, -1177.8, ...w.nodes[1052]);
  west.p[9] -= .6;
  west.p[11] -= .5;
  via(1052, 238, 318, -1161, 324, -1157, 336, -1148);
  via(1053, 1052);
  via(1348, 1052, 303, -1151, 306, -1157);

  // 풀미당골길 between the stream and the houses.
  via(795, 332, 902, -630, 905, -619, 912, -601, 914, -595, 913.5, -592, 911, -587,
    912, -581, 917, -568, 925, -555, 929, -553);
  // 태백역 북쪽 골목, 엄나무정2길, 만남길, 상장남3길.
  via(162, 173, -57, -1355, -56.2, -1345, -52.3, -1339, -45, -1332.2, -39, -1328);
  via(52, 55, -438, -1703, -431, -1697.5);
  via(55, 81, -411, -1691.7, -394, -1683.3, -368, -1673, -367, -1669, -368.9, -1640);
  via(128, 134, -61, -1471, -59, -1470.5, -50, -1464.9, -32, -1455);
  via(536, 1172, 400, 1929, 403, 1937, 410, 1950);
  // 연지로19번길, 황지연못 동쪽 안길, 새시장2길 옆 골목.
  const bend = find(196, 1839);
  bend.p[10] -= .6;
  bend.p[12] -= .45;
  bend.p.splice(-14, 12, 387.8, -1232, 391.8, -1226, 397, -1221);
  via(1748, 280, 637, -866, 643, -873.3, 651, -872.5, 656, -873.7, 660, -877);
  via(243, 600, 744, -1099.5, 728, -1111.5, 722, -1109, 717, -1108.4, 712, -1100.6, 704, -1090.5);
  // 외솔배기1길 and the service lane south of 백두대간로.
  const lane = find(620, 1730);
  lane.p.splice(-12, 10, -815, -1662.5, -789, -1658, -754, -1651.4, -747, -1650, -739, -1647.9, -729, -1648.5);
  via(579, 1030, -483.7, -1940, -480, -1946, -470, -1963);
  // Narrow passages bounded on both sides by registered walls. Half widths in m.
  for (const [a, b, width] of [
    [853, 1052, .7], [795, 332, 1.18], [162, 173, .79], [196, 1839, 1.38],
    [1748, 280, 1.02], [243, 600, .68], [128, 134, .74],
    [579, 1030, 1.25], [74, 82, 1.5], [601, 243, 1.8]
  ]) find(a, b).w = width;
  find(74, 82).c = find(601, 243).c = 's';
  // OSM living streets and the service lane at the rail crossing.
  Object.assign(find(292, 293), {c: 's', w: 1.95});
  Object.assign(find(471, 605), {c: 's', w: 2.05, n: ''});
  find(111, 135).n = '삼수2길';
  find(601, 243).n = '새시장2길';
  const westLane = find(11, 12);
  westLane.p[17] -= 1;
  westLane.w = .66;
  via(645, 646, 704, -914, 711, -921, 718, -929);
  find(645, 646).w = .65;
  const jangsu = find(101, 125).p;
  jangsu[12] += 1;
  jangsu[13] -= .8;
  jangsu[23] += .4;
  jangsu[25] += .85;
  jangsu[27] += .65;
  jangsu[29] += .65;
  jangsu[31] += .45;
  jangsu[33] += .3;
  find(64, 78).w = .75;
  const north = find(64, 78).p;
  north[8] += .42;
  north[10] += .72;
  north[12] += .6;
  surveyStreets(w);
  alignRoads(w);
  estateRoads(w);
}

// Address points are from the 2026-09 shop register. Rectangles are approximate.
// Keep the original indices used by POIs, lots, shops and save data.
export function correctBuildings(w, heightAt) {
  // Six pairs had crossing corners. Trim the offending edge locally
  // without moving the adjacent shop, street frontage or address point.
  for(const [id,index,x,z,px,pz] of [
    [6297,0,603.28,-489.09,603.28,-488.63],
    [6297,1,614.89,-489.16,614.89,-488.69],
    [6293,1,-1572.21,-1964.83,-1572.17,-1965.25],
    [3533,0,-435.36,-1688.55,-435.10,-1688.84],
    [6266,3,-697.43,-1805.99,-697.46,-1806.34],
    [1114,4,519.40,1682.61,519.18,1682.68],
    [1114,5,519.41,1683.01,519.19,1683.02],
    [1114,6,519.26,1683.02,519.14,1683.03],
    [2377,3,617.08,1782.26,617.27,1782.23]
  ]) {
    const p=w.b[id]?.p[index];
    if(p && p[0]===x && p[1]===z) w.b[id].p[index]=[px,pz];
  }
  // The station model includes a north service wing and a projecting
  // south eave. Keep both neighbouring structures and their shop IDs.
  if (w.b[922]?.s==='station2' && w.b[4455]?.n==='문곡역1962') {
    for (const [id,p] of [
      [4455, [[467.65,1447.05],[466.8,1440.35],[474.26,1439.44],[475.09,1446.18]]],
      [1900, [[480.98,1477.05],[481.75,1483.18],[470.26,1484.15],[469.71,1478.12]]]
    ]) {
      const h=p.map(([x,z])=>heightAt(x,z)+650);
      Object.assign(w.b[id],{p,y0:Math.min(...h),y1:Math.max(...h)});
    }
  }
  // Parking court west of Lotte Super, leaving a strip for pedestrians.
  if (w.b[16]?.n === '다이소') w.parking.push([195.1, 910, 12, 26, -.087]);

  // Hi-Mart opens onto the terminal road through the narrow southeast wing.
  const hall = w.b[88], shop = w.b[282];
  if (hall?.n === '하이마트 태백점' && shop?.p.length === 6 && !shop.n && !shop.sh) {
    shop.n = hall.n;
    shop.s = 'mart';
    hall.s = hall.n = '';
    const pin = w.poi.find(p => p[4] === 88 && p[1] === shop.n);
    if (pin) { pin[2] = 12; pin[3] = -1330; pin[4] = 282; }
  }

  // 행운상가시민공원. Both April 2025 approaches on 황지로 show an
  // open pine court (1194866826, 1194866824). Preserve the adjacent shops.
  for (const [id,x,z] of [[1211,177.45,-1374.83],[3801,181.68,-1352.12]]) {
    const b = w.b[id];
    if (!b.n && !b.sh && b.p.some(([u,v]) => u === x && v === z)) {
      b.retired = true;
      b.extra = 1;
    }
  }

  // The 2026 completed building has a two-storey brick wing to the
  // east. Keep the road and ground-floor outline, step back the top floor.
  const care = w.b[133];
  if (care.n === '태백시 공공산후조리원' && care.p.length === 8) {
    care.u = [[-1018.7,933.25],[-1004.9,939.1],[-1000.1,928.1],
      [-1012.1,922.99],[-1013.8,926.7],[-1015.6,926.1]];
  }
  // No ground-level house across the service lane east of the railway (OSM 1584517835).
  const crossing = w.b[4920];
  if (crossing.p.some(([x,z]) => x === 338.29 && z === 381.29)) {
    crossing.retired = true;
    crossing.extra = 1;
  }

  // 서학로 964. The small address footprint was enclosed by the eastern
  // motel wing. Use that wing as the shell and keep the address ID.
  const wing = w.b[6079];
  Object.assign(w.b[4433], { p: wing.p.map(p => p.slice()), k: wing.k, y0: wing.y0, y1: wing.y1 });
  wing.retired = true;
  wing.extra = 1;

  // Floor assignments from the licence register and shop directory.
  w.b[731].sh.find(t => t[0] === '산가요주점')[5] = -1;
  w.b[5182].sh.find(t => t[0] === '코인스테이지동전노래연습장')[5] = 2;
  w.b[5182].f = Math.max(2, w.b[5182].f);

  function add(x, z, width, depth, angle, floors, name, shops) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const p = [[-1,-1], [-1,1], [1,1], [1,-1]].map(([i,j]) => {
      const u = width * i / 2, v = depth * j / 2;
      return [x + c*u - s*v, z + s*u + c*v];
    });
    const heights = p.map(([x,z]) => heightAt(x,z) + w.Y0);
    w.b.push({ p, n: name, t: 2, f: floors, s: '', k: 'f', r: 'g',
      y0: Math.min(...heights), y1: Math.max(...heights), sh: shops });
  }
  add(-956.11, -999.09, 9, 13, -.42, 1, '절골힐링캠핑장 관리동',
    [['절골매점', '', '매점', 'mart', 1, 1]]);
  add(312.98, 1933.81, 7.5, 8, -.3, 2, '루트수학전문학원',
    [['루트수학전문학원', '', '원생 모집', 'edu', 3, 2]]);

  // Two tenants at 태백로 1052-1 were assigned to the single-storey building to the north.
  const old = w.b[4473];
  const tenants = old.sh.filter(t => ['듀오뮤직아카데미', '호돌이체육관'].includes(t[0]));
  old.sh = old.sh.filter(t => !tenants.includes(t));
  if (!old.sh.length) delete old.sh;
  if (old.n === '듀오뮤직아카데미') old.n = '';
  for (const t of tenants) if (t[0] === '듀오뮤직아카데미') t[5] = 3;
  add(692.65, 106.71, 10, 16, .32, 4, '듀오뮤직아카데미', tenants);

  // 황지로 162–164. Address points alone put the shop with the green
  // awning on the wrong side of the mobile shop. See the corner view
  // (1194866760) and the view back up the street (1194866761).
  const block = w.b[850], shop162 = w.b[4850];
  const [back, corner, notch, rear, right, left] = block.p;
  const split = t => left.map((v, i) => v + (right[i] - v) * t);
  block.p = [back, corner, notch, split(.427), left];
  const names = new Set(['내가본싸롱화', '서광지업사', '형지어패럴라젤로', '미주헤어샵']);
  const shops = shop162.sh.filter(t => names.has(t[0]));
  shop162.sh = shop162.sh.filter(t => !names.has(t[0]));
  for (const t of shops) {
    if (t[0] === '미주헤어샵') t[5] = 3;
    if (t[0] === '내가본싸롱화') t[2] = '가방';
    if (t[0] === '서광지업사') t[2] = '벽지 · 장판';
  }
  const cornerShop = w.b[1144];
  const atCorner = t => t[0] === '내가본싸롱화' || t[0] === '미주헤어샵';
  cornerShop.sh.push(...shops.filter(atCorner));
  w.b.push({ ...block, n: '', Y: 1984, f: 2, H: 5.65, sh: shops.filter(t => !atCorner(t)),
    p: [split(.435), right, rear, [643.27, -930.82]] });
  block.f = 2;
  block.H = 5.85;
  block.sh.find(t => t[0] === '옐로베베')[5] = 2;
  // The dark fascia and billboard are almost the same height along
  // this row. The billboard over the phone shop is not a usable floor.
  shop162.k = 'f';
  shop162.H = 4.95;
  for (const i of [123,810]) delete w.b[i].u;
  w.b[123].H = 10.55;
  w.b[400].H = 7.65;
  w.b[575].sh = [['태백현대의원', '', '진료 접수', 'clinic', 2, 1]];
  w.b[1209].sh.unshift(['MG새마을금고', '', '금융', 'bank', 3, 1]);
  // 황소실비. The roadside wing has a gable, not a hipped roof.
  Object.assign(w.b[389], { k: 'g', H: 6.05, r: 'c' });
  surveyBuildings(w);

  // 시장북길, Kakao 1194923942 and 1194923948. Keep the district POI
  // separate from the tenant in the glazed frontage by the bus stop.
  const market=w.b[672];
  Object.assign(market,{s:'',H:11.3,sh:[['새마을금고','시장 앞','금융','bank',3,1]]});
  delete market.u;
  // 1194923935, 1194923929. The bank abuts the clothing shops. The
  // supermarket shutter is a separate opening further down the street.
  w.b[579].sh=[['태백농협','황지지점','금융','bank',3,1]];
  // 흙다리골길. The small octagon is the timber pavilion, not a closed shed.
  // The columns and seats are built with the memorial in civic.js.
  Object.assign(w.b[5594],{retired:true,extra:1});
  Object.assign(w.b[55],{H:8.25,surveyRoof:'#aca491'});
  Object.assign(w.b[273],{k:'f',tint:'#eceae2',surveyRoof:'#a0afb1',H:7.4});
  Object.assign(w.b[3758],{f:2,k:'g',H:7.4,tint:'#b77350'});
  Object.assign(w.b[321],{surveyRoof:'#879f81'});
  // The family centre sits between the east pavement and the city hall.
  // Leave space for the recessed stair on the west elevation.
  const p=[[23,75],[24,90],[51,88],[50,73],[46,73],[48,64],[35,58],[31,68],[33,74]];
  const y=p.map(([x,z])=>heightAt(x,z)+650);
  const id=w.b.push({p,t:4,f:4,Y:2024,H:15.4,n:'태백시 통합가족센터',
    s:'gov',o:1,k:'f',r:'n',surveyRoof:'#858e89',familyCentre:true,
    y0:Math.min(...y),y1:Math.max(...y)})-1;
  w.poi.push(['gov','태백시 통합가족센터',37,78,id]);
  // The upper bar shares the bakery address, not its street-level door.
  const pub = w.b[1168].sh?.find(t => t[0] === '아맛나포차');
  if (pub) pub[5] = 2;
  const grill = w.b[1076].sh?.find(t => t[0] === '원조태성실비식당');
  if (grill) grill[2] = '한우 전문점';
  for (const b of w.b) {
    if (b.n === '황지연립주택' && b.f === 3) {
      b.surveyRoof = '#478497';
      b.tint = '#d1cfc4';
    }
  }
  estateBuildings(w,heightAt);
}
