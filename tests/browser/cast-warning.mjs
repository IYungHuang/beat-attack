// W6e2：施法預告（≥1 拍、倒數、LOCK 目標軌閃爍）、玩家施法排入下一小節、控制免疫顯示、疊層計量條、NOVA 面板 ×2／個人連線。
// 用真實對局（full，NOVA 地獄級）等自然發生的狀態；截圖到 <輸出資料夾>/e2-*.png（環境變數 E2_SHOTS=0 可關閉）。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, OUT_DIR, SLOW } from './helpers.mjs';
// 預告提前量：規則是恰好 1 拍＝4 步（tests/cast-quantize.test.mjs 守住）。瀏覽器裡是「事件送達當下」再量，零餘裕：
// 低幀率環境（BA_SLOW>1）主執行緒偶爾卡一步（125 ms）以上，量到 3 就誤判。慢環境只確認確實有預告（≥1 步），一般機器仍要求 4。
const MIN_LEAD = SLOW > 1 ? 1 : 4;
const SHOTS = process.env.E2_SHOTS !== '0';
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: `${OUT_DIR}/e2-${name}.png` }); };
const g = await launchGame(DESKTOP);
try {
  const p = g.page;
  await p.evaluate(async () => { profile.loadout = ['FOG', 'LOCK', 'ABSORB']; profile.novaLevel = 'hell'; startMatch('full');
    while (!(audio.ctx.currentTime > songStart + 2)) await new Promise((r) => setTimeout(r, 20)); });

  // 1) NOVA 自然施法：預告在第 4 拍出現、至少 1 拍；HUD 顯示「n 拍後」，LOCK 顯示目標軌並閃該軌
  const w = await p.evaluate(async () => {
    const cq = []; match.on((e) => { if (e.type === 'castQueued' && e.side === 1) cq.push(e.at - curStep()); });
    const t0 = performance.now();
    while (!(NV().cast && Number.isFinite(NV().cast.at)) && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 15));
    const c = NV().cast;
    if (!c) return null;
    // 標籤在 frame() 裡渲染；等它出現（而不是固定 2 幀），預告還在時才有「n 拍後」
    for (let i = 0; i < 40 && !($('#pills').textContent.includes('拍後') && tracks.some((t) => t.el.classList.contains('cast-target'))); i++) await new Promise((r) => requestAnimationFrame(r));
    return { id: c.id, lane: c.lane, lead: cq[0], pill: $('#pills').textContent,
      targets: tracks.filter((t) => t.el.classList.contains('cast-target')).map((t) => t.id) };
  });
  assert.ok(w, 'NOVA 60 秒內應會施法');
  assert.ok(w.lead >= MIN_LEAD, `預告領先 ${w.lead} 步（≥${MIN_LEAD} 步；規則是 1 拍＝4 步）`);
  assert.match(w.pill, /拍後/);
  if (w.id === 'LOCK') { assert.deepEqual(w.targets, [w.lane]); assert.match(w.pill, new RegExp(`→ ${w.lane} 軌`)); }
  else assert.ok(w.targets.length >= 2, 'FOG／FAKE 預告閃所有軌');
  await shot(p, 'cast-warning');
  console.log(`  NOVA ${w.id}${w.lane ? '→' + w.lane : ''} 預告 ${w.lead} 步：${w.pill}`);

  // 2) 玩家施法：排入下一小節（不立即生效），到小節頭才命中；接著 NOVA 受控 → LOCK 被拒絕且不扣能量
  const q = await p.evaluate(async () => {
    while (NV().cast || ME().castQ || curStep() < (NV().immuneUntil || 0) || NV().fakeLeft > 0 || curStep() < NV().fogUntil || (NV().lock && curStep() < NV().lock.until)) await new Promise((r) => setTimeout(r, 15));
    ME().energy = 100; useAbility(0);
    const queued = ME().castQ && { ...ME().castQ }, st = curStep(), fogNow = curStep() < NV().fogUntil;
    await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
    const pill = $('#pills').textContent;
    while (curStep() < queued.at + 1) await new Promise((r) => setTimeout(r, 15));
    const fogged = curStep() < NV().fogUntil;
    const e0 = ME().energy; useAbility(1);
    return { queued, st, fogNow, pill, fogged, e0, e1: ME().energy, q2: !!ME().castQ };
  });
  assert.ok(q.queued && q.queued.at % 16 === 0 && q.queued.at - q.st >= MIN_LEAD, JSON.stringify(q));
  assert.equal(q.fogNow, false, '施放當下不生效');
  assert.match(q.pill, /你的【霧化】\d+ 拍後生效/);
  assert.equal(q.fogged, true, '小節頭生效');
  assert.equal(q.e1, q.e0, 'NOVA 受控中：LOCK 被拒絕、不扣能量');
  assert.equal(q.q2, false);
  await shot(p, 'player-queued');

  // 3) 控制結束後 NOVA 面板顯示免疫倒數
  const imm = await p.evaluate(async () => {
    while (curStep() < NV().fogUntil) await new Promise((r) => setTimeout(r, 15));
    renderRival();
    return { tags: $('#rvTags').textContent, until: NV().immuneUntil, st: curStep() };
  });
  assert.match(imm.tags, /控制免疫 \d+ 拍/, JSON.stringify(imm));
  await shot(p, 'immunity');

  // 4) 疊層計量條（真實擊中累積）＋ NOVA 面板 ×2／個人連線（同一副牌、效果各算各的）
  const lm = await p.evaluate(async () => {
    const t0 = performance.now();
    while (BA.layerLevel(ME().layerMeter, BA.CONFIG.layers.thresholds) < 2 && performance.now() - t0 < 30000) {
      for (const t of tracks) { const c = ME().tops[t.id]; if (TW(t).active && c && !c.slapped && match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t); }
      await new Promise((r) => setTimeout(r, 60));
    }
    const ids = tracks.filter((t) => TW(t).active).map((t) => t.id);
    NV().doubleBar[ids[0]] = curStep() >> 4; NV().linkUntil = curStep() + 16; renderRival();
    return { w: document.querySelector('#layerMeter i').style.width, lit: document.querySelectorAll('#pips .pip.on').length, tags: $('#rvTags').textContent, meter: ME().layerMeter };
  });
  assert.ok(lm.lit >= 2 && /%$/.test(lm.w), JSON.stringify(lm));
  assert.match(lm.tags, /×2/); assert.match(lm.tags, /個人連線/);
  await shot(p, 'layers-nova-panel');

  // 5) W10a：NOVA 預告反轉＝全部軌道閃；預告列顯示【反轉】
  const rw = await p.evaluate(async () => {
    while (NV().cast) await new Promise((r) => setTimeout(r, 15));
    const at = ((curStep() >> 4) + 1) * 16;
    match.input(1, { type: 'queueCast', id: 'REVERSE', t: audio.ctx.currentTime + 1, at }, audio.ctx.currentTime);
    await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
    const act = tracks.filter((t) => TW(t).active);
    return { flashed: act.filter((t) => t.el.classList.contains('revWarn')).length, n: act.length, pill: $('#pills').textContent };
  });
  assert.equal(rw.flashed, rw.n, `REVERSE warning flashes all lanes ${JSON.stringify(rw)}`);
  assert.match(rw.pill, /NOVA【反轉】/);
  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log('PASS cast-warning');
} finally { await g.close(); }
