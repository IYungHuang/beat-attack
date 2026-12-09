// W46 / W46c index.html 故事模式轉譯橋接、查案桌面與太陽系遠景解鎖 Playwright 端對端驗證
// 驗證：#mStory 開啟 #storyDesk、雙單比對/紅線/選路線/從任務卷宗出擊、與自由模式完全隔離、
//       real match -> finishStory() -> 返回地下室桌面 CTA -> Day 2 清晨承接、BA.replaySolo 逐位元一致、
//       saveguard v2 跨 reload、已斷線信念過濾、太陽系遠景故事解鎖（Day 4 前鎖環月、Day 4 後解鎖且自由模式不受限）、cfgHash 零變動。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  // 1) 驗證 #mStory 已接上「線索」、模組載入完整、記下 cfgHash 基準
  const initCheck = await g.page.evaluate(() => {
    const el = document.getElementById('mStory');
    return {
      mStoryDisplay: getComputedStyle(el).display,
      mStoryAria: el.getAttribute('aria-label'),
      hasStory: !!(window.BA && BA.story && BA.storyUi && BA.MISSIONS && BA.MISSIONS.earth),
      cfg: BA.cfgHash(),
    };
  });
  assert.equal(initCheck.mStoryDisplay, 'block', 'dystopia 主題下 #mStory 海報應正常顯示');
  assert.equal(initCheck.mStoryAria, '線索', '#mStory 應已掛接正式「線索」入口');
  assert.equal(initCheck.hasStory, true, 'index.html 必須已載入 BA.story、BA.storyUi 與 BA.MISSIONS.earth');

  // 2) 預塞自由模式進度（金幣／勝場／等級／分支／天賦），從 #mStory 進入查案桌面完成 Day 1 比對／紅線／路線並出擊
  await g.page.evaluate(() => {
    localStorage.clear();
    profile = freshProfile();
    profile.coins = 500;
    profile.wins = 20;
    profile.cardLevels = { FORESIGHT: 3 };
    profile.cardBranches = { FORESIGHT: 'A' };
    profile.talents = BA.talentNorm({ flow: 3, tech: 2 });
    profile.bestScores = {};
    profile.bestByLevel = {};
    profile.lastSong = 'practice';
    profile.tut1 = true; // 阿哲便條另由 story-nudge.mjs 測；這裡驗原本的出擊流程
    save();
  });

  await g.page.click('#mStory');
  await g.page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });

  // 桌面所有圖片應載入無破損
  await g.page.waitForFunction(() => [...document.querySelectorAll('#storyDesk img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: T(8000) });

  // 完成雙單比對 -> 釘上紅線軟木板 -> 選路線 C -> 消耗 radio + objD -> 從任務卷宗按 #storyLaunchMatch
  await g.page.click('#storyHsDocA');
  await g.page.waitForSelector('#storyPropDialog[open]');
  await g.page.click('.ledger-row[data-side="L"][data-key="hx09"]');
  await g.page.click('.ledger-row[data-side="R"][data-key="hx09"]');
  await g.page.waitForSelector('#storyGoCorkFlow');
  await g.page.click('#storyGoCorkFlow');
  await g.page.click('#storyPinCardL');
  await g.page.click('#storyPinCardR');
  await g.page.waitForSelector('.tactic-card[data-tid="C"]');
  await g.page.click('.tactic-card[data-tid="C"]');
  await g.page.click('#storyBtnPutBack');

  await g.page.evaluate(() => {
    let st = storyStateOf('earth');
    st = BA.story.performPrep(st, 'radio').state;
    st = BA.story.performPrep(st, 'objD').state;
    profile.story = st;
    save();
    window.__BA_STORY_CHART = 'practice';
    window.__BA_STORY_SEED = 777;
  });

  // 預先攔截隨機種子讓引擎驗證穩定
  await g.page.click('#storyHsStrike');
  await g.page.waitForSelector('#storyLaunchMatch');
  await g.page.click('#storyLaunchMatch');
  await g.page.waitForFunction(() => state.running === true, null, { timeout: T(8000) });

  const snap = await g.page.evaluate(() => {
    window.__storySlapper = setInterval(() => {
      for (const t of tracks) if (match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t);
    }, 100);
    return {
      energy: ME().energy,
      winMs: match.world.rhythm && match.world.rhythm.winMs,
      growth: runInit.growth,
      levels: runInit.levels,
      branches: runInit.branches,
      pets: (runInit.pets || []).map((p) => ({ id: p.id, level: p.level })),
      mePets: (ME().pets || []).map((p) => p.id),
    };
  });

  assert.equal(snap.energy, 60, '短波能量加成應真實注入 ME().energy');
  assert.equal(snap.winMs, 140, '老周便條踩拍窗加成應真實注入 match.world.rhythm.winMs');
  assert.equal(snap.growth.energyMax, 0, '故事局不得混入自由模式 BA.growthFor');
  assert.deepEqual(snap.levels, {}, '故事局不得混入自由模式 profile.cardLevels');
  assert.deepEqual(snap.branches, {}, '故事局不得混入自由模式 profile.cardBranches');
  assert.equal(snap.growth.talent.ironWall, true);
  assert.equal(snap.growth.talent.comboGuard, true);
  assert.ok(Math.abs(snap.growth.talent.flowMult - 0.40) < 1e-9, '路線 C + 老周協同倍率 0.40 應生效');
  assert.deepEqual(snap.pets, [{ id: 'LUME', level: 1 }, { id: 'NOCT', level: 1 }]);
  assert.deepEqual(snap.mePets, ['LUME', 'NOCT']);

  // 等故事局自然打完進 finishStory()
  await g.page.waitForFunction(() => state.running === false && !!lastStoryResult, null, { timeout: 40000, polling: 200 });

  const afterMatch = await g.page.evaluate(() => {
    clearInterval(window.__storySlapper);
    const replayed = BA.replaySolo(JSON.parse(JSON.stringify(lastReplay)));
    const rawSaved = JSON.parse(localStorage.getItem('beat-attack-proto-v03'));
    return {
      result: lastStoryResult,
      story: profile.story,
      coins: profile.coins,
      wins: profile.wins,
      bestScoresKeys: Object.keys(profile.bestScores || {}),
      rTitle: $('#rTitle').textContent,
      resultsVisible: !$('#results').hidden,
      rewardsHidden: $('#rRewards').hidden,
      replayEnergy: lastReplay.energy,
      replayWinMs: lastReplay.rhythm && lastReplay.rhythm.winMs,
      liveRes: lastReplay.result,
      replayRes: {
        score: replayed.me.score,
        maxCombo: replayed.me.maxCombo,
        hits: replayed.me.hits,
        nova: replayed.nova ? replayed.nova.score : null,
      },
      verdict: BA.saveguard.verifySave(rawSaved),
      cfg: BA.cfgHash(),
    };
  });

  assert.equal(afterMatch.resultsVisible, true);
  assert.equal(afterMatch.rewardsHidden, true, '故事局結算不顯示自由模式獎勵欄');
  assert.match(afterMatch.rTitle, /^Day 1｜/);
  assert.equal(afterMatch.story.day, 1, 'Day 1 打完應停在 Day 1 下班空檔');
  assert.equal(afterMatch.story.phase, 'offduty', 'Day 1 打完應進入 offduty 階段');
  assert.ok(afterMatch.story.bondAp >= 2 && afterMatch.story.bondAp <= 3);
  assert.equal(afterMatch.story.outcomes['1'], afterMatch.result.outcome);
  assert.equal(afterMatch.coins, 500, '故事局不得改動自由模式金幣');
  assert.equal(afterMatch.wins, 20, '故事局不得計入自由模式勝場');
  assert.deepEqual(afterMatch.bestScoresKeys, [], '故事局不得寫入自由模式最高分');
  assert.equal(afterMatch.replayEnergy, 60);
  assert.equal(afterMatch.replayWinMs, 140);
  assert.deepEqual(afterMatch.replayRes, afterMatch.liveRes, 'BA.replaySolo 無頭重播必須與真實對局結果逐位元一致');
  assert.equal(afterMatch.verdict.status, 'ok');
  assert.equal(afterMatch.verdict.tampered, false, '附帶 profile.story 的存檔必須通過 saveguard v2 驗證');
  assert.equal(afterMatch.cfg, initCheck.cfg, 'BA.cfgHash() 不得變動');

  // 2b) 點擊結算頁「返回地下室桌面」CTA，應回到 #storyDesk 並開啟 Day 1 下班空檔（小滿＋林微多線並行）→ 結束進 Day 2 清晨
  await g.page.click('#rCta button[data-act="desk"]');
  await g.page.waitForSelector('#storyDesk:not([hidden])', { timeout: T(5000) });
  await g.page.waitForSelector('#storyOffDutyPanel', { timeout: T(5000) });
  await g.page.click('.offduty-card[data-offid="xiaoman"]');
  await g.page.waitForSelector('#storyVnScene');
  await g.page.waitForFunction(() => { const img = document.querySelector('#storyVnScene .vn-portrait'); return img && img.complete && img.naturalWidth > 0; });
  await g.page.click('.vn-choice-btn[data-choice="0"]');
  await g.page.waitForSelector('#storyVnReturn');
  await g.page.click('#storyVnReturn');
  await g.page.waitForSelector('#storyOffDutyPanel');
  await g.page.click('.offduty-card[data-offid="linwei"]');
  await g.page.waitForSelector('#storyVnScene');
  await g.page.click('.vn-choice-btn[data-choice="1"]');
  await g.page.waitForSelector('#storyVnReturn');
  await g.page.click('#storyVnReturn');
  await g.page.waitForSelector('#storyOffDutyPanel');
  await g.page.click('#storyEndOffDuty');
  await g.page.waitForSelector('#storyMorningHook', { timeout: T(5000) });
  assert.match(await g.page.locator('#storyMorningHook h3').innerText(), /DAY 2 清晨/);
  await g.page.click('#storyStartNextDay');

  // 3) 重新整理頁面驗證 localStorage 讀檔＋BA.story.normalize 跨重開持久化
  await g.page.reload();
  await g.page.waitForSelector('#mStory');
  const reloaded = await g.page.evaluate(() => ({
    tampered: profile.tampered,
    story: profile.story,
    coins: profile.coins,
    wins: profile.wins,
  }));
  assert.equal(reloaded.tampered, false);
  assert.equal(reloaded.story.day, 2);
  assert.equal(reloaded.story.outcomes['1'], afterMatch.result.outcome);
  assert.equal(reloaded.coins, 500);
  assert.equal(reloaded.wins, 20);

  // 4) 驗證故事模式「已斷線（broken）」信念不會被帶進真實引擎對局
  const brokenCheck = await g.page.evaluate(() => {
    let d4 = BA.story.normalize({
      day: 4,
      power: 3,
      beliefStates: { LUME: 'broken' },
      beliefs: ['LUME', 'NOCT'],
    });
    d4 = BA.story.markCompared(d4).state;
    d4 = BA.story.linkRedString(d4).state;
    d4 = BA.story.pickTactic(d4, 'A').state;
    const r = startStoryMatch({ state: d4, chartId: 'practice', seed: 888 });
    const rawMePets = (ME().pets && ME().pets.length) ? ME().pets : (ME().pet ? [ME().pet] : []);
    const mePets = rawMePets.map((p) => p.id);
    const initPets = (runInit.pets || []).map((p) => p.id);
    stopAll();
    return { r, hasMePetObj: !!(ME().pet && ME().pet.id === 'NOCT'), mePets, initPets };
  });
  assert.equal(brokenCheck.r.ok, true);
  assert.equal(brokenCheck.hasMePetObj, true);
  assert.deepEqual(brokenCheck.mePets, ['NOCT']);
  assert.deepEqual(brokenCheck.initPets, ['NOCT']);

  // 5) 太陽系遠景故事解鎖檢查：Day 4 前環/月鎖定；Day 4 後解鎖且自由模式不受限
  await g.page.evaluate(() => { toMenu(); openStoryCosmos(); });
  await g.page.waitForFunction(() => document.querySelector('#cosmos') && $('#cosmos').dataset.phase === 'idle', null, { timeout: T(10000) });
  const preUnlock = await g.page.evaluate(() => ({
    state: cosmos.getStoryState(),
    ringLocked: $('.cosmos-body[data-body="ring"]').classList.contains('is-locked'),
    moonLocked: $('.cosmos-body[data-body="moon"]').classList.contains('is-locked'),
    hasBackBtn: !!$('#cosmosStoryBack') && !$('#cosmosStoryBack').hidden,
  }));
  assert.equal(preUnlock.state.mode, 'story');
  assert.deepEqual(preUnlock.state.unlocked, ['earth']);
  assert.equal(preUnlock.ringLocked, true, 'Day 4 前戴森環在故事遠景必須鎖定');
  assert.equal(preUnlock.moonLocked, true, 'Day 4 前月球在故事遠景必須鎖定');
  assert.equal(preUnlock.hasBackBtn, true, '故事遠景應顯示返回桌面按鈕');
  await g.page.evaluate(() => { cosmos.pick(1); });
  assert.equal(await g.page.evaluate(() => $('#cosmos').dataset.phase), 'idle', '點選鎖定的戴森環不得離開遠景');
  assert.match(await g.page.locator('#cosmosStoryMsg').innerText(), /尚未解鎖/);
  await g.page.click('#cosmosStoryBack');
  await g.page.waitForFunction(() => $('#cosmos').dataset.phase === 'closed', null, { timeout: T(5000) });

  // 模擬 Day 4 結算解鎖 ring + moon
  await g.page.evaluate(() => {
    let st = BA.story.normalize({ day: 4, power: 3 });
    st = BA.story.markCompared(st).state;
    st = BA.story.linkRedString(st).state;
    st = BA.story.pickTactic(st, 'A').state;
    profile.story = BA.story.resolveStrike(st, 'S').state;
    save();
    openStoryCosmos();
  });
  await g.page.waitForFunction(() => document.querySelector('#cosmos') && $('#cosmos').dataset.phase === 'idle', null, { timeout: T(10000) });
  const postUnlock = await g.page.evaluate(() => ({
    state: cosmos.getStoryState(),
    ringLocked: $('.cosmos-body[data-body="ring"]').classList.contains('is-locked'),
    moonLocked: $('.cosmos-body[data-body="moon"]').classList.contains('is-locked'),
  }));
  assert.deepEqual(postUnlock.state.unlocked, ['earth', 'ring', 'moon']);
  assert.equal(postUnlock.ringLocked, false, 'Day 4 後戴森環必須解鎖');
  assert.equal(postUnlock.moonLocked, false, 'Day 4 後月球必須解鎖');
  await g.page.locator('.cosmos-body[data-body="ring"]').dispatchEvent('click');
  await g.page.waitForFunction(() => $('#cosmos').dataset.phase === 'closed', null, { timeout: T(15000) });
  assert.equal(await g.page.evaluate(() => profile.theme), 'neon', '解鎖後點選戴森環應切至霓虹場景');

  // 自由模式開遠景仍可自由切回任一天體且維持零文字
  await g.page.evaluate(() => openCosmos(true));
  await g.page.waitForFunction(() => document.querySelector('#cosmos') && $('#cosmos').dataset.phase === 'idle', null, { timeout: T(10000) });
  assert.equal(await g.page.evaluate(() => cosmos.getStoryState().mode), 'free');
  assert.equal(await g.page.evaluate(() => $('.cosmos-body[data-body="moon"]').classList.contains('is-locked')), false);
  assert.equal(await g.page.evaluate(() => $('#cosmos').innerText.trim()), '', '自由模式太陽系遠景不得出現任何文字節點');
  await g.page.evaluate(() => cosmos.close());

  assert.equal(g.errors.length, 0, `頁面不應出現錯誤:\n${g.errors.join('\n')}`);

  console.log('PASS story-bridge Day1 desk->match->finish->desk + isolation + replay + saveguard + broken-belief + cosmos-unlock');
} finally {
  await g.close();
}
