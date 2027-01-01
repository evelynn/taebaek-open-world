import {W,heightAt} from './world.js';
import {events,previewSeason} from './seasonScenes.js';

const $=id=>document.getElementById(id);
// Position, target and vertical field of view, in the actual game world.
const views=[
  ['황지동의 아침',-489,209,-1490,428,86,-1385,36,7.08],
  ['태백역 앞 광장',236,104,-1560,-126,51,-1112,47,17.35],
  ['고원의 능선',885,165,-420,30,74,-350,41,17.12],
  ['황지동 야경',-411,195,-1430,428,69,-1228,39,18.5],
  // Street views use camera and target heights above local ground. Avoid
  // the aerial camera's 23 m drift through walls, railings and oncoming cars.
  ['역 앞 교통섬과 터미널',-26,6.4,-1272,48,4.6,-1311,51,14.3,true],
  ['이지스와 힐탑',-44,2.25,-1294,-73,12,-1312,56,15.1,true],
  ['황지 연립주택 안길',-166,1.72,-1363,-169,2.6,-1394,63,13.6,true],
  ['서황지로와 전망탑',481,2.1,-797,491,7.5,-766,61,16.1,true],
  ['감천로 상가',193,2.15,634,192,5.8,652,59,15.8,true],
  ['황지연못',491,98,-835,572,2,-924,40,8.8,'hill'],
  ['황지자유시장',833,80,-864,743,4,-977,43,11.5,'hill'],
  ['시청과 도심',-52,125,214,108,5,82,44,13,'hill'],
  ['문곡역 앞마당',0,0,0,0,0,0,57,18.4,'station'],
  ['문곡의 산자락',345,148,1560,472,8,1460,48,6.5,'hill'],
  ['고원 너머로',1045,186,-1030,460,30,-1030,37,17.6,'hill'],
  ['황지천을 따라',384,108,-547,528,8,-812,41,16.6,'hill'],
  // Aerial cameras above the existing far terrain. Heights in metres above Y0.
  ['매봉산 능선',-845,900,-4620,-1566,610,-5160,42,7.5,'ridge'],
  ['함백산 능선',-4930,1100,1080,-5955,840,402,39,16.4,'ridge'],
  ['태백산 능선',-5150,1110,6510,-6082,830,7310,43,17.1,'ridge']
];
// Slots are indexed by the local civil hour in Taebaek, including midnight.
const slots=[3,1,14,11,15,13,0,16,6,4,10,7,11,8,5,2,17,18,12,1,4,8,12,9];
const pad=n=>String(n).padStart(2,'0');
const place=i=>i===0?'황지동 전경':i===3?'황지동 시가지':views[i][0];
export function highland(game,sky,R) {
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const title=$('title'), city=$('panorama'), dial=$('pano-time'), play=$('pano-play');
  const fest=$('fest-list'), toggle=$('fest-toggle'), info=$('attribution');
  let t=0, index=0, festival=false, running=false, hour=views[0][8];
  let savedHour=hour, capture=false, lastMinute=-1;
  const live=$('pano-live'), panel=$('live-view');
  const paths=['still','flow','pan','zoom'].map(key=>$('pano-'+key));
  let path=reduce.matches?0:1, realtime=false, previous, lastSecond=-1, slot=-1;
  function movement(n) {
    path=n;
    paths.forEach((button,i)=>button.setAttribute('aria-pressed',String(n===i)));
    t=0;
  }
  paths.forEach((button,i)=>button.onclick=()=>movement(i));
  movement(path);
  if(!self.__TEST) sky.hour=hour;

  function cut() {
    sky.force=2;
    sky.lj=null;
    R.hN=R.exN=0;
    t=0;
    if(!reduce.matches && !self.__TEST && R.r.domElement.animate)
      (R.display?.canvas || R.r.domElement).animate([{opacity:.25},{opacity:1}],{duration:480,easing:'ease-out'});
  }
  function festivals(open) {
    fest.hidden=!open;
    toggle.setAttribute('aria-expanded',String(open));
    if(open) info.open=false;
  }
  toggle.onclick=()=>festivals(fest.hidden);
  info.ontoggle=()=>{if(info.open) festivals(false);};
  title.addEventListener('click',e=>{
    if(!e.target.closest('#season-dock')) festivals(false);
    if(!info.contains(e.target)) info.open=false;
  });
  function season() {
    festivals(false);
    festival=true;
    hour=sky.season==='winter'?19:events[sky.season][0][4];
    sky.hour=hour;
    cut();
  }
  function playback(on) {
    running=on;
    play.textContent=on?'일시 정지':'시간 재생';
    play.setAttribute('aria-pressed',String(on));
  }
  function clock() {
    const minute=Math.floor(hour*60+1e-7)%1440;
    if(minute===lastMinute) return;
    lastMinute=minute;
    const time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
    dial.value=minute;
    dial.setAttribute('aria-valuetext',time);
    $('pano-clock').value=time;
  }
  function select(n) {
    index=(n+views.length)%views.length;
    $('pano-name').textContent=views[index][0];
    hour=views[index][8];
    playback(false);
    clock();
    cut();
  }
  // Leave only the clock and the landscape after a few seconds of inactivity.
  let touched=0;
  function reveal() {
    touched=performance.now();
    city.classList.toggle('quiet',false);
  }
  for(const event of ['pointerdown','pointermove','focusin','keydown'])
    title.addEventListener(event,()=>{if(realtime) reveal();});
  function syncTime() {
    const sec=Math.floor(Date.now()/1000);
    if(sec===lastSecond) return;
    lastSecond=sec;
    if(performance.now()-touched>6000) city.classList.toggle('quiet',true);
    const now=new Date((sec+9*3600)*1000);
    const h=now.getUTCHours(), m=now.getUTCMinutes(), s=now.getUTCSeconds();
    hour=h+m/60+s/3600;
    $('live-sec').textContent=pad(s);
    if(slot!==h || m+60*h!==lastMinute) {
      $('live-hm').textContent=pad(h)+':'+pad(m);
      $('live-date').textContent=now.getUTCFullYear()+'년 '+(now.getUTCMonth()+1)+'월 '+now.getUTCDate()+'일  '+ '일월화수목금토'[now.getUTCDay()]+'요일';
      clock();
    }
    if(slot===h) return;
    slot=h;
    index=slots[h];
    $('live-place').textContent=place(index);
    $('live-next').textContent='한국 시간  ·  '+pad((h+1)%24)+':00  '+place(slots[(h+1)%24])+' 예정';
    cut();
  }
  function setLive(on) {
    if(on===realtime) return;
    realtime=on;
    reveal();
    panel.hidden=!on;
    city.classList.toggle('live',on);
    live.textContent=on?'시계 종료':'시계 모드';
    live.setAttribute('aria-pressed',String(on));
    if(on) {
      previous={index,hour,running,speed:sky.speed};
      sky.speed=0;
      playback(false);
      slot=lastSecond=-1;
      syncTime();
    } else {
      sky.speed=previous.speed;
      select(previous.index);
      hour=previous.hour;
      playback(previous.running);
      clock();
    }
  }
  live.onclick=()=>setLive(!realtime);
  $('view-city').onclick=()=>{
    savedHour=hour;
    title.dataset.view='on';
    city.hidden=false;
    select(0);
    $('pano-exit').focus();
  };
  function exit() {
    if(city.hidden) return;
    setLive(false);
    playback(false);
    city.hidden=true;
    delete title.dataset.view;
    index=0;
    sky.hour=hour=savedHour;
    cut();
    $('view-city').focus();
  }
  $('pano-exit').onclick=exit;
  $('pano-prev').onclick=()=>select(index-1);
  $('pano-next').onclick=()=>select(index+1);
  play.onclick=()=>playback(!running);
  dial.oninput=()=>{
    playback(false);
    hour=Number(dial.value)/60;
    clock();
  };
  dial.onchange=()=>{
    // A time jump invalidates the previous sky, exposure and temporal samples.
    sky.lj=null;
    sky.force=1;
    R.hN=R.exN=0;
  };
  $('pano-save').onclick=()=>{
    playback(false);
    capture=true;
    $('pano-save').textContent='저장 중…';
  };
  window.addEventListener('keydown',e=>{
    if(game.mode!=='title' || game.ui.open) return;
    if(e.key==='Escape') {
      if(!city.hidden) exit();
      else if(!fest.hidden) { festivals(false); toggle.focus(); }
      else info.open=false;
    }
    if(realtime || city.hidden || e.target===dial) return;
    if(e.key==='ArrowLeft') select(index-1);
    if(e.key==='ArrowRight') select(index+1);
  });
  function camera(cam,dt) {
    const move=city.hidden?(reduce.matches?0:1):path;
    if(move) t+=dt;
    if(realtime) syncTime();
    else if(!city.hidden) {
      if(running) hour=(hour+dt*.36)%24;
      clock();
    }
    if(!self.__TEST || !city.hidden || festival) sky.hour=hour;
    if(festival && city.hidden) return previewSeason(cam,sky.season,t);
    // Field 8 is the suggested hour. Field 9 specifies the height reference.
    let [,x,y,z,a,b,c,fov,,kind]=views[index];
    if(kind==='ridge') {
      // A high oblique pass keeps the coarse horizon mesh in the middle distance.
      y=Math.max(y,(W.farMesh?.(x,z) ?? 0)+220);
      b=(W.farMesh?.(a,c) ?? b+60)-60;
    }
    if(kind==='station') {
      const station=W.mungok;
      if(station) {
        const {F,mid}=station;
        [x,y,z]=F.P(mid-.38,1.84,5.12);
        [a,b,c]=F.P(mid,2.32,0);
      } else [,x,y,z,a,b,c,fov,,kind]=views[13];
    }
    const street=kind===true || kind==='station';
    if(kind===true || kind==='hill') {
      y+=heightAt(x,z);
      b+=heightAt(a,c);
    }
    // Stay anchored to the safe pavement at street level. Pan using the
    // viewing direction, never by translating through nearby obstacles.
    if(move===1 && !street) {
      const glide=Math.sin(t*.047), lift=Math.sin(t*.071);
      x+=glide*18; y+=lift*4; z+=glide*23;
      fov-=1.6*glide; a+=glide*8; c+=lift*9;
    } else if(move===2 || (move===1 && street)) {
      const angle=Math.sin(t*.076)*(move===2 ? .29 : .071);
      const dx=a-x,dz=c-z;
      a=x+dx*Math.cos(angle)-dz*Math.sin(angle);
      c=z+dz*Math.cos(angle)+dx*Math.sin(angle);
    } else if(move===3) fov*=.88+.12*Math.cos(t*.106);
    cam.position.set(x,y,z);
    cam.fov=fov;
    cam.updateProjectionMatrix();
    cam.lookAt(a,b,c);
    return {x:a,y:b,z:c,remote:kind==='ridge'};
  }
  function begin(resume) {
    exit();
    if(!resume && !reduce.matches) game.fov=70;
    R.hN=R.exN=0;
    sky.force=2;
  }
  // Read the just-rendered canvas before WebGL discards its drawing buffer.
  // No DOM controls or persistent extra render targets in the saved photo.
  function afterDraw() {
    if(!capture) return;
    capture=false;
    const name='태백-'+views[index][0]+'-'+$('pano-clock').value.replace(':','')+'.png';
    const button=$('pano-save');
    if(city.hidden || game.mode!=='title') { button.textContent='사진 저장'; return; }
    button.disabled=true;
    R.captureSDR().toBlob(blob=>{
      button.disabled=false;
      button.textContent='사진 저장';
      if(!blob) { $('pano-save').textContent='다시 저장'; return; }
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=name;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    },'image/png');
  }
  return {season,camera,begin,afterDraw};
}
