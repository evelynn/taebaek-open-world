// Local survey in game metres. Preserve source indices used by saves, shops
// and POIs. See STREET-CHECK.md for the observations and estimates.
export function estateBuildings(w, heightAt) {
  function outline(id,p) {
    const heights = p.map(([x,z])=>heightAt(x,z)+650);
    Object.assign(w.b[id], {p, y0:Math.min(...heights), y1:Math.max(...heights)});
    delete w.lots.front[id];
  }
  function tower(id,d,f,Y) {
    const b = w.b[id];
    Object.assign(b,{t:3, d:String(d), f, Y, c:'r', k:'f', H:Math.round((f*2.85+1)*10)/10});
    delete b.w;
  }
  // The former college's south frontage is a service court beside the
  // playing fields. These pads follow the visible edges, in local metres.
  if (w.b[4]?.n==='강원관광대학') {
    for(const i of [4,919,2614]) Object.assign(w.b[i],{
      campus:true, surveyRoof:i===4?'#769d87':'#969e94'
    });
    w.pads.push(
      {k:'tennis',campus:true,p:[[-918,399],[-887,403.5],[-892,438],[-923,433.5]]},
      {k:'grass',campus:true,p:[[-872,411],[-804,421.5],[-808,448],[-876,437.5]]},
      {k:'slab',campus:true,p:[[-840,446],[-812,450.2],[-814.3,465.2],[-842.3,461]]}
    );
  }
  // 대학길 87. All four registered plans were classified as warehouses.
  for (const [id,d,f] of [[3764,101,10],[3767,102,15],[3746,103,15],[3757,104,15]]) {
    tower(id,d,f,2014);
    Object.assign(w.b[id],{n:'태백황지동에코빌아파트',r:'c',surveyRoof:'#a6b1a9'});
  }
  // 번영로 289. Six branched towers, long north wings on 103 and 106.
  const plans = [
    [6100,101,15,[[85,-401],[89,-408],[101,-400],[115,-418],[121,-413],[108,-397],[111,-383],[93,-381],[92,-394],[95,-394]]],
    [6087,102,15,[[97,-446],[98,-453],[110,-450],[112,-462],[121,-460],[119,-451],[125,-441],[112,-433],[106,-444]]],
    [6113,103,15,[[109,-492],[110,-498],[122,-496],[126,-529],[134,-527],[130,-496],[137,-486],[124,-478],[118,-489]]],
    [6120,104,13,[[41,-421],[52,-418],[56,-430],[64,-428],[62,-419],[68,-409],[55,-401],[50,-412],[40,-414]]],
    [6093,105,15,[[42,-462],[43,-468],[54,-466],[57,-477],[65,-475],[64,-466],[70,-456],[57,-448],[51,-459]]],
    [6086,106,15,[[54,-515],[56,-522],[67,-519],[76,-552],[84,-550],[77,-520],[83,-510],[70,-502],[64,-513]]]
  ];
  for (const [id,d,f,p] of plans) {
    tower(id,d,f,2014);
    outline(id,p);
    w.b[id].surveyRoof='#a1b0a4';
  }
  // A thin roof over the parking strip outside the east fence is not
  // another tower. The small polygons inside the site split the new wings.
  // At the station leave the west platform approach clear of duplicate shells.
  // Yard polygons 6150 and 6227 enclose separate small registered sheds.
  for (const id of [6150,6227,6135,6196,6258,6268,6340,5269,6106,6218,6343]) {
    Object.assign(w.b[id],{retired:true,extra:1});
  }
  Object.assign(w.b[6164],{t:4,s:'',k:'f',r:'c',H:3.7});
  // 태붐로 54 / 고원로 119. Approximate central axes and slab dimensions.
  const blocks = [
    [6117,1001,12,313,-70,43,11,-32], [6088,1002,25,372,-107,46,13,-32],
    [6084,1003,28,361,-59,47,13,57], [6101,1004,23,368,-10,40,11,-51],
    [6081,1005,28,414,-10,46,13,39], [6354,1006,21,426,33,42,11,-51],
    [6355,1007,28,459,-16,42,11,-51], [6356,2001,28,444,-152,42,11,-32],
    [6090,2002,21,431,-110,42,11,57], [6357,2003,21,465,-69,42,11,39],
    [6358,2004,25,507,-74,42,11,-51], [6359,2005,25,529,-129,42,11,92],
    [6360,2006,26,502,-159,42,11,2]
  ];
  for (const [id,d,f,x,z,length,width,degrees] of blocks) {
    const a = degrees*Math.PI/180, s = Math.sin(a), c = Math.cos(a);
    tower(id,d,f,2023);
    outline(id,[[-1,-1],[-1,1],[1,1],[1,-1]].map(([u,v])=>[
      x + (u*length*c-v*width*s)/2, z + (u*length*s+v*width*c)/2
    ]));
  }
  // The retail address is at the entrance, not on the residential slab.
  w.b[6119].sh = w.b[6356].sh;
  delete w.b[6356].sh;
  w.b[273].n='청솔아파트 관리사무소';
  w.b[273].t=4;
  w.b[273].s='office';
  // Parking rows, garage ramp and entrance covers classified as houses.
  // Preserve address references and building indices.
  for(const id of [6154,3787,6219,6123,3705]) {
    const b=w.b[id];
    if(b.n || b.sh?.length || b.f!==1) continue;
    b.retired=true;
    b.extra=1;
    delete w.lots.front[id];
  }
  w.b[1116].n='이원예채 상가동';
  // Roof groups seen from above. Keep individual repairs and staining.
  for(const [roof,blocks] of [
    ['#6994ac',[156,179,209]], ['#bc814b',[210,211]],
    ['#5e6461',[134,213,305]], ['#965b46',[248,53,127,90,230]],
    ['#929895',[50,51,64,113]], ['#727c77',[24,31,41,290]],
    ['#8b9290',[152,155,159,160,205,463,525]]
  ]) for(const id of blocks) w.b[id].surveyRoof=roof;
  // Place parking rows parallel to the long sides of the blocks. The
  // original rectangles straddled the newly connected entrances.
  w.parking=w.parking.filter(([x,z])=>!(
    x>-350 && x< -200 && z> -1290 && z< -1180 ||
    x>170 && x<263 && z>530 && z<600
  ));
  w.parking.push(
    [-298,-1260,46,16,-.014],[-303,-1274,34,10,-.014],
    [-313,-1215,55,16,.01],[-273,-1214,38,16,.01],
    [-273,-1202,41,16,.01],[-321,-1200,31,14,-.025],
    [-222,-1250,23,14,-.02],[-223,-1214,38,16,-.01],
    [189,566,48,15,-.06],[255,564,33,15,-.06],
    [245,592,38,15,-.06],[191,505,48,13,-.065],
    [-586,602,50,15,-.16],[-604,561,63,16,-.18]
  );
}

