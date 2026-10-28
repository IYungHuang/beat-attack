// W14a：搭檔分階形態（Lv1 微光／新月、Lv2 流明環／弦月、Lv3 曙光／蝕月）。
// ① 2 隻 × 3 形態 × 3 主題：都掛得上、userData.form 對、本體直立＋縮放 1.2（Lv2 衛星環不算本體）、無錯誤
// ② 收藏頁形態預覽：3 顆按鈕、預設＝目前等級、未達成＝剪影＋「LvN 解鎖」、切回來剪影消失、手機版不溢出
// ③ 戰鬥圖騰 petFx.prepare(id, theme, form)：形態跟著等級、同形態沿用快取、換形態重建
// ④ 變身預編譯：換形前後 renderer.info.programs 不變
// ⑤ 截圖：/workspace/w14a-forms-<theme>.png（3 主題）、w14a-dex-<desktop|mobile>.png
// 用法：node tests/browser/pet-forms.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { launchGame, DESKTOP, MOBILE, OUT_DIR } from './helpers.mjs';

const THEMES = ['dystopia', 'white', 'neon'];
const NAMES = { LUME: ['微光', '流明環', '曙光'], NOCT: ['新月', '弦月', '蝕月'] };

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- ① 形態 × 主題 ----
    for (const theme of THEMES) {
      const r = await page.evaluate(async (theme) => {
        setTheme(theme);
        const wrap = document.createElement('div');
        wrap.id = 'w14aGrid';
        wrap.style.cssText = 'position:fixed;left:0;top:0;z-index:99999;display:grid;grid-template-columns:repeat(3,200px);gap:8px;padding:12px;background:' + (theme === 'white' ? '#eef0f3;color:#1d2333;' : theme === 'neon' ? '#05031a;color:#bfefff;' : '#0b0a10;color:#e6e1f5;') + 'font:13px sans-serif;';
        document.body.appendChild(wrap);
        const out = [];
        for (const id of ['LUME', 'NOCT']) for (const f of [1, 2, 3]) {
          const cell = document.createElement('div');
          cell.style.cssText = 'text-align:center';
          const host = document.createElement('div');
          host.style.cssText = 'width:200px;height:200px;';
          const cap = document.createElement('div');
          cap.textContent = `${BA.petById(id).name} Lv${f}・${BA.petFormName(id, f)}`;
          cell.appendChild(host); cell.appendChild(cap); wrap.appendChild(cell);
          const v = BA.petArt.mount(host, id, { size: 200, form: f, theme });
          const rot = v.group.rotation.clone(), pos = v.group.position.clone();
          v.group.rotation.set(0, 0, 0); v.group.position.set(0, 0, 0); v.group.updateMatrixWorld(true);
          const acc = v.group.getObjectByName('petFormAcc');
          const accParent = acc && acc.parent;
          if (acc) accParent.remove(acc); // Box3 不看 visible，量本體要先拿掉配件
          const body = new THREE.Box3().setFromObject(v.group).getSize(new THREE.Vector3());
          if (acc) accParent.add(acc);
          const all = new THREE.Box3().setFromObject(v.group, true).getSize(new THREE.Vector3());
          v.group.rotation.copy(rot); v.group.position.copy(pos);
          out.push({ id, f, form: v.group.userData.form, vform: v.form, acc: !!acc, canvas: !!host.querySelector('canvas'),
            body: [body.x, body.y, body.z], all: [all.x, all.y, all.z], label: cap.textContent });
        }
        await new Promise((r) => setTimeout(r, 700));
        return out;
      }, theme);
      for (const c of r) {
        const tag = `${name}/${theme}/${c.id} Lv${c.f}`;
        assert.equal(c.canvas, true, `${tag}: 要掛 3D`);
        assert.equal(c.form, c.f, `${tag}: userData.form`);
        assert.equal(c.vform, c.f, `${tag}: view.form`);
        assert.equal(c.acc, c.f === 2, `${tag}: 只有 Lv2 有程式配件`);
        const [w, h, d] = c.body;
        assert.ok(h > w, `${tag}: 要直立（高 ${h.toFixed(2)} vs 寬 ${w.toFixed(2)}）`);
        assert.ok(h > d * 1.2, `${tag}: 不可躺平（高 ${h.toFixed(2)} vs 深 ${d.toFixed(2)}）`);
        assert.ok(h > 1.1 && h < 1.3, `${tag}: 高要約 1.2（${h.toFixed(2)}）`);
        assert.ok(Math.max(...c.all) < 1.5, `${tag}: 含配件也要塞得進鏡頭（${c.all.map((x) => x.toFixed(2))}）`);
        assert.ok(c.label.includes(NAMES[c.id][c.f - 1]), `${tag}: 形態名`);
      }
      if (name === 'desktop') {
        const el = await page.$('#w14aGrid');
        await el.screenshot({ path: path.join(OUT_DIR, `w14a-forms-${theme}.png`) });
      }
      await page.evaluate(() => { const w = document.querySelector('#w14aGrid'); w.querySelectorAll('div > div').forEach((h) => BA.petArt.unmount(h)); w.remove(); });
    }
    const left = await page.evaluate(() => BA.petArt._views().length);
    assert.equal(left, 0, `${name}: 形態格卸載後不留 view`);

    // ---- ② 收藏頁形態預覽 ----
    await page.evaluate(() => setTheme('dystopia'));
    const dex = await page.evaluate(async () => {
      localStorage.clear();
      profile = freshProfile(); save();
      profile.starter = true; profile.tut1 = true; profile.tut2 = true;
      profile.owned = { FORESIGHT: 1 }; profile.loadout = ['FORESIGHT'];
      profile.wins = 6; profile.pets = { LUME: true, NOCT: true }; profile.pet = 'LUME';
      profile.petBond = { LUME: 4, NOCT: 0 };
      save(); renderBuild(); show('#build');
      document.querySelector('#petDexBtn').click();
      const card = (id) => document.querySelector(`#petDexGrid .pet-dex-card[data-pet="${id}"]`);
      const st = (id) => {
        const c = card(id), stage = c.querySelector('.pet-dex-art');
        const btns = [...c.querySelectorAll('.pet-form-btn')];
        const cr = c.getBoundingClientRect();
        return {
          lv: c.querySelector('.pet-dex-lv').textContent,
          btns: btns.map((b) => ({ t: b.textContent, p: b.getAttribute('aria-pressed'), locked: b.classList.contains('is-locked'), h: b.getBoundingClientRect().height, out: b.getBoundingClientRect().right > cr.right + 0.5 })),
          form: stage.__petArt ? stage.__petArt.form : 0, sil: stage.classList.contains('is-silhouette'),
          lock: stage.querySelector('.pet-form-lock') ? stage.querySelector('.pet-form-lock').textContent : null,
          filter: stage.querySelector('canvas') ? getComputedStyle(stage.querySelector('canvas')).filter : '',
        };
      };
      const a = { LUME: st('LUME'), NOCT: st('NOCT') };
      card('LUME').querySelector('.pet-form-btn[data-form="3"]').click();
      await new Promise((r) => setTimeout(r, 120));
      const b = st('LUME');
      card('LUME').querySelector('.pet-form-btn[data-form="1"]').click();
      const c1 = st('LUME');
      card('LUME').querySelector('.pet-form-btn[data-form="3"]').click();
      await new Promise((r) => setTimeout(r, 300));
      return { a, b, c1, programs: card('LUME').querySelector('.pet-dex-art').__petArt.renderer.info.programs.length };
    });
    assert.equal(dex.a.LUME.lv, 'Lv2 流明環 · 4/8', `${name}: Lv 行帶形態名`);
    assert.equal(dex.a.NOCT.lv, 'Lv1 新月 · 0/3');
    assert.deepEqual(dex.a.LUME.btns.map((b) => b.t), ['Lv1 微光', 'Lv2 流明環', 'Lv3 曙光']);
    assert.deepEqual(dex.a.LUME.btns.map((b) => b.p), ['false', 'true', 'false'], `${name}: 預設＝目前等級`);
    assert.deepEqual(dex.a.LUME.btns.map((b) => b.locked), [false, false, true]);
    assert.deepEqual(dex.a.NOCT.btns.map((b) => b.locked), [false, true, true]);
    assert.equal(dex.a.LUME.form, 2); assert.equal(dex.a.NOCT.form, 1);
    assert.equal(dex.a.LUME.sil, false);
    assert.equal(dex.b.form, 3, `${name}: 預覽 Lv3`);
    assert.equal(dex.b.sil, true, `${name}: 未達成＝剪影`);
    assert.equal(dex.b.lock, 'Lv3 解鎖');
    assert.match(dex.b.filter, /brightness\(0\)/);
    assert.deepEqual(dex.b.btns.map((b) => b.p), ['false', 'false', 'true']);
    assert.equal(dex.c1.form, 1); assert.equal(dex.c1.sil, false); assert.equal(dex.c1.lock, null);
    for (const b of [...dex.a.LUME.btns, ...dex.a.NOCT.btns]) {
      assert.ok(b.h >= 28, `${name}: 按鈕高 ${b.h}`);
      assert.equal(b.out, false, `${name}: 形態按鈕不可超出卡片`);
    }
    await page.screenshot({ path: path.join(OUT_DIR, `w14a-dex-${name}.png`) });

    // ---- ③ 戰鬥圖騰形態 ----
    const fx = await page.evaluate(async () => {
      const out = [];
      for (const [id, f] of [['NOCT', 1], ['NOCT', 2], ['LUME', 3], ['LUME', 3]]) {
        const ok = await __petFx.prepare(id, profile.theme, f);
        out.push({ id, f, ok, mode: __petFx.mode, form: __petFx.totemForm(), acc: !!__petFx.objects().some((o) => o.getObjectByName && o.getObjectByName('petFormAcc')) });
      }
      const objs = __petFx.objects()[0];
      __petFx.prepare('LUME', profile.theme, 3);
      const same = __petFx.objects()[0] === objs;
      __petFx.dispose();
      return { out, same };
    });
    for (const x of fx.out) {
      if (x.mode !== '3d') continue; // 沒有 hexPhys 圖層時退回 2D，不驗形態
      assert.equal(x.form, x.f, `${name}: petFx ${x.id} 形態 ${x.form} ≠ ${x.f}`);
      assert.equal(x.acc, x.f === 2, `${name}: petFx Lv2 才有衛星環`);
    }
    assert.equal(fx.same, true, `${name}: 同一隻／主題／形態要沿用`);

    // ---- ④ 變身不在換形當下編 shader：掛載後下一個 task 就把新形態＋白光編好，之後 programs 不再增加 ----
    const mp = await page.evaluate(async () => {
      const h = document.createElement('div'); h.style.cssText = 'width:150px;height:150px;position:fixed;left:0;top:0'; document.body.appendChild(h);
      const out = [];
      for (const [id, a, b] of [['LUME', 1, 2], ['LUME', 2, 3], ['NOCT', 1, 2], ['NOCT', 2, 3]]) {
        const v = BA.petArt.mount(h, id, { size: 150, intro: true, form: b, morph: { from: a, to: b } });
        const f0 = v.form;
        await new Promise((r) => setTimeout(r, 60));
        const p1 = v.renderer.info.programs.length, prepped = v.prepped;
        await new Promise((r) => setTimeout(r, 1300));
        out.push({ id, a, b, f0, prepped, p1, p2: v.renderer.info.programs.length, f: v.form });
        BA.petArt.unmount(h);
      }
      h.remove();
      return out;
    });
    for (const m of mp) {
      const tag = `${name}: 變身 ${m.id} ${m.a}→${m.b}`;
      assert.equal(m.f0, m.a, `${tag}: 起始是舊形態`); assert.equal(m.f, m.b, `${tag}: 結束是新形態`);
      assert.equal(m.prepped, true, `${tag}: 60ms 內要預建好`);
      assert.equal(m.p2, m.p1, `${tag}: 換形時編了新 shader（${m.p1}→${m.p2}）`);
    }
    assert.deepEqual(errors, [], `${name}: errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-forms (${name}): 2 隻 × 3 形態 × 3 主題直立＋fit、收藏頁預覽（剪影／LvN 解鎖）、變身 programs 不變、petFx 形態 ${fx.out.map((x) => `${x.id}${x.form}`).join('/')}（${fx.out[0].mode}）`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
