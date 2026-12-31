// later.js — what can wait until the title is up: shaders the first picture does not need, built a few at a time
import { THREE } from './core.js';
import { kit, kitMat } from './people_wear.js';

// Accessories only enter the scene as their owners spawn. Keep one material
// per shader variant so disposing the last pedestrian doesn't evict it.
const accessories = new WeakMap();
function warmAccessories(renderer) {
  if (!accessories.has(renderer)) {
    const meshes=[], shapes=kit();
    // Cloth (single and double sided), knit, hard plastic, film, phone screen.
    for (const key of ['bag','mask','hat','phone','poly','screen']) {
      const mesh=new THREE.Mesh(shapes[key],kitMat(key,0xffffff));
      mesh.receiveShadow=mesh.castShadow=true;
      meshes.push(mesh);
    }
    accessories.set(renderer,meshes);
  }
  return accessories.get(renderer);
}
const kind = o => o.material.uuid + (o.isInstancedMesh ? 'i' + !!o.instanceColor : '') + !!o.receiveShadow + (o.geometry.attributes.color ? o.geometry.attributes.color.itemSize : 0);
const each = (scene, f) => { const seen = new Set(); scene.traverse(o => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.geometry || Array.isArray(o.material)) return; const k = kind(o); if (seen.has(k) || !f(o)) return; seen.add(k); }); };
const build = (r, rt, scene, cam, o) => { const old = r.getRenderTarget(), kids = o.children; o.children = []; r.setRenderTarget(rt); try { return r.compile(o, cam, scene); } catch (e) { console.warn('shader', e); return new Set(); } finally { r.setRenderTarget(old); o.children = kids; } };
const par = r => !!r.getContext().getExtension('KHR_parallel_shader_compile');
// The current festival shares one atlas, several meshes and materials.
// Its group is normally hidden until the car is within 420 metres. Prime
// the actual buffers, textures and draw programs while still loading.
function primeStreet(r,rt,scene,cam) {
  const group=scene.children.find(o=>o.userData.seasonDisplay);
  if (!group) return;
  const old=r.getRenderTarget(), mask=cam.layers.mask, show=group.visible;
  const scissor=rt.scissor.clone(), test=rt.scissorTest;
  const auto=r.shadowMap.autoUpdate, dirty=r.shadowMap.needsUpdate;
  const saved=[];
  try {
    group.visible=true;
    cam.layers.set(30);
    const prime=o=>{
      if (!o.geometry || !o.material) return;
      const range=o.geometry.drawRange;
      saved.push([o,o.layers.mask,o.frustumCulled,range.start,range.count]);
      o.layers.enable(30);
      o.frustumCulled=false;
      o.geometry.setDrawRange(0,3);
    };
    group.traverse(prime);
    // First draws of standing seams, awnings and tree cards can synchronise
    // the graphics driver even after their shader programs are compiled.
    const street=new Set(['seam','arcade2','imp']);
    // Keep the same lights and shadow defines as a normal street view.
    scene.traverse(o=>{
      if (street.size && o.isMesh && o.visible && street.delete(o.material?.customProgramCacheKey?.())) prime(o);
      if (o.isLight && (o.layers.mask & mask)) {
        saved.push([o,o.layers.mask]);
        o.layers.enable(30);
      }
    });
    r.shadowMap.autoUpdate=r.shadowMap.needsUpdate=false;
    rt.scissor.set(0,0,1,1); rt.scissorTest=true;
    r.setRenderTarget(rt); r.render(scene,cam);
  } finally {
    for(const [o,l,fc,start,count] of saved.reverse()) {
      o.layers.mask=l;
      if (fc!==undefined) { o.frustumCulled=fc; o.geometry.setDrawRange(start,count); }
    }
    group.visible=show;
    r.shadowMap.autoUpdate=auto; r.shadowMap.needsUpdate=dirty;
    cam.layers.mask=mask;
    rt.scissor.copy(scissor); rt.scissorTest=test;
    r.setRenderTarget(old);
  }
}
/** the shaders of what the camera has in front of it, side by side, without blocking the page while the driver works */
export async function first(r, rt, scene, cam, lean=false, pause) { const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)), L = []; const parallel=par(r);
  if (parallel && !lean) L.push(...warmAccessories(r));
  each(scene, o => {
    // Warm the street materials even when the title camera faces the hills.
    if (parallel && !lean && (o.material.isMeshStandardMaterial || /^(facade|rsign2|trimc|sign)$/.test(o.material.customProgramCacheKey()))) {
      L.push(o); return true;
    }
    for (let p = o; p; p = p.parent) if (!p.visible) return false; if (!o.layers.test(cam.layers) || o.frustumCulled && !fr.intersectsObject(o)) return false; L.push(o); return true; }); const M = new Set(); let slice=performance.now();
  // Compile in small groups so the light traversal is amortized and
  // synchronous drivers get task boundaries between program links.
  const group=new THREE.Group(), old=r.getRenderTarget();
  for(let i=0;i<L.length;i+=8) {
    group.children=L.slice(i,i+8);
    const saved=group.children.map(o=>o.children);
    for(const o of group.children) o.children=[];
    try {
      r.setRenderTarget(rt);
      for(const m of r.compile(group,cam,scene)) {
        if(parallel) M.add(m);
        else r.properties.get(m).currentProgram?.getUniforms();
      }
    } finally {
      group.children.forEach((o,j)=>o.children=saved[j]);
      r.setRenderTarget(old);
    }
    if(pause && performance.now()-slice>12) {
      await pause(Math.min(1,(i+8)/L.length));
      slice=performance.now();
    }
  }
  const t0 = performance.now(); while (M.size && performance.now() - t0 < 20000) { for (const m of M) { const p = r.properties.get(m).currentProgram; if (!p || p.isReady()) M.delete(m); } if (M.size) await new Promise(q => setTimeout(q, 16)); } if(!lean) primeStreet(r,rt,scene,cam); }
/** all the others, one every few frames */
export function rest(r, rt, scene, cam, stop) { const L = []; each(scene, o => { if (r.properties.get(o.material).currentProgram) return false; L.push(o); return true; }); let i = 0; const step = () => { if (stop()) return; if (!document.hidden) while (i < L.length) { const o = L[i++]; if (r.properties.get(o.material).currentProgram || !o.parent) continue; build(r, rt(), scene, cam, o); break; } if (i < L.length) setTimeout(step, 34); else performance.mark('shaders done'); }; step(); return L.length; }
