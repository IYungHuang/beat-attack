// 3D 背景截圖與視差量測：node tools/bg3d-capture.mjs [repoRoot] [prefix] [outDir]
// 輸出主選單(兩主題)、對局、相隔約 6 秒的兩張視差畫面，並印出各繪景層螢幕位移 (far 應 < near)。
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const ROOT = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PFX = process.argv[3] || 'bg3d';
const OUT = process.argv[4] || '/tmp';
const GAME_URL = pathToFileURL(path.join(ROOT, 'index.html')).href;
const BG = pathToFileURL(path.join(ROOT, 'src/bg3d.js')).href;
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
await page.route(GAME_URL, (route) => {
  let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  html = html.replace("<script>\n(() => {\n'use strict';", "<script>\n'use strict';").replace('\n})();\n</script>', '\n</script>');
  route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
});
await page.route(BG, (route) => {
  let js = fs.readFileSync(path.join(ROOT, 'src/bg3d.js'), 'utf8');
  js = js.replace('    animId = requestAnimationFrame(renderFrame);\n\n',
    '    root.__dbg = { THREE, camera, layers:[layer1Mesh,layer2Mesh,layer3Mesh,layer4Mesh], floorMesh, groundSheen, horizonLine, cameraParallax, scene, renderer };\n    animId = requestAnimationFrame(renderFrame);\n\n');
  route.fulfill({ status: 200, contentType: 'application/javascript', body: js });
});
await page.goto(GAME_URL);
const probe = () => page.evaluate(() => {
  const d = window.__dbg, T = d.THREE, W = 1280;
  const pj = (x, y, z) => { const v = new T.Vector3(x, y, z).project(d.camera); return +((v.x + 1) / 2 * W).toFixed(1); };
  return {
    camX: +d.camera.position.x.toFixed(2), parX: +d.cameraParallax.x.toFixed(1),
    layers: d.layers.map((m) => ({ z: m.position.z, sx: pj(m.position.x, m.position.y, m.position.z), vis: m.visible })),
    near_z0: pj(-150, 15, 0), mid_zm200: pj(-150, 15, -200),
    floorVis: d.floorMesh.visible, horizonVis: d.horizonLine.visible, sheenOp: d.groundSheen.material.opacity,
    calls: d.renderer.info.render.calls, tris: d.renderer.info.render.triangles,
  };
});
const out = {};
await page.evaluate(() => setTheme('dystopia'));
await page.waitForTimeout(3000);
await page.screenshot({ path: `${OUT}/${PFX}-home-dystopia.png` });
await page.evaluate(() => setTheme('neon'));
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/${PFX}-home-neon.png` });
// parallax: find max/min of standby sway — sample many frames over 10s, keep extremes
await page.evaluate(() => setTheme('dystopia'));
const samples = [];
for (let i = 0; i < 20; i++) { samples.push(await probe()); await page.waitForTimeout(500); }
out.samples = samples.map((s) => [s.camX, s.parX, ...s.layers.map((l) => l.sx), s.mid_zm200, s.near_z0]);
await page.screenshot({ path: `${OUT}/${PFX}-parallax-a.png` });
const pa = await probe();
await page.waitForTimeout(6000);
await page.screenshot({ path: `${OUT}/${PFX}-parallax-b.png` });
const pb = await probe();
out.parallaxAB = { a: pa, b: pb, dLayers: pb.layers.map((l, i) => +(l.sx - pa.layers[i].sx).toFixed(1)), dMid: +(pb.mid_zm200 - pa.mid_zm200).toFixed(1), dNear: +(pb.near_z0 - pa.near_z0).toFixed(1) };
await page.evaluate(() => { startSong(BA.charts.practice, { kind: 'practice', loadout: [] }); });
await page.waitForTimeout(3000);
out.match = await probe();
await page.screenshot({ path: `${OUT}/${PFX}-stage-dystopia.png` });
await page.evaluate(() => setTheme('neon'));
await page.waitForTimeout(1500);
await page.screenshot({ path: `${OUT}/${PFX}-stage-neon.png` });
await page.evaluate(() => { camTarget.sway = 7; camTarget.tilt = 5; });
await page.waitForTimeout(2500);
out.matchSway = await probe();
await page.screenshot({ path: `${OUT}/${PFX}-stage-sway-neon.png` });
out.errors = errors;
console.log(JSON.stringify(out, null, 1));
await browser.close();
