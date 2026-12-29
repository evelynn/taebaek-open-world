const sites=[
  ['흙다리골길',1194921163,42,'정자와 물방울 조형물 사이에서 반대편 장학센터, 청솔상가와 아파트 진입로까지 돌아보세요.'],
  ['번영로',1194917076,236,'조형물 뒤로 청솔아파트와 상가, 옹벽 위의 흰 건물이 이어집니다. 길 건너편에는 장학센터가 있습니다.'],
  ['태백시청',1194973290,52,'시청 현관 앞 회차로에서 청사와 화단, 주차장 방향을 살펴보세요.'],
  ['태백역 광장',1194956416,208,'역사와 광장 표석에서 길 건너 상가, 광장로로 이어지는 풍경입니다.'],
  ['터미널 일대',1194956438,313,'광장로에서 역과 터미널 사이 상가, 하이마트의 긴 매장 전면과 이면도로가 보입니다.'],
  ['황지연못',1194866763,100,'황지로를 사이에 둔 공원과 상점가입니다. 약국과 가게의 출입구, 차양을 확인해 보세요.'],
  ['황지자유시장',1194923942,130,'시장북길의 정류장과 의류점, 길 맞은편 유리 외벽과 목재 간판이 보이는 구간입니다.']
];
const $=s=>document.querySelector(s);
const stage=$('#stage'),ring=$('#ring'),nav=$('nav');
let index,angle=0,x0=0,start=0;
function point(deg){
  angle=(deg%360+360)%360;
  ring.style.transform='translateZ(var(--view)) rotateX(5deg) rotateY('+angle+'deg)';
  const pan=Math.round(angle)%360;
  $('output').textContent=['북','북동','동','남동','남','남서','서','북서'][Math.round(angle/45)%8]+' · '+pan+'°';
  $('#kakao').href='https://map.kakao.com/?panoid='+sites[index][1]+'&pan='+pan+'&tilt=5&zoom=0&map_type=TYPE_MAP&map_attribute=ROADVIEW';
}
// Six overlapping 55° vertical game cameras at 60° compass intervals.
// Match the CSS image plane to their focal length and elevation.
const focal=370/Math.tan(55*Math.PI/360);
function resize(){
  const view=Math.max(stage.clientHeight*1.36,stage.clientWidth*.69)+'px';
  $('#eye').style.perspective=view;
  ring.style.setProperty('--view',view);
}
new ResizeObserver(resize).observe(stage);
async function show(){
  const k=location.hash ? Number(location.hash.slice(1)) : 1;
  const i=Number.isInteger(k)&&sites[k]?k:1;
  index=i;
  Array.from(nav.children).forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  const imgs=Array.from({length:6},(_,j)=>{
    const img=new Image(1240,740);
    img.src=100+i*10+j+'.jpg';
    img.alt=sites[i][0]+' '+j*60+'도';
    img.style.transform='rotateY('+(-j*60)+'deg) rotateX(-5deg) translateZ(-'+focal+'px)';
    return img;
  });
  await Promise.all(imgs.map(img=>img.decode()));
  if(index!==i)return;
  ring.replaceChildren(...imgs);
  $('#caption').textContent=sites[i][3];
  point(sites[i][2]);
}
sites.forEach(([title],i)=>{
  const b=document.createElement('button');
  b.textContent=title;b.onclick=()=>{if(index===i)point(sites[i][2]);else location.hash=i};
  nav.append(b);
});
$('#left').onclick=()=>point(angle-30);
$('#right').onclick=()=>point(angle+30);
stage.onkeydown=e=>{
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();point(angle+(e.key==='ArrowLeft'?-10:10));
  }
};
stage.onpointerdown=e=>{
  if(e.target.closest('button'))return;
  x0=e.clientX;start=angle;stage.setPointerCapture(e.pointerId);
};
stage.onpointermove=e=>{
  if(stage.hasPointerCapture(e.pointerId))point(start+(x0-e.clientX)*92/stage.clientWidth);
};
function figure(where,key,label){
  const el=document.createElement('figure');
  el.innerHTML='<a href="'+key+'.jpg" target="_blank" rel="noopener"><img loading="lazy" src="'+key+'.jpg" alt="'+label+'"></a><figcaption>'+label+'</figcaption>';
  $(where).append(el);return el;
}
for(const [id,label] of [
  [20,'번영로에서 본 청솔아파트'],[18,'정자와 원형 난간'],[2,'흙다리골길에서 본 조형물 뒷면'],
  [1,'번영로 횡단보도와 청솔길 옹벽'],[12,'아파트 사이의 흰 건물'],[17,'상가와 나란히 선 아파트'],
  [22,'청솔상가 입구'],[13,'상가 뒤편 진입로'],[15,'청솔길의 벽돌 상가'],
  [3,'황지청소년장학센터'],[5,'태백시 통합가족센터'],[21,'가족센터의 현관과 계단'],
  [10,'시청 앞 회차로'],[19,'시청 주차장 앞 시계탑'],[9,'시장북길의 정류장과 의류점'],
  [29,'시장북길의 점포와 정류장'],[27,'대림만물과 황소식육점'],[28,'태백농협 황지지점'],
  [8,'황지로 약국과 상점'],[24,'황지연못을 지나는 황지로'],[23,'태백마트 앞 도로']
])
  figure('#details',id,label);
const comparison=[];
for(const [i,label] of ['대각선 교차로','분기점 연결','직진 차로','삼거리 진입부'].entries()){
  const id=3+i, el=figure('#roads','after'+id,label);
  const update=before=>{
    const src=(before?'before':'after')+id+'.jpg';
    el.querySelector('img').src=src;el.querySelector('a').href=src;
    el.querySelector('figcaption').textContent=label+'　/　'+(before?'수정 전':'수정 후');
  };
  comparison.push(update);
  el.onmouseenter=()=>update(!before);
  el.onmouseleave=()=>update(before);
}
let before=false;
$('#swap').onclick=()=>{
  before=!before;$('#swap').setAttribute('aria-pressed',before);
  $('#swap').textContent=before?'수정 후 보기':'수정 전 보기';
  comparison.forEach(update=>update(before));
};
for(const [i,t] of [[2,'태백역·버스터미널 안내'],[7,'광장로와 태백로'],[8,'화전사거리 진입'],[9,'태백로 방면 안내']])
  figure('#roads','sign'+i,t);
figure('#roads',16,'태백로 교차로 접근');
figure('#roads',26,'시장북길의 유리 외벽과 보도');
resize();show();window.onhashchange=show;
