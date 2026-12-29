// A lost context invalidates the generated maps. Never navigate automatically.
export function watchContext(canvas, currentGame) {
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (self.GLLOST) return;
    self.GLLOST = 1;
    const game = currentGame();
    if (game && game.mode !== 'title') {
      try { game.save(); } catch (err) { console.warn('save', err); }
    }
    self.bootFail('그래픽 연결이 끊겼습니다. 다른 탭을 닫은 뒤 저사양으로 다시 시작해 주세요.', true);
  });
}
