// What the player can really see of the page. Safari on iPad and iPhone zooms pages that ask not to be zoomed, and then shows only a corner of the game.
(function () {
  const SH = (window.SH = window.SH || {}), V = window.visualViewport, html = document.documentElement, still = { passive: false };
  const S = SH.screen = {
    w: innerWidth, h: innerHeight, zoom: 1, x: 0, y: 0, playing: () => false,
    // A place on the page, such as a fingertip, in the game's own pixels.
    at(x, y) { return [(x - S.x) * S.zoom, (y - S.y) * S.zoom]; },
    // Shrink the game by as much as the page is zoomed and move it to where the page is looking, so all of it stays in view.
    fit() {
      const z = V && V.scale > 1.01 ? V.scale : 1, c = document.getElementById('game'); S.zoom = z; S.x = z > 1 ? V.pageLeft : 0; S.y = z > 1 ? V.pageTop : 0;
      document.body.style.transform = z > 1 ? `translate(${S.x}px,${S.y}px) scale(${1 / z})` : ''; html.classList.toggle('zoomed', z > 1); S.w = c.clientWidth || innerWidth; S.h = c.clientHeight || innerHeight;
    }
  };
  addEventListener('resize', S.fit); if (V) for (const e of ['resize', 'scroll']) V.addEventListener(e, S.fit); S.fit();
  // An iPhone being turned can announce its new size before the page has taken it on. Look again once it has, or the picture stays stretched.
  if (window.ResizeObserver) new ResizeObserver(() => { const w = S.w, h = S.h; S.fit(); if (S.w !== w || S.h !== h) dispatchEvent(new Event('resize')); }).observe(document.getElementById('game'));
  // Two thumbs on the controls look like a pinch, and quick taps like a double tap. Keep Safari from zooming on either. A page that is already zoomed can still be pinched back from the menus.
  const hold = e => { if (e.cancelable && (S.zoom === 1 || S.playing())) e.preventDefault(); };
  for (const e of ['gesturestart', 'gesturechange']) document.addEventListener(e, hold, still);
  document.addEventListener('touchstart', e => { if (e.cancelable && S.playing() && !(e.target.closest && e.target.closest('#pauseBtn'))) e.preventDefault(); }, still);
})();
