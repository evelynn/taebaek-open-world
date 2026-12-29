// Local corrections use named endpoint pairs before the overpass links are
// separated out. Keep every existing road index used by stops and saved data.
export function localStreets(w) {
  const edge=(a,b)=>w.roads.find(r=>r.a===a && r.b===b);
  const node=(x,z)=>w.nodes.push([x,z])-1;
  function split(r,id,index) {
    if(index<2 || index>=r.p.length || index%2) throw Error('Invalid street split '+id);
    const tail={...r,a:id,p:[...w.nodes[id],...r.p.slice(index)]};
    r.b=id;
    r.p=[...r.p.slice(0,index),...w.nodes[id]];
    w.roads.push(tail);
    return tail;
  }
  // City hall. The north and south parts already exist on top of the
  // long line. Share their nodes instead of drawing three overlapping roads.
  const court=edge(593,594);
  if(court && edge(593,387) && edge(394,594)) {
    Object.assign(court,{a:387,b:394,p:[...w.nodes[387],...w.nodes[394]]});
  }
  // The rear service drives meet at two T junctions. Both branches used
  // to end inside the other carriageway without a connection in the graph.
  const north=edge(565,990),south=edge(607,567),spur=edge(990,566);
  if(north && south && spur) {
    const join=(r,id,lastX)=>{
      const i=r.p.findIndex((x,k)=>k%2===0 && x===lastX);
      if(i<2) throw Error('Missing college junction '+id);
      const x=w.nodes[id][0], t=(x-r.p[i-2])/(lastX-r.p[i-2]);
      w.nodes[id]=[x,r.p[i-1]+t*(r.p[i+1]-r.p[i-1])];
      return split(r,id,i);
    };
    const northEnd=join(north,567,-878.64);
    south.p.splice(-2,2,...w.nodes[567]);
    const southEnd=join(south,566,-831.96);
    spur.p.splice(-2,2,...w.nodes[566]);
    for(const r of [north,south,spur,northEnd,southEnd]) {
      r.localAccess=true; r.w=2.4;
    }
  }
  // 주공 2단지. Route to the inside of three existing parking courts.
  // Stop before the far buildings. Do not connect across the lawns.
  const row=edge(1405,1835),lower=edge(1835,1628);
  if(row && lower) {
    const drive=(from,x,z)=>{
      const to=node(x,z);
      w.roads.push({a:from,b:to,c:'s',n:'',w:1.8,p:[...w.nodes[from],x,z],lv:1,localAccess:true});
    };
    const upper=node(369.2,382.7),middle=node(368.3,414),bottom=node(385,498.4);
    const rest=split(row,upper,row.p.indexOf(368.05));
    split(rest,middle,rest.p.indexOf(368.46));
    split(lower,bottom,2);
    drive(upper,420,374.3);
    drive(middle,432,403.6);
    drive(bottom,447,488.2);
  }
  courts(w,edge,node);
}

