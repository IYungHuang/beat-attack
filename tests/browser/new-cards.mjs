// W10a 新卡（淨化／誘餌／反轉／竊分）：實戰中的 UI 標籤、反轉版面、竊分飄字、物理演出＋截圖（<輸出資料夾>/h-*.png）與錄影（<輸出資料夾>/h-cards.webm；見 helpers.mjs 的 OUT_DIR）。
// 用法：node tests/browser/new-cards.mjs [--no-shots]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launchGame, DESKTOP, OUT_DIR } from './helpers.mjs';

const SHOTS = !process.argv.includes('--no-shots');
const OUT = OUT_DIR;
const vidDir = fs.mkdtempSync('/tmp/h-vid-');
const g = await launchGame(DESKTOP, SHOTS ? { contextOptions: { recordVideo: { dir: vidDir, size: DESKTOP } } } : {});
const shot = async (name) => { if (SHOTS) await g.page.screenshot({ path: path.join(OUT, `h-${name}.png`) }); };
const raf2 = () => g.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
try {
  const p = g.page;
  await p.waitForFunction(() => window.__hexPhys && (__hexPhys.ready || __hexPhys.failed), null, { timeout: 30000 });
  await p.evaluate(() => { localStorage.removeItem('ba.cardHints'); window.__pops = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains('pop')) __pops.push(x.textContent); }))).observe(document.body, { subtree: true, childList: true }); });
  await p.evaluate(async () => {
    profile.loadout = ['CLEANSE', 'DECOY', 'REVERSE']; profile.novaLevel = 'hard'; startMatch('full');
    while (!(audio.ctx.currentTime > songStart + 8 && tracks.filter((t) => match.world.tracks[t.id].active).length >= 3)) await new Promise((r) => setTimeout(r, 20));
  });
  // 卡文
  const txt = await p.evaluate(() => ['CLEANSE', 'DECOY', 'REVERSE', 'SKIM'].map((k) => [ABIL[k].name, ABIL[k].desc]));
  assert.deepEqual(txt.map((x) => x[0]), ['洗禮者', '替身', '倒懸者', '稅吏']);
  assert.match(txt[0][1], /16 步/); assert.match(txt[1][1], /一次只能一張/); assert.match(txt[2][1], /按鍵仍跟軌道字母/); assert.match(txt[3][1], /30%/);
  const order = () => p.evaluate(() => tracks.filter((t) => TW(t).active).sort((a, b) => a.el.getBoundingClientRect().left - b.el.getBoundingClientRect().left).map((t) => t.id).join(''));
  const clear = () => p.evaluate(() => match.sides.forEach((S) => { S.fogUntil = 0; S.lock = null; S.fakeLeft = 0; S.immuneUntil = 0; S.reverseUntil = 0; S.skim = null; S.decoy = false; S.shield = false; S.mirror = false; }));
  await clear(); await p.waitForTimeout(700);
  const normal = await order();

  // 1. NOVA 反轉你：預告全軌閃 → 生效後版面左右顛倒、狀態「反轉中」、第一次中招提示
  // 反轉只持續 16 步（約 2 秒）；軟體繪圖的截圖要數百毫秒，等到檢查時反轉可能已結束。測試把效果拉長，只放寬時間、不改規則（比照 0faa60c）。
  await p.evaluate(() => { match.cast(1, 0, 'REVERSE'); ME().reverseUntil = curStep() + 64; });
  await p.waitForTimeout(260); await shot('reverse');
  await p.waitForTimeout(500);
  const rev = await order();
  const r1 = await p.evaluate(() => ({ pill: $('#pills').textContent, pops: __pops.join('|') }));
  assert.equal(rev, [...normal].reverse().join(''), `reversed layout ${normal} → ${rev}`);
  assert.match(r1.pill, /反轉中/);
  assert.match(r1.pops, /(^|\|)倒懸者(\||$)/, 'first-hit = name only');

  // 2. 淨化：清掉反轉、版面復原、16 步免疫；沒狀態時拒絕
  // 規則（免疫約 16 步）在施放瞬間驗；之後把免疫拉長只為了讓下面的標籤檢查不被慢環境的截圖時間吃掉（比照反轉那段）
  const imm0 = await p.evaluate(() => { ME().energy = 100; useAbility(0); const d = ME().immuneUntil - curStep(); ME().immuneUntil = curStep() + 64; return d; });
  assert.ok(imm0 >= 14 && imm0 <= 16, `CLEANSE grants ~16 steps of control immunity: ${imm0}`);
  await p.waitForTimeout(140); await shot('cleanse');
  await p.waitForTimeout(600);
  assert.equal(await order(), normal, 'layout restored after CLEANSE');
  const r2 = await p.evaluate(() => ({ rev: ME().reverseUntil, imm: ME().immuneUntil > curStep(), pill: $('#pills').textContent, log: __hexPhys.log.slice(-3) }));
  assert.equal(r2.rev, 0); assert.ok(r2.imm); assert.match(r2.pill, /控制免疫/);
  if (await p.evaluate(() => __hexPhys.ready)) assert.ok(r2.log.some((x) => x[0] === 'CLEANSE'), 'cleanse physics');
  await clear();
  const rej = await p.evaluate(async () => { const e0 = ME().energy; useAbility(0); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return { e0, e1: ME().energy, pops: __pops.join('|') }; });
  assert.equal(rej.e1, rej.e0); assert.match(rej.pops, /洗禮者 ✕/);

  // 3. 誘餌：待命標籤 → NOVA 的施法打在誘餌上；反制互斥
  await p.evaluate(() => { ME().energy = 100; useAbility(1); });
  await raf2();
  assert.match(await p.evaluate(() => $('#pills').textContent), /替身待命/);
  const dec = await p.evaluate(() => match.cast(1, 0, 'LOCK').filter((e) => e.type === 'cast').map((e) => e.result));
  assert.deepEqual(dec, ['decoyed']);
  await p.waitForTimeout(200); await shot('decoy');
  await p.waitForTimeout(400);
  await p.evaluate(() => { ME().decoy = true; });
  const armed = await p.evaluate(() => { const e0 = ME().energy; useAbility(1); return [e0, ME().energy]; });
  assert.equal(armed[0], armed[1], 'second defensive card rejected, no energy');

  // 4. 你反轉 NOVA：NOVA 面板「反轉中」
  await clear();
  await p.evaluate(() => match.cast(0, 1, 'REVERSE'));
  await p.waitForTimeout(300); await shot('reverse-nova');
  await p.evaluate(() => renderRival());
  assert.match(await p.evaluate(() => $('#rvTags').textContent), /反轉中/);

  // 5. 竊分：你對 NOVA 施放 → NOVA 每次得分抽 30% 給你（真實對局中等 NOVA 拍中）
  await clear();
  await p.evaluate(() => { window.__sk = []; match.on((e) => { if (e.type === 'skim') { __sk.push(e); if (!window.__skTags) { renderRival(); window.__skTags = $('#rvTags').textContent; } } }); match.cast(0, 1, 'SKIM'); });
  // 竊分只維持 1 小節；NOVA 這小節可能沒拍中 → 過期就再施一次（測試用，直接 cast）
  await p.waitForFunction(() => { const N = match.sides[1]; if (!__sk.length && (!N.skim || curStep() >= N.skim.until)) match.cast(0, 1, 'SKIM'); return __sk.length > 0; }, null, { timeout: 30000, polling: 100 });
  await p.waitForTimeout(220); await shot('skim');
  const sk = await p.evaluate(() => ({ e: __sk[0], tags: __skTags, pops: __pops.join('|') }));
  assert.equal(sk.e.from, 1); assert.equal(sk.e.to, 0); assert.ok(sk.e.n > 0);
  assert.match(sk.tags, /被抽成 30%/); assert.match(sk.pops, /竊分 \+/);
  // NOVA 竊分你：你自己的狀態標籤＋「被抽成 −n」
  await clear();
  await p.evaluate(() => localStorage.removeItem('ba.cardHints'));
  assert.deepEqual(await p.evaluate(() => match.cast(1, 0, 'SKIM').filter((e) => e.type === 'cast').map((e) => e.result)), ['hit']);
  await p.waitForTimeout(90);
  if (SHOTS) await g.page.screenshot({ path: path.join(OUT, 'h-skim-name.png') });
  await p.waitForFunction(() => /被抽成 30%/.test($('#pills').textContent), null, { timeout: 2000 }).catch(() => {});
  assert.match(await p.evaluate(() => $('#pills').textContent), /被抽成 30%/);
  // 戰鬥飄字＝最多卡名：竊分中招只閃「竊分」，截圖 <輸出資料夾>/h-skim-name.png
  assert.match(await p.evaluate(() => __pops.join('|')), /(^|\|)稅吏(\||$)/);
  // 不重疊＋長度上限：同時塞一堆飄字（中央＋各軌＋竊分事件），存活的 .pop 兩兩不相交
  const ov = await p.evaluate(() => {
    const act = tracks.filter((t) => TW(t).active);
    popAt(null, '你被竊分了：1 小節內你每次得分的 30% 會被 NOVA 抽走。淨化解不掉，誘餌擋得住。', 'info');
    popAt(null, '竊分 −30', 'miss'); popAt(null, '跨軌共鳴 Σ20（鬼牌）', 'gold');
    act.forEach((t) => { popAt(t, 'PERFECT +150', 'good'); popAt(t, '鬼牌', 'good'); });
    const els = [...document.querySelectorAll('#pops .pop')];
    const rs = els.map((e) => e.getBoundingClientRect());
    let hits = 0;
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) hits++; }
    return { n: els.length, hits, texts: els.map((e) => e.textContent), all: __pops };
  });
  assert.equal(ov.hits, 0, `overlapping pops: ${JSON.stringify(ov.texts)}`);
  for (const t of ov.all) { assert.ok([...t].length <= 14, `pop too long: ${t}`); assert.ok(!/[：。]/.test(t), `rule sentence in battle: ${t}`); }
  assert.equal(await p.evaluate(() => popText('你被竊分了：1 小節內你每次得分的 30% 會被 NOVA 抽走。')), '你被竊分了');
  for (const t of await p.evaluate(() => __pops)) assert.ok([...t].length <= 14 && !/[：。]/.test(t), t);
  await p.waitForTimeout(400);
  assert.deepEqual(g.errors, [], g.errors.join('\n'));
  const st = await p.evaluate(() => __hexPhys.stats);
  console.log(`physics effects: ${JSON.stringify(st.effects)} peak ${st.peak}`);
} finally {
  const vid = SHOTS && g.page.video ? g.page.video() : null;
  await g.close();
  if (vid) { const src = await vid.path(); fs.copyFileSync(src, path.join(OUT, 'h-cards.webm')); console.log(`video → ${OUT}/h-cards.webm`); }
}

