// 試作錄影：用系統 Chrome 開試作頁，CDP screencast 逐格存 jpg ＋ ffconcat 清單（依實際時間戳），再交給 ffmpeg 合成。
// 用法（先 `npm run dev` 或 launch.json 的 font-specimen 在 8010 埠起伺服器）：
//   node prototypes/opening-camera/rec.mjs <輸出資料夾> [秒數=80] [網址]
//   cd <輸出資料夾> && ffmpeg -f concat -safe 0 -i list.txt -vf "fps=30,format=yuv420p" -c:v libx264 -crf 24 out.mp4
// 注意：只錄畫面不錄聲音。要聽音效，用 Chrome 直接開頁面，或另用 tab capture 錄音。
// 無頭軟體繪圖，一般幀距 0.05～0.07 秒；>0.1 秒的間隔才算真的卡頓（看 list.txt 的 duration）。
import { chromium } from 'playwright';
import fs from 'node:fs';

const dir = process.argv[2];
if (!dir) { console.error('用法：node rec.mjs <輸出資料夾> [秒數] [網址]'); process.exit(1); }
const secs = Number(process.argv[3] || 80);
const url = process.argv[4] || 'http://localhost:8010/prototypes/opening-camera/index.html';

fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROMIUM || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--autoplay-policy=no-user-gesture-required'],
});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async f => {
  frames.push({ t: f.metadata.timestamp, data: f.data });
  await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
});
await page.goto(url);
await page.addStyleTag({ content: '#hud{display:none}' });
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 85, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
await page.waitForTimeout(secs * 1000);
await cdp.send('Page.stopScreencast');

let list = 'ffconcat version 1.0\n';
frames.forEach((f, i) => {
  const name = `f${String(i).padStart(5, '0')}.jpg`;
  fs.writeFileSync(`${dir}/${name}`, Buffer.from(f.data, 'base64'));
  const d = i + 1 < frames.length ? frames[i + 1].t - f.t : 0.1;
  list += `file ${name}\nduration ${d.toFixed(4)}\n`;
});
fs.writeFileSync(`${dir}/list.txt`, list);
console.log('frames', frames.length, 'span', (frames.at(-1).t - frames[0].t).toFixed(1));
await browser.close();
