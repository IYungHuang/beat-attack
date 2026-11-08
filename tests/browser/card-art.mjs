import assert from 'node:assert/strict';
import { launchGame, DESKTOP, clickHomeCard } from './helpers.mjs';

async function testCardArt() {
  console.log('Testing Card & Ability Art Integration...');
  const g = await launchGame(DESKTOP);
  const { page, errors } = g;

  try {
    // 1. 驗證牌桌牌面 SVG 與科技外框
    await page.evaluate(() => {
      tracks[0].pileEl.appendChild(cardEl(K(3, 'CYAN', '▲')));
    });
    const cardInfo = await page.evaluate(() => {
      const card = document.querySelector('.pile .card');
      if (!card) return null;
      return {
        hasFrame: !!card.querySelector('.card-frame'),
        hasCornerSvg: !!card.querySelector('.corner i svg.art-sym'),
        hasCenterSvg: !!card.querySelector('.sym svg.art-sym'),
        hasBigNum: !!card.querySelector('.big'),
      };
    });
    assert.ok(cardInfo, 'card element found on board');
    assert.equal(cardInfo.hasFrame, true, 'card has .card-frame');
    assert.equal(cardInfo.hasCornerSvg, true, 'card has .corner i svg.art-sym');
    assert.equal(cardInfo.hasCenterSvg, true, 'card has .sym svg.art-sym');
    assert.equal(cardInfo.hasBigNum, true, 'card has .big number');

    // 2. 解鎖並驗證卡庫與構築畫面的 Ability Tiles 包含專屬插畫
    await page.evaluate(() => {
      profile.tut1 = true;
      profile.tut2 = true;
      profile.starter = true;
      grant('FORESIGHT');
      grant('TIMESTOP');
      grant('OVERDRIVE');
      setTheme('neon'); // 一般牌牆；地球任務單在 build-earth.mjs 測
      renderMenu();
    });

    await clickHomeCard(page, '#mBuild');
    await page.waitForSelector('#build:not([hidden])');
    const tileArts = await page.evaluate(() => {
      const arts = document.querySelectorAll('#ownedTiles .tile .acard');
      return arts.length;
    });
    assert.ok(tileArts >= 3, 'owned tiles display arcana card faces');

    // 3. 驗證特殊牌與陷阱牌的 SVG 與動效層
    const specialCheck = await page.evaluate(() => {
      const testCard = cardEl({ num: 7, color: 'GOLD', sym: '★', trap: true, fx: 'RES' });
      return {
        hasTrapGlitch: !!testCard.querySelector('.glitch-layer'),
        hasFxSvg: !!testCard.querySelector('.badge svg.art-fx'),
        hasTrapMark: !!testCard.querySelector('.trapmark'),
      };
    });
    assert.equal(specialCheck.hasTrapGlitch, true, 'trap card has .glitch-layer');
    assert.equal(specialCheck.hasFxSvg, true, 'special fx card has .art-fx SVG in badge');
    assert.equal(specialCheck.hasTrapMark, true, 'trap card has trapmark');

    // 4. 驗證底部 Dock 能力微型圖標
    const dockIconCheck = await page.evaluate(() => {
      match.sides[0].loadout = ['FORESIGHT', 'TIMESTOP', 'OVERDRIVE'];
      renderDockAbilities();
      const icos = document.querySelectorAll('#dock .abil .th');
      return icos.length;
    });
    assert.equal(dockIconCheck, 3, 'all 3 dock abilities have arcana thumbnails');

    // 5. 鬼牌使用提供的手繪小丑帽資產，且不能把內部 sentinel `num: 0` 畫成 0
    const jokerUI = await page.evaluate(() => {
      initAudio(); // renderRival 讀 clockNow，對局中一定已有 audio.ctx
      const j = { num: 0, color: 'JOKER', sym: '★', trap: false, fx: null, joker: true, slapped: false, t0: 0 };
      const t = tracks[0];
      ['A', 'S', 'D'].forEach((id) => { match.world.tracks[id].active = true; });
      match.place(0, 'A', null, j);
      renderDeal(t);
      ME().nexts.A = j;
      ME().foreUntil = 1e9;
      renderGhost(t);
      NV().on = true;
      NV().tops.A = j;
      renderRival();
      return {
        top: t.topEl.textContent,
        ghost: t.ghostEl.textContent,
        rival: document.querySelector('#rvTops .chip').textContent,
        topArt: !!t.topEl.querySelector('.joker-art img.joker-img'),
        ghostArt: !!t.ghostEl.querySelector('b img.joker-img'),
        rivalArt: !!document.querySelector('#rvTops .chip b img.joker-img'),
      };
    });
    const jokerTexts = { top: jokerUI.top, ghost: jokerUI.ghost, rival: jokerUI.rival };
    assert.ok(jokerUI.top.includes('★'), 'main joker keeps ★ wildcard corners');
    for (const [where, text] of Object.entries(jokerTexts)) {
      assert.ok(text.includes('鬼牌'), `${where} joker is labelled 鬼牌`);
      assert.ok(!/0/.test(text), `${where} joker must not show 0: ${text}`);
    }
    assert.ok(jokerUI.topArt, 'main joker card renders the painted jester-hat asset');
    assert.ok(jokerUI.ghostArt, 'FORESIGHT ghost renders the painted jester-hat asset');
    assert.ok(jokerUI.rivalArt, 'NOVA chip renders the painted jester-hat asset');
    await page.waitForFunction(() => {
      const imgs = [...document.querySelectorAll('img.joker-img')];
      return imgs.length >= 3 && imgs.every((img) => img.complete && img.naturalWidth > 0);
    }, { timeout: 5000 });
    const assetSrc = await page.evaluate(() => document.querySelector('img.joker-img').getAttribute('src'));
    assert.equal(assetSrc, 'assets/art/joker-hat.png', 'joker art uses the committed painted asset');

    // 5b. 全鬼牌時 Σ 的原始和是 0，但 chip 不可把哨兵 0 顯示出來。
    // 基準顯示「Σ★×4」；和聲計算機顯示目標「Σ★×4 = 20」。
    const allJokerChip = await page.evaluate(() => {
      const ids = ['A', 'S', 'D', 'F'];
      ids.forEach((id) => { match.world.tracks[id].active = true; });
      ids.forEach((id) => {
        const j = { num: 0, color: 'JOKER', sym: '★', trap: false, fx: null, joker: true, slapped: false, t0: 0 };
        match.place(0, id, null, j);
        renderDeal(tracks.find((t) => t.id === id));
      });
      const playing = state.playing;
      const loadout = match.sides[0].loadout.slice();
      state.playing = true;
      match.sides[0].loadout = [];
      updateSumChip();
      const plain = { text: document.querySelector('#sumChip').textContent, hidden: document.querySelector('#sumChip').hidden };
      match.sides[0].loadout = ['HARMONYCALC'];
      updateSumChip();
      const calc = { text: document.querySelector('#sumChip').textContent, hidden: document.querySelector('#sumChip').hidden };
      match.sides[0].loadout = loadout;
      state.playing = playing;
      updateSumChip();
      return { plain, calc };
    });
    assert.equal(allJokerChip.plain.hidden, false, 'Σ chip visible for all-joker board');
    assert.equal(allJokerChip.plain.text, 'Σ★×4', `all-joker Σ chip must not show 0: ${allJokerChip.plain.text}`);
    assert.equal(allJokerChip.calc.text, 'Σ★×4 = 20', `all-joker Σ chip with HARMONYCALC: ${allJokerChip.calc.text}`);
    assert.ok(!/Σ0(?:\D|$)/.test(allJokerChip.plain.text + allJokerChip.calc.text), 'joker Σ chip never shows the internal 0');

    const neonJoker = await page.evaluate(() => {
      const old = BA.artTheme;
      BA.artTheme = 'neon';
      const svg = BA.art.jokerSvg({ size: 32 });
      BA.artTheme = old;
      return { hasNeonExport: !!(BA.artNeon && typeof BA.artNeon.jokerSvg === 'function'), svg };
    });
    assert.ok(neonJoker.hasNeonExport, 'neon art module exports jokerSvg');
    assert.ok(neonJoker.svg.includes('class="art-joker"'), 'theme dispatcher returns joker art in neon mode');

    // 6. 驗證無錯誤
    assert.equal(errors.length, 0, 'No errors during card art tests: ' + errors.join('; '));
    console.log('Card Art tests passed cleanly!');
  } finally {
    await g.close();
  }
}

testCardArt().catch((e) => {
  console.error(e);
  process.exit(1);
});
