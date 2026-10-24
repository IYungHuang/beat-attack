// W6e1：個人時停（camera.frozen、冰晶殘影、NOVA 照常）、DOUBLE ×2 徽章、卡片說明文字。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';
const g = await launchGame(DESKTOP);
try {
  const p = g.page;
  await p.evaluate(async () => { profile.loadout = ['TIMESTOP', 'OVERDRIVE', 'FOG']; profile.novaLevel = 'normal'; startMatch('full');
    while (!(audio.ctx.currentTime > songStart + 8 && tracks.filter((t) => match.world.tracks[t.id].active).length >= 2)) await new Promise((r) => setTimeout(r, 20)); });
  const r = await p.evaluate(async () => {
    const n0 = match.sides[1].hits + match.sides[1].lates;
    const novaTops0 = JSON.stringify(Object.values(match.sides[1].tops).map((c) => c && c.base && c.base.num));
    ME().energy = 100; useAbility(0);
    const until = ME().stopUntil;
    let ghosts = 0;
    const obs = new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains('ice-ghost')) ghosts++; })));
    obs.observe(document.body, { subtree: true, childList: true });
    await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
    const frozen = camera.classList.contains('frozen');
    const pill = $('#pills').textContent;
    while (curStep() < until) await new Promise((r) => setTimeout(r, 20));
    obs.disconnect();
    await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
    const novaChanged = JSON.stringify(Object.values(match.sides[1].tops).map((c) => c && c.base && c.base.num)) !== novaTops0;
    const t = tracks.find((x) => TW(x).active);
    ME().doubleBar[t.id] = curStep() >> 4;
    await new Promise((r) => requestAnimationFrame(r)); await new Promise((r) => requestAnimationFrame(r));
    const badge = getComputedStyle(t.el.querySelector('.dbl-badge')).display;
    return { frozen, pill, skipped: ME().skipped, ghosts, novaChanged, after: camera.classList.contains('frozen'), badge,
      txt: [ABIL.TIMESTOP.desc, ABIL.OVERDRIVE.desc, ABIL.FORCELINK.desc, FX.DOUBLE.tip] };
  });
  assert.equal(r.frozen, true, 'camera frozen during my TIMESTOP');
  assert.match(r.pill, /時停（NOVA 不得分）/); // W10d 覆核：單人對 NOVA 時 NOVA 也不得分
  assert.ok(r.skipped > 0 && r.ghosts === r.skipped, `ice ghosts ${r.ghosts} = skipped ${r.skipped}`);
  assert.equal(r.novaChanged, true, 'NOVA kept receiving cards');
  assert.equal(r.after, false, 'unfrozen afterwards');
  assert.equal(r.badge, 'block', '×2 badge shown in the DOUBLE bar');
  assert.match(r.txt[0], /NOVA 這段時間的命中不加分/); assert.doesNotMatch(r.txt[1], /落牌加倍/); assert.match(r.txt[2], /不會停牌/); assert.match(r.txt[3], /得分 ×2/);
  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log('PASS personal-fx');
} finally { await g.close(); }
