// W10d 步驟 5（§2.5）：TIMESTOP 的 UI——
//  · 卡面說明（單人「NOVA 這段時間的命中不加分」／雙人「對手照常」）與「每場最多 3 次」；
//  · 凍結中 NOVA 分數旁的靜態 FROZEN（不飄字、不動畫、不與分數／連擊／牌面重疊）；
//  · 用完 3 次：卡格變灰並在費用位置顯示 0/3；第 4 次施放的拒絕回饋沿用 castBlocked 的 shield。
// 用法：node tests/browser/timestop-ui.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

async function run(name, viewport) {
  const g = await launchGame(viewport);
  const { page, errors } = g;
  try {
    // ---- 卡面說明：單人（NOVA）與雙人（對手）----
    const descs = await page.evaluate(() => {
      startSong(BA.charts.practice, { kind: 'practice', loadout: ['TIMESTOP'] });
      state.running = false; state.playing = false;
      const one = document.createElement('div');
      one.innerHTML = tileHTML('TIMESTOP');
      startSong(BA.charts.practice, { kind: 'pvp', loadout: ['TIMESTOP'], rival: false, twoP: true, p2Loadout: ['TIMESTOP'] });
      state.running = false; state.playing = false;
      const two = document.createElement('div');
      two.innerHTML = tileHTML('TIMESTOP');
      return {
        one: one.querySelector('.ds').textContent,
        two: two.querySelector('.ds').textContent,
        cost: one.querySelector('.cs').textContent,
      };
    });
    assert.ok(descs.one.includes('NOVA 這段時間的命中不加分'), `${name}: 單人卡面要說明 NOVA 凍結期間不加分（${descs.one}）`);
    assert.ok(descs.one.includes('每場最多 3 次'), `${name}: 單人卡面要寫次數上限`);
    assert.ok(descs.one.includes('回升 1 層'), `${name}: 保留 TIMESTOP 結束獎勵說明`);
    assert.ok(descs.two.includes('對手照常'), `${name}: 雙人卡面改稱「對手照常」（${descs.two}）`);
    assert.ok(descs.two.includes('每場最多 3 次'), `${name}: 雙人卡面也要寫次數上限`);
    assert.equal(descs.cost, '消耗 25 能量', `${name}: 卡面費用 25`);

    // ---- 凍結中的 FROZEN 標籤 ----
    await page.evaluate(() => {
      profile.loadout = ['TIMESTOP']; profile.novaLevel = 'normal';
      startMatch('full');
    });
    await page.waitForFunction(() => state.playing && match && NV().on && ME().loadout[0] === 'TIMESTOP' && curStep() >= 2, null, { timeout: 20000 });
    await page.evaluate(() => {
      ME().energy = 100;
      match.input(0, { type: 'ability', i: 0 }, MATCH_ENV.now());
      renderRival();
    });
    const frozen = await page.evaluate(() => {
      const R = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
      const el = document.querySelector('#rvFrozen');
      const cs = getComputedStyle(el);
      return {
        hidden: el.hidden,
        text: el.textContent.trim(),
        display: cs.display,
        animation: cs.animationName,
        st: curStep(),
        stopUntil: ME().stopUntil,
        scoreColor: getComputedStyle(document.querySelector('#rvScore')).color,
        frozen: R(el),
        score: R(document.querySelector('#rvScore')),
        combo: R(document.querySelector('#rvCombo')),
        chips: [...document.querySelectorAll('#rvTops .chip')].map(R),
        panel: R(document.querySelector('#rival')),
        tracks: activeTracks().filter((t) => t.topEl).map((t) => R(t.topEl)),
        dock: R(document.querySelector('#dock')),
      };
    });
    assert.ok(frozen.st < frozen.stopUntil, `${name}: 應在凍結中（step ${frozen.st} / until ${frozen.stopUntil}）`);
    assert.equal(frozen.hidden, false, `${name}: 凍結中要顯示 FROZEN`);
    assert.notEqual(frozen.display, 'none', `${name}: FROZEN 要佔版面（display ${frozen.display}）`);
    assert.equal(frozen.text, 'FROZEN');
    assert.equal(frozen.animation, 'none', `${name}: FROZEN 是靜態字，不做動畫（animation ${frozen.animation}）`);
    assert.ok(frozen.frozen.width > 0 && frozen.frozen.height > 0, `${name}: FROZEN 要有實際大小`);
    assert.ok(!hit(frozen.frozen, frozen.score), `${name}: FROZEN 不可蓋到分數`);
    assert.ok(!hit(frozen.frozen, frozen.combo), `${name}: FROZEN 不可蓋到連擊`);
    frozen.chips.forEach((c, i) => assert.ok(!hit(frozen.frozen, c), `${name}: FROZEN 不可蓋到 NOVA 牌 ${i}`));
    assert.ok(frozen.frozen.left >= frozen.panel.left - 0.5 && frozen.frozen.right <= frozen.panel.right + 0.5,
      `${name}: FROZEN 必須留在 NOVA 面板內（${frozen.frozen.left}..${frozen.frozen.right} vs ${frozen.panel.left}..${frozen.panel.right}）`);
    frozen.tracks.forEach((c, i) => assert.ok(!hit(frozen.frozen, c), `${name}: FROZEN 不可蓋到牌面 ${i}`));
    assert.ok(!hit(frozen.frozen, frozen.dock), `${name}: FROZEN 不可蓋到能力列`);

    // 凍結結束：標籤消失、分數顏色復原
    const ended = await page.evaluate(() => {
      ME().stopUntil = 0;
      renderRival();
      const el = document.querySelector('#rvFrozen');
      return { hidden: el.hidden, st: curStep(), stopUntil: ME().stopUntil, on: NV().on, twoP: twoP(), scoreColor: getComputedStyle(document.querySelector('#rvScore')).color };
    });
    assert.equal(ended.hidden, true, `${name}: 凍結結束後 FROZEN 要隱藏 ${JSON.stringify(ended)}`);

    // ---- 第 4 次：拒絕回饋沿用 castBlocked 的 shield（趁對局還在跑，走真正的引擎路徑）----
    const rejected = await page.evaluate(() => {
      document.querySelector('#dock').classList.remove('blocked');
      document.querySelector('#pops').innerHTML = '';
      ME().stopUses = 3; ME().energy = 100;
      const ev = match.input(0, { type: 'ability', i: 0 }, MATCH_ENV.now());
      const ab = ev.find((e) => e.type === 'ability');
      return {
        ok: ab.ok, reason: ab.reason, energy: ME().energy,
        dock: document.querySelector('#dock').classList.contains('blocked'),
        pop: [...document.querySelectorAll('#pops .pop')].map((p) => p.textContent),
        cls: [...document.querySelectorAll('#pops .pop')].map((p) => p.className),
        cost: document.querySelector('#ab0 .cost').textContent,
      };
    });
    assert.equal(rejected.ok, false, `${name}: 第 4 次要被拒絕`);
    assert.equal(rejected.reason, 'limit', `${name}: 拒絕原因 limit`);
    assert.equal(rejected.energy, 100, `${name}: 被拒絕不扣能量`);
    assert.ok(rejected.dock, `${name}: 拒絕要沿用 castBlocked 的盾（#dock.blocked）`);
    assert.ok(rejected.pop.some((t) => t.includes('0/3')), `${name}: 拒絕飄字要顯示 0/3（${rejected.pop.join('｜')}）`);
    assert.equal(rejected.cost, '0/3', `${name}: 拒絕後卡格仍是 0/3`);

    // ---- 用完 3 次：卡格變灰、顯示 0/3（暫停對局，避免 updateHud 隨能量改寫 dim）----
    await page.evaluate(() => { state.running = false; state.playing = false; ME().stopUses = 3; ME().energy = 100; renderDock(0); updateHud(); });
    const spent = await page.evaluate(() => {
      const b = document.querySelector('#ab0');
      b.style.transition = 'none'; // 直接量終值，不等 .15s 轉場
      return { cls: b.className, cost: b.querySelector('.cost').textContent, opacity: parseFloat(getComputedStyle(b).opacity) };
    });
    assert.ok(spent.cls.split(/\s+/).includes('spent'), `${name}: 用完的卡格要有 spent（${spent.cls}）`);
    assert.ok(spent.cls.split(/\s+/).includes('dim'), `${name}: 用完的卡格要變灰（${spent.cls}）`);
    assert.equal(spent.cost, '0/3', `${name}: 費用位置顯示 0/3`);
    assert.ok(spent.opacity < 0.6, `${name}: 灰卡透明度 ${spent.opacity}`);

    await page.evaluate(() => { ME().stopUses = 2; ME().energy = 100; renderDock(0); updateHud(); });
    const left = await page.evaluate(() => {
      const b = document.querySelector('#ab0');
      b.style.transition = 'none';
      return { cls: b.className, cost: b.querySelector('.cost').textContent, opacity: parseFloat(getComputedStyle(b).opacity) };
    });
    assert.ok(!left.cls.split(/\s+/).includes('spent'), `${name}: 還有 1 次時不該標 spent`);
    assert.equal(left.cost, '25 ⚡', `${name}: 還有次數時顯示費用`);
    assert.ok(left.opacity > 0.9, `${name}: 還有次數時不變灰`);

    assert.deepEqual(errors, [], `${name}: page errors:\n${errors.join('\n')}`);
    console.log(`PASS timestop-ui (${name}): desc 1P/2P, FROZEN static no-overlap, 0/3 grey card, limit rejection`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
