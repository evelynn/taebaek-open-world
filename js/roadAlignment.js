// Game metres (east, south). See ROAD-ALIGNMENT.md for imagery and limits.
// Apply to the source polylines before smoothing, lane routing and height baking.
export function alignRoads(w) {
  const roads=w.roads.filter(r=>!r.dk);
  // A moved junction is shared by every arm, including unnamed drives.
  function junction(id,x,z) {
    w.nodes[id]=[x,z];
    for(const r of w.roads) {
      if(r.a===id) r.p.splice(0,2,x,z);
      if(r.b===id) r.p.splice(-2,2,x,z);
    }
  }
  function line(id,...via) {
    const r=roads[id];
    r.p=[...w.nodes[r.a],...via,...w.nodes[r.b]];
  }

  // 태백로 × 광장로. The old control points followed the kerb around
  // two corners instead of continuing straight through the intersection.
  junction(576,334.1,-1653.1);
  line(680);
  line(615);
  line(1782,554.67,-1436.5,550.3,-1444.3,544.2,-1452.2,
    516.5,-1484.1,491.4,-1508.5);

  // 태백로 × 강원남부로 / 시장북길. Keep the two turn nodes in order
  // along the same through lane instead of a lateral dogleg.
  junction(257,810.1,-1027.4);
  junction(258,811.15,-1021.2);
  line(825,791.84,-1096.21,795.5,-1092.8,798.6,-1088.5,800.7,-1082.2);
  line(251);

  // 고원로 at 태붐로. The bend starts beyond the T junction.
  line(755,555.8,-170.5,556.9,-152,556.8,-132,555.5,-113,
    553.6,-103,550,-94.64,534.61,-65.94,529.95,-58.29,524.47,-51.21);

  // 화전동. Ease the widening at the split into the left and right turns.
  junction(31,-533.8,-1799.2);
  junction(33,-533.7,-1781.6);
  line(242, -535.7,-1809.6);
  line(89,-533.5,-1791.7);
  line(105,-531,-1791);
  // 감천로 east of the railway crossing. The short link represents a
  // driveway split, not a separate bend in the carriageway.
  junction(590,373.08,621.84);

  // Keep the through line straight at minor junctions. Preserve all turn IDs.
  function along(a,b,ids) {
    const [x,z]=w.nodes[a], dx=w.nodes[b][0]-x, dz=w.nodes[b][1]-z;
    for(const id of ids) {
      const [u,v]=w.nodes[id], t=((u-x)*dx+(v-z)*dz)/(dx*dx+dz*dz);
      junction(id,x+t*dx,z+t*dz);
    }
  }
  // 태백로 at 엄나무정5길 and 황지남3길.
  along(1858,38,[597]);
  line(2057); line(819);
  along(304,352,[327]);
  line(803);
  // 고원로 east of the tracks, 광장로 at 만남길 and 황연1길.
  along(447,463,[458]);
  line(685);
  along(168,139,[153,154]);
  along(139,124,[125,126,127]);
  line(149);
  // 황지로. River, pond and the high school.
  // The approach to 엄나무정1길 keeps its sidewalk. Ease into the bend
  // beyond the short connector instead of pivoting the whole block.
  junction(86,-314.18,-1616.64);
  junction(90,-309.39,-1614.84);
  line(188,-305.39,-1613.13,-301.58,-1611.13,-297.72,-1608.87);
  line(707,-310.4,-1602.38,-312.7,-1590.4); // 삼수길 returns to its surveyed axis.
  // Keep the setback at 황지로 162-1, then ease through 시장북길.
  junction(278,647.92,-900.08);
  line(459,633.91,-914.33,638.45,-909.47);
  along(1340,1309,[404,405]);
  // Keep the southern shop entrance and its threshold clear of the side road.
  const [mx,mz]=w.nodes[404], [sx,sz]=w.nodes[405];
  junction(404,mx+.21*(sx-mx),mz+.21*(sz-mz));
  line(537);
  // Round off the merge from the west on 상장로.
  roads[715].p.splice(26,12,654.05,1912.92,681,1921.2,690,1922.1);

  // 연화2교. Continue the diagonal arterial across the stream. The two
  // riverside lanes join the bridge at its ends, not halfway along a bend.
  junction(1846,514.6,997.93);
  junction(605,527.2,1019.2);
  junction(1536,534.5,1030.79);
  line(821);
  line(648);
  roads[2045].p.splice(2,10,507.0,984.5);
  roads[1755].p.splice(2,10,541.6,1042.6);
  roads[453].p.splice(-2,0,503,1019.25,511,1018.3);

  // 상장삼거리. Reuse the two links that cut across the traffic island
  // as sections of the northbound carriageway. Preserve saved road IDs.
  const approach=w.nodes.push([803.6,2015])-1;
  Object.assign(roads[95],{a:approach,b:548});
  roads[97].b=approach;
  roads[96].a=541;
  line(95);
  line(97);
  line(96,807,1994);
  for(const i of [110,49,46,47,236,211,95,97,96,60]) {
    Object.assign(roads[i],{n:'태백산로',c:'m',w:3.6,oneWay:[110,49,46,47,236].includes(i)?1:-1});
  }
  for(const i of [586,154,212,626]) roads[i].n='태백로';

  // Yellow centrelines continue past driveways. Outer lines still leave
  // space for turning vehicles, and junctions with crosswalks stay clear.
  w.throughPaint=new Set([34,44,99,597,960,1621,921,1566,1674,1858,327]);
}
