// W46 index.html 故事模式轉譯橋接與存檔相容性 Playwright 端對端驗證
// 驗證：#mStory 維持隱藏、startStoryMatch 注入開局參數、與自由模式天賦／等級／金幣／勝場／最高分完全隔離、
//       real match -> finishStory() -> profile.story 回寫＋saveguard v2 存檔跨 reload、BA.replaySolo 逐位元一致、
//       已斷線信念（broken）不帶入真實引擎、cfgHash 零變動。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  // 1) 驗證 #mStory 維持 W32 尚未開放狀態（未掛點擊事件，且不影響 #mStory 原規則）、模組載入完整、記下 cfgHash 基準
  const initCheck = await g.page.evaluate(() => {
    const el = document.getElementById('mStory');
    return {
      mStoryDisplay: getComputedStyle(el).display,
      mStoryAria: el.getAttribute('aria-label'),
      hasStory: !!(window.BA && BA.story && BA.MISSIONS && BA.MISSIONS.earth),
      cfg: BA.cfgHash(),
    };
  });
  assert.equal(initCheck.mStoryDisplay, 'block', 'dystopia 主題下 #mStory 海報應維持 W32 既有顯示狀態');
  assert.equal(initCheck.mStoryAria, '線索（尚未開放）', '#mStory 尚未掛接故事桌面 UI');
  assert.equal(initCheck.hasStory, true, 'index.html 必須已載入 BA.story 與 BA.MISSIONS.earth');

  // 2) 預塞自由模式進度（金幣／勝場／等級／分支／天賦），啟動 Day 1 故事局並驗證完全隔離 + 參數注入
  const started = await g.page.evaluate(() => {
    localStorage.clear();
    profile = freshProfile();
    profile.coins = 500;
    profile.wins = 20;
    profile.cardLevels = { FORESIGHT: 3 };
    profile.cardBranches = { FORESIGHT: 'A' };
    profile.talents = BA.talentNorm({ flow: 3, tech: 2 });
    profile.bestScores = {};
    profile.bestByLevel = {};
    save();

    let st = BA.story.freshState('earth');
    st = BA.story.markCompared(st).state;
    st = BA.story.linkRedString(st).state;
    st = BA.story.pickTactic(st, 'C').state;
    st = BA.story.performPrep(st, 'radio').state;
    st = BA.story.performPrep(st, 'objD').state;

    const r = startStoryMatch({ state: st, chartId: 'practice', seed: 777 });
    const snap = r.ok ? {
      energy: ME().energy,
      winMs: match.world.rhythm && match.world.rhythm.winMs,
      growth: runInit.growth,
      levels: runInit.levels,
      branches: runInit.branches,
      pets: (runInit.pets || []).map((p) => ({ id: p.id, level: p.level })),
      mePets: (ME().pets || []).map((p) => p.id),
    } : null;

    if (r.ok) {
      window.__storySlapper = setInterval(() => {
        for (const t of tracks) if (match.cardIsTarget(SD(t).tops[t.id], SD(t).prevs[t.id])) slap(t);
      }, 100);
    }
    return { r, snap };
  });

  assert.equal(started.r.ok, true, 'startStoryMatch 應成功啟動故事局');
  assert.equal(started.snap.energy, 60, '短波能量加成應真實注入 ME().energy');
  assert.equal(started.snap.winMs, 140, '老周便條踩拍窗加成應真實注入 match.world.rhythm.winMs');
  assert.equal(started.snap.growth.energyMax, 0, '故事局不得混入自由模式 BA.growthFor');
  assert.deepEqual(started.snap.levels, {}, '故事局不得混入自由模式 profile.cardLevels');
  assert.deepEqual(started.snap.branches, {}, '故事局不得混入自由模式 profile.cardBranches');
  assert.equal(started.snap.growth.talent.ironWall, true);
  assert.equal(started.snap.growth.talent.comboGuard, true);
  assert.ok(Math.abs(started.snap.growth.talent.flowMult - 0.40) < 1e-9, '路線 C + 老周協同倍率 0.40 應生效');
  assert.deepEqual(started.snap.pets, [{ id: 'LUME', level: 1 }, { id: 'NOCT', level: 1 }]);
  assert.deepEqual(started.snap.mePets, ['LUME', 'NOCT']);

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
  assert.equal(afterMatch.story.day, 2, 'Day 1 結束後應推進至 Day 2');
  assert.equal(afterMatch.story.power, 3, '隔日必須恢復滿 3 格夜班時段');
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
  assert.equal(g.errors.length, 0, `頁面不應出現錯誤:\n${g.errors.join('\n')}`);

  console.log('PASS story-bridge Day1 match + isolation + replay + saveguard reload + broken-belief filter');
} finally {
  await g.close();
}
