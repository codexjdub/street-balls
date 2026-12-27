// Takes the players' faces for the versus screen, from the game itself. Run again after changing who somebody is or what they wear.
// Needs Playwright with Chromium: node tools/faces.js
const { chromium } = require('playwright'), path = require('path'), at = f => path.join(__dirname, '..', f);
const IDS = ['tempo', 'sky', 'moose', 'wonder', 'dime', 'rain', 'brick', 'ghost'], SIZE = 176; // in the order the screen shows them, one row to a team

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: { width: SIZE * 2, height: SIZE * 2 } }); await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto('file://' + at('index.html') + '?fixed&auto&play=3&seed=0'); await page.waitForFunction(() => window.done, null, { timeout: 90000, polling: 50 });
  await page.addStyleTag({ content: 'body > :not(#game) { display: none !important; }' }); const shots = [];
  for (const id of IDS) {
    await page.evaluate(id => {
      const S = SH.app.stage, R = S.renderer, T = THREE, F = window.F = window.F || { draw: R.render.bind(R), camera: S.camera.bind(S), wall: new T.Mesh(new T.PlaneGeometry(30, 30), new T.MeshBasicMaterial({ toneMapped: false })) }, head = new T.Vector3();
      const g = S.lineup([id, id === 'brick' ? 'dime' : 'brick']); g.p[0].place(0, 3.35, 0.28); g.p[1].place(30, 3.35, 0); g.ball.x = 40; S.scene.add(F.wall); F.wall.position.set(0, 1.5, 1.6); F.wall.material.color.set(SH.COLOR[id]);
      S.camera = (...a) => { F.camera(...a); S.bodies[id].joint('head', head); S.cam.clearViewOffset(); S.cam.fov = 4.5; S.cam.position.set(-0.7, head.y + 0.12, 8.95); S.cam.lookAt(head.x, head.y + 0.012, head.z); S.cam.updateProjectionMatrix(); };
      S.snap(); R.render = () => {}; for (let i = 0; i < 14; i++) S.render(1 / 60, 1, 1 / 60); R.render = F.draw; S.render(1 / 60, 1, 1 / 60);
    }, id);
    await page.waitForTimeout(100); shots.push((await page.screenshot({ type: 'png' })).toString('base64'));
  }
  const sheet = await browser.newPage({ viewport: { width: SIZE * IDS.length, height: SIZE } }); await sheet.setContent('<body style="margin:0;display:flex">' + shots.map(s => `<img width="${SIZE}" height="${SIZE}" src="data:image/png;base64,${s}">`).join('')); await sheet.waitForTimeout(200);
  await sheet.screenshot({ path: at('assets/faces.jpg'), type: 'jpeg', quality: 84 }); await browser.close();
})();