export function estateRoads(w) {
  const link = (a,b,width,...via) => w.roads.push({
    a,b,p:[...w.nodes[a],...via,...w.nodes[b]],n:'',c:'s',w:width,x:1,lv:1
  });
  function move(id,x,z) {
    w.nodes[id]=[x,z];
    for (const r of w.roads) {
      if (r.a===id) r.p.splice(0,2,x,z);
      if (r.b===id) r.p.splice(-2,2,x,z);
    }
  }
  function route(id,a,b,...via) {
    Object.assign(w.roads[id],{a,b,p:[...w.nodes[a],...via,...w.nodes[b]],w:2.3});
  }
  // Stop the public street at the apartment approach. Keep a narrow
  // unmarked campus access in the terrain and pedestrian graph.
  if (w.roads[693]?.a===430 && w.roads[693].b===607) {
    move(430,-916.3,396.3);
    route(693,430,607,-892,399.5,-848,406.2,-813,411.7,-798,414,-792,420);
    Object.assign(w.roads[693],{c:'s',w:1.82,n:'',no:1,campus:true});
  }
  // Replace the old disconnected hillside spurs with the entrance loop
  // and the central drive between the two rows of three towers.
  move(669,67,-373);
  move(670,112,-542);
  move(671,150,-459);
  move(672,159,-520);
  move(701,89,-459);
  move(702,36,-435);
  route(928,669,353,96,-365,107,-365,128,-389);
  route(929,670,701);
  route(930,671,353);
  route(931,672,671);
  route(959,701,669);
  route(960,702,669,31,-418,54,-384);
  link(702,670,2.3,36,-469,58,-558,72,-559);
  link(670,672,2.3,150,-529);
  // The Eco-vill driveway enters from the east and turns behind 101.
  move(740,-744,514);
  move(852,-704,487);
  route(997,740,852,-726,519,-709,505);
  route(1103,852,1611,-687,487,-675,477,-675,461);
  // Continue the driveway beyond the shops to the 고원로 side.
  move(1527,448,17);
  move(1388,477.5,-162.5);
  move(1763,384,-137);
  link(1763,882,2.6,390,-129,428,-77,440,-68,485,-32);
}
