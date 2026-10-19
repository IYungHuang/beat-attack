// Beat Attack v0.5 — WebGL 3D 賽博龐克夜城背景渲染引擎 (Three.js)
// 包含 4 層遠景多平面繪景 (Multiplane Matte Layers)、3D 流動透視方格網、高密度摩天巨構群、
// 多款動態廣告看板池 (8 種原創設計)、柱狀塔環形跑馬燈、NEO-EDEN 懸臂立體霓虹招牌、
// 懸浮 3D 全息 AR 看板 (createHologram)、客製次表面散射探照燈無人機 (含地面動態光斑)、
// 斜切動態立體雨絲粒子、濕滑地面倒影、穿梭飛車光軌與遠景車流光點。
// 實戰對局 (in-game) 狀態下自動隱藏大樓建築與干擾物件，保障前景打牌 100% 視覺清晰度。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  function createBg3D(canvas, opts) {
    if (!root.THREE) {
      console.warn('[BG3D] THREE.js not found, skipping 3D background.');
      return null;
    }
    const THREE = root.THREE;
    opts = opts || {};

    let width = canvas.clientWidth || window.innerWidth || 1280;
    let height = canvas.clientHeight || window.innerHeight || 800;

    // 1. 渲染器 (高動態範圍電影級色彩管線)
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    // 2. 場景與相機
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 1, 2500);
    camera.position.set(0, 15, 120);
    camera.lookAt(0, 15, -450);

    // 2.1 後處理管線 (UnrealBloomPass + OutputPass)
    // 依據美術規範：Bloom 只在 neon (霓虹) 主題啟用；dystopia (反烏托邦) 維持平塗硬邊限色風格
    let composer = null;
    let bloomPass = null;
    if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass && THREE.OutputPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        const renderPass = new THREE.RenderPass(scene, camera);
        composer.addPass(renderPass);

        bloomPass = new THREE.UnrealBloomPass(
          new THREE.Vector2(width, height),
          opts.theme === 'neon' ? 0.85 : 0.0,
          0.32,
          0.85
        );
        composer.addPass(bloomPass);

        const outputPass = new THREE.OutputPass();
        composer.addPass(outputPass);
      } catch (err) {
        console.warn('[BG3D] Postprocessing setup failed, fallback to renderer:', err);
        composer = null;
      }
    }

    // 3. 環境、畫質與霧氣
    let curTheme = opts.theme || 'neon';
    let quality = opts.quality || 'high';
    const fogNeon = new THREE.FogExp2(0x060512, 0.0015);
    const fogDystopia = new THREE.FogExp2(0x0f0e0c, 0.0020);
    scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.85);
    dirLight.position.set(60, 140, -100);
    scene.add(dirLight);

    // ======================================================================
    // 4. 程序式次世代材質貼圖生成器 (Offscreen Canvas Textures, Zero-Asset)
    // ======================================================================

    // 4.1 遠景繪景層 1: 最遠天際線剪影與深邃夜空 (Layer 1: z = -900, 2048x768)
    function generateFarSkylineCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 768;
      const ctx = cv.getContext('2d');

      const skyGrad = ctx.createLinearGradient(0, 0, 0, 768);
      if (theme === 'dystopia') {
        skyGrad.addColorStop(0, '#040404');
        skyGrad.addColorStop(0.45, '#0b0907');
        skyGrad.addColorStop(0.85, '#1e160a');
        skyGrad.addColorStop(1, '#33230c');
      } else {
        skyGrad.addColorStop(0, '#030208');
        skyGrad.addColorStop(0.45, '#08051a');
        skyGrad.addColorStop(0.82, '#180a32');
        skyGrad.addColorStop(1, '#2c0c4a');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, 2048, 768);

      // 高空微光星芒 / 大氣浮塵
      ctx.fillStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.35)' : 'rgba(160,200,255,0.45)';
      for (let i = 0; i < 90; i++) {
        const sx = (i * 97) % 2048;
        const sy = ((i * 53) % 380) + 15;
        const sr = (i % 3 === 0) ? 1.5 : 0.8;
        ctx.fillRect(sx, sy, sr, sr);
      }

      // 無窮遠高密度天際線剪影 (54 座摩天樓群)
      const silColor = theme === 'dystopia' ? '#070605' : '#05030e';
      ctx.fillStyle = silColor;
      const groundY = 620;

      for (let i = 0; i < 54; i++) {
        const x = i * 38 - 10;
        const w = 24 + ((i * 17) % 32);
        const h = 180 + ((i * 67) % 360);
        const topY = groundY - h;

        ctx.fillRect(x, topY, w, h + 150);

        if (i % 2 === 0) {
          const stepW = w * 0.6;
          const stepH = 25 + (i % 30);
          ctx.fillRect(x + (w - stepW) / 2, topY - stepH, stepW, stepH);
        }
        if (i % 3 === 0) {
          const antH = 35 + ((i * 13) % 45);
          ctx.fillRect(x + w / 2 - 1, topY - antH - (i % 2 === 0 ? 25 : 0), 2, antH);
          ctx.fillStyle = theme === 'dystopia' ? '#ff4a24' : '#ff0055';
          ctx.fillRect(x + w / 2 - 1.5, topY - antH - (i % 2 === 0 ? 25 : 0) - 2, 3, 3);
          ctx.fillStyle = silColor;
        }
      }

      // 天際線星芒微型窗格 (Micro Windows)
      for (let i = 0; i < 400; i++) {
        const wx = (i * 37 + 15) % 2040;
        const wy = groundY - 50 - ((i * 43) % 320);
        const rnd = (i * 13) % 10;
        if (rnd < 4) {
          ctx.fillStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.7)' : 'rgba(0,240,255,0.7)';
        } else if (rnd < 7) {
          ctx.fillStyle = theme === 'dystopia' ? 'rgba(230,220,195,0.6)' : 'rgba(255,224,102,0.65)';
        } else {
          ctx.fillStyle = theme === 'dystopia' ? 'rgba(255,74,36,0.65)' : 'rgba(255,0,170,0.65)';
        }
        ctx.fillRect(wx, wy, 2, 2.5);
      }

      // 地平線低空煙塵大氣 (Horizon Smog)
      const hazeGrad = ctx.createLinearGradient(0, groundY - 120, 0, 768);
      hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
      hazeGrad.addColorStop(0.65, theme === 'dystopia' ? 'rgba(26,20,10,0.75)' : 'rgba(20,8,38,0.85)');
      hazeGrad.addColorStop(1, theme === 'dystopia' ? '#0d0b08' : '#070512');
      ctx.fillStyle = hazeGrad;
      ctx.fillRect(0, groundY - 120, 2048, 768 - (groundY - 120));

      return cv;
    }

    // 4.2 遠景繪景層 2: 泰瑞爾級中遠巨構與天橋 (Layer 2: z = -700, 2048x768)
    function generateMidFarMegastructuresCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 768;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 2048, 768);

      const colorAccent = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      const colorWarn = theme === 'dystopia' ? '#ff4a24' : '#ff0077';
      const groundY = 660;

      const megas = [
        { x: 40, w: 160, h: 420 },
        { x: 230, w: 130, h: 360 },
        { x: 390, w: 180, h: 480 },
        { x: 600, w: 140, h: 390 },
        { x: 770, w: 210, h: 540 },
        { x: 1020, w: 170, h: 430 },
        { x: 1220, w: 150, h: 380 },
        { x: 1400, w: 200, h: 510 },
        { x: 1640, w: 140, h: 400 },
        { x: 1820, w: 190, h: 460 },
      ];

      megas.forEach((b, idx) => {
        const topY = groundY - b.h;
        ctx.fillStyle = theme === 'dystopia' ? '#0b0908' : '#080614';
        ctx.fillRect(b.x, topY, b.w, b.h + 100);

        ctx.strokeStyle = colorAccent;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(b.x, topY, b.w, b.h + 100);

        // 垂直電路光柵
        ctx.beginPath();
        ctx.moveTo(b.x + b.w * 0.3, topY + 40);
        ctx.lineTo(b.x + b.w * 0.3, topY + b.h * 0.6);
        ctx.lineTo(b.x + b.w * 0.7, topY + b.h * 0.7);
        ctx.lineTo(b.x + b.w * 0.7, topY + b.h);
        ctx.stroke();

        // 樓頂多層退縮機組 (Setback Crown)
        ctx.fillStyle = '#05040a';
        ctx.fillRect(b.x + 15, topY - 28, b.w - 30, 28);
        ctx.fillRect(b.x + 35, topY - 50, b.w - 70, 22);

        // 避雷針天線
        ctx.strokeStyle = '#555';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + b.w / 2, topY - 50);
        ctx.lineTo(b.x + b.w / 2, topY - 95);
        ctx.stroke();

        ctx.fillStyle = colorWarn;
        ctx.fillRect(b.x + b.w / 2 - 2, topY - 98, 4, 4);

        // 辦公窗格陣列
        ctx.fillStyle = colorAccent;
        const winCols = 6, winRows = 16;
        const wdx = (b.w - 20) / winCols;
        const wdy = (b.h * 0.5) / winRows;
        for (let r = 0; r < winRows; r++) {
          if (r % 4 === 0) continue;
          for (let c = 0; c < winCols; c++) {
            if ((r + c + idx) % 3 === 0) continue;
            ctx.fillRect(b.x + 10 + c * wdx + 2, topY + 80 + r * wdy + 1, wdx - 4, wdy - 2.5);
          }
        }
      });

      // 跨樓立體天橋連廊 (Skybridges)
      const bridges = [
        { x1: 200, x2: 230, y: groundY - 260 },
        { x1: 570, x2: 600, y: groundY - 290 },
        { x1: 740, x2: 770, y: groundY - 380 },
        { x1: 980, x2: 1020, y: groundY - 310 },
        { x1: 1370, x2: 1400, y: groundY - 270 },
        { x1: 1600, x2: 1640, y: groundY - 330 },
      ];
      bridges.forEach((br) => {
        ctx.fillStyle = '#06050e';
        ctx.fillRect(br.x1, br.y, br.x2 - br.x1, 16);
        ctx.strokeStyle = colorAccent;
        ctx.lineWidth = 1;
        ctx.strokeRect(br.x1, br.y, br.x2 - br.x1, 16);
        ctx.fillStyle = colorAccent;
        for (let bx = br.x1 + 3; bx < br.x2 - 3; bx += 8) {
          ctx.fillRect(bx, br.y + 4, 5, 8);
        }
      });

      return cv;
    }

    // 4.3 遠景繪景層 3: 高科技巨型通訊企業塔 (Layer 3: z = -520, 2048x512)
    function generateTechMonolithsCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 2048, 512);

      const cPrimary = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      const cSecondary = theme === 'dystopia' ? '#ff4a24' : '#ff00aa';

      const towers = [
        { x: 90, w: 140, h: 320, name: 'S-09 DATA' },
        { x: 380, w: 180, h: 370, name: 'ARGUS CORP' },
        { x: 750, w: 160, h: 420, name: 'CYBER-CORE' },
        { x: 1120, w: 150, h: 340, name: 'SYNAPSE' },
        { x: 1480, w: 190, h: 390, name: 'BEAT DYNAMICS' },
        { x: 1820, w: 140, h: 330, name: 'NEO NETWORK' },
      ];

      towers.forEach((t, i) => {
        const topY = 512 - t.h;
        ctx.fillStyle = theme === 'dystopia' ? 'rgba(15,13,10,0.85)' : 'rgba(10,8,22,0.85)';
        ctx.fillRect(t.x, topY, t.w, t.h);

        ctx.strokeStyle = (i % 2 === 0) ? cPrimary : cSecondary;
        ctx.lineWidth = 2;
        ctx.strokeRect(t.x, topY, t.w, t.h);

        // 發光企業 Logo 標牌
        ctx.fillStyle = (i % 2 === 0) ? cPrimary : cSecondary;
        ctx.font = 'bold 16px monospace';
        ctx.fillText(t.name, t.x + 14, topY + 45);

        // 垂直走線
        ctx.beginPath();
        ctx.moveTo(t.x + t.w / 2, topY + 60);
        ctx.lineTo(t.x + t.w / 2, topY + t.h - 20);
        ctx.stroke();

        // 頂部高聳 Spire
        ctx.strokeStyle = '#666';
        ctx.beginPath();
        ctx.moveTo(t.x + t.w / 2, topY);
        ctx.lineTo(t.x + t.w / 2, topY - 45);
        ctx.stroke();

        ctx.fillStyle = theme === 'dystopia' ? '#ff4a24' : '#ff0055';
        ctx.fillRect(t.x + t.w / 2 - 2, topY - 47, 4, 4);
      });

      return cv;
    }

    // 4.4 遠景繪景層 4: 巨型 AR 全息廣告橫幅 (Layer 4: z = -380, 2048x512)
    function generateFarHologramsCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 2048, 512);

      const cCyan = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      const cPink = theme === 'dystopia' ? '#ff4a24' : '#ff00aa';
      const cWhite = theme === 'dystopia' ? '#fff4b8' : '#ffffff';

      // 1. 左側巨大漢字全息燈牌「新東京 // AR-ZONE」
      ctx.save();
      ctx.strokeStyle = cCyan;
      ctx.lineWidth = 2.5;
      ctx.strokeRect(100, 60, 260, 140);
      ctx.fillStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.14)' : 'rgba(0,240,255,0.14)';
      ctx.fillRect(100, 60, 260, 140);

      ctx.fillStyle = cCyan;
      ctx.font = 'bold 38px monospace';
      ctx.fillText('新東京', 130, 125);
      ctx.font = '14px monospace';
      ctx.fillStyle = cWhite;
      ctx.fillText('SEC-09 // CYBER CORP', 125, 165);
      ctx.restore();

      // 2. 左中六角全息防護網 (Hex Grid Shield)
      ctx.strokeStyle = cPink;
      ctx.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 5; c++) {
          const hx = 480 + c * 34 + (r % 2) * 17;
          const hy = 80 + r * 30;
          drawHex(ctx, hx, hy, 16);
        }
      }

      // 3. 中央偏右全息神經義體眼 HUD (ARGUS OPTICS, 原創替換)
      ctx.save();
      ctx.strokeStyle = cCyan;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(1050, 120, 52, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(1050, 120, 36, 0.4, 2.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1050, 120, 36, 3.5, 5.9);
      ctx.stroke();

      ctx.strokeStyle = cPink;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(1050 - 64, 120); ctx.lineTo(1050 - 44, 120);
      ctx.moveTo(1050 + 44, 120); ctx.lineTo(1050 + 64, 120);
      ctx.moveTo(1050, 120 - 64); ctx.lineTo(1050, 120 - 44);
      ctx.moveTo(1050, 120 + 44); ctx.lineTo(1050, 120 + 64);
      ctx.stroke();

      ctx.font = 'bold 12px monospace';
      ctx.fillStyle = cCyan;
      ctx.fillText('ARGUS OPTICS // TARGET: ACQUIRED', 940, 200);
      ctx.restore();

      // 4. 右側「NEO-EDEN // BAR」發光全息橫幅 (原創替換)
      ctx.save();
      ctx.strokeStyle = cPink;
      ctx.lineWidth = 3;
      ctx.strokeRect(1440, 60, 280, 100);
      ctx.fillStyle = theme === 'dystopia' ? 'rgba(255,74,36,0.16)' : 'rgba(255,0,170,0.16)';
      ctx.fillRect(1440, 60, 280, 100);

      ctx.fillStyle = cPink;
      ctx.font = 'bold 36px monospace';
      ctx.fillText('NEO-EDEN', 1475, 115);
      ctx.font = '12px monospace';
      ctx.fillStyle = cWhite;
      ctx.fillText('GLITCH & BEAT PROTOCOL', 1485, 142);
      ctx.restore();

      // 5. 右端音樂聲波頻譜 HUD (Waveform Visualizer)
      ctx.fillStyle = cCyan;
      for (let i = 0; i < 20; i++) {
        const vh = 10 + Math.abs(Math.sin(i * 0.45) * 45);
        ctx.fillRect(1820 + i * 9, 130 - vh / 2, 6, vh);
      }

      function drawHex(c, x, y, r) {
        c.beginPath();
        for (let a = 0; a < 6; a++) {
          const angle = (a * Math.PI) / 3;
          const px = x + r * Math.cos(angle);
          const py = y + r * Math.sin(angle);
          if (a === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath();
        c.stroke();
      }

      return cv;
    }

    // 4.5 廣告看板池 (Billboard Pool, 8 種多元原創設計)
    function generateBillboardCanvas(theme, designIdx) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#06060c';
      ctx.fillRect(0, 0, 512, 512);

      const color = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      const accent = theme === 'dystopia' ? '#ff4a24' : '#ff00aa';
      const white = theme === 'dystopia' ? '#fff4b8' : '#ffffff';

      // 外框與發光底飾
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, 492, 492);

      switch (designIdx % 8) {
        case 0: { // [0: 賽博藝伎 / 動漫神經頭像]
          ctx.fillStyle = theme === 'dystopia' ? '#e6dcc3' : '#f0f3ff';
          ctx.beginPath();
          ctx.moveTo(256, 120);
          ctx.quadraticCurveTo(340, 160, 320, 290);
          ctx.quadraticCurveTo(310, 370, 256, 410);
          ctx.quadraticCurveTo(202, 370, 192, 290);
          ctx.quadraticCurveTo(172, 160, 256, 120);
          ctx.fill();

          ctx.fillStyle = '#0a0a0f';
          ctx.beginPath();
          ctx.ellipse(256, 120, 95, 50, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ff2a44';
          ctx.beginPath();
          ctx.arc(256, 200, 20, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#111';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(215, 260); ctx.quadraticCurveTo(230, 250, 245, 265);
          ctx.moveTo(295, 260); ctx.quadraticCurveTo(280, 250, 265, 265);
          ctx.stroke();

          ctx.fillStyle = '#ff1a3c';
          ctx.beginPath();
          ctx.moveTo(256, 330); ctx.lineTo(266, 342); ctx.lineTo(256, 348); ctx.lineTo(246, 342);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = color;
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText('新港市・AR // GHOST PROTOCOL', 70, 465);
          break;
        }

        case 1: { // [1: 夜光拉麵 / Noodle Bar]
          ctx.fillStyle = accent;
          ctx.font = '900 42px monospace';
          ctx.fillText('夜光拉麵', 160, 90);
          ctx.font = '16px monospace';
          ctx.fillStyle = white;
          ctx.fillText('CYBER NOODLE // 24H SYNTHETIC', 110, 125);

          // 碗與筷子
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(256, 270, 120, 0, Math.PI);
          ctx.stroke();
          ctx.fillStyle = theme === 'dystopia' ? '#2a1a08' : '#220833';
          ctx.fill();

          // 筷子
          ctx.strokeStyle = white;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(170, 190); ctx.lineTo(360, 160);
          ctx.moveTo(170, 205); ctx.lineTo(360, 185);
          ctx.stroke();

          // 蒸氣波浪
          ctx.strokeStyle = color;
          ctx.lineWidth = 2.5;
          for (let s = 0; s < 3; s++) {
            ctx.beginPath();
            const sx = 210 + s * 45;
            ctx.moveTo(sx, 240);
            ctx.quadraticCurveTo(sx - 15, 200, sx, 170);
            ctx.quadraticCurveTo(sx + 15, 140, sx, 110);
            ctx.stroke();
          }

          ctx.fillStyle = accent;
          ctx.font = 'bold 20px monospace';
          ctx.fillText('EXTREME TONKOTSU // SEC-09', 110, 455);
          break;
        }

        case 2: { // [2: 霓虹碳酸飲料 / NEO-COLA]
          ctx.fillStyle = accent;
          ctx.fillRect(80, 50, 352, 70);
          ctx.fillStyle = '#ffffff';
          ctx.font = '900 48px sans-serif';
          ctx.fillText('NEO-COLA', 130, 102);

          // 汽水罐剪影
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.strokeRect(185, 160, 142, 230);
          ctx.fillStyle = theme === 'dystopia' ? '#331c0a' : '#140828';
          ctx.fillRect(185, 160, 142, 230);

          // 罐身波紋
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.moveTo(185, 230);
          ctx.bezierCurveTo(230, 250, 280, 210, 327, 230);
          ctx.lineTo(327, 390); ctx.lineTo(185, 390);
          ctx.fill();

          // 氣泡
          ctx.fillStyle = color;
          for (let b = 0; b < 12; b++) {
            const bx = 205 + ((b * 37) % 100);
            const by = 180 + ((b * 47) % 180);
            ctx.beginPath();
            ctx.arc(bx, by, 3 + (b % 4), 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = color;
          ctx.font = 'bold 18px monospace';
          ctx.fillText('HYPER CAFFEINE // 100% BOOST', 105, 455);
          break;
        }

        case 3: { // [3: 音撃要塞遊戲標誌 / BEAT ATTACK Official]
          ctx.save();
          ctx.translate(256, 210);
          ctx.strokeStyle = color;
          ctx.lineWidth = 4;
          ctx.strokeRect(-90, -90, 180, 180);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 2;
          ctx.rotate(Math.PI / 4);
          ctx.strokeRect(-80, -80, 160, 160);
          ctx.restore();

          ctx.fillStyle = white;
          ctx.font = '900 44px sans-serif';
          ctx.fillText('音撃要塞', 170, 225);

          ctx.fillStyle = color;
          ctx.font = 'bold 24px monospace';
          ctx.fillText('BEAT ATTACK', 165, 360);
          ctx.font = '14px monospace';
          ctx.fillStyle = accent;
          ctx.fillText('ADVANCED RHYTHM PROTOCOL v0.5', 125, 400);
          ctx.fillText('ARCADE // CYBER MATRIX', 150, 440);
          break;
        }

        case 4: { // [4: 漢字巨幅霓虹 / 超絶電脳]
          ctx.fillStyle = color;
          ctx.font = '900 68px sans-serif';
          ctx.fillText('超', 110, 140);
          ctx.fillText('絶', 110, 240);
          ctx.fillText('電', 110, 340);
          ctx.fillText('脳', 110, 440);

          ctx.strokeStyle = accent;
          ctx.lineWidth = 3;
          ctx.strokeRect(220, 70, 240, 370);
          ctx.fillStyle = theme === 'dystopia' ? 'rgba(255,74,36,0.15)' : 'rgba(255,0,170,0.15)';
          ctx.fillRect(220, 70, 240, 370);

          ctx.fillStyle = accent;
          ctx.font = 'bold 22px monospace';
          ctx.fillText('CYBERNETIC', 245, 140);
          ctx.fillText('OVERDRIVE', 245, 180);
          ctx.font = '14px monospace';
          ctx.fillStyle = white;
          ctx.fillText('SYNC RATE: 99.8%', 245, 240);
          ctx.fillText('NEURAL INTERFACE', 245, 275);
          ctx.fillText('STATUS: LOCKED', 245, 310);
          break;
        }

        case 5: { // [5: 數據矩陣與故障碼 / Glitch Data Stream]
          ctx.fillStyle = color;
          ctx.font = 'bold 15px monospace';
          for (let row = 0; row < 15; row++) {
            const hex = '0x' + ((row * 1337 + 0xbeef) & 0xffff).toString(16).toUpperCase();
            const bin = (row * 31 % 256).toString(2).padStart(8, '0');
            ctx.fillText(`${hex}  ::  ${bin}  ::  SYNAPSE`, 45, 75 + row * 24);
          }
          ctx.fillStyle = accent;
          ctx.font = '900 28px monospace';
          ctx.fillText('ERR_SYNAPSE_404', 115, 455);
          break;
        }

        case 6: { // [6: 虛擬黑膠唱片 / Synthwave Album]
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(256, 210, 130, 0, Math.PI * 2);
          ctx.stroke();

          // 唱片同心圓細紋
          ctx.strokeStyle = theme === 'dystopia' ? '#44351a' : '#2a1a44';
          ctx.lineWidth = 1.5;
          for (let r = 50; r < 125; r += 14) {
            ctx.beginPath();
            ctx.arc(256, 210, r, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(256, 210, 40, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = white;
          ctx.font = 'bold 26px monospace';
          ctx.fillText('NIGHT RUNNER // 2099', 105, 385);
          ctx.font = '16px monospace';
          ctx.fillStyle = color;
          ctx.fillText('SOUND HORIZON RECORDS', 135, 425);
          break;
        }

        default: { // [7: 生化光學視界 / ARGUS OPTICS]
          ctx.save();
          ctx.strokeStyle = color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(256, 200, 110, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = accent;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(256 - 130, 200); ctx.lineTo(256 + 130, 200);
          ctx.moveTo(256, 200 - 130); ctx.lineTo(256, 200 + 130);
          ctx.stroke();

          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(256, 200, 35, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          ctx.fillStyle = white;
          ctx.font = '900 32px monospace';
          ctx.fillText('ARGUS OPTICS', 135, 365);
          ctx.font = '16px monospace';
          ctx.fillStyle = color;
          ctx.fillText('CHOOSE A BETTER YOU', 150, 405);
          ctx.fillText('BIOMETRIC VISION // SEC-09', 125, 440);
          break;
        }
      }

      // 物理光柵掃描線 (Scanline Raster)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.38)';
      for (let y = 10; y < 500; y += 4) {
        ctx.fillRect(10, y, 492, 2);
      }

      return cv;
    }

    // 4.6 柱狀摩天塔環形滾動跑馬燈貼圖 (Cylindrical Marquee)
    function generateMarqueeCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 1024; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#06060c';
      ctx.fillRect(0, 0, 1024, 256);

      const isDystopia = theme === 'dystopia';
      const bgTop = isDystopia ? '#ff4a24' : '#ff0077';
      const bgMid = isDystopia ? '#1a1814' : '#08142a';

      // 跑馬燈帶 1: 粗體文字循環帶
      ctx.fillStyle = bgTop;
      ctx.fillRect(0, 4, 1024, 76);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px monospace';
      const text1 = isDystopia
        ? '■ PLUG IN NOW ■ COMPLIANCE ■ SECTOR-09 ■ PLUG IN NOW ■ COMPLIANCE ■ '
        : '★ PLUG IN NOW ★ NETWORK ACCESS ★ BEAT DYNAMICS ★ PLUG IN NOW ★ ';
      ctx.fillText(text1, 10, 56);

      // 跑馬燈帶 2: 生化光學瞳孔與雷達儀表 HUD
      ctx.fillStyle = bgMid;
      ctx.fillRect(0, 85, 1024, 95);
      ctx.strokeStyle = isDystopia ? '#f2b824' : '#00f0ff';
      ctx.lineWidth = 2.5;

      for (let ox = 80; ox < 1024; ox += 256) {
        ctx.beginPath();
        ctx.arc(ox, 132, 34, 0, Math.PI * 2);
        ctx.arc(ox, 132, 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(ox - 44, 132); ctx.lineTo(ox + 44, 132);
        ctx.moveTo(ox, 132 - 44); ctx.lineTo(ox, 132 + 44);
        ctx.stroke();

        ctx.strokeRect(ox + 55, 114, 75, 36);
        ctx.beginPath();
        ctx.moveTo(ox + 60, 132);
        ctx.lineTo(ox + 75, 120);
        ctx.lineTo(ox + 90, 144);
        ctx.lineTo(ox + 105, 124);
        ctx.lineTo(ox + 120, 132);
        ctx.stroke();
      }

      // 跑馬燈帶 3: 企業圖騰標誌帶
      ctx.fillStyle = isDystopia ? '#f2b824' : '#00f0ff';
      ctx.fillRect(0, 185, 1024, 65);
      ctx.fillStyle = '#0a0a0f';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('BEAT ATTACK // 音撃要塞 // ADVANCED CYBERNETICS // BEAT ATTACK // 音撃要塞 // ', 10, 228);

      return cv;
    }

    // 4.7 懸臂立體霓虹招牌「NEO-EDEN」貼圖 (原創替換)
    function generateNeoEdenSignCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 128;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#0a0a0e';
      ctx.fillRect(0, 0, 512, 128);

      const color = theme === 'dystopia' ? '#ff4a24' : '#ff0055';
      const sub = theme === 'dystopia' ? '#f2b824' : '#00f0ff';

      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, 500, 116);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 60px sans-serif';
      ctx.fillText('NEO-EDEN', 24, 88);

      ctx.fillStyle = sub;
      ctx.font = 'bold 20px monospace';
      ctx.fillText('BAR & CYBER // 24H', 345, 46);
      ctx.fillText('ホテル雷門', 370, 84);

      return cv;
    }

    // 4.8 辦公大樓高密度發光窗格貼圖 (Dense Emissive Windows)
    function generateDenseWindowCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#06060a';
      ctx.fillRect(0, 0, 256, 512);

      const isDystopia = theme === 'dystopia';
      const cols = 12;
      const rows = 36;
      const w = 256 / cols;
      const h = 512 / rows;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const rand = Math.sin(r * 45.2 + c * 89.1) * 10000;
          const lit = (rand - Math.floor(rand)) > 0.42;

          if (lit) {
            const colorRnd = (rand * 10) % 1;
            if (isDystopia) {
              if (colorRnd < 0.65) ctx.fillStyle = '#f2b824';
              else if (colorRnd < 0.88) ctx.fillStyle = '#ff4a24';
              else ctx.fillStyle = '#e6dcc3';
            } else {
              if (colorRnd < 0.45) ctx.fillStyle = '#00f0ff';
              else if (colorRnd < 0.78) ctx.fillStyle = '#ffe066';
              else ctx.fillStyle = '#ff00aa';
            }
            ctx.fillRect(c * w + 3, r * h + 3, w - 6, h - 5);
          }
        }
      }
      return cv;
    }

    // 4.9 3D 透視地表方格網貼圖 (Flowing Perspective Grid)
    function generateGridCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#05030a';
      ctx.fillRect(0, 0, 256, 256);

      const color = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, 256, 256);

      ctx.fillStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.06)' : 'rgba(0,240,255,0.06)';
      ctx.fillRect(0, 0, 256, 256);

      return cv;
    }

    // 4.10 濕滑地表倒影長光帶貼圖 (Wet Asphalt Reflection Streak)
    function generateGroundReflectionCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 256, 512);

      const col1 = theme === 'dystopia' ? 'rgba(255,74,36,0.65)' : 'rgba(255,0,170,0.65)';
      const col2 = theme === 'dystopia' ? 'rgba(242,184,36,0.5)' : 'rgba(0,240,255,0.55)';

      const g1 = ctx.createLinearGradient(0, 0, 0, 512);
      g1.addColorStop(0, col1);
      g1.addColorStop(0.3, col2);
      g1.addColorStop(0.7, 'rgba(0,240,255,0.18)');
      g1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(30, 0, 90, 512);

      const g2 = ctx.createLinearGradient(0, 0, 0, 512);
      g2.addColorStop(0, col2);
      g2.addColorStop(0.4, col1);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(140, 0, 85, 512);

      return cv;
    }

    // 4.11 無人機地面探照燈光斑貼圖 (Ground Projected Spotlight Decal)
    function generateSpotlightDecalCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 256;
      const ctx = cv.getContext('2d');
      const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 120);
      const col = theme === 'dystopia' ? '242,184,36' : '0,240,255';
      grad.addColorStop(0, `rgba(${col},0.85)`);
      grad.addColorStop(0.35, `rgba(${col},0.45)`);
      grad.addColorStop(0.75, `rgba(${col},0.12)`);
      grad.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      return cv;
    }

    // ======================================================================
    // 5. 創建 3D 物件群
    // ======================================================================

    // 5.1 遠景多平面繪景分層 (4-Layer Far-Field Multiplane Layers, 方案 C)
    // 深度配置: -900 / -700 / -520 / -380，配合視差倍率 0.05 / 0.15 / 0.30 / 0.50
    let layer1Tex = new THREE.CanvasTexture(generateFarSkylineCanvas(curTheme));
    const layer1Geo = new THREE.PlaneGeometry(2000, 700);
    const layer1Mat = new THREE.MeshBasicMaterial({
      map: layer1Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer1Mesh = new THREE.Mesh(layer1Geo, layer1Mat);
    layer1Mesh.position.set(0, 175, -900);
    scene.add(layer1Mesh);

    let layer2Tex = new THREE.CanvasTexture(generateMidFarMegastructuresCanvas(curTheme));
    const layer2Geo = new THREE.PlaneGeometry(1600, 580);
    const layer2Mat = new THREE.MeshBasicMaterial({
      map: layer2Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer2Mesh = new THREE.Mesh(layer2Geo, layer2Mat);
    layer2Mesh.position.set(0, 145, -700);
    scene.add(layer2Mesh);

    let layer3Tex = new THREE.CanvasTexture(generateTechMonolithsCanvas(curTheme));
    const layer3Geo = new THREE.PlaneGeometry(1300, 480);
    const layer3Mat = new THREE.MeshBasicMaterial({
      map: layer3Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer3Mesh = new THREE.Mesh(layer3Geo, layer3Mat);
    layer3Mesh.position.set(0, 115, -520);
    scene.add(layer3Mesh);

    let layer4Tex = new THREE.CanvasTexture(generateFarHologramsCanvas(curTheme));
    const layer4Geo = new THREE.PlaneGeometry(1100, 400);
    const layer4Mat = new THREE.MeshBasicMaterial({
      map: layer4Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer4Mesh = new THREE.Mesh(layer4Geo, layer4Mat);
    layer4Mesh.position.set(0, 85, -380);
    scene.add(layer4Mesh);

    // 5.15 遠景層間車流光點 (Far Transit Skycar Streams at z = -620)
    const trafficGroup = new THREE.Group();
    scene.add(trafficGroup);
    const trafficCount = 28;
    const trafficGeo = new THREE.BufferGeometry();
    const trafficPositions = new Float32Array(trafficCount * 6);
    const trafficSpeeds = new Float32Array(trafficCount);

    for (let i = 0; i < trafficCount; i++) {
      const isUpper = i % 2 === 0;
      const tx = (Math.random() - 0.5) * 1200;
      const ty = isUpper ? 78 : 68;
      const tz = -620 + (Math.random() - 0.5) * 40;
      const len = 14 + Math.random() * 12;
      const dir = isUpper ? -1 : 1;

      trafficPositions[i * 6 + 0] = tx;
      trafficPositions[i * 6 + 1] = ty;
      trafficPositions[i * 6 + 2] = tz;
      trafficPositions[i * 6 + 3] = tx + len * dir;
      trafficPositions[i * 6 + 4] = ty;
      trafficPositions[i * 6 + 5] = tz;

      trafficSpeeds[i] = (isUpper ? -95 : 105) * (0.8 + Math.random() * 0.4);
    }
    trafficGeo.setAttribute('position', new THREE.BufferAttribute(trafficPositions, 3));
    const trafficMat = new THREE.LineBasicMaterial({
      color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    const trafficLines = new THREE.LineSegments(trafficGeo, trafficMat);
    trafficGroup.add(trafficLines);

    // 5.2 3D 透視地表方格網 (Flowing Perspective Grid)
    let gridTex = new THREE.CanvasTexture(generateGridCanvas(curTheme));
    gridTex.wrapS = THREE.RepeatWrapping;
    gridTex.wrapT = THREE.RepeatWrapping;
    gridTex.repeat.set(28, 28);

    const floorGeo = new THREE.PlaneGeometry(1600, 1600);
    const floorMat = new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -60, -350);
    scene.add(floorMesh);

    // 濕滑地表倒影層 (Wet Surface Specular Reflections)
    let groundStreakTex = new THREE.CanvasTexture(generateGroundReflectionCanvas(curTheme));
    groundStreakTex.wrapS = THREE.RepeatWrapping;
    groundStreakTex.wrapT = THREE.RepeatWrapping;
    const groundSheenGeo = new THREE.PlaneGeometry(1600, 1200);
    const groundSheenMat = new THREE.MeshBasicMaterial({
      map: groundStreakTex,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const groundSheen = new THREE.Mesh(groundSheenGeo, groundSheenMat);
    groundSheen.rotation.x = -Math.PI / 2;
    groundSheen.position.set(0, -59.5, -300);
    scene.add(groundSheen);

    // 地平線發光線
    const horizonGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-1000, -59, -500),
      new THREE.Vector3(1000, -59, -500),
    ]);
    const horizonMat = new THREE.LineBasicMaterial({
      color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
      linewidth: 2,
      transparent: true,
      opacity: 0.85,
    });
    const horizonLine = new THREE.Line(horizonGeo, horizonMat);
    scene.add(horizonLine);

    // 5.3 廣告看板池 (Billboard Texture Pool, 8 種設計)
    const billboardTexPool = [];
    for (let i = 0; i < 8; i++) {
      const tex = new THREE.CanvasTexture(generateBillboardCanvas(curTheme, i));
      billboardTexPool.push(tex);
    }

    let marqueeTex = new THREE.CanvasTexture(generateMarqueeCanvas(curTheme));
    marqueeTex.wrapS = THREE.RepeatWrapping;
    marqueeTex.wrapT = THREE.ClampToEdgeWrapping;

    let neoEdenTex = new THREE.CanvasTexture(generateNeoEdenSignCanvas(curTheme));

    let windowTex = new THREE.CanvasTexture(generateDenseWindowCanvas(curTheme));
    windowTex.wrapS = THREE.RepeatWrapping;
    windowTex.wrapT = THREE.RepeatWrapping;

    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x222228,
      roughness: 0.55,
      metalness: 0.35,
      map: windowTex,
      emissive: 0xffffff,
      emissiveMap: windowTex,
      emissiveIntensity: curTheme === 'dystopia' ? 1.05 : 1.45,
    });

    const edgeMat = new THREE.LineBasicMaterial({
      color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
      transparent: true,
      opacity: curTheme === 'dystopia' ? 0.35 : 0.5,
    });

    const buildings = [];
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    function createMegastructure(side, initialZ, typeIdx, billboardIdx) {
      const root = new THREE.Group();
      const isLeft = side === 'left';
      let bMesh = null;
      let screenMesh = null;
      let w = 80, h = 170, d = 80;

      if (typeIdx === 0) {
        // [巨構 A: 泰瑞爾階梯巨塔 + 外牆巨幅 LED 屏 + 蜂巢頂 Crown]
        w = 95; h = 190; d = 85;
        const bodyGeo = new THREE.BoxGeometry(w, h, d);
        const bodyMesh = new THREE.Mesh(bodyGeo, windowMat);
        bodyMesh.position.y = -60 + h / 2;
        root.add(bodyMesh);

        // 巨幅外牆 LED 屏 (朝向中央走廊內側，掛載看板池廣告)
        const screenGeo = new THREE.PlaneGeometry(w * 0.9, h * 0.78);
        const screenMat = new THREE.MeshBasicMaterial({
          map: billboardTexPool[billboardIdx % 8],
          side: THREE.DoubleSide,
        });
        screenMesh = new THREE.Mesh(screenGeo, screenMat);
        screenMesh.position.set(isLeft ? (w / 2 + 1) : -(w / 2 + 1), -60 + h * 0.52, 0);
        screenMesh.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
        root.add(screenMesh);

        // 頂部 Spire 避雷針天線
        const antGeo = new THREE.CylinderGeometry(0.8, 1.8, 45, 6);
        const antMat = new THREE.MeshBasicMaterial({ color: 0x777777 });
        const ant = new THREE.Mesh(antGeo, antMat);
        ant.position.set(0, -60 + h + 22.5, 0);
        root.add(ant);

        const bGeo = new THREE.SphereGeometry(3, 8, 8);
        const bMat = new THREE.MeshBasicMaterial({ color: curTheme === 'dystopia' ? 0xff4a24 : 0xff0055 });
        bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.position.set(0, -60 + h + 45, 0);
        bMesh.userData.isBeacon = true;
        bMesh.userData.mat = bMat;
        root.add(bMesh);

      } else if (typeIdx === 1) {
        // [巨構 B: 圓柱摩天塔 + 3 層環繞滾動跑馬燈]
        w = 70; h = 210; d = 70;
        const cylGeo = new THREE.CylinderGeometry(w / 2, w / 2, h, 28);
        const cylMesh = new THREE.Mesh(cylGeo, windowMat);
        cylMesh.position.y = -60 + h / 2;
        root.add(cylMesh);

        const ringGeo = new THREE.CylinderGeometry(w / 2 + 1.2, w / 2 + 1.2, h * 0.42, 28, 1, true);
        const ringMat = new THREE.MeshBasicMaterial({
          map: marqueeTex,
          side: THREE.DoubleSide,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = -60 + h * 0.55;
        root.add(ringMesh);

        const domeGeo = new THREE.ConeGeometry(w / 2, 35, 24);
        const domeMat = new THREE.MeshBasicMaterial({
          color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
          wireframe: true,
        });
        const dome = new THREE.Mesh(domeGeo, domeMat);
        dome.position.set(0, -60 + h + 17.5, 0);
        root.add(dome);

      } else if (typeIdx === 2) {
        // [巨構 C: 弧形要塞 + 懸臂「NEO-EDEN」立體霓虹招牌]
        w = 80; h = 160; d = 75;
        const boxGeo = new THREE.BoxGeometry(w, h, d);
        const boxMesh = new THREE.Mesh(boxGeo, windowMat);
        boxMesh.position.y = -60 + h / 2;
        root.add(boxMesh);

        const signGeo = new THREE.BoxGeometry(isLeft ? 38 : 38, 14, 4);
        const signMat = new THREE.MeshBasicMaterial({ map: neoEdenTex });
        const signMesh = new THREE.Mesh(signGeo, signMat);
        signMesh.position.set(isLeft ? (w / 2 + 16) : -(w / 2 + 16), -60 + 55, 12);
        signMesh.rotation.y = isLeft ? 0.35 : -0.35;
        root.add(signMesh);

        const wireLine = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMat);
        boxMesh.add(wireLine);

      } else if (typeIdx === 3) {
        // [巨構 D: 數據要塞雙子巨廈 + 浮空連廊天橋 (Skybridge)]
        w = 90; h = 180; d = 60;
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(38, h, d), windowMat);
        t1.position.set(-25, -60 + h / 2, 0);
        root.add(t1);

        const t2 = new THREE.Mesh(new THREE.BoxGeometry(38, h * 0.85, d), windowMat);
        t2.position.set(25, -60 + (h * 0.85) / 2, 0);
        root.add(t2);

        const bridge = new THREE.Mesh(
          new THREE.BoxGeometry(32, 12, 28),
          new THREE.MeshBasicMaterial({ color: curTheme === 'dystopia' ? 0x242018 : 0x161834 })
        );
        bridge.position.set(0, -60 + h * 0.62, 0);
        root.add(bridge);

        const bLine = new THREE.LineSegments(new THREE.EdgesGeometry(bridge.geometry), edgeMat);
        bridge.add(bLine);

      } else {
        // [巨構 E: 重工業機械堡壘 + 垂直通訊陣列塔]
        w = 85; h = 145; d = 85;
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), windowMat);
        base.position.y = -60 + h / 2;
        root.add(base);

        const topTower = new THREE.Mesh(
          new THREE.BoxGeometry(w * 0.45, 60, d * 0.45),
          windowMat
        );
        topTower.position.set(0, -60 + h + 30, 0);
        root.add(topTower);

        const bLine = new THREE.LineSegments(new THREE.EdgesGeometry(base.geometry), edgeMat);
        base.add(bLine);
      }

      // 共通頂樓機組與天線陣列 (Rooftop Mechanical Units)
      if (typeIdx !== 1) {
        const hvacGeo = new THREE.BoxGeometry(w * 0.35, 12, d * 0.35);
        const hvacMat = new THREE.MeshStandardMaterial({ color: 0x16161f, roughness: 0.8, metalness: 0.4 });
        const hvac = new THREE.Mesh(hvacGeo, hvacMat);
        hvac.position.set(w * 0.18, -60 + h + 6, d * 0.18);
        root.add(hvac);

        const tankGeo = new THREE.CylinderGeometry(5, 5, 12, 12);
        const tankMat = new THREE.MeshStandardMaterial({ color: 0x202028, roughness: 0.7 });
        const tank = new THREE.Mesh(tankGeo, tankMat);
        tank.position.set(-w * 0.22, -60 + h + 6, -d * 0.2);
        root.add(tank);

        const mastGeo = new THREE.CylinderGeometry(0.5, 1.2, 32, 6);
        const mastMat = new THREE.MeshBasicMaterial({ color: 0x555555 });
        const mast = new THREE.Mesh(mastGeo, mastMat);
        mast.position.set(0, -60 + h + 16, 0);
        root.add(mast);

        const beaconGeo = new THREE.SphereGeometry(2.5, 8, 8);
        const beaconMat = new THREE.MeshBasicMaterial({ color: curTheme === 'dystopia' ? 0xff4a24 : 0xff0055 });
        const beacon = new THREE.Mesh(beaconGeo, beaconMat);
        beacon.position.set(0, -60 + h + 32, 0);
        beacon.userData.isBeacon = true;
        beacon.userData.mat = beaconMat;
        root.add(beacon);
      }

      // 橫向位置限制：絕不進入中央打牌通道 (|x| >= 175)
      const x = isLeft ? -175 - Math.random() * 125 : 175 + Math.random() * 125;
      root.position.set(x, 0, initialZ);

      buildingGroup.add(root);
      buildings.push({ root, side, w, h, d, bMesh, screenMesh, typeIdx, billboardIdx });
    }

    // 左右各 7 座巨構，均勻梯次分佈於 Z: -580 ~ +90，配置看板編號
    const leftZ = [-560, -460, -360, -260, -160, -60, +40];
    const rightZ = [-510, -410, -310, -210, -110, -10, +90];
    leftZ.forEach((z, i) => createMegastructure('left', z, i % 5, i % 8));
    rightZ.forEach((z, i) => createMegastructure('right', z, (i + 2) % 5, (i + 4) % 8));

    // 5.4 懸浮 3D 全息廣告 (Floating 3D Holograms, createHologram)
    const holograms = [];
    const hologramGroup = new THREE.Group();
    scene.add(hologramGroup);

    function createHologram(x, y, z, w, h, designIdx) {
      const geo = new THREE.PlaneGeometry(w, h);
      const tex = billboardTexPool[designIdx % 8];
      const colorHex = curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff;

      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);

      // 外緣發光科技邊框線
      const frameGeo = new THREE.EdgesGeometry(geo);
      const frameMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.75,
      });
      const frame = new THREE.LineSegments(frameGeo, frameMat);
      mesh.add(frame);

      hologramGroup.add(mesh);
      holograms.push({
        mesh,
        mat,
        frameMat,
        baseX: x,
        baseY: y,
        baseZ: z,
        baseRotY: (x < 0 ? 0.25 : -0.25),
        seed: Math.random() * 10,
      });
    }

    // 在大樓空隙安全外側 (|x| >= 85) 配置 5 面懸浮全息廣告
    createHologram(-90, 85, -140, 42, 34, 4);  // 左側：超絶電脳
    createHologram(92, 95, -230, 40, 32, 1);   // 右側：夜光拉麵
    createHologram(-98, 125, -330, 36, 30, 2); // 左高空：NEO-COLA
    createHologram(94, 78, -80, 35, 35, 3);    // 右近景：音撃要塞
    createHologram(-110, 105, -430, 44, 36, 7);// 左遠景：ARGUS OPTICS

    // 5.5 斜切動態立體雨絲粒子系統 (Volumetric Angular Rain)
    const rainCount = 700;
    const rainGeo = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(rainCount * 6);

    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 600;
      const ry = -60 + Math.random() * 220;
      const rz = -480 + Math.random() * 600;

      rainPositions[i * 6 + 0] = rx;
      rainPositions[i * 6 + 1] = ry;
      rainPositions[i * 6 + 2] = rz;
      rainPositions[i * 6 + 3] = rx;
      rainPositions[i * 6 + 4] = ry - 18;
      rainPositions[i * 6 + 5] = rz + 3;
    }

    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: curTheme === 'dystopia' ? 0xe6dcc3 : 0xc8f0ff,
      transparent: true,
      opacity: curTheme === 'dystopia' ? 0.18 : 0.25,
      blending: THREE.AdditiveBlending,
    });
    const rainSystem = new THREE.LineSegments(rainGeo, rainMat);
    scene.add(rainSystem);

    // 5.6 3D 穿梭飛車 (Spinners) 與立體光軌
    const spinners = [];
    function createSpinner(laneX, y, z, relSpeed, type) {
      const g = new THREE.Group();
      const colorHex = curTheme === 'dystopia'
        ? (type === 'primary' ? 0xf2b824 : 0xff4a24)
        : (type === 'primary' ? 0x00f0ff : 0xff00aa);

      const bodyGeo = new THREE.BoxGeometry(6, 2.6, 15);
      const bodyMat = new THREE.MeshBasicMaterial({ color: colorHex });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      g.add(body);

      const trailZ = relSpeed >= 0 ? -75 : 65;
      const trailGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, trailZ),
      ]);
      const trailMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        linewidth: 2,
      });
      const trail = new THREE.Line(trailGeo, trailMat);
      g.add(trail);

      g.position.set(laneX, y, z);
      scene.add(g);
      spinners.push({ group: g, laneX, baseY: y, relSpeed, type, bodyMat, trailMat, seed: Math.random() * 10 });
    }
    // 飛行車道 1 & 2：街區峽谷立體空域 (|x|: 108, y: 55 ~ 65)
    createSpinner(-108, 55, -420, 110, 'primary');
    createSpinner(108, 65, -250, 70, 'secondary');
    // 飛行車道 3 & 4：超高空巡航道 (y: 230 ~ 245)
    createSpinner(-180, 230, -100, -195, 'primary');
    createSpinner(175, 245, -320, 120, 'secondary');

    // 5.7 巡邏無人機與客製次表面散射探照燈 (Custom Shader Searchlight Beam & Ground Decal)
    const drones = [];
    let spotlightDecalTex = new THREE.CanvasTexture(generateSpotlightDecalCanvas(curTheme));

    // 自訂光束著色器 (沿光束長度漸淡，中心亮邊緣柔，雜訊浮塵，單面正面渲染)
    const searchlightVertexShader = [
      'varying vec3 vNormal;',
      'varying vec3 vViewPosition;',
      'varying float vHeight;',
      'void main() {',
      '  vNormal = normalize(normalMatrix * normal);',
      '  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
      '  vViewPosition = -mvPosition.xyz;',
      '  vHeight = position.y;',
      '  gl_Position = projectionMatrix * mvPosition;',
      '}',
    ].join('\n');

    const searchlightFragmentShader = [
      'uniform vec3 uColor;',
      'uniform float uTime;',
      'varying vec3 vNormal;',
      'varying vec3 vViewPosition;',
      'varying float vHeight;',
      'void main() {',
      '  float lenFade = clamp(-vHeight / 125.0, 0.0, 1.0);',
      '  float beam = pow(1.0 - lenFade, 1.25);',
      '  vec3 normal = normalize(vNormal);',
      '  vec3 viewDir = normalize(vViewPosition);',
      '  float rim = pow(abs(dot(viewDir, normal)), 0.75);',
      '  float dust = 0.92 + 0.08 * sin(vHeight * 0.4 - uTime * 3.5);',
      '  float alpha = beam * rim * dust * 0.48;',
      '  gl_FragColor = vec4(uColor, alpha);',
      '}',
    ].join('\n');

    function createDrone(baseX, baseY, baseZ, type) {
      const g = new THREE.Group();
      const colorHex = curTheme === 'dystopia'
        ? (type === 'primary' ? 0xf2b824 : 0xff4a24)
        : (type === 'primary' ? 0x00f0ff : 0xff00aa);

      const dGeo = new THREE.BoxGeometry(8, 2.5, 8);
      const dMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
      const dMesh = new THREE.Mesh(dGeo, dMat);
      g.add(dMesh);

      const rotMat = new THREE.MeshBasicMaterial({ color: colorHex });
      [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([rx, rz]) => {
        const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 6), rotMat);
        rMesh.position.set(rx, 1, rz);
        g.add(rMesh);
      });

      // 體積探照燈開口圓錐
      const coneGeo = new THREE.ConeGeometry(38, 125, 24, 1, true);
      coneGeo.translate(0, -62.5, 0);

      const coneMat = new THREE.ShaderMaterial({
        vertexShader: searchlightVertexShader,
        fragmentShader: searchlightFragmentShader,
        uniforms: {
          uColor: { value: new THREE.Color(colorHex) },
          uTime: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide, // 單面正面渲染，杜絕內外雙重疊加過曝
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      g.add(coneMesh);

      // 光源發光光暈 (Bloom Halo Sprite)
      const haloGeo = new THREE.PlaneGeometry(16, 16);
      const haloMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.position.set(0, -2, 0);
      g.add(haloMesh);

      // 地面跟隨橢圓光斑 Decal
      const spotGeo = new THREE.PlaneGeometry(45, 60);
      const spotMat = new THREE.MeshBasicMaterial({
        map: spotlightDecalTex,
        transparent: true,
        opacity: 0.75,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const spotMesh = new THREE.Mesh(spotGeo, spotMat);
      spotMesh.rotation.x = -Math.PI / 2;
      spotMesh.position.set(baseX, -59.4, baseZ);
      scene.add(spotMesh);

      g.position.set(baseX, baseY, baseZ);
      scene.add(g);
      drones.push({
        group: g,
        cone: coneMesh,
        coneMat,
        spotMesh,
        spotMat,
        rotMat,
        haloMat,
        baseX,
        baseY,
        baseZ,
        type,
        phase: Math.random() * Math.PI * 2,
      });
    }

    createDrone(-105, 48, -310, 'primary');
    createDrone(105, 54, -180, 'secondary');

    // ======================================================================
    // 6. 動態渲染與更新循環
    // ======================================================================
    let lastTime = performance.now();
    let gridOffset = 0;
    let animId = null;
    // cameraParallax：平滑後實際值；parTarget：updateParallax 傳入並夾限 (±60) 的目標
    const cameraParallax = { x: 0, y: 0 };
    const parTarget = { x: 0, y: 0 };
    let curPulse = 0;

    function renderFrame(now) {
      animId = requestAnimationFrame(renderFrame);
      if (document.hidden) return;

      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // 6.0 音樂節拍脈衝衰減 (Beat Pulse Decay)
      if (curPulse > 0.005) {
        curPulse *= 0.88;
      } else {
        curPulse = 0;
      }

      // 6.1 地板流動與物理推進同調
      const V_Z = 135;
      const tileLen = 1600 / 28;
      gridOffset += (V_Z * dt) / tileLen;
      gridTex.offset.y = gridOffset % 1;
      groundStreakTex.offset.y = (gridOffset * 0.7) % 1;

      // 6.2 柱狀塔環形跑馬燈持續自轉滾動
      marqueeTex.offset.x = (marqueeTex.offset.x + dt * 0.14) % 1;

      // 判斷是否處於遊戲對局實戰狀態 (in-game)
      const inGame = typeof document !== 'undefined' && document.body && document.body.classList.contains('in-game');

      // 對局時隱藏城市大樓群與飛行物件，確保打牌 100% 乾淨零干擾
      if (buildingGroup.visible !== !inGame) {
        buildingGroup.visible = !inGame;
      }
      spinners.forEach((s) => {
        if (s.group.visible !== !inGame) s.group.visible = !inGame;
      });
      drones.forEach((d) => {
        if (d.group.visible !== !inGame) d.group.visible = !inGame;
        if (d.spotMesh.visible !== (!inGame && quality !== 'low')) {
          d.spotMesh.visible = !inGame && quality !== 'low';
        }
      });
      if (hologramGroup.visible !== (!inGame && quality !== 'low')) {
        hologramGroup.visible = !inGame && quality !== 'low';
      }
      if (trafficGroup.visible !== (!inGame && quality !== 'low')) {
        trafficGroup.visible = !inGame && quality !== 'low';
      }

      // 6.3 兩側夜城巨構建築迎面呼嘯奔流 (非打牌中才計算移動)
      if (!inGame) {
        buildings.forEach((b) => {
          b.root.position.z += V_Z * dt;
          if (b.root.position.z > 160) {
            b.root.position.z -= 740;
            b.root.position.x = b.side === 'left' ? -175 - Math.random() * 125 : 175 + Math.random() * 125;
            // 關鍵修改：大樓繞回遠方時輪替看板貼圖，永遠保持視覺豐富多樣！
            if (b.screenMesh) {
              b.billboardIdx = (b.billboardIdx + 1) % 8;
              b.screenMesh.material.map = billboardTexPool[b.billboardIdx];
              b.screenMesh.material.needsUpdate = true;
            }
          }
          if (b.screenMesh) {
            b.screenMesh.material.color.setScalar(1.0 + curPulse * 0.25);
          }
        });
        windowMat.emissiveIntensity = (curTheme === 'dystopia' ? 1.05 : 1.45) * (1.0 + Math.sin(now * 0.003) * 0.06 + curPulse * 0.35);

        // 6.35 懸浮 3D 全息看板上下微浮動與微旋轉
        holograms.forEach((h) => {
          h.mesh.position.y = h.baseY + Math.sin(now * 0.002 + h.seed) * 5;
          h.mesh.rotation.y = h.baseRotY + Math.sin(now * 0.0015 + h.seed) * 0.12;
          const pulseScale = 1.0 + curPulse * 0.08;
          h.mesh.scale.set(pulseScale, pulseScale, 1.0);
        });

        // 6.36 遠景天橋車流光軌更新
        const tPos = trafficGeo.attributes.position.array;
        for (let i = 0; i < trafficCount; i++) {
          const idx = i * 6;
          const spd = trafficSpeeds[i] * dt;
          tPos[idx + 0] += spd;
          tPos[idx + 3] += spd;
          if (spd > 0 && tPos[idx + 0] > 600) {
            tPos[idx + 0] = -600;
            tPos[idx + 3] = -585;
          } else if (spd < 0 && tPos[idx + 0] < -600) {
            tPos[idx + 0] = 600;
            tPos[idx + 3] = 585;
          }
        }
        trafficGeo.attributes.position.needsUpdate = true;
      }

      // 6.4 斜切動態立體雨絲更新循環
      const pos = rainGeo.attributes.position.array;
      const dy = 440 * dt;
      const dz = (V_Z * 0.3) * dt;
      for (let i = 0; i < rainCount; i++) {
        const idx = i * 6;
        pos[idx + 1] -= dy;
        pos[idx + 4] -= dy;
        pos[idx + 2] += dz;
        pos[idx + 5] += dz;
        if (pos[idx + 1] < -60) {
          const rx = (Math.random() - 0.5) * 600;
          const ry = 140 + Math.random() * 60;
          const rz = -460 + Math.random() * 560;
          pos[idx + 0] = rx;
          pos[idx + 1] = ry;
          pos[idx + 2] = rz;
          pos[idx + 3] = rx;
          pos[idx + 4] = ry - 18;
          pos[idx + 5] = rz + 3;
        }
      }
      rainGeo.attributes.position.needsUpdate = true;

      // 6.5 3D 穿梭飛車巡航
      if (!inGame) {
        spinners.forEach((s) => {
          s.group.position.z += (V_Z + s.relSpeed) * dt;
          s.group.position.y = s.baseY + Math.sin(now * 0.003 + s.seed) * 3;
          if (s.relSpeed >= 0 && s.group.position.z > 180) {
            s.group.position.z = -580;
          } else if (s.relSpeed < 0 && s.group.position.z < -600) {
            s.group.position.z = 160;
          }
        });

        // 6.6 巡邏無人機隊列前進與次表面散射探照燈
        drones.forEach((d) => {
          d.group.position.z += V_Z * dt;
          if (d.group.position.z > 160) {
            d.group.position.z -= 740;
          }
          d.phase += dt * 0.85;
          d.group.position.x = d.baseX + Math.sin(d.phase * 0.7) * 6;
          d.group.position.y = d.baseY + Math.cos(d.phase * 1.2) * 4;

          // 較慢、範圍較廣的柔和掃動，且探照燈絕不越過中央打牌區 (|x| >= 60)
          d.cone.rotation.z = Math.sin(d.phase * 0.8) * 0.28;
          d.cone.rotation.x = 0.22 + Math.cos(d.phase * 0.6) * 0.22;
          d.coneMat.uniforms.uTime.value = now * 0.001;

          // 地面橢圓光斑隨探照燈方向跟動
          d.spotMesh.position.x = d.group.position.x + Math.sin(d.cone.rotation.z) * 105;
          d.spotMesh.position.z = d.group.position.z + Math.sin(d.cone.rotation.x) * 105;
        });

        // 6.7 避雷針紅燈閃爍 (1 Hz 週期)
        const beaconBlink = Math.sin(now * 0.006) > 0;
        buildingGroup.traverse((child) => {
          if (child.userData && child.userData.isBeacon) {
            child.visible = beaconBlink;
          }
        });
      }

      // 6.75 繪景層不再手動位移（舊做法讓最近層位移最多、方向與街景相反）。
      // 改由相機真實平移產生透視視差：越遠移動越少。
      // 實戰對局時只保留最遠層（調暗）；低畫質真的少一層，不再被每幀覆寫。
      layer1Mesh.visible = true;
      layer1Mesh.material.opacity = inGame ? 0.42 : 1.0;
      layer2Mesh.visible = !inGame;
      layer3Mesh.visible = !inGame;
      layer4Mesh.visible = !inGame && quality !== 'low';

      // 對局時保留 CSS #floor，關閉 three.js 地格與地平線，避免雙重網格閃爍
      floorMesh.visible = !inGame;
      horizonLine.visible = !inGame;
      groundSheenMat.opacity = inGame ? 0.15 : 0.45;

      // 6.8 攝影機視差：平滑跟隨（lerp）＋夾限，相機與注視點一起平移
      const kPar = 1 - Math.exp(-dt * 2.5);
      cameraParallax.x += (parTarget.x - cameraParallax.x) * kPar;
      cameraParallax.y += (parTarget.y - cameraParallax.y) * kPar;
      camera.position.x = cameraParallax.x;
      camera.position.y = 15 + cameraParallax.y * 0.6;
      camera.lookAt(cameraParallax.x * 0.85, 15 + cameraParallax.y * 0.3, -450);

      // 依主題決定是否啟用 Bloom (霓虹主題全開光學輝光；反烏托邦嚴格遵守平塗無發光規範)
      const useBloom = curTheme === 'neon' && quality !== 'low';
      if (composer && useBloom) {
        if (bloomPass) {
          bloomPass.strength = 0.85 * (1.0 + curPulse * 0.3);
        }
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    }

    animId = requestAnimationFrame(renderFrame);

    // ======================================================================
    // 7. API 介面
    // ======================================================================
    return {
      setTheme: function (theme) {
        curTheme = theme;
        scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

        // 重新生成遠景 4 層繪景大圖
        layer1Tex.image = generateFarSkylineCanvas(theme);
        layer1Tex.needsUpdate = true;

        layer2Tex.image = generateMidFarMegastructuresCanvas(theme);
        layer2Tex.needsUpdate = true;

        layer3Tex.image = generateTechMonolithsCanvas(theme);
        layer3Tex.needsUpdate = true;

        layer4Tex.image = generateFarHologramsCanvas(theme);
        layer4Tex.needsUpdate = true;

        // 重新生成 8 種看板池
        for (let i = 0; i < 8; i++) {
          billboardTexPool[i].image = generateBillboardCanvas(theme, i);
          billboardTexPool[i].needsUpdate = true;
        }

        gridTex.image = generateGridCanvas(theme);
        gridTex.needsUpdate = true;

        groundStreakTex.image = generateGroundReflectionCanvas(theme);
        groundStreakTex.needsUpdate = true;

        spotlightDecalTex.image = generateSpotlightDecalCanvas(theme);
        spotlightDecalTex.needsUpdate = true;

        windowTex.image = generateDenseWindowCanvas(theme);
        windowTex.needsUpdate = true;

        marqueeTex.image = generateMarqueeCanvas(theme);
        marqueeTex.needsUpdate = true;

        neoEdenTex.image = generateNeoEdenSignCanvas(theme);
        neoEdenTex.needsUpdate = true;

        horizonMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.opacity = theme === 'dystopia' ? 0.35 : 0.5;
        rainMat.color.setHex(theme === 'dystopia' ? 0xe6dcc3 : 0xc8f0ff);
        rainMat.opacity = theme === 'dystopia' ? 0.18 : 0.25;

        // 更新飛車與光軌顏色
        spinners.forEach((s) => {
          const col = theme === 'dystopia'
            ? (s.type === 'primary' ? 0xf2b824 : 0xff4a24)
            : (s.type === 'primary' ? 0x00f0ff : 0xff00aa);
          s.bodyMat.color.setHex(col);
          s.trailMat.color.setHex(col);
        });

        // 更新無人機顏色與探照燈著色器顏色
        drones.forEach((d) => {
          const col = theme === 'dystopia'
            ? (d.type === 'primary' ? 0xf2b824 : 0xff4a24)
            : (d.type === 'primary' ? 0x00f0ff : 0xff00aa);
          d.rotMat.color.setHex(col);
          d.haloMat.color.setHex(col);
          d.coneMat.uniforms.uColor.value.setHex(col);
        });

        // 更新避雷針信號燈
        buildingGroup.traverse((child) => {
          if (child.userData && child.userData.isBeacon && child.userData.mat) {
            child.userData.mat.color.setHex(theme === 'dystopia' ? 0xff4a24 : 0xff0055);
          }
        });

        // 更新全息看板邊框
        holograms.forEach((h) => {
          h.frameMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        });

        trafficMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        windowMat.emissiveIntensity = theme === 'dystopia' ? 1.05 : 1.45;
      },
      setQuality: function (q) {
        quality = q === 'low' ? 'low' : 'high';
        if (quality === 'low') {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
          layer4Mesh.visible = false;
          trafficGroup.visible = false;
          hologramGroup.visible = false;
          drones.forEach((d) => { d.spotMesh.visible = false; });
        } else {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
          layer4Mesh.visible = true;
          trafficGroup.visible = true;
          hologramGroup.visible = true;
          drones.forEach((d) => { d.spotMesh.visible = true; });
        }
      },
      updateParallax: function (sway, tilt) {
        // sway 為 CSS 鏡頭擺動（度）；對局 shift 可達 ±26，舊版 ×35 會暴衝到 ±910 → 改 ×14 並夾限 ±60
        parTarget.x = Math.max(-60, Math.min(60, (sway || 0) * 14));
        parTarget.y = Math.max(-30, Math.min(30, ((typeof tilt === 'number' ? tilt : 15) - 15) * 1.2));
      },
      pulse: function (val) {
        curPulse = Math.max(curPulse, typeof val === 'number' ? Math.max(0, Math.min(1, val)) : 1.0);
      },
      resize: function (w, h) {
        width = w || canvas.clientWidth || window.innerWidth;
        height = h || canvas.clientHeight || window.innerHeight;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
        if (composer) {
          composer.setSize(width, height);
        }
      },
      destroy: function () {
        if (animId) cancelAnimationFrame(animId);
        if (composer) {
          composer.dispose();
        }
        renderer.dispose();
      },
    };
  }

  BA.createBg3D = createBg3D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
