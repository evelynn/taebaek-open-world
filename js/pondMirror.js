import { THREE } from './core.js';

// One level plane for the upper pond. Other basins fall back to environment light.
export class PondMirror {
  constructor(size) {
    this.camera=new THREE.PerspectiveCamera();
    this.rt=new THREE.WebGLRenderTarget(size,Math.round(size*.625),{type:THREE.HalfFloatType});
    this.clip=new THREE.Plane();
    this.eq=new THREE.Vector4();
    this.corner=new THREE.Vector4();
    this.look=new THREE.Vector3();
    this.frustum=new THREE.Frustum();
    this.bounds=new THREE.Sphere(new THREE.Vector3(),27);
    this.matrix=new THREE.Matrix4();
    this.last=-Infinity;
  }

  draw(r,scene,sky,trees,cam,centre,level,water,U) {
    const p=cam.position, [x,z]=centre, d=Math.hypot(p.x-x,p.z-z);
    U.uPv.value.w=0;
    if (d>70 || p.y<level+.1) return;
    this.bounds.center.set(x,level,z);
    this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix);
    if (!this.frustum.intersectsSphere(this.bounds)) return;

    // Keep the old view-projection with its image between refreshes.
    const time=performance.now();
    if (!sky.force && time-this.last<(d<32?65:140)) { U.uPv.value.w=1; return; }
    const c=this.camera;
    c.position.copy(p); c.position.y=2*level-p.y;
    cam.getWorldDirection(this.look); this.look.y*=-1;
    c.up.set(0,1,0).applyQuaternion(cam.quaternion); c.up.y*=-1;
    c.lookAt(this.look.add(c.position));
    c.fov=cam.fov; c.aspect=cam.aspect; c.near=.12; c.far=cam.far;
    c.updateProjectionMatrix(); c.updateMatrixWorld(true);

    // Clip the bank below water level with an oblique near plane.
    const plane=this.clip;
    plane.normal.set(0,1,0); plane.constant=-level+.025;
    plane.applyMatrix4(c.matrixWorldInverse);
    const v=this.eq.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const q=this.corner.set(Math.sign(v.x)||1,Math.sign(v.y)||1,1,1).applyMatrix4(c.projectionMatrixInverse);
    const scale=v.dot(q);
    if (scale<.0001) return;
    v.multiplyScalar(2/scale);
    const m=c.projectionMatrix.elements;
    m[2]=v.x; m[6]=v.y; m[10]=v.z+1; m[14]=v.w;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    U.uPMatrix.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(U.uPMatrix.value);

    const old=r.getRenderTarget(),auto=r.shadowMap.autoUpdate, dirty=r.shadowMap.needsUpdate,visible=water.visible;
    U.uPlane.value=null;
    try {
      water.visible=false;
      r.shadowMap.autoUpdate=false; r.shadowMap.needsUpdate=false;
      trees.update(c,this.frustum);
      r.setRenderTarget(this.rt); r.clear(); r.render(scene,c);
    } finally {
      water.visible=visible;
      r.shadowMap.autoUpdate=auto; r.shadowMap.needsUpdate=dirty;
      r.setRenderTarget(old);
    }
    U.uPlane.value=this.rt.texture;
    U.uPv.value.set(x,level,z,1);
    this.last=time;
  }
}
