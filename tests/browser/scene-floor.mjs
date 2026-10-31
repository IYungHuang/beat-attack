// W18a 3D 車：地板投影對齊（設計 docs/design/w18a-car-3d-design.md §5.1 驗收）。
// CSS 真值：在 #camera 內插 0×0 探針（translate3d(x,210px,z)）、在每軌 .tshadow 中心插 0×0 探針，讀 getBoundingClientRect 左上角；
// 和 BA.sceneFloor.project(sceneFloorState(0), …) 比，誤差 ≤ 4 CSS px。FloorState 與探針在同一個同步 evaluate 內讀，避免逐幀搖擺／脈動造成漂移。
// 版面：DESKTOP 單人、DESKTOP ?split=pve（side 0）；各跑「即時（不改 cam）」、tilt=9、tilt=0。
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

const LIMIT = 4;

async function start(page) {
  await page.evaluate(() => {
    startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true, castChance: 0.0001, skill: 0.0001 });
    state.running = false; state.playing = true; updateHud();
    tracks.slice(0, 4).forEach((t) => { match.world.tracks[t.id].active = true; }); // 練習曲開頭還沒有作用中軌道：直接開 4 軌（只為量測位置）
    applyLayout();
  });
  await page.waitForTimeout(T(1500)); // 軌道 transform 有 1s 過場；量測用計算後矩陣，這裡只是讓畫面穩定
}

// force: null＝即時；否則 { tilt, zoom, yaw, scale } 寫進 cam 與 #camera／#scaler 的 style（格式同每幀的寫法）
function measure(page, force) {
  return page.evaluate((force) => {
    if (force) {
      cam.tilt = force.tilt; cam.zoom = force.zoom; cam.yaw = force.yaw;
      camera.style.transform = `translateZ(${cam.zoom.toFixed(1)}px) rotateX(${(-cam.tilt).toFixed(2)}deg) rotateY(${cam.yaw.toFixed(2)}deg)`;
      scaler.style.transform = `scale(${force.scale.toFixed(4)})`;
    }
    const cs = (el) => getComputedStyle(el);
    const sane = { scalerW: cs(scaler).width, scalerH: cs(scaler).height, camW: cs(camera).width, camH: cs(camera).height,
      scalerLeft: cs(scaler).left, vpW: viewport.getBoundingClientRect().width, pve: document.body.classList.contains('pve-split') };
    const st = sceneFloorState(0);
    const vr = viewport.getBoundingClientRect();
    const mk = (parent, css) => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:0;height:0;' + css; parent.appendChild(d); return d; };
    const rows = [];
    const act = tracks.filter((t) => TW(t).active);
    for (const t of act) {
      const m = new DOMMatrix(cs(t.el).transform), x = m.m41, z = m.m43;
      const a = mk(camera, `left:0;top:0;transform:translate3d(${x}px,210px,${z}px)`);
      const b = mk(t.shadowEl, 'left:50%;top:50%');
      rows.push({ kind: 'floor', id: t.id, x, y: 210, z, el: a }, { kind: 'shadow', id: t.id, x, y: 210, z, el: b });
    }
    for (const [x, z] of [[-900, -300], [900, 250]]) rows.push({ kind: 'far', id: '-', x, y: 210, z, el: mk(camera, `left:0;top:0;transform:translate3d(${x}px,210px,${z}px)`) });
    const out = rows.map((r) => {
      const rc = r.el.getBoundingClientRect(), p = BA.sceneFloor.project(st, r.x, r.y, r.z);
      const cx = rc.left - vr.left, cy = rc.top - vr.top;
      return { kind: r.kind, id: r.id, css: [cx, cy], proj: [p.x, p.y], err: Math.hypot(cx - p.x, cy - p.y) };
    });
    rows.forEach((r) => r.el.remove());
    return { st, sane, nTracks: act.length, rows: out };
  }, force);
}

const CASES = [
  ['即時', null],
  ['tilt=9', { tilt: 9, zoom: -40, yaw: 2.5, scale: 0.85 }],
  ['tilt=0', { tilt: 0, zoom: 30, yaw: -1.5, scale: 1.05 }],
];

async function layout(name, url, expectPve) {
  const g = await launchGame(DESKTOP, url ? { url } : {});
  const { page, errors } = g;
  const res = [];
  try {
    await start(page);
    for (const [cn, force] of CASES) {
      const r = await measure(page, force);
      assert.equal(r.sane.scalerW, '0px', `${name}: #scaler 寬 0`); assert.equal(r.sane.scalerH, '0px');
      assert.equal(r.sane.camW, '0px', `${name}: #camera 寬 0`); assert.equal(r.sane.camH, '0px');
      assert.equal(r.sane.pve, expectPve, `${name}: body.pve-split`);
      if (expectPve) assert.ok(Math.abs(parseFloat(r.sane.scalerLeft) - 0.35 * r.sane.vpW) < 1, `${name}: #scaler left 35%（${r.sane.scalerLeft}）`);
      assert.ok(r.nTracks >= 3, `${name}: 至少 3 條作用中軌道（${r.nTracks}）`);
      const maxOf = (k) => Math.max(...r.rows.filter((x) => k.includes(x.kind)).map((x) => x.err));
      const mf = maxOf(['floor', 'far']), ms = maxOf(['shadow']);
      console.log(`${name} ${cn}: 地板點最大誤差 ${mf.toFixed(3)}px、影子中心最大誤差 ${ms.toFixed(3)}px（tilt ${r.st.tilt.toFixed(2)} yaw ${r.st.yaw.toFixed(2)} zoom ${r.st.zoom.toFixed(1)} scale ${r.st.scale.toFixed(4)} o ${r.st.ox.toFixed(1)},${r.st.oy.toFixed(1)} s ${r.st.sx.toFixed(1)},${r.st.sy.toFixed(1)}）`);
      for (const x of r.rows) if (x.err > LIMIT) console.log('  超出：', JSON.stringify(x));
      res.push({ name, cn, mf, ms });
      assert.ok(mf <= LIMIT, `${name} ${cn}: 地板點對齊誤差 ${mf}px`);
      assert.ok(ms <= LIMIT, `${name} ${cn}: 影子中心對齊誤差 ${ms}px`);
    }
    assert.deepEqual(errors, [], `${name}: 頁面錯誤`);
  } finally { await g.close(); }
  return res;
}

await layout('單人', null, false);
await layout('split=pve', GAME_URL + '?split=pve', true);
console.log('scene-floor：全部 ≤ ' + LIMIT + 'px');
