// Song select screen: 3D carousel, theme background, flow into build -> match. Desktop + mobile.
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, MOBILE } from './helpers.mjs';

const SETUP = () => {
  profile.tut1 = true; profile.tut2 = true; profile.starter = true;
  profile.owned = { FOG: 1 }; profile.loadout = ['FOG'];
  // W15 Q-T5：沒選過曲時預設＝新手推薦第一首（newbie-curve.mjs 測）；這裡固定從第一張卡 full 開始，沿用原本的版面斷言
  profile.bestScores = { full: 4820 }; profile.lastSong = 'full';
  profile.novaLevel = 'normal'; // 舊格式 bestScores 視為 normal 成績；新存檔預設 easy（W15 Q-T6），這裡明確用 normal
  save(); setTheme('neon'); renderMenu(); // 3D 輪播是霓虹／靜謐的畫法；地球（躁動）的掛繩在 songselect-earth.mjs 測
};
const sel = (page) => page.evaluate(() => [...document.querySelectorAll('#songSelect .song-card')].findIndex((c) => c.getAttribute('aria-selected') === 'true'));
const visibleCards = (page) => page.evaluate(() => [...document.querySelectorAll('#songSelect .song-card')].filter((c) => {
  const s = getComputedStyle(c); const r = c.getBoundingClientRect();
  return s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.05 && r.width > 0;
}).length);
const tf = (page) => page.evaluate(() => [...document.querySelectorAll('#songSelect .song-card')].map((c) => getComputedStyle(c).transform));
const has3d = (t) => t.startsWith('matrix3d');
const m3 = (t) => t.slice(9, -1).split(',').map(Number); // matrix3d(a..p)
// Wait until the card transitions have ended: no running animations and two consecutive equal transform reads (5 s cap).
async function settle(page, timeout = 5000) {
  const read = () => page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => {
    const t = [...document.querySelectorAll('#songSelect .song-card')].map((c) => { const s = getComputedStyle(c); return s.transform + '|' + s.opacity; }).join(';');
    res({ t, running: document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState === 'running' && a.effect.target && a.effect.target.closest && a.effect.target.closest('.song-card')).length });
  }))));
  const end = Date.now() + timeout; let prev = null;
  while (Date.now() < end) { const cur = await read(); if (cur.running === 0 && cur.t === prev) return; prev = cur.t; await page.waitForTimeout(60); }
  throw new Error('card transform did not settle');
}
async function open(page) { await page.evaluate(SETUP); await page.click('#mMatch'); await page.waitForSelector('#songSelect:not([hidden])'); await settle(page); }

