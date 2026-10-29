// W12d：搭檔 3D 圖騰（three.js）——模型資料、轉軸與縮放、收藏頁／揭示視窗掛載、SVG 退回、減少動態。
// 用法：node tests/browser/pet-art.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- 1. 模型資料：兩隻都在，且有實際網格 ----
    const models = await page.evaluate(() => {
      const out = {};
      ['LUME', 'NOCT'].forEach((id) => {
        const m = BA.petModels && BA.petModels[id];
        out[id] = m ? {
          verts: m.verts, tris: m.tris, parts: m.parts.length,
          size: m.size, off: m.off, scale: m.scale,
          posLen: m.parts.reduce((a, p) => a + p.pos.length, 0),
          idxLen: m.parts.reduce((a, p) => a + p.idx.length, 0),
          mats: m.parts.map((p) => p.mat),
        } : null;
      });
      return { out, three: !!window.THREE, available: BA.petArt.available() };
    });
    assert.equal(models.three, true, `${name}: 需要 three.js`);
    assert.equal(models.available, true, `${name}: WebGL 可用時 petArt 要就緒`);
    for (const id of ['LUME', 'NOCT']) {
      const m = models.out[id];
      assert.ok(m, `${name}: 缺少 ${id} 模型`);
      assert.ok(m.verts > 500 && m.tris > 500, `${name}: ${id} 網格太少（${m.verts}/${m.tris}）`);
      assert.ok(m.parts >= 2, `${name}: ${id} 至少要有 core 與 frame 兩個材質分區`);
      assert.ok(m.posLen > 0 && m.idxLen > 0, `${name}: ${id} 的 base64 沒有解出資料`);
      assert.equal(m.size.length, 3);
      assert.equal(m.off.length, 3);
      assert.ok(m.scale > 0, `${name}: ${id} 量化 scale 要為正`);
    }

    // ---- 2. 轉軸＋縮放：站起來、而且塞得進畫面 ----
    // Blender 是 Z 向上；沒轉軸的話模型會「躺平」，量到的 depth 會大於 height。
    const fit = await page.evaluate(() => {
      const host = document.createElement('div');
      host.style.cssText = 'width:120px;height:120px;position:fixed;left:0;top:0;opacity:0;pointer-events:none';
      document.body.appendChild(host);
      const out = {};
      ['LUME', 'NOCT'].forEach((id) => {
        const v = BA.petArt.mount(host, id, { size: 120 });
        v.paused = true;
        v.group.rotation.set(0, 0, 0);
        v.group.position.set(0, 0, 0);
        const box = new THREE.Box3().setFromObject(v.group);
        const s = box.getSize(new THREE.Vector3());
        out[id] = { fit: v.fit, w: s.x, h: s.y, d: s.z };
        BA.petArt.unmount(host);
      });
      host.remove();
      return out;
    });
    for (const id of ['LUME', 'NOCT']) {
      const f = fit[id];
      assert.ok(f.h > f.w, `${name}: ${id} 要直立（高 ${f.h.toFixed(2)} vs 寬 ${f.w.toFixed(2)}）`);
      assert.ok(f.h > f.d * 1.2, `${name}: ${id} 不可躺平（高 ${f.h.toFixed(2)} vs 深 ${f.d.toFixed(2)}）`);
      assert.ok(f.h > 1.1 && f.h < 1.3, `${name}: ${id} 要縮到約 1.2 才不會被相機裁掉（${f.h.toFixed(2)}）`);
    }

    // ---- 3. 收藏頁：已擁有掛 canvas，鎖定留 SVG ----
    const dex = await page.evaluate(() => {
      localStorage.clear();
      profile = freshProfile(); save();
      profile.starter = true; profile.tut1 = true; profile.tut2 = true;
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT'];
      profile.wins = 6; profile.pets = { LUME: true, NOCT: true }; profile.pet = 'LUME';
      save();
      renderBuild(); show('#build');
      document.querySelector('#petDexBtn').click();
      const read = () => [...document.querySelectorAll('#petDexGrid .pet-dex-card')].map((c) => ({
        pet: c.dataset.pet,
        canvas: !!c.querySelector('.pet-dex-art canvas'),
        svg: !!c.querySelector('.pet-dex-art svg'),
        locked: c.classList.contains('locked'),
      }));
      const owned = read();
      profile.pets = { LUME: true, NOCT: false };
      save(); renderPetDex();
      return { owned, locked: read(), views: BA.petArt._views().map((v) => v.id) };
    });
    assert.deepEqual(dex.owned.map((c) => c.canvas), [true, true, false, false], `${name}: 已擁有都掛 3D（W16c 四隻）`);
    assert.deepEqual(dex.owned.map((c) => c.svg), [false, false, true, true], `${name}: 掛上 3D 後不該同時留 SVG；未擁有者留剪影`);
    assert.deepEqual(dex.locked.map((c) => c.canvas), [true, false, false, false], `${name}: 未擁有者不掛 3D`);
    assert.deepEqual(dex.locked.map((c) => c.svg), [false, true, true, true], `${name}: 未擁有者退回 SVG 剪影`);
    assert.equal(dex.views.length, 1, `${name}: 重繪後要收掉多餘的 view（${dex.views.join(',')}）`);

    // ---- 4. 揭示視窗：150px、intro 由小放大、關閉時卸載 ----
    const modal = await page.evaluate(async () => {
      profile.pets = { LUME: true, NOCT: false };
      save();
      const viewsBefore = BA.petArt._views().length; // 收藏頁自己還掛著 1 個，關閉只該收掉揭示視窗的
      showPetGet(BA.petById('LUME'));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const icon = document.querySelector('#petGetIcon');
      const v = BA.petArt._views().find((x) => x.el === icon);
      const before = { hidden: document.querySelector('#petGet').hidden, canvas: !!icon.querySelector('canvas'), w: icon.clientWidth };
      await new Promise((r) => setTimeout(r, 900));
      const grown = v ? v.group.scale.x : 0;
      hidePetGet();
      return {
        before, grown, fit: v ? v.fit : 0, intro: v ? v.intro : false, viewsBefore,
        after: { hidden: document.querySelector('#petGet').hidden, views: BA.petArt._views().length, canvas: !!icon.querySelector('canvas') },
      };
    });
    assert.equal(modal.before.hidden, false, `${name}: 揭示視窗要打開`);
    assert.equal(modal.before.canvas, true, `${name}: 揭示視窗要掛 3D`);
    assert.ok(modal.before.w >= 120, `${name}: 揭示視窗舞台要夠大（${modal.before.w}）`);
    assert.equal(modal.intro, true, `${name}: 揭示視窗用 intro 動畫`);
    assert.ok(Math.abs(modal.grown - modal.fit) < 0.02, `${name}: intro 結束要回到 fit 尺寸（${modal.grown} vs ${modal.fit}）`);
    assert.equal(modal.after.hidden, true);
    assert.equal(modal.after.canvas, false, `${name}: 關閉後 canvas 要拆掉`);
    assert.equal(modal.after.views, modal.viewsBefore, `${name}: 關閉後不能留 view`);

    // ---- 5. 減少動態：不旋轉，只留固定角度 ----
    const reduced = await page.evaluate(async () => {
      document.body.classList.add('reduced-motion');
      const host = document.createElement('div');
      host.style.cssText = 'width:120px;height:120px;position:fixed;left:0;top:0;opacity:0;pointer-events:none';
      document.body.appendChild(host);
      const v = BA.petArt.mount(host, 'NOCT', { size: 120 });
      const a = { x: v.group.rotation.x, y: v.group.rotation.y, s: v.group.scale.x };
      await new Promise((r) => setTimeout(r, 400));
      const b = { x: v.group.rotation.x, y: v.group.rotation.y, s: v.group.scale.x };
      BA.petArt.unmount(host); host.remove();
      document.body.classList.remove('reduced-motion');
      return { a, b, fit: v.fit };
    });
    assert.ok(Math.abs(reduced.a.y - 0.42) < 1e-6, `${name}: 減少動態要固定在 0.42 弧度（${reduced.a.y}）`);
    assert.deepEqual(reduced.a, reduced.b, `${name}: 減少動態不可隨時間轉動`);
    assert.ok(Math.abs(reduced.a.s - reduced.fit) < 1e-6, `${name}: 減少動態也要套 fit`);

    // ---- 6. 動畫中：角度會變（確認 loop 有跑）----
    const animated = await page.evaluate(async () => {
      const host = document.createElement('div');
      host.style.cssText = 'width:120px;height:120px;position:fixed;left:0;top:0;opacity:0;pointer-events:none';
      document.body.appendChild(host);
      const v = BA.petArt.mount(host, 'LUME', { size: 120 });
      const a = v.group.rotation.y;
      await new Promise((r) => setTimeout(r, 450));
      const b = v.group.rotation.y;
      BA.petArt.unmount(host); host.remove();
      return { a, b };
    });
    assert.notEqual(animated.a.toFixed(4), animated.b.toFixed(4), `${name}: 一般模式要持續擺動`);

    // ---- 7. 版面：不可溢出 ----
    const layout = await page.evaluate(() => {
      const grid = document.querySelector('#petDexGrid');
      const r = grid.getBoundingClientRect();
      return { left: r.left, right: r.right, w: innerWidth, doc: document.documentElement.scrollWidth,
        cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        art: [...document.querySelectorAll('#petDexGrid .pet-dex-art')].map((e) => e.clientWidth) };
    });
    assert.ok(layout.left >= 0 && layout.right <= layout.w + 0.5, `${name}: 收藏頁不可左右溢出`);
    assert.ok(layout.doc <= layout.w + 1, `${name}: 頁面不可橫向捲動`);
    if (name === 'desktop') assert.equal(layout.cols, 2, 'desktop: 兩欄');
    else assert.equal(layout.cols, 1, 'mobile: 一欄');
    assert.deepEqual([...new Set(layout.art)], [name === 'mobile' ? 88 : 104], `${name}: 舞台尺寸 ${layout.art.join(',')}`);

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-art (${name}): models ${models.out.LUME.verts}/${models.out.NOCT.verts} verts, upright+fit, dex 3D, locked SVG, modal intro, reduced-motion static`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