// 降低動態：規則照常、不生剛體
{
  const r = await launchGame(DESKTOP, { contextOptions: { reducedMotion: 'reduce' } });
  try {
    const p = r.page;
    await p.waitForFunction(() => window.__hexPhys && (__hexPhys.ready || __hexPhys.failed), null, { timeout: 30000 });
    await p.evaluate(async () => { profile.loadout = ['CLEANSE', 'DECOY', 'REVERSE']; startMatch('full'); while (!(audio.ctx.currentTime > songStart + 4)) await new Promise((q) => setTimeout(q, 20)); });
    const res = await p.evaluate(() => { const a = match.cast(1, 0, 'REVERSE').filter((e) => e.type === 'cast')[0].result; ME().energy = 100; useAbility(0); return [a, ME().reverseUntil, __hexPhys.stats.spawned]; });
    assert.deepEqual(res, ['hit', 0, 0], 'reduced motion: rules work, no bodies');
    assert.deepEqual(r.errors, [], r.errors.join('\n'));
    console.log('reduced motion: rules ok, 0 bodies');
  } finally { await r.close(); }
}
// ?nophys：無物理物件、規則照常
{
  const { GAME_URL } = await import('./helpers.mjs');
  const r = await launchGame(DESKTOP, { url: GAME_URL + '?nophys' });
  try {
    const p = r.page;
    await p.waitForFunction(() => typeof startMatch === 'function');
    await p.evaluate(async () => { profile.loadout = ['DECOY', 'SKIM', 'REVERSE']; startMatch('full'); while (!(audio.ctx.currentTime > songStart + 4)) await new Promise((q) => setTimeout(q, 20)); });
    const res = await p.evaluate(() => { ME().energy = 100; useAbility(0); return [window.__hexPhys === undefined || window.__hexPhys === null, match.cast(1, 0, 'SKIM').filter((e) => e.type === 'cast')[0].result]; });
    assert.deepEqual(res, [true, 'decoyed']);
    assert.deepEqual(r.errors, [], r.errors.join('\n'));
    console.log('?nophys: rules ok, no physics');
  } finally { await r.close(); }
}
console.log('PASS new-cards');
