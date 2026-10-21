import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const GAME_URL = pathToFileURL(path.join(root, 'index.html')).href;
export const DESKTOP = { width: 1280, height: 800 };
export const MOBILE = { width: 390, height: 780 };

export async function launchGame(viewport = DESKTOP, { beforeGoto, contextOptions, url } = {}) {
  // --disable-audio-output: Chromium uses a fake output stream, so the AudioContext clock advances
  // even when the host audio device is busy/stuck (observed: ctx.currentTime frozen while 'running').
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
  const context = await browser.newContext({ viewport, ...contextOptions });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  // index.html wraps its script in an IIFE, so state/tracks/slap/... are not reachable from
  // page.evaluate. Serve a copy with the wrapper removed (top-level const/let become reachable
  // by bare name). index.html on disk is untouched; no-ops if the wrapper is ever removed.
  const gameUrl = url || GAME_URL; // 可選：改走 http（例如 track-buffer.mjs 的本機靜態伺服器）
  await page.route(gameUrl, (route) => {
    let html = fs.readFileSync(fileURLToPath(GAME_URL), 'utf8');
    html = html.replace("<script>\n(() => {\n'use strict';", "<script>\n'use strict';");
    html = html.replace('\n})();\n</script>', '\n</script>');
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
  });
  if (beforeGoto) await beforeGoto(page);
  await page.goto(gameUrl);
  return { page, context, browser, errors, close: async () => { await context.close(); await browser.close(); } };
}

// 首頁機能牌組（#homeDeck）收合時三張卡疊放，下層卡被上層遮住：照真人流程先 hover 牌組展開成扇形，等定位後再點。
export async function clickHomeCard(page, sel) {
  if (await page.evaluate(() => matchMedia('(max-width: 680px)').matches)) return page.click(sel); // 窄螢幕三張並排，直接點
  await page.hover('#homeDeck', { position: { x: 30, y: 60 } });
  await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open')
    && [...document.querySelectorAll('#homeDeck > .sub-btn')].every((c) => !c.getAnimations().some((a) => a.transitionProperty === 'transform')), null, { timeout: 10000 });
  await page.click(sel);
}
