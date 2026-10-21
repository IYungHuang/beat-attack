import { launchGame, DESKTOP } from '../tests/browser/helpers.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const assetsDir = path.join(rootDir, 'assets');
const targetVideo = path.join(assetsDir, 'demo.webm');

if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function record() {
  console.log('[record-demo] Launching browser...');
  const g = await launchGame(DESKTOP, {
    contextOptions: {
      recordVideo: {
        dir: assetsDir,
        size: { width: 1280, height: 720 },
      },
    },
  });

  const { page, context } = g;

  try {
    // 1. 初始化頁面
    await page.evaluate(() => {
      localStorage.clear();
      // 載入練習曲目並啟動對戰/教程視角
      stopAll();
      initAudio();
      if (audio.ctx && audio.ctx.state === 'suspended') {
        audio.ctx.resume();
      }
      hideScreens();
      state.mode = 'tut';
      state.kind = 'tut1';
      match.sides[0].loadout = [];
      setSong(PRACTICE_CHART);
      resetRun();
      match.sides[1].on = false;
      resetRival();
      songStart = audio.ctx.currentTime;
      ['A', 'S', 'D'].forEach((k) => {
        trackById(k).active = true;
      });
      applyLayout('SPREAD');
      state.running = true;
      state.playing = true;

      // 注入示範橫幅樣式與 DOM
      const style = document.createElement('style');
      style.id = 'demoStyles';
      style.textContent = `
        #demoBanner {
          position: fixed;
          top: 60px;
          left: 50%;
          transform: translateX(-50%);
          width: min(92%, 840px);
          background: rgba(10, 14, 28, 0.94);
          border: 2px solid #00f0ff;
          box-shadow: 0 0 30px rgba(0, 240, 255, 0.5), inset 0 0 15px rgba(0, 240, 255, 0.2);
          border-radius: 12px;
          padding: 12px 24px;
          color: #fff;
          z-index: 99999;
          text-align: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          pointer-events: none;
          transition: all 0.3s cubic-bezier(0.2, 0.9, 0.3, 1);
        }
        #demoBadge {
          display: inline-block;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: 1.5px;
          padding: 2px 10px;
          border-radius: 999px;
          background: linear-gradient(90deg, #ff3d6e, #ffd34d);
          color: #000;
          text-transform: uppercase;
          margin-bottom: 6px;
        }
        #demoTitle {
          font-size: 20px;
          font-weight: 800;
          color: #ffffff;
          text-shadow: 0 0 12px rgba(255, 255, 255, 0.6);
          margin-bottom: 4px;
        }
        #demoSub {
          font-size: 14px;
          color: #6ee7b7;
          font-weight: 600;
        }
        .key-prompt {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          bottom: 24px;
          padding: 6px 14px;
          background: rgba(0, 0, 0, 0.88);
          border: 2px solid #ffd34d;
          border-radius: 8px;
          color: #ffd34d;
          font-size: 16px;
          font-weight: 800;
          box-shadow: 0 0 16px rgba(255, 211, 77, 0.7);
          animation: promptPulse 0.6s infinite alternate;
          z-index: 1000;
          pointer-events: none;
        }
        @keyframes promptPulse {
          from { transform: translateX(-50%) scale(0.95); opacity: 0.85; }
          to { transform: translateX(-50%) scale(1.08); opacity: 1; }
        }
      `;
      document.head.appendChild(style);

      const banner = document.createElement('div');
      banner.id = 'demoBanner';
      banner.innerHTML = `
        <div id="demoBadge">BEAT ATTACK 核心玩法示範</div>
        <div id="demoTitle">6 大核心機制快速看懂</div>
        <div id="demoSub">免讀文字！掌握雙生、法則、搶拍、疊層、共鳴與避坑</div>
      `;
      document.body.appendChild(banner);

      window.__showDemoStep = (badge, title, sub, border = '#00f0ff') => {
        const b = document.getElementById('demoBanner');
        b.style.borderColor = border;
        b.style.boxShadow = `0 0 30px ${border}80, inset 0 0 15px ${border}33`;
        document.getElementById('demoBadge').textContent = badge;
        document.getElementById('demoTitle').textContent = title;
        document.getElementById('demoSub').textContent = sub;
      };

      window.__showKeyPrompt = (trackId, text) => {
        window.__clearKeyPrompt();
        const t = trackById(trackId);
        if (!t || !t.el) return;
        const kp = document.createElement('div');
        kp.className = 'key-prompt';
        kp.id = 'keyPrompt';
        kp.textContent = text;
        t.el.appendChild(kp);
      };

      window.__clearKeyPrompt = () => {
        const kp = document.getElementById('keyPrompt');
        if (kp) kp.remove();
      };
    });

    console.log('[record-demo] Intro scene...');
    await sleep(2000);

    // ==========================================
    // 概念 1：雙生牌（Twin Cards）
    // ==========================================
    console.log('[record-demo] Concept 1: Twin Cards');
    await page.evaluate(() => {
      window.__showDemoStep(
        '1 / 6 · 雙生牌（TWIN CARDS）',
        '新牌與殘影「同數字」或「同符號」時立即搶拍！',
        '左軌同數字 4，中軌同符號 ▲，按對應軌道搶拍',
        '#00f0ff'
      );
      setLaw(null);
      setLink(false);
      // 擺牌：左軌同數字 4，中軌同符號 ▲，右軌無關牌
      place('A', K(4, 'CYAN', '●'), K(4, 'RED', '★'));
      place('S', K(6, 'GOLD', '▲'), K(2, 'CYAN', '▲'));
      place('D', K(5, 'RED', '◆'), K(8, 'GOLD', '●'));
      window.__showKeyPrompt('A', '👉 同數字 4！按 [ A ]');
    });

    await sleep(1400);

    // 拍擊左軌
    await page.evaluate(() => {
      slap(trackById('A'));
      window.__showKeyPrompt('S', '👉 同符號 ▲！按 [ S ]');
    });

    await sleep(1200);

    // 拍擊中軌
    await page.evaluate(() => {
      slap(trackById('S'));
      window.__clearKeyPrompt();
    });

    await sleep(1000);

    // ==========================================
    // 概念 2：法則牌（Law Cards）
    // ==========================================
    console.log('[record-demo] Concept 2: Law Cards');
    await page.evaluate(() => {
      window.__showDemoStep(
        '2 / 6 · 法則牌（LAW CARDS）',
        '頂部「法則」條件成立時立即搶拍！',
        '當前法則【見 7 即拍】➔ 右軌落下 7 ➔ 按 [ D ] 搶拍！',
        '#ffd34d'
      );
      setLaw('SEVEN');
      const lb = document.getElementById('lawBox');
      lb.classList.add('changed');
      setTimeout(() => lb.classList.remove('changed'), 1500);

      place('D', K(2, 'CYAN', '✚'), K(7, 'GOLD', '◆'));
      window.__showKeyPrompt('D', '👉 見 7 即拍！按 [ D ]');
    });

    await sleep(1400);

    // 拍擊右軌
    await page.evaluate(() => {
      slap(trackById('D'));
      window.__clearKeyPrompt();
    });

    await sleep(1000);

    // ==========================================
    // 概念 3：節奏搶拍（Snap Judgment）
    // ==========================================
    console.log('[record-demo] Concept 3: Snap Judgment');
    await page.evaluate(() => {
      window.__showDemoStep(
        '3 / 6 · 搶拍判定（PERFECT TIMING）',
        '落牌瞬間迅速搶拍！≤300ms 觸發 PERFECT ×1.5！',
        '精準抓準節奏搶拍，連擊 Combo 與分數爆發！',
        '#4dffb0'
      );
      // 中軌落牌
      place('S', K(3, 'CYAN', '★'), K(3, 'RED', '★'));
      trackById('S').top.t0 = audio.ctx.currentTime - 0.12; // 120ms 反應
      window.__showKeyPrompt('S', '⚡ 極速搶拍！按 [ S ]');
    });

    await sleep(800);

    await page.evaluate(() => {
      slap(trackById('S'));
      // 左軌再落牌
      place('A', K(7, 'GOLD', '●'), K(7, 'CYAN', '●'));
      trackById('A').top.t0 = audio.ctx.currentTime - 0.15; // 150ms 反應
      window.__showKeyPrompt('A', '⚡ PERFECT 連擊！按 [ A ]');
    });

    await sleep(800);

    await page.evaluate(() => {
      slap(trackById('A'));
      window.__clearKeyPrompt();
    });

    await sleep(1000);

    // ==========================================
    // 概念 4：疊樂器層（Audio Layers）
    // ==========================================
    console.log('[record-demo] Concept 4: Audio Layers');
    await page.evaluate(async () => {
      window.__showDemoStep(
        '4 / 6 · 疊樂器層（AUDIO LAYERS）',
        '累積連擊點亮樂器層！堆疊 1~5 層完整編曲！',
        '注意右上角 HUD 燈號：維持 Combo 逐層解鎖全編制音軌！',
        '#a78bfa'
      );

      // 連續模擬推進 combo 與層數
      const steps = [
        { combo: 5, text: 'Combo 5 ➔ 解鎖 Layer 2' },
        { combo: 10, text: 'Combo 10 ➔ 解鎖 Layer 3' },
        { combo: 15, text: 'Combo 15 ➔ 解鎖 Layer 4' },
        { combo: 20, text: 'Combo 20 ➔ 解鎖 Layer 5 全配器！' },
      ];

      for (const s of steps) {
        match.sides[0].combo = s.combo;
        match.sides[0].hits += 3;
        match.sides[0].score += 800;
        fireFeedback('layerUp');
        syncLayers();
        updateHud();
      }
    });

    await sleep(2400);

    // ==========================================
    // 概念 5：跨軌共鳴（Cross-track Resonance）
    // ==========================================
    console.log('[record-demo] Concept 5: Cross-track Resonance');
    await page.evaluate(() => {
      window.__showDemoStep(
        '5 / 6 · 跨軌共鳴（RESONANCE）',
        '金色電弧連線！三軌總和 = 10 或同色，按 [ Space ]！',
        'A 軌 2 + S 軌 3 + D 軌 5 = 10 ➔ 按 [ Space ] 發動大共鳴！',
        '#ffd34d'
      );
      setLink(true);
      place('A', K(7, 'GOLD', '●'), K(2, 'CYAN', '★'));
      place('S', K(1, 'RED', '◆'), K(3, 'GOLD', '▲'));
      place('D', K(9, 'CYAN', '✚'), K(5, 'RED', '●'));
      // 底部共鳴鈕提示
      const hb = document.getElementById('btnHarmony');
      hb.classList.add('live');
    });

    await sleep(1500);

    // 發動共鳴
    await page.evaluate(() => {
      harmony();
    });

    await sleep(1500);

    // ==========================================
    // 概念 6：失誤抽層（Mistake Penalties）
    // ==========================================
    console.log('[record-demo] Concept 6: Mistake Penalties');
    await page.evaluate(() => {
      setLink(false);
      window.__showDemoStep(
        '6 / 6 · 失誤抽層（MISTAKE PENALTIES）',
        '誤拍或踩陷阱：Combo 歸零，樂器層會被抽掉！',
        '⚠️ 閃爍故障牌是陷阱！踩中將扣分、中斷連擊並抽掉音軌！',
        '#ff3d6e'
      );
      // 中軌放陷阱
      place('S', K(8, 'CYAN', '●'), K(8, 'RED', '★', { trap: true }));
      window.__showKeyPrompt('S', '⚠️ 這是陷阱！誤拍會遭受懲罰！');
    });

    await sleep(1500);

    // 模擬誤踩陷阱
    await page.evaluate(() => {
      slap(trackById('S'));
      window.__clearKeyPrompt();
    });

    await sleep(1500);

    // ==========================================
    // 結尾總結
    // ==========================================
    console.log('[record-demo] Ending scene...');
    await page.evaluate(() => {
      window.__showDemoStep(
        '✨ 6 大核心機制掌握完畢',
        '雙生 · 法則 · 搶拍 · 疊層 · 共鳴 · 避坑',
        '準備好開啟對戰，前往挑戰 AI 對手 NOVA！',
        '#00f0ff'
      );
    });

    await sleep(2200);

    console.log('[record-demo] Recording complete, finalizing video...');
    const video = page.video();
    const rawVideoPath = await video.path();

    await g.close();

    // 將 Playwright 產出的隨機檔名 webm 重命名為 targetVideo
    if (fs.existsSync(rawVideoPath)) {
      if (fs.existsSync(targetVideo)) {
        fs.unlinkSync(targetVideo);
      }
      fs.renameSync(rawVideoPath, targetVideo);
      const sizeMB = (fs.statSync(targetVideo).size / 1024 / 1024).toFixed(2);
      console.log(`[record-demo] Video successfully saved to ${targetVideo} (${sizeMB} MB)`);
    } else {
      throw new Error(`Video file not found at ${rawVideoPath}`);
    }
  } catch (err) {
    await g.close();
    throw err;
  }
}

record().catch((err) => {
  console.error('[record-demo] Error:', err);
  process.exit(1);
});