async function suite(label, viewport) {
  const g = await launchGame(viewport);
  const { page } = g;
  try {
    await page.evaluate(() => localStorage.clear()); await page.reload();
    await open(page);
    // cards
    const cards = await page.evaluate(() => [...document.querySelectorAll('#songSelect .song-card')].map((c) => c.dataset.id));
    assert.deepEqual(cards, ['full', 'night', 'overclock', 'redline', 'echo', 'goal', 'tempest', 'shells', 'equator', 'abyssal', 'neural', 'kiminokoe', 'haneul', 'yaiba', 'revenger', 'energetic'], label + ' sixteen cards, no practice');
    assert.equal(await page.evaluate(() => document.querySelector('#ssList').getAttribute('role')), 'listbox');
    assert.equal(await page.evaluate(() => document.querySelector('.song-card').getAttribute('role')), 'option');
    assert.equal(await sel(page), 0);
    const info = await page.evaluate(() => { const c = document.querySelector('.song-card[aria-selected="true"]'); return { t: c.querySelector('.sc-title').textContent, s: c.querySelector('.sc-stars').textContent, d: c.querySelector('.sc-dur').textContent, b: c.querySelector('.sc-best').textContent, svg: !!c.querySelector('.sc-cover svg') }; });
    const full = await page.evaluate(() => { const c = chartById('full'); return { t: c.meta.title, n: c.meta.difficulty, d: BA.formatDuration(BA.chartDuration(c)) }; });
    assert.ok(info.t.includes(full.t)); assert.ok(info.s.startsWith('★'.repeat(full.n)));
    assert.equal([...info.s].length, 5); assert.ok(info.d.includes(full.d)); assert.ok(info.b.includes('4,820')); assert.ok(info.svg, 'cover svg');
    const other = await page.evaluate(() => document.querySelectorAll('.song-card')[1].querySelector('.sc-best').textContent);
    assert.ok(other.includes('—'), 'no record shows dash');
    // arrow key moves selection + theme vars
    const bg0 = await page.evaluate(() => getComputedStyle(document.querySelector('#songSelect')).getPropertyValue('--ss-a').trim());
    await page.keyboard.press('ArrowRight');
    assert.equal(await sel(page), 1);
    const th = await page.evaluate(() => ({ v: document.querySelector('#songSelect').style.getPropertyValue('--ss-a').trim(), p: chartById('night').meta.theme.primary }));
    assert.equal(th.v.toLowerCase(), th.p.toLowerCase()); assert.notEqual(th.v.toLowerCase(), bg0.toLowerCase());
    await page.keyboard.press('ArrowLeft'); assert.equal(await sel(page), 0);
    // click another card (narrow: only selected card is visible, so use the next button path instead)
    if (viewport.width >= 520) { await page.locator('.song-card').nth(1).click(); assert.equal(await sel(page), 1); await settle(page); await page.locator('.song-card').nth(2).click(); assert.equal(await sel(page), 2); }
    else { await page.click('#ssNext'); await page.click('#ssNext'); assert.equal(await sel(page), 2); }
    // transform: 3D tilt in normal mode
    await settle(page);
    await page.keyboard.press('ArrowLeft'); await settle(page);
    const t = await tf(page);
    assert.ok(has3d(t[0]) && has3d(t[2]), label + ' selected+neighbour have 3D transform: ' + t.join(' | '));
    assert.ok(Math.abs(m3(t[2])[2]) > 0.2, 'neighbour rotated about Y (m13 != 0) ' + t.join(' | '));
    assert.ok(m3(t[1])[0] > 1.1, 'selected card scaled up');
    // visible cards
    const vis = await visibleCards(page);
    if (viewport.width < 520) assert.equal(vis, 1, 'narrow: single card'); else assert.ok(vis >= 2);
    // Esc -> menu
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => [!document.querySelector('#menu').hidden, document.querySelector('#songSelect').hidden]).then((a) => a.join()), 'true,true');
    // pick night and flow
    await page.click('#mMatch'); await page.waitForTimeout(300);
    await page.keyboard.press('ArrowRight'); await page.click('#ssConfirm');
    const nightTitle = await page.evaluate(() => chartById('night').meta.title);
    assert.equal(await page.evaluate(() => !document.querySelector('#build').hidden), true);
    assert.ok((await page.textContent('#build')).includes(nightTitle), 'build screen shows song title');
    assert.ok((await page.textContent('#goalList')).includes((await page.evaluate(() => goalFor(chartById('night')).score.toLocaleString('en-US')))));
    await page.click('#btnStart');
    assert.equal(await page.evaluate(() => state.chartId), 'night');
    assert.equal(await page.evaluate(() => profile.lastSong), 'night');
    // preselect next time
    await page.evaluate(() => { state.running = false; state.playing = false; toMenu(); });
    await page.click('#mMatch'); await page.waitForTimeout(200);
    assert.equal(await sel(page), 1, 'lastSong preselected');
    // swipe
    await page.keyboard.press('Escape');
    await page.click('#mMatch'); await page.waitForTimeout(200);
    const box = await page.locator('#ssStage').boundingBox();
    const y = box.y + box.height / 2, x = box.x + box.width / 2;
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 120, y, { steps: 4 }); await page.mouse.up();
    assert.equal(await sel(page), 2, 'swipe left -> next');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(g.errors, [], label + ' no errors');
    console.log('PASS ' + label);
  } finally { await g.close(); }
}
await suite('desktop', DESKTOP);
await suite('mobile', MOBILE);

// reduced motion
{
  const g = await launchGame(DESKTOP, { beforeGoto: (p) => p.emulateMedia({ reducedMotion: 'reduce' }) });
  try {
    assert.equal(await g.page.evaluate(() => REDUCED), true);
    await open(g.page);
    await g.page.keyboard.press('ArrowRight'); await settle(g.page);
    const t = await tf(g.page);
    for (const x of t) {
      if (x === 'none') continue;
      assert.ok(!has3d(x), 'reduced: no 3D transform ' + x);
      const [a, b, c, d] = x.slice(7, -1).split(',').map(Number);
      assert.ok(Math.abs(a - 1) < 1e-6 && Math.abs(d - 1) < 1e-6 && Math.abs(b) < 1e-6 && Math.abs(c) < 1e-6, 'reduced: no scale/rotate ' + x);
    }
    const tp = await g.page.evaluate(() => getComputedStyle(document.querySelector('.song-card')).transitionProperty);
    assert.ok(!tp.includes('transform') && !tp.includes('all'), 'reduced: only opacity transitions: ' + tp);
    assert.deepEqual(g.errors, []);
    console.log('PASS reduced');
  } finally { await g.close(); }
}

