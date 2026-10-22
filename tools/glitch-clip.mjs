// 錄 dystopia glitch 短片＋截圖：node tools/glitch-clip.mjs <repoRoot> <menu|game> <out.webm> [out.png]
import path from 'node:path'; import fs from 'node:fs'; import { pathToFileURL } from 'node:url';
const [root, mode, outWebm, outPng] = process.argv.slice(2);
const { launchGame } = await import(pathToFileURL(path.join(root, 'tests/browser/helpers.mjs')).href);
const dir = fs.mkdtempSync('/tmp/gclip-');
const vp = { width: 960, height: 600 };
const g = await launchGame(vp, { contextOptions: { recordVideo: { dir, size: vp } } }); const { page } = g;
await page.evaluate(() => setTheme('dystopia')); await page.waitForTimeout(1200);
if (mode === 'game') await page.evaluate(async () => { profile.loadout = ['FOG']; startMatch('echo');
  while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 1.5)) await new Promise((r) => setTimeout(r, 10)); });
await page.waitForTimeout(800);
for (let i = 0; i < 3; i++) { await page.evaluate(() => bg3d._glitch.trigger(900)); await page.waitForTimeout(250);
  if (i === 1 && outPng) { await page.evaluate(() => bg3d._glitch.force(1)); await page.waitForTimeout(120); await page.screenshot({ path: outPng }); }
  await page.waitForTimeout(1100); }
const v = page.video(); await g.close(); fs.copyFileSync(await v.path(), outWebm); console.log('saved', outWebm, outPng || '');