// Internal access shares nodes at turns and does not carry through traffic.
function courts(w,edge,node) {
  function road(a,b,...via) {
    const r={c:'s',n:'',lv:1};
    w.roads.push(r);
    return set(r,a,b,...via);
  }
  function set(r,a,b,...via) {
    Object.assign(r,{a,b,p:[...w.nodes[a],...via,...w.nodes[b]],w:2,localAccess:true});
    return r;
  }
  // 황지3단지. Main entrance next to the shops on 고원로.
  const north=edge(172,1562),east=edge(1562,762),gate=edge(1563,1562);
  if(north && east && gate && north.p.length===6) {
    const old=w.nodes[1562], entry=north.p.slice(2,4);
    w.nodes[1562]=entry;
    north.p.splice(-2);
    east.p.unshift(...entry);
    // The two original shelter chainages stay fixed along the street.
    north.stopLead=east.stopLead=Math.hypot(entry[0]-old[0],entry[1]-old[1]);
    w.nodes[1563]=[-249,-1251];
    set(gate,1563,1562,-242,-1264).w=2.8;
    w.nodes[832]=[-300,-1215];
    w.nodes[1861]=[-325,-1252];
    const lower=node(-249,-1214),middle=node(-270,-1251);
    const sw=node(-340,-1216),se=node(-219,-1214),nw=node(-325,-1269);
    set(edge(832,831),832,lower);
    set(edge(1861,1860),1861,middle);
    road(middle,1563);
    road(1563,lower).w=2.65;
    road(1563,node(-214,-1250));
    road(lower,se);
    const fork=node(-300,-1202);
    road(832,fork);
    road(fork,se,-219,-1202);
    road(sw,832);
    road(sw,fork,-340,-1199);
    road(1861,nw);
    road(nw,middle,-271,-1269);
    road(nw,node(-294,-1303),-325,-1303);
    road(1861,node(-340,-1252));
  }
  // 황지1주공. End at the parking court west of the stream.
  const front=edge(1237,1236),back=edge(1125,1124),spur=edge(1271,1270);
  if(front && back && spur) {
    w.nodes[1237]=[221,592];
    w.nodes[1125]=[235,565];
    w.nodes[1271]=[270,563];
    const west=node(220,566),top=node(238,500);
    set(front,1237,1236,222,623);
    set(back,1125,top,233,544,241,534,241,511);
    set(spur,1125,1271);
    road(1237,west);
    road(west,1125);
    road(1237,node(263,589));
    road(west,top,164,569,160,507,217,503).w=1.8;
    road(top,1124,238,479).w=1.65;
  }
  // 이원예채. Runs alongside the parking rows between 101 and 103.
  const inner=edge(734,753),hill=edge(1881,1882);
  if(inner && hill) {
    // Tie the western access to each landing. Isolated DEM samples
    // at its junctions otherwise generate stairs across the driveway.
    for(const [a,b] of [[1865,1881],[1881,1866],[1866,753]]) {
      const r=edge(a,b);
      r.courtGrade=[a,b,0];
      r.localAccess=true;
    }
    w.nodes[734]=[-619,608];
    set(inner,734,753,-617,616,-617,621,-622,622.8,-627,631).w=1.64;
    inner.courtGrade=[734,753,0];
    road(734,node(-564,582),-555,597,-552,595,-553,583).courtGrade=[734,734,-6.4];
    const spur=road(734,node(-609,596),-619,598);
    spur.w=1.55;
    spur.courtGrade=[734,734,-1.1];
    w.nodes[1882]=[-562,546];
    set(hill,1881,1882,-565,553);
    const ramp=road(1882,node(-582,535),-563,539,-569,533,-576,533);
    ramp.w=1.65;
    // Meet the curved garage approach on a landing above the natural bank.
    hill.courtGrade=[1881,1881,-12];
    ramp.courtGrade=[1881,1881,-10.2,-12];
  }
  // 현대아파트. North entrance between 103 and 104, then around the playground.
  const hy=edge(1049,1048),park=edge(967,966);
  if(hy && park) {
    w.nodes[1049]=[-155,393];
    w.nodes[967]=[-121,469];
    const turn=node(-161,424),corner=node(-172,478);
    set(hy,1049,1048,-151,384);
    road(1049,turn);
    road(turn,corner);
    road(1049,node(-92,405),-132,397);
    road(1049,node(-210,414),-201,385,-207,385);
    road(turn,node(-72,440),-130,429);
    road(corner,967,-132,484,-126,483);
    set(park,967,966,-92,474,-89,477,-91,493);
  }
}

// These are runtime IDs, after the overpass links have been separated.
export function streetUses(roads) {
  // The forest connection has no continuous paved carriageway in the imagery.
  roads[913].dirt=true;
  for(const i of [914,918]) {
    roads[i].trail=true;
    roads[i].w=1;
  }
  // Restrict through routing at the wooded access and the school courtyard.
  for(const i of [913,931,1019,716,961,971,1195,1214,1235,1955,1878,833,914,918,
    890,891,892,893,894,895,896,897,898,899]) roads[i].pedestrian=true;
  // Station forecourt and the city hall turning circle, checked separately
  // from the divided arterials. The stored polylines run in reverse order.
  for(const i of [252,907,2074,2075]) roads[i].oneWay=-1;
  for(const r of roads) {
    // Physical clearance threshold for this simulation, not a legal restriction.
    if(r.campus || r.pedestrian || r.w<1.45) r.walkOnly=true;
    if(r.walkOnly || r.localAccess) r.no=1;
  }
}