// 1 song, 8 songs, 0 songs
async function withSongs(n, fn, viewport = DESKTOP) {
  const g = await launchGame(viewport);
  try {
    await g.page.evaluate(SETUP);
    await g.page.evaluate((n) => {
      const base = chartById('full');
      const files = [];
      for (let i = 0; i < n; i++) {
        const c = structuredClone(base); c.id = 'gen' + i; c.meta.title = '假曲 ' + i + ' 很長很長很長很長很長很長很長很長很長很長的曲名';
        CHART_OK[c.id] = c; files.push(c.id + '.js');
      }
      BA.manifest = files;
    }, n);
    await g.page.click('#mMatch'); await g.page.waitForSelector('#songSelect:not([hidden])'); await settle(g.page);
    await fn(g.page);
    assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
}
await withSongs(1, async (page) => {
  assert.equal(await page.locator('.song-card').count(), 1);
  assert.equal(await page.isDisabled('#ssPrev'), true); assert.equal(await page.isDisabled('#ssNext'), true);
  assert.equal(await page.isDisabled('#ssConfirm'), false);
  assert.equal(await visibleCards(page), 1);
});
console.log('PASS one song');
for (const vp of [DESKTOP, MOBILE]) {
  await withSongs(8, async (page) => {
    for (let i = 1; i < 8; i++) { await page.keyboard.press('ArrowRight'); assert.equal(await sel(page), i); }
    await page.keyboard.press('ArrowRight'); assert.equal(await sel(page), 7, 'clamped at end');
    await settle(page);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'no page overflow');
    const r = await page.evaluate(() => { const c = document.querySelector('.song-card[aria-selected="true"]').getBoundingClientRect(); return [c.left, c.right, innerWidth]; });
    assert.ok(r[0] >= 0 && r[1] <= r[2], 'selected card inside viewport ' + r);
    const ov = await page.evaluate(() => { const t = document.querySelector('.song-card[aria-selected="true"] .sc-title'); return t.scrollHeight <= t.clientHeight + 40 && t.getBoundingClientRect().right <= document.querySelector('.song-card[aria-selected="true"]').getBoundingClientRect().right + 1; });
    assert.ok(ov, 'long title clipped inside card');
  }, vp);
}
console.log('PASS eight songs');
await withSongs(0, async (page) => {
  assert.ok((await page.textContent('#songSelect')).includes('沒有可玩的曲目'));
  assert.equal(await page.isDisabled('#ssConfirm'), true);
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.querySelector('#build').hidden), true);
});
console.log('PASS empty');

// meta.cover: image used when set, generated SVG otherwise, SVG fallback on image error
{
  const g = await launchGame(DESKTOP);
  try {
    const DATA = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="15"><rect width="24" height="15" fill="red"/></svg>');
    await g.page.evaluate(SETUP);
    await g.page.evaluate((DATA) => {
      const base = chartById('full');
      const mk = (id, cover) => { const c = structuredClone(base); c.id = id; c.meta.title = id; if (cover) c.meta.cover = cover; CHART_OK[id] = c; return id + '.js'; };
      BA.manifest = [mk('cvdata', DATA), mk('cvnone'), mk('cvbad', 'covers/does-not-exist.png')];
    }, DATA);
    await g.page.click('#mMatch'); await g.page.waitForSelector('#songSelect:not([hidden])');
    const card = (i) => g.page.evaluate((i) => { const c = document.querySelectorAll('.song-card')[i].querySelector('.sc-cover'); const im = c.querySelector('img'); return { img: im ? im.getAttribute('src') : null, alt: im ? im.alt : null, svg: !!c.querySelector('svg') }; }, i);
    const poll = async (i, pred) => { const end = Date.now() + 5000; let r; while (Date.now() < end) { r = await card(i); if (pred(r)) return r; await g.page.waitForTimeout(50); } throw new Error('cover state not reached: ' + JSON.stringify(r)); };
    const a = await poll(0, (r) => r.img);
    assert.equal(a.img, DATA); assert.equal(a.alt, 'cvdata'); assert.equal(a.svg, false, 'cover image replaces generated svg');
    const b = await card(1); assert.equal(b.img, null); assert.equal(b.svg, true, 'no cover -> generated svg');
    const c = await poll(2, (r) => r.svg && !r.img);
    assert.equal(c.svg, true, 'broken cover falls back to svg');
    assert.deepEqual(g.errors.filter((e) => e.startsWith('pageerror')), []);
    console.log('PASS cover');
  } finally { await g.close(); }
}
