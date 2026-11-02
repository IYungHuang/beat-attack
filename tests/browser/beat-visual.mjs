// 畫面對拍（製作人 2026-11-02 選 C 的第一步 A）：牌在「聽到拍子」那一刻落定、每條軌道地板每拍亮一圈（小節第一拍更亮）。
// 都要把輸出延遲（inputLagSec）算進去：引擎在音訊排程時間發事件，聽到的聲音晚 lag 秒。
// 用法：node tests/browser/beat-visual.mjs（建議 BA_GPU=1）
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP, { url: GAME_URL + '?flick=0&scene=off' });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  await page.evaluate(() => new Promise((res) => {
    LATENCY.ms = 150; LATENCY.auto = false; // 固定 0.15 秒輸出延遲，好量
    profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE'];
    startMatch('full');
    window.__drops = []; window.__beats = [];
    match.on((e) => {
      if (e.type === 'deal' && e.side === 0) requestAnimationFrame(() => { const t = tracks.find((x) => x.id === e.track); const el = t && t.topEl; if (el && el.classList.contains('enter')) window.__drops.push({ drop: parseFloat(el.style.getPropertyValue('--drop')), want: e.at + inputLagSec() - clockNow() }); });
    });
    const f = () => { if (curStep() < 8) { requestAnimationFrame(f); return; } res(); }; f();
  }));
  // 收集一小節以上的地板光動畫（WAAPI，id＝beat／beat-down）
  await page.evaluate(() => new Promise((res) => {
    const end = clockNow() + 2.6;
    const f = () => {
      document.querySelectorAll('.bf-pulse').forEach((el) => el.getAnimations().forEach((a) => { if (!a.__seen) { a.__seen = true; window.__beats.push({ id: a.id, delay: a.effect.getTiming().delay }); } }));
      if (clockNow() < end) requestAnimationFrame(f); else res();
    };
    f();
  }));
  const r = await page.evaluate(() => ({ drops: window.__drops, beats: window.__beats }));
  assert.ok(r.drops.length >= 3, '收集到發牌 ' + r.drops.length);
  for (const d of r.drops) {
    assert.ok(d.drop >= 0.06 - 1e-6 && d.drop <= 0.3 + 1e-6, `落牌動畫長度在 0.06～0.3 秒（${d.drop}）`);
    assert.ok(Math.abs(d.drop - Math.min(0.3, Math.max(0.06, d.want))) < 0.05, `落定時刻＝聽到拍子（drop ${d.drop.toFixed(3)} vs ${d.want.toFixed(3)}）`);
  }
  assert.ok(r.beats.some((b) => b.id === 'beat'), '有一般拍的地板光');
  assert.ok(r.beats.some((b) => b.id === 'beat-down'), '有小節第一拍的地板光');
  for (const b of r.beats) assert.ok(b.delay >= 90 && b.delay <= 170, `地板光延後到聽到拍子（delay ${b.delay}ms，lag 150）`);
  const nb = r.beats.filter((b) => b.id === 'beat').length, nd = r.beats.filter((b) => b.id === 'beat-down').length;
  assert.ok(nb >= nd * 2, `一般曲每拍都亮（一般 ${nb}、小節頭 ${nd}）`);

  // 半速曲（feel 2）：地板光只在第 1、3 拍亮（每兩拍一次）
  const half = await page.evaluate(() => new Promise((res) => {
    startMatch('redline');
    const seen = []; const t0 = clockNow(); const end = t0 + 3.2;
    const f = () => {
      document.querySelectorAll('.bf-pulse').forEach((el) => el.getAnimations().forEach((a) => { if (!a.__seen) { a.__seen = true; seen.push({ id: a.id, beat: Math.round(((clockNow() - songStart) / STEP) % 16) >> 2 }); } }));
      if (clockNow() < end) requestAnimationFrame(f); else res(seen);
    };
    f();
  }));
  const hn = half.filter((b) => b.id === 'beat').length, hd = half.filter((b) => b.id === 'beat-down').length;
  assert.ok(hd >= 1 && hn <= hd * 1.5 + 4, `半速曲每兩拍亮（一般 ${hn}、小節頭 ${hd}）`);
  assert.ok(half.every((b) => b.beat % 2 === 0), '半速曲只在第 1、3 拍亮 ' + JSON.stringify(half.map((b) => b.beat)));
  assert.deepEqual(errors, [], '無頁面錯誤');
  console.log(`PASS beat-visual（發牌 ${r.drops.length}、地板光 ${r.beats.length}；半速曲 ${half.length}）`);
} finally { await g.close(); }
