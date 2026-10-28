// B7②（無法重現的佐證＋護欄）：模擬試玩回報「收藏／詳情頁快速雙擊裝備／卸下，SFX 疊在一起爆音」。
// 實測：這兩頁的裝備／卸下（以及主選單 #petEquip）沒有任何 UI 音效——不建 Oscillator／BufferSource、不 play() 任何媒體，
// 選單 BGM 只在 #menu 播。這支測試把「現況」釘住：桌機＋手機，兩隻搭檔交替快速雙擊（收藏卡片、詳情頁 #pdEquip，含進化動畫中），
// ① 同時在響的 UI 音源 ≤ 1（現況 0；之後若加裝備音效，需自帶限音／打斷前一個，這裡會擋住疊音）
// ② 狀態不掉：每次點擊都切換一次（雙擊＝切換兩次）；最後 profile.pet、按鈕文字／aria-pressed、存檔一致
// 用法：node tests/browser/pet-equip-sfx.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const AUDIO_PROBE = () => {
  const C = window.__aud = { started: 0, live: 0, maxLive: 0, media: 0 };
  const B = BaseAudioContext.prototype, S = AudioScheduledSourceNode.prototype;
  const st = S.start;
  S.start = function () {
    if (!(this instanceof ConstantSourceNode)) { // initAudio 的靜音常駐輸入不算
      C.started++; C.live++; C.maxLive = Math.max(C.maxLive, C.live);
      this.addEventListener('ended', () => { C.live--; });
    }
    return st.apply(this, arguments);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { C.media++; return play.apply(this, arguments); };
  void B;
};

async function run(name, viewport) {
  const g = await launchGame(viewport, { beforeGoto: (page) => page.addInitScript(AUDIO_PROBE) });
  const { page, errors } = g;
  try {
    await page.evaluate(() => {
      localStorage.clear(); profile = freshProfile();
      Object.assign(profile, { starter: true, tut1: true, tut2: true, owned: { FORESIGHT: 1 }, loadout: ['FORESIGHT'], wins: 6,
        pets: { LUME: true, NOCT: true }, pet: 'LUME', petBond: { LUME: 9, NOCT: 4 } });
      save(); initAudio(); audio.ctx.resume(); renderBuild(); show('#build'); document.querySelector('#petDexBtn').click();
    });
    await page.waitForFunction(() => !document.querySelector('#petDex').hidden);
    const base = await page.evaluate(() => ({ ...__aud }));
    const btn = (id) => `#petDexGrid .pet-dex-card[data-pet="${id}"] .cta button`;
    // 收藏頁：雙擊＝兩次切換，回到原狀；兩隻交替
    for (let i = 0; i < 6; i++) {
      const id = i % 2 ? 'NOCT' : 'LUME';
      const before = await page.evaluate(() => profile.pet);
      const tog = (p) => (p === id ? null : id);
      await page.dblclick(btn(id), { delay: 15 });
      assert.equal(await page.evaluate(() => profile.pet), tog(tog(before)), `${name}: 收藏頁雙擊 ${id} 應切換兩次（${before}→${tog(before)}→${tog(tog(before))}）`);
    }
    // 單擊交替：NOCT → LUME → NOCT（每次都要生效）
    for (const id of ['NOCT', 'LUME', 'NOCT']) {
      await page.click(btn(id));
      assert.equal(await page.evaluate(() => profile.pet), id, `${name}: 收藏頁點 ${id} 後應裝備 ${id}`);
    }
    // 詳情頁（進化動畫播放中＋播完後）：快速雙擊／連點
    await page.evaluate(() => document.querySelector('#petDexGrid .pet-dex-card[data-pet="LUME"] button.pet-dex-name').click());
    await page.waitForFunction(() => !document.querySelector('#petDetail').hidden);
    for (let i = 0; i < 4; i++) await page.dblclick('#pdEquip', { delay: 15 });
    await page.waitForTimeout(2000);
    for (let i = 0; i < 3; i++) await page.click('#pdEquip', { delay: 10 }); // 奇數次：NOCT → LUME
    const end = await page.evaluate(() => ({ pet: profile.pet,
      text: document.querySelector('#pdEquip').textContent, pressed: document.querySelector('#pdEquip').getAttribute('aria-pressed'), aud: { ...__aud } }));
    assert.equal(end.pet, 'LUME', `${name}: 詳情頁連點 3 次（NOCT→LUME）後應裝備 LUME`);
    assert.equal(end.text, '卸下'); assert.equal(end.pressed, 'true');
    await page.waitForTimeout(400); // 讓可能的音源播完（ended）
    const aud = await page.evaluate(() => ({ ...__aud }));
    assert.ok(aud.maxLive - base.maxLive <= 1 && aud.maxLive <= 1, `${name}: 同時在響的 UI 音源 ${aud.maxLive}（應 ≤ 1）`);
    assert.equal(aud.media - base.media, 0, `${name}: 裝備／卸下不應播放媒體`);
    assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
    console.log(`PASS pet-equip-sfx ${name}: 裝備／卸下新建音源 ${aud.started - base.started} 個、同時最多 ${aud.maxLive}、媒體 ${aud.media - base.media}；狀態切換正確`);
  } finally {
    await g.close();
  }
}

await run('desktop', DESKTOP);
await run('mobile', MOBILE);
