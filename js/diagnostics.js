// Sample only when the player opts in. Renderer counts are not GPU byte estimates.
export function diagnostics(renderer, start) {
  let box, firstFrame, since, frames, peak;
  const reset = () => { since = performance.now(); frames = 0; peak = 0; };
  function show(active) {
    if (!box) {
      box = document.createElement('pre');
      box.id = 'performance-panel';
      box.style.cssText = 'position:fixed;z-index:9999;left:calc(8px + env(safe-area-inset-left));bottom:calc(8px + env(safe-area-inset-bottom));pointer-events:none;background:#061920e6;color:#dcfff4;padding:8px 12px;border-radius:8px;font:12px/1.55 monospace;white-space:pre-wrap;max-width:85vw;margin:0';
      document.body.append(box);
    }
    box.hidden = !active;
    box.textContent = '성능 측정 중…';
    reset();
  }
  document.addEventListener('visibilitychange', reset);
  return {
    get active() { return !!box && !box.hidden; },
    ready() { firstFrame = (performance.now() - start) / 1000; },
    show,
    frame(now, quality) {
      if (!this.active || document.hidden) return;
      const elapsed = now - since;
      frames++;
      if (elapsed < 1000) return;
      const current = renderer.app?.r ?? renderer;
      const canvas = current.domElement, {memory} = current.info;
      const gpu = current.stats;
      const heap = performance.memory?.usedJSHeapSize;
      peak = Math.max(peak, heap || 0);
      const mib = n => Math.round(n / 1048576);
      box.textContent = [
        (frames * 1000 / elapsed < .1 ? '<0.1' : (frames * 1000 / elapsed).toFixed(1)) + ' FPS  ·  ' + quality + '  ' + canvas.width + '×' + canvas.height,
        '첫 화면 ' + (firstFrame?.toFixed(1) ?? '–') + '초',
        heap ? 'JS 힙 ' + mib(heap) + ' MiB  ·  최고 ' + mib(peak) + ' MiB' : 'JS 힙 측정 미지원',
        ...(gpu ? ['WebGPU · 그리기 ' + gpu.calls + '회 · 삼각형 ' + Math.round(gpu.triangles/1000) + '천',
          '인스턴스 전송 ' + Math.round(gpu.upload/1024) + ' KiB · 그림자 ' + (gpu.shadow ? '갱신' : '재사용')] : ['WebGL 2']),
        '텍스처 ' + memory.textures + '  ·  지오메트리 ' + memory.geometries
      ].join('\n');
      frames = 0;
      since = now;
    }
  };
}
