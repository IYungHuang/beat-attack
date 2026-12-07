// W50 戴森環工程控制室正式接入 index.html Playwright 端對端驗證
// 驗證：BA.ringStoryUi 載入、地球解鎖環後 #storySwitchRing 切換至 #storyDesk[data-faction="ring"]、
//       全部 9 張 assets/art/ring-desk/*.webp?v=2 載入、Ring Day 1 比對/匯流板/籌備 -> #ringLaunchMatch 進真實對決、
//       finishStory() -> 「返回工程控制室」-> Day 2 控制室、saveguard v2 跨 reload 驗證、BA.cfgHash() 零變動。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  // 1) 確認 BA.ringStoryUi 已載入，並記下 cfgHash 基準
  const initCheck = await g.page.evaluate(() => ({
    hasRingUi: !!(window.BA && BA.ringStoryUi && typeof BA.ringStoryUi.create === 'function'),
    hasRingMission: !!(window.BA && BA.MISSIONS && BA.MISSIONS.ring),
    cfg: BA.cfgHash(),
  }));
  assert.equal(initCheck.hasRingUi, true, 'index.html 必須已載入 BA.ringStoryUi');
  assert.equal(initCheck.hasRingMission, true, 'index.html 必須已載入 BA.MISSIONS.ring');

  // 2) 預塞地球已解鎖戴森環的存檔，從 #mStory 進入地球桌面再點 #storySwitchRing 切換進戴森環控制室
  await g.page.evaluate(() => {
    localStorage.clear();
    profile = freshProfile();
    profile.story = BA.story.normalize({ day: 4, unlockedFactions: ['earth', 'ring'] }, 'earth');
    save();
    window.__BA_STORY_CHART = 'practice';
    window.__BA_STORY_SEED = 888;
  });

  await g.page.click('#mStory');
  await g.page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
  await g.page.waitForSelector('#storySwitchRing:not([hidden])', { timeout: T(5000) });
  await g.page.click('#storySwitchRing');

  await g.page.waitForFunction(() => document.getElementById('storyDesk').dataset.faction === 'ring', null, { timeout: T(5000) });
  await g.page.waitForFunction(() => [...document.querySelectorAll('#storyDesk img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: T(8000) });

  // 3) 完成 Ring Day 1 比對 (seg19) -> 工單匯流板選路線 C -> radio + objD 籌備 -> 啟動實機對決
  await g.page.click('#modDocA');
  await g.page.waitForSelector('#ringPropDialog[open]');
  await g.page.click('.ledger-row[data-side="L"][data-key="seg19"]');
  await g.page.click('.ledger-row[data-side="R"][data-key="seg19"]');
  await g.page.waitForSelector('#goRouteBoard');
  await g.page.click('#goRouteBoard');
  await g.page.click('#nodeL');
  await g.page.click('#nodeR');
  await g.page.waitForSelector('.tactic-card[data-tid="C"]');
  await g.page.click('.tactic-card[data-tid="C"]');
  await g.page.click('#btnRingClose');

  await g.page.evaluate(() => {
    let st = storyStateOf('ring');
    st = BA.story.performPrep(st, 'radio').state;
    st = BA.story.performPrep(st, 'objD').state;
    profile.storyFactions = profile.storyFactions || {};
    profile.storyFactions.ring = st;
    save();
  });

  await g.page.click('#modStrike');
  await g.page.waitForSelector('#ringLaunchMatch');
  await g.page.click('#ringLaunchMatch');
  await g.page.waitForFunction(() => state.running === true, null, { timeout: T(8000) });

  const snap = await g.page.evaluate(() => {
    window.__ringSlapper = setInterval(() => {
      for (const t of tracks) if (match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t);
    }, 100);
    return {
      energy: ME().energy,
      flowMult: runInit.growth && runInit.growth.talent && runInit.growth.talent.flowMult,
      faction: storyRun && storyRun.meta && storyRun.meta.faction,
    };
  });
  assert.equal(snap.faction, 'ring', 'storyRun.meta.faction 必須為 ring');
  assert.equal(snap.energy, 60, 'Ring Day 1 radio 能量加成應注入 ME().energy');
  assert.ok(Math.abs(snap.flowMult - 0.40) < 1e-9, 'Ring Day 1 路線 C + objD 協同 flowMult 0.40 應生效');

  // 4) 等待實機對局結束進 finishStory()，點擊「返回工程控制室」進入 Day 2
  await g.page.waitForFunction(() => state.running === false && !!lastStoryResult, null, { timeout: 40000, polling: 200 });
  await g.page.evaluate(() => clearInterval(window.__ringSlapper));

  const backText = await g.page.locator('#rCta button[data-act="desk"]').innerText();
  assert.equal(backText, '返回工程控制室');
  await g.page.click('#rCta button[data-act="desk"]');

  await g.page.waitForSelector('#storyDesk[data-faction="ring"]:not([hidden])', { timeout: T(5000) });
  await g.page.waitForSelector('#ringOffDutyPanel', { timeout: T(5000) });
  await g.page.click('.offduty-card[data-offid="suhe"]');
  await g.page.waitForSelector('#ringVnScene');
  await g.page.waitForFunction(() => { const img = document.querySelector('#ringVnScene .vn-portrait'); return img && img.complete && img.naturalWidth > 0; });
  await g.page.click('.vn-choice-btn[data-choice="0"]');
  await g.page.waitForSelector('#ringVnReturn');
  await g.page.click('#ringVnReturn');
  await g.page.waitForSelector('#ringOffDutyPanel');
  await g.page.click('.offduty-card[data-offid="shenlan"]');
  await g.page.waitForSelector('#ringVnScene');
  await g.page.click('.vn-choice-btn[data-choice="1"]');
  await g.page.waitForSelector('#ringVnReturn');
  await g.page.click('#ringVnReturn');
  await g.page.waitForSelector('#ringOffDutyPanel');
  await g.page.click('#ringEndOffDuty');
  await g.page.waitForSelector('#ringAfterResult', { timeout: T(5000) });
  assert.match(await g.page.locator('#ringAfterResult h3').innerText(), /DAY 2 值班/);
  await g.page.click('#ringStartNextDay');

  // 5) Reload 驗證 saveguard v2 與 ring Day 2 持久化
  await g.page.reload();
  await g.page.waitForSelector('#mStory');
  const reloaded = await g.page.evaluate(() => {
    const rawSaved = JSON.parse(localStorage.getItem('beat-attack-proto-v03'));
    return {
      tampered: profile.tampered,
      ringState: storyStateOf('ring'),
      verdict: BA.saveguard.verifySave(rawSaved),
      cfg: BA.cfgHash(),
    };
  });
  assert.equal(reloaded.tampered, false);
  assert.equal(reloaded.verdict.status, 'ok');
  assert.equal(reloaded.ringState.day, 2);
  assert.equal(reloaded.ringState.power, 3);
  assert.equal(reloaded.cfg, initCheck.cfg);

  // 6) Reload 後直接點 #mStory，應自動回到戴森環 Day 2 控制室（記憶上次所在據點）
  await g.page.click('#mStory');
  await g.page.waitForSelector('#storyDesk[data-faction="ring"]:not([hidden])', { timeout: T(5000) });
  const dayHud = await g.page.locator('#ringHudDayPower').innerText();
  assert.match(dayHud, /DAY 2/);

  assert.equal(g.errors.length, 0, '不應有未捕捉的執行錯誤: ' + g.errors.join('; '));
  console.log('PASS ring-story-bridge (Earth->Ring switch + real match + Day 2 + saveguard)');
} finally {
  await g.close();
}
