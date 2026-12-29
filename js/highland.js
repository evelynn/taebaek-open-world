import {heightAt} from './world.js';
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
  ['감천로 상가',193,2.15,634,192,5.8,652,59,15.8,true]
];
export function highland(game,sky,R) {
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const title=$('title'), city=$('panorama'), dial=$('pano-time'), play=$('pano-play');
  const fest=$('fest-list'), toggle=$('fest-toggle'), info=$('attribution');
  let t=0, index=0, festival=false, running=false, hour=views[0][8];
  let savedHour=hour, capture=false, lastMinute=-1;
  if(!self.__TEST) sky.hour=hour;

  function cut() {
    sky.force=2;
    sky.lj=null;
    R.hN=R.exN=0;
    t=0;
    if(!reduce.matches && !self.__TEST)
      R.r.domElement.animate([{opacity:.25},{opacity:1}],{duration:480,easing:'ease-out'});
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
  $('view-city').onclick=()=>{
    savedHour=hour;
    title.dataset.view='on';
    city.hidden=false;
    select(0);
    $('pano-exit').focus();
  };
  function exit() {
    if(city.hidden) return;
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
  dial.onchange=()=>{sky.lj=null;sky.force=1;};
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
    if(city.hidden || e.target===dial) return;
    if(e.key==='ArrowLeft') select(index-1);
    if(e.key==='ArrowRight') select(index+1);
  });
  function camera(cam,dt) {
    if(!reduce.matches) t+=dt;
    if(!city.hidden) {
      if(running) hour=(hour+dt*.36)%24;
      clock();
    }
    if(!self.__TEST || !city.hidden || festival) sky.hour=hour;
    if(festival && city.hidden) return previewSeason(cam,sky.season,t);
    const [,x,y,z,a,b,c,fov,street]=views[index];
    if(street) {
      const target=heightAt(a,c)+b;
      cam.position.set(x,heightAt(x,z)+y,z);
      cam.fov=fov;
      cam.updateProjectionMatrix();
      cam.lookAt(a,target,c);
      return {x:a,y:target,z:c};
    }
    const glide=Math.sin(t*.047), lift=Math.sin(t*.071);
    cam.position.set(x+glide*18,y+lift*4,z+glide*23);
    cam.fov=fov-1.6*glide;
    cam.updateProjectionMatrix();
    cam.lookAt(a+glide*8,b,c+lift*9);
    return {x:a,y:b,z:c};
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
    R.r.domElement.toBlob(blob=>{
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
