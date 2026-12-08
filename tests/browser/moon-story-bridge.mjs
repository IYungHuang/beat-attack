// W57 月球篇（靜謐・穹頂內室帳本）Playwright 端對端驗證
// 驗證：BA.moonStoryUi 與 BA.MISSIONS.moon 載入、地球解鎖後 #storySwitchMoon 切入 #storyDesk[data-faction="moon"]、
//       Day 1 線索對照 + 路線 A + 誤差校準儀 -> 出擊進真實對決 -> finishStory() -> 休班清澄/白硯表情切換與 Lv.2 信物解鎖、
//       推進至 Day 2、跨 reload saveguard v2 驗證與 BA.cfgHash() 零變動。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  const initCheck = await g.page.evaluate(() => ({
    hasMoonUi: !!(window.BA && BA.moonStoryUi && typeof BA.moonStoryUi.create === 'function'),
    hasMoonMission: !!(window.BA && BA.MISSIONS && BA.MISSIONS.moon),
    cfg: BA.cfgHash(),
  }));
  assert.equal(initCheck.hasMoonUi, true, 'index.html 必須已載入 BA.moonStoryUi');
  assert.equal(initCheck.hasMoonMission, true, 'index.html 必須已載入 BA.MISSIONS.moon');

  // 1) 預塞地球已解鎖月球存檔，透過 #storySwitchMoon 切換至月球穹頂
  await g.page.evaluate(() => {
    localStorage.clear();
    profile = freshProfile();
    profile.story = BA.story.normalize({ day: 4, unlockedFactions: ['earth', 'ring', 'moon'] }, 'earth');
    profile.storyFactions = profile.storyFactions || {};
    profile.storyFactions.moon = BA.story.normalize({
      faction: 'moon',
      day: 1,
      bonds: { qingcheng: { level: 1, lastContactDay: 1, cooled: false, type: 'romance', graceDays: 2 } },
    }, 'moon');
    save();
    window.__BA_STORY_CHART = 'practice';
    window.__BA_STORY_SEED = 777;
  });

  await g.page.click('#mStory');
  await g.page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
  await g.page.waitForSelector('#storySwitchMoon:not([hidden])', { timeout: T(5000) });
  await g.page.click('#storySwitchMoon');
  await g.page.waitForFunction(() => document.getElementById('storyDesk').dataset.faction === 'moon', null, { timeout: T(5000) });

  // 2) Day 1 線索對照 + 路線 A + 誤差校準儀滑桿 -> 進入對決
  await g.page.click('#moonLedgerBtn');
  await g.page.waitForSelector('#moonConfirmCompare');
  await g.page.click('#moonConfirmCompare');

  await g.page.click('#moonTacticBtn');
  await g.page.waitForSelector('[data-tactic="A"]');
  await g.page.click('[data-tactic="A"]');

  await g.page.click('#moonPrepCrtBtn');
  await g.page.waitForSelector('#moonCalSlider');
  await g.page.evaluate(() => {
    const sl = document.getElementById('moonCalSlider');
    sl.value = '12';
    sl.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await g.page.waitForSelector('#moonPropClose');
  await g.page.click('#moonPropClose');

  await g.page.click('#moonStrikeBtn');
  await g.page.waitForSelector('#moonBriefGo');
  await g.page.click('#moonBriefGo');
  await g.page.waitForFunction(() => state.running === true, null, { timeout: T(8000) });

  await g.page.evaluate(() => {
    window.__moonSlapper = setInterval(() => {
      for (const t of tracks) if (match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t);
    }, 100);
  });
  await g.page.waitForFunction(() => state.running === false && !!lastStoryResult, null, { timeout: 40000, polling: 200 });
  await g.page.evaluate(() => clearInterval(window.__moonSlapper));

  // 3) 返回月球穹頂休班，測試清澄與白硯表情切換 + Lv.2 信物留存
  await g.page.click('#rCta button[data-act="desk"]');
  await g.page.waitForSelector('#storyDesk[data-faction="moon"]:not([hidden])', { timeout: T(5000) });
  await g.page.click('#moonOpenOffDutyNow');
  await g.page.waitForSelector('[data-off-id="qingcheng"]');
  await g.page.click('[data-off-id="qingcheng"]');
  await g.page.waitForSelector('#moonVnPortrait');
  await g.page.click('[data-vn-choice="1"]');
  await g.page.waitForSelector('#moonVnReturn');
  const qcState = await g.page.evaluate(() => ({
    src: document.getElementById('moonVnPortrait').getAttribute('src'),
    hasKeepsake: document.getElementById('moonVnOutcome').innerText.includes('水晶百合標本盒'),
  }));
  assert.ok(qcState.src.includes('qingcheng-close.webp'), '清澄選擇 Choice 1 應切換為 close 表情');
  assert.equal(qcState.hasKeepsake, true, 'Lv.2 應解鎖水晶百合標本盒信物');

  await g.page.click('#moonVnReturn');
  await g.page.waitForSelector('[data-off-id="baiyan"]');
  await g.page.click('[data-off-id="baiyan"]');
  await g.page.waitForSelector('[data-vn-choice="0"]');
  await g.page.click('[data-vn-choice="0"]');
  await g.page.waitForSelector('#moonVnReturn');
  await g.page.click('#moonVnReturn');
  await g.page.click('#moonPropClose');

  await g.page.click('#moonAdvanceDayBtn');
  await g.page.waitForFunction(() => storyStateOf('moon').day === 2, null, { timeout: T(5000) });

  // 4) Reload 驗證 saveguard v2 與 moon Day 2 持久化
  await g.page.reload();
  await g.page.waitForSelector('#mStory');
  const reloaded = await g.page.evaluate(() => {
    const rawSaved = JSON.parse(localStorage.getItem('beat-attack-proto-v03'));
    return {
      tampered: profile.tampered,
      moonState: storyStateOf('moon'),
      verdict: BA.saveguard.verifySave(rawSaved),
      cfg: BA.cfgHash(),
    };
  });
  assert.equal(reloaded.tampered, false);
  assert.equal(reloaded.verdict.status, 'ok');
  assert.equal(reloaded.moonState.day, 2);
  assert.equal(reloaded.cfg, initCheck.cfg);
  console.log('PASS moon-story-bridge (Earth->Moon switch + calibrator + match + offDuty portrait/keepsake + Day 2 + saveguard)');
} finally {
  await g.close();
}
