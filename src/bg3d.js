// Beat Attack v0.5 — WebGL 3D 賽博龐克夜城背景渲染引擎 (Three.js)
// 包含地平線橫紋落日、3D 流動透視方格網、高密度摩天巨構、巨幅外牆 LED 藝伎屏、
// 柱狀塔環形滾動跑馬燈、VALHALLA 懸臂招牌、立體斜切雨絲粒子、濕滑地面倒影、穿梭飛車與無人機探照燈。
// 永遠坐落於背景深處 (Z: -300 ~ -700)，兩側分佈 (|x| >= 140)，絕不干擾前景 3D 牌桌與卡牌。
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
    const camera = new THREE.PerspectiveCamera(48, width / height, 1, 2200);
    camera.position.set(0, 15, 120);
    camera.lookAt(0, 15, -450);

    // 2.1 後處理管線 (UnrealBloomPass + OutputPass: 賦予霓虹與窗格光學漫射輝光)
    let composer = null;
    let bloomPass = null;
    if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass && THREE.OutputPass) {
      try {
        composer = new THREE.EffectComposer(renderer);
        const renderPass = new THREE.RenderPass(scene, camera);
        composer.addPass(renderPass);

        bloomPass = new THREE.UnrealBloomPass(
          new THREE.Vector2(width, height),
          opts.theme === 'dystopia' ? 0.6 : 0.85,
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
    const fogNeon = new THREE.FogExp2(0x060512, 0.0016);
    const fogDystopia = new THREE.FogExp2(0x0f0e0c, 0.0022);
    scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.85);
    dirLight.position.set(60, 140, -100);
    scene.add(dirLight);

    // ======================================================================
    // 4. 程序式次世代材質貼圖生成器 (Offscreen Canvas Textures, Zero-Asset)
    // ======================================================================

    // 4.1 遠景繪景層 1: 最遠天際線剪影與高空深邃夜空 (Far Skyline Silhouette, 2048x768)
    function generateFarSkylineCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 768;
      const ctx = cv.getContext('2d');

      // 深邃電影級夜空 (Sky Gradient)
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

      // 高空微光星芒 (Atmospheric Dust)
      ctx.fillStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.35)' : 'rgba(160,200,255,0.45)';
      for (let i = 0; i < 80; i++) {
        const sx = (i * 97) % 2048;
        const sy = ((i * 53) % 360) + 20;
        const sr = (i % 3 === 0) ? 1.5 : 0.8;
        ctx.fillRect(sx, sy, sr, sr);
      }

      // 無窮遠高密度天際線剪影 (Far Skyline Silhouette, 50+ 摩天樓群)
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

    // 4.2 遠景繪景層 2: 遠處巨構大樓與立體空中連廊 (Mid-Far Megastructures & Skybridges, 2048x768)
    function generateMidFarMegastructuresCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 2048; cv.height = 768;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 2048, 768);

      const groundY = 660;
      const colorBase = theme === 'dystopia' ? '#0a0908' : '#090615';
      const colorAccent = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      const colorWarn = theme === 'dystopia' ? '#ff4a24' : '#ff00aa';

      const megaBuildings = [
        { x: 40, w: 140, h: 420 },
        { x: 210, w: 110, h: 360 },
        { x: 350, w: 180, h: 490 },
        { x: 560, w: 120, h: 330 },
        { x: 700, w: 200, h: 540 },
        { x: 930, w: 130, h: 380 },
        { x: 1090, w: 190, h: 510 },
        { x: 1310, w: 115, h: 350 },
        { x: 1450, w: 170, h: 460 },
        { x: 1650, w: 130, h: 400 },
        { x: 1810, w: 180, h: 480 },
      ];

      megaBuildings.forEach((b, idx) => {
        const topY = groundY - b.h;

        // 樓體主結構
        ctx.fillStyle = colorBase;
        ctx.fillRect(b.x, topY, b.w, b.h + 100);

        // 邊緣高光導軌 (Edge glow)
        ctx.strokeStyle = idx % 2 === 0 ? colorAccent : colorWarn;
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
        { x1: 180, x2: 210, y: groundY - 260 },
        { x1: 530, x2: 560, y: groundY - 290 },
        { x1: 680, x2: 700, y: groundY - 380 },
        { x1: 900, x2: 930, y: groundY - 310 },
        { x1: 1280, x2: 1310, y: groundY - 270 },
        { x1: 1620, x2: 1650, y: groundY - 330 },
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

    // 4.3 遠景繪景層 3: 懸浮全息廣告巨幕與霓虹海 (Far Holographic Billboards, 2048x512)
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

      // 3. 中央偏右全息神經義體眼 HUD (Cybernetic Eye Reticle)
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
      ctx.fillText('KIROSHI OPTICS // TARGET: ACQUIRED', 940, 200);
      ctx.restore();

      // 4. 右側「VALHALLA // BAR」發光全息橫幅
      ctx.save();
      ctx.strokeStyle = cPink;
      ctx.lineWidth = 3;
      ctx.strokeRect(1440, 60, 280, 100);
      ctx.fillStyle = theme === 'dystopia' ? 'rgba(255,74,36,0.16)' : 'rgba(255,0,170,0.16)';
      ctx.fillRect(1440, 60, 280, 100);

      ctx.fillStyle = cPink;
      ctx.font = 'bold 36px monospace';
      ctx.fillText('VALHALLA', 1475, 115);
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

    // 4.3 3D 透視地表方格網 (Flowing Perspective Grid)
    function generateGridCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);

      const mainColor = theme === 'dystopia' ? 'rgba(242,184,36,0.7)' : 'rgba(0,240,255,0.75)';
      const subColor = theme === 'dystopia' ? 'rgba(230,220,195,0.22)' : 'rgba(210,100,255,0.32)';

      // 外邊框
      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, 512, 512);

      // 細部網格
      ctx.strokeStyle = subColor;
      ctx.lineWidth = 2;
      const step = 64;
      for (let x = step; x < 512; x += step) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
      }
      for (let y = step; y < 512; y += step) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
      }
      return cv;
    }

    // 4.4 高密度微型窗格矩陣貼圖 (Dense Window Matrix)
    // 32 列 x 96 行 = 3072 個細膩辦公室窗格，多色溫、帶結構設備層
    function generateDenseWindowCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 1024;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = theme === 'dystopia' ? '#0d0d0c' : '#080714';
      ctx.fillRect(0, 0, 512, 1024);

      const cols = 32, rows = 96;
      const dx = 512 / cols, dy = 1024 / rows;

      for (let r = 0; r < rows; r++) {
        // 每 16 層為設備層（無窗格，帶紅色/橘色警示細線）
        if (r % 16 === 0) {
          ctx.fillStyle = theme === 'dystopia' ? '#222' : '#141026';
          ctx.fillRect(0, r * dy, 512, dy);
          ctx.fillStyle = theme === 'dystopia' ? '#ff4a24' : '#ff0055';
          ctx.fillRect(0, r * dy + dy * 0.45, 512, 2.5);
          continue;
        }

        for (let c = 0; c < cols; c++) {
          if (Math.random() < 0.28) continue; // 隨機熄滅

          if (theme === 'dystopia') {
            const rnd = Math.random();
            if (rnd < 0.65) ctx.fillStyle = '#f2b824'; // 鈉黃
            else if (rnd < 0.85) ctx.fillStyle = '#e6dcc3'; // 紙白
            else ctx.fillStyle = '#ff4a24'; // 警示紅
          } else {
            const rnd = Math.random();
            if (rnd < 0.45) ctx.fillStyle = '#ffe066'; // 溫暖亮金
            else if (rnd < 0.82) ctx.fillStyle = '#00f0ff'; // 冰川青
            else if (rnd < 0.94) ctx.fillStyle = '#ff00aa'; // 賽博洋紅
            else ctx.fillStyle = '#ffffff'; // 冷白
          }
          ctx.fillRect(c * dx + 2.5, r * dy + 1.8, dx - 5, dy - 3.6);
        }
      }

      // 建築垂直霓虹導光凹槽裝飾線
      ctx.strokeStyle = theme === 'dystopia' ? 'rgba(242,184,36,0.45)' : 'rgba(0,240,255,0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(8, 0); ctx.lineTo(8, 1024);
      ctx.moveTo(504, 0); ctx.lineTo(504, 1024);
      ctx.stroke();

      return cv;
    }

    // 4.5 巨幅外牆 LED 藝伎屏與蜂巢光網 (Hero LED Facade, 參考圖 1 核心)
    function generateGeishaMegaCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 1024;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = theme === 'dystopia' ? '#09080b' : '#060411';
      ctx.fillRect(0, 0, 512, 1024);

      const color = theme === 'dystopia' ? '#f2b824' : '#00f0ff';
      const accent = theme === 'dystopia' ? '#ff4a24' : '#ff00aa';

      // A. 頂部六角蜂巢幾何電網 (Hexagonal Mesh, y: 0 ~ 260)
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      const hexR = 24;
      const hexH = hexR * Math.sqrt(3);
      for (let y = 16; y < 250; y += hexH) {
        for (let x = 16; x < 512; x += hexR * 3) {
          drawHex(ctx, x, y, hexR);
          drawHex(ctx, x + hexR * 1.5, y + hexH / 2, hexR);
        }
      }
      function drawHex(c, hx, hy, hr) {
        c.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i;
          const px = hx + hr * Math.cos(a);
          const py = hy + hr * Math.sin(a);
          if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
        }
        c.closePath();
        c.stroke();
      }

      // 六角光網發光節點
      ctx.fillStyle = color;
      for (let i = 0; i < 28; i++) {
        const nx = 30 + Math.random() * 450;
        const ny = 20 + Math.random() * 220;
        ctx.beginPath();
        ctx.arc(nx, ny, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // B. 全息廣告橫幅
      ctx.fillStyle = theme === 'dystopia' ? '#1c1810' : '#140828';
      ctx.fillRect(24, 255, 464, 46);
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 255, 464, 46);
      ctx.fillStyle = color;
      ctx.font = 'bold 20px monospace';
      ctx.fillText('KIROSHI OPTICAL // CHOOSE A BETTER YOU', 38, 286);

      // C. 中央巨型藝伎面部投影 (y: 310 ~ 860)
      ctx.save();
      // 外框發光線
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(32, 310, 448, 540);

      // 藝伎臉廓剪影 (高反差純白/粉白粉面)
      ctx.fillStyle = theme === 'dystopia' ? '#e6dcc3' : '#f0f3ff';
      ctx.beginPath();
      ctx.moveTo(256, 360);
      ctx.quadraticCurveTo(360, 420, 340, 580);
      ctx.quadraticCurveTo(330, 680, 256, 740);
      ctx.quadraticCurveTo(182, 680, 172, 580);
      ctx.quadraticCurveTo(152, 420, 256, 360);
      ctx.fill();

      // 島田髷髮型 (黑色厚重髮髻)
      ctx.fillStyle = '#0a0a0f';
      ctx.beginPath();
      ctx.ellipse(256, 360, 115, 60, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(256, 330, 75, 0, Math.PI, true);
      ctx.fill();

      // 金色髮簪
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(140, 330); ctx.lineTo(370, 345);
      ctx.stroke();

      // 額前紅色旭日紅印
      ctx.fillStyle = '#ff2a44';
      ctx.beginPath();
      ctx.arc(256, 450, 26, 0, Math.PI * 2);
      ctx.fill();

      // 丹鳳眼線
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(205, 520); ctx.quadraticCurveTo(225, 510, 240, 525);
      ctx.moveTo(307, 520); ctx.quadraticCurveTo(287, 510, 272, 525);
      ctx.stroke();

      // 硃砂紅唇
      ctx.fillStyle = '#ff1a3c';
      ctx.beginPath();
      ctx.moveTo(256, 620);
      ctx.lineTo(270, 634); ctx.lineTo(256, 642); ctx.lineTo(242, 634);
      ctx.closePath();
      ctx.fill();

      // 領口和服斜紋
      ctx.strokeStyle = accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(180, 720); ctx.lineTo(256, 790); ctx.lineTo(332, 720);
      ctx.moveTo(170, 750); ctx.lineTo(256, 820); ctx.lineTo(342, 750);
      ctx.stroke();

      // D. 物理光柵掃描線 (Scanline Raster, 完整還原巨型 LED 晶片立面)
      ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
      for (let y = 310; y < 850; y += 4) {
        ctx.fillRect(32, y, 448, 2);
      }
      ctx.restore();

      // E. 底部標語
      ctx.fillStyle = color;
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('新港市・AR // GHOST PROTOCOL', 40, 895);
      ctx.fillStyle = accent;
      ctx.font = 'bold 16px monospace';
      ctx.fillText('SECTOR-09 ARCHITECTURE INTERFACE', 40, 925);

      return cv;
    }

    // 4.6 柱狀摩天塔環形滾動跑馬燈貼圖 (Cylindrical Marquee, 參考圖 1 核心)
    function generateMarqueeCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 1024; cv.height = 256;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#06060c';
      ctx.fillRect(0, 0, 1024, 256);

      const isDystopia = theme === 'dystopia';
      const bgTop = isDystopia ? '#ff4a24' : '#ff0077';
      const bgMid = isDystopia ? '#1a1814' : '#08142a';

      // 跑馬燈帶 1: 粗體文字循環帶 (y: 0 ~ 85)
      ctx.fillStyle = bgTop;
      ctx.fillRect(0, 4, 1024, 76);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px monospace';
      const text1 = isDystopia
        ? '■ PLUG IN NOW ■ COMPLIANCE ■ SECTOR-09 ■ PLUG IN NOW ■ COMPLIANCE ■ '
        : '★ PLUG IN NOW ★ NETWORK ACCESS ★ BEAT DYNAMICS ★ PLUG IN NOW ★ ';
      ctx.fillText(text1, 10, 56);

      // 跑馬燈帶 2: 生化光學瞳孔與雷達儀表 HUD (y: 85 ~ 180)
      ctx.fillStyle = bgMid;
      ctx.fillRect(0, 85, 1024, 95);
      ctx.strokeStyle = isDystopia ? '#f2b824' : '#00f0ff';
      ctx.lineWidth = 2.5;

      // 循環繪製多組光學儀表
      for (let ox = 80; ox < 1024; ox += 256) {
        // 同心圓瞄準環
        ctx.beginPath();
        ctx.arc(ox, 132, 34, 0, Math.PI * 2);
        ctx.arc(ox, 132, 18, 0, Math.PI * 2);
        ctx.stroke();
        // 十字光標
        ctx.beginPath();
        ctx.moveTo(ox - 44, 132); ctx.lineTo(ox + 44, 132);
        ctx.moveTo(ox, 132 - 44); ctx.lineTo(ox, 132 + 44);
        ctx.stroke();
        // 波形頻譜
        ctx.strokeRect(ox + 55, 114, 75, 36);
        ctx.beginPath();
        ctx.moveTo(ox + 60, 132);
        ctx.lineTo(ox + 75, 120);
        ctx.lineTo(ox + 90, 144);
        ctx.lineTo(ox + 105, 124);
        ctx.lineTo(ox + 120, 132);
        ctx.stroke();
      }

      // 跑馬燈帶 3: 企業圖騰標誌帶 (y: 180 ~ 256)
      ctx.fillStyle = isDystopia ? '#f2b824' : '#00f0ff';
      ctx.fillRect(0, 185, 1024, 65);
      ctx.fillStyle = '#0a0a0f';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('BEAT ATTACK // 音撃要塞 // ADVANCED CYBERNETICS // BEAT ATTACK // 音撃要塞 // ', 10, 228);

      return cv;
    }

    // 4.7 懸臂立體霓虹招牌「VALHALLA」與日式燈箱貼圖 (參考圖 2 核心)
    function generateValhallaSignCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 128;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = '#0a0a0e';
      ctx.fillRect(0, 0, 512, 128);

      const color = theme === 'dystopia' ? '#ff4a24' : '#ff0055';
      const sub = theme === 'dystopia' ? '#f2b824' : '#00f0ff';

      // 招牌邊框
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.strokeRect(6, 6, 500, 116);

      // 發光英文字「VALHALLA」
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 62px sans-serif';
      ctx.fillText('VALHALLA', 26, 88);

      // 霓虹副標籤
      ctx.fillStyle = sub;
      ctx.font = 'bold 20px monospace';
      ctx.fillText('BAR & CYBER // 24H', 355, 46);
      ctx.fillText('ホテル雷門', 380, 84);

      return cv;
    }

    // 4.8 濕滑地表倒影長光帶貼圖 (Wet Asphalt Reflection Streak)
    function generateGroundReflectionCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 256, 512);

      const col1 = theme === 'dystopia' ? 'rgba(255,74,36,0.65)' : 'rgba(255,0,170,0.65)';
      const col2 = theme === 'dystopia' ? 'rgba(242,184,36,0.5)' : 'rgba(0,240,255,0.55)';

      // 垂直定向拉伸水漬漸層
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

    // ======================================================================
    // 5. 創建 3D 物件群
    // ======================================================================

    // 5.1 遠景多平面繪景分層 (Far-Field Multiplane Matte Layers, 方案 C)
    // 取代舊的單一落日，改以 3 層深邃多平面大圖構成電影級景深視差
    let layer1Tex = new THREE.CanvasTexture(generateFarSkylineCanvas(curTheme));
    const layer1Geo = new THREE.PlaneGeometry(1400, 520);
    const layer1Mat = new THREE.MeshBasicMaterial({
      map: layer1Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer1Mesh = new THREE.Mesh(layer1Geo, layer1Mat);
    layer1Mesh.position.set(0, 160, -750);
    scene.add(layer1Mesh);

    let layer2Tex = new THREE.CanvasTexture(generateMidFarMegastructuresCanvas(curTheme));
    const layer2Geo = new THREE.PlaneGeometry(1200, 480);
    const layer2Mat = new THREE.MeshBasicMaterial({
      map: layer2Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer2Mesh = new THREE.Mesh(layer2Geo, layer2Mat);
    layer2Mesh.position.set(0, 130, -650);
    scene.add(layer2Mesh);

    let layer3Tex = new THREE.CanvasTexture(generateFarHologramsCanvas(curTheme));
    const layer3Geo = new THREE.PlaneGeometry(1000, 420);
    const layer3Mat = new THREE.MeshBasicMaterial({
      map: layer3Tex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const layer3Mesh = new THREE.Mesh(layer3Geo, layer3Mat);
    layer3Mesh.position.set(0, 100, -560);
    scene.add(layer3Mesh);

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

    // 5.3 兩側 3D 複合夜城巨構建築群 (Megastructure Corridor)
    // 共享材質
    let windowTex = new THREE.CanvasTexture(generateDenseWindowCanvas(curTheme));
    windowTex.wrapS = THREE.RepeatWrapping;
    windowTex.wrapT = THREE.RepeatWrapping;

    let geishaMegaTex = new THREE.CanvasTexture(generateGeishaMegaCanvas(curTheme));
    let marqueeTex = new THREE.CanvasTexture(generateMarqueeCanvas(curTheme));
    marqueeTex.wrapS = THREE.RepeatWrapping;
    marqueeTex.wrapT = THREE.ClampToEdgeWrapping;

    let valhallaTex = new THREE.CanvasTexture(generateValhallaSignCanvas(curTheme));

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

    function createMegastructure(side, initialZ, typeIdx) {
      const root = new THREE.Group();
      const isLeft = side === 'left';
      let bMesh = null;
      let w = 80, h = 170, d = 80;

      if (typeIdx === 0) {
        // [巨構 A: 泰瑞爾階梯巨塔 + 外牆巨幅 LED 藝伎屏 + 蜂巢頂 Crown]
        w = 95; h = 190; d = 85;
        // 主樓體
        const bodyGeo = new THREE.BoxGeometry(w, h, d);
        const bodyMesh = new THREE.Mesh(bodyGeo, windowMat);
        bodyMesh.position.y = -60 + h / 2;
        root.add(bodyMesh);

        // 巨幅外牆 LED 藝伎屏 (朝向中央走廊內側)
        const screenGeo = new THREE.PlaneGeometry(w * 0.9, h * 0.78);
        const screenMat = new THREE.MeshBasicMaterial({
          map: geishaMegaTex,
          side: THREE.DoubleSide,
        });
        const screenMesh = new THREE.Mesh(screenGeo, screenMat);
        screenMesh.position.set(isLeft ? (w / 2 + 1) : -(w / 2 + 1), -60 + h * 0.52, 0);
        screenMesh.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
        root.add(screenMesh);

        // 頂部 Spire 避雷針天線
        const antGeo = new THREE.CylinderGeometry(0.8, 1.8, 45, 6);
        const antMat = new THREE.MeshBasicMaterial({ color: 0x777777 });
        const ant = new THREE.Mesh(antGeo, antMat);
        ant.position.set(0, -60 + h + 22.5, 0);
        root.add(ant);

        // 紅色航空警示燈
        const bGeo = new THREE.SphereGeometry(3, 8, 8);
        const bMat = new THREE.MeshBasicMaterial({ color: curTheme === 'dystopia' ? 0xff4a24 : 0xff0055 });
        bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.position.set(0, -60 + h + 45, 0);
        bMesh.userData.isBeacon = true;
        bMesh.userData.mat = bMat;
        root.add(bMesh);

      } else if (typeIdx === 1) {
        // [巨構 B: 圓柱摩天塔 + 3 層環繞滾動跑馬燈] (參考圖 1 核心)
        w = 70; h = 210; d = 70;
        const cylGeo = new THREE.CylinderGeometry(w / 2, w / 2, h, 28);
        const cylMesh = new THREE.Mesh(cylGeo, windowMat);
        cylMesh.position.y = -60 + h / 2;
        root.add(cylMesh);

        // 環繞跑馬燈圓柱套層
        const ringGeo = new THREE.CylinderGeometry(w / 2 + 1.2, w / 2 + 1.2, h * 0.42, 28, 1, true);
        const ringMat = new THREE.MeshBasicMaterial({
          map: marqueeTex,
          side: THREE.DoubleSide,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = -60 + h * 0.55;
        root.add(ringMesh);

        // 頂部圓錐發光穹頂
        const domeGeo = new THREE.ConeGeometry(w / 2, 35, 24);
        const domeMat = new THREE.MeshBasicMaterial({
          color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
          wireframe: true,
        });
        const dome = new THREE.Mesh(domeGeo, domeMat);
        dome.position.set(0, -60 + h + 17.5, 0);
        root.add(dome);

      } else if (typeIdx === 2) {
        // [巨構 C: 弧形要塞 + 懸臂「VALHALLA」立體霓虹招牌] (參考圖 2 核心)
        w = 80; h = 160; d = 75;
        const boxGeo = new THREE.BoxGeometry(w, h, d);
        const boxMesh = new THREE.Mesh(boxGeo, windowMat);
        boxMesh.position.y = -60 + h / 2;
        root.add(boxMesh);

        // 懸臂「VALHALLA」招牌燈箱（向街心凸出）
        const signGeo = new THREE.BoxGeometry(isLeft ? 38 : 38, 14, 4);
        const signMat = new THREE.MeshBasicMaterial({ map: valhallaTex });
        const signMesh = new THREE.Mesh(signGeo, signMat);
        signMesh.position.set(isLeft ? (w / 2 + 16) : -(w / 2 + 16), -60 + 55, 12);
        signMesh.rotation.y = isLeft ? 0.35 : -0.35;
        root.add(signMesh);

        // 建築側邊發光電路導軌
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

        // 天橋 (Skybridge)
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

      // 共通頂樓機組與天線陣列 (Rooftop Mechanical Units & Communications Array)
      if (typeIdx !== 1) { // 圓柱塔自帶發光穹頂，其餘巨構增加頂樓工業機械機組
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

      // 橫向位置限制：絕不進入中央打牌通道 (|x| >= 170)
      const x = isLeft ? -175 - Math.random() * 125 : 175 + Math.random() * 125;
      root.position.set(x, 0, initialZ);

      buildingGroup.add(root);
      buildings.push({ root, side, w, h, d, bMesh, typeIdx });
    }

    // 左右各 7 座巨構，均勻梯次分佈於 Z: -580 ~ +90
    const leftZ = [-560, -460, -360, -260, -160, -60, +40];
    const rightZ = [-510, -410, -310, -210, -110, -10, +90];
    leftZ.forEach((z, i) => createMegastructure('left', z, i % 5));
    rightZ.forEach((z, i) => createMegastructure('right', z, (i + 2) % 5));

    // 5.4 斜切動態立體雨絲粒子系統 (Volumetric Angular Rain, 參考圖 2 核心)
    const rainCount = 700;
    const rainGeo = new THREE.BufferGeometry();
    const rainPositions = new Float32Array(rainCount * 6); // 每條雨線 2 個頂點 (x1,y1,z1, x2,y2,z2)

    for (let i = 0; i < rainCount; i++) {
      const rx = (Math.random() - 0.5) * 600;
      const ry = -60 + Math.random() * 220;
      const rz = -480 + Math.random() * 600;

      // 起點
      rainPositions[i * 6 + 0] = rx;
      rainPositions[i * 6 + 1] = ry;
      rainPositions[i * 6 + 2] = rz;

      // 終點 (沿陡峭斜角朝向下與迎風後方拉伸 18 單位)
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

    // 5.5 3D 穿梭飛車 (Spinners) 與立體光軌
    const spinners = [];
    function createSpinner(laneX, y, z, relSpeed, type) {
      const g = new THREE.Group();
      const colorHex = curTheme === 'dystopia'
        ? (type === 'primary' ? 0xf2b824 : 0xff4a24)
        : (type === 'primary' ? 0x00f0ff : 0xff00aa);

      // 飛車長條流線造型
      const bodyGeo = new THREE.BoxGeometry(6, 2.6, 15);
      const bodyMat = new THREE.MeshBasicMaterial({ color: colorHex });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      g.add(body);

      // 車尾立體光軌 (Trail)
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
    // 飛行車道 1 & 2：街區峽谷立體空域 (位於中央卡牌與大樓內牆之間的通透空隙 |x|: 105 ~ 110, y: 55 ~ 65)
    createSpinner(-108, 55, -420, 110, 'primary');
    createSpinner(108, 65, -250, 70, 'secondary');
    // 飛行車道 3 & 4：超高空夜空巡航道 (高於所有摩天大廈屋頂與天線 y: 230 ~ 250，橫越天際無碰撞)
    createSpinner(-180, 230, -100, -195, 'primary');
    createSpinner(175, 245, -320, 120, 'secondary');

    // 5.6 巡邏無人機與立體掃描探照燈 (Searchlight Cone)
    const drones = [];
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

      // 體積探照燈錐體
      const coneGeo = new THREE.ConeGeometry(40, 125, 18, 1, true);
      coneGeo.translate(0, -62.5, 0);
      const coneMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      g.add(coneMesh);

      g.position.set(baseX, baseY, baseZ);
      scene.add(g);
      drones.push({ group: g, cone: coneMesh, baseX, baseY, baseZ, type, rotMat, coneMat, phase: Math.random() * Math.PI * 2 });
    }
    // 巡邏無人機坐落於峽谷安全空域 (|x|: 105, y: 48 ~ 54)，探照燈斜向下掃描地面與大樓底座
    createDrone(-105, 48, -310, 'primary');
    createDrone(105, 54, -180, 'secondary');

    // ======================================================================
    // 6. 動態渲染與更新循環
    // ======================================================================
    let lastTime = performance.now();
    let gridOffset = 0;
    let animId = null;
    let cameraParallax = { x: 0, y: 0 };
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

      // 6.1 地板流動與物理推進同調 (Zero Foot-Sliding)
      const V_Z = 135; // units/sec 物理推進流速
      const tileLen = 1600 / 28; // ~57.14
      gridOffset += (V_Z * dt) / tileLen;
      gridTex.offset.y = gridOffset % 1;
      groundStreakTex.offset.y = (gridOffset * 0.7) % 1;

      // 6.2 柱狀塔環形跑馬燈持續自轉滾動 (Continuous Marquee Rotation)
      marqueeTex.offset.x = (marqueeTex.offset.x + dt * 0.14) % 1;

      // 依據需求：當實際進行遊戲打牌時 (in-game 狀態)，隱藏城市大樓與飛行載具，
      // 保證前景卡牌判讀與節奏焦點極致清晰、零干擾；在選單、設定與訓練結算時完整呈現賽博龐克夜城。
      const inGame = typeof document !== 'undefined' && document.body && document.body.classList.contains('in-game');
      if (buildingGroup.visible !== !inGame) {
        buildingGroup.visible = !inGame;
      }
      spinners.forEach((s) => {
        if (s.group.visible !== !inGame) s.group.visible = !inGame;
      });
      drones.forEach((d) => {
        if (d.group.visible !== !inGame) d.group.visible = !inGame;
      });

      // 6.3 兩側夜城巨構建築迎面呼嘯奔流 (非打牌中才計算移動)
      if (!inGame) {
        buildings.forEach((b) => {
          b.root.position.z += V_Z * dt;
          if (b.root.position.z > 160) {
            b.root.position.z -= 740; // 瞬間置入 -580 遠方濃霧區
            b.root.position.x = b.side === 'left' ? -175 - Math.random() * 125 : 175 + Math.random() * 125;
          }
        });
        windowMat.emissiveIntensity = (curTheme === 'dystopia' ? 1.05 : 1.45) * (1.0 + Math.sin(now * 0.003) * 0.06 + curPulse * 0.35);
      }

      // 6.4 斜切動態立體雨絲更新循環 (雙端點同調平移與乾淨重置)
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

      // 6.5 3D 穿梭飛車 (Spinners) 相對速度立體巡航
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

        // 6.6 巡邏無人機隊列前進與立體掃描探照燈
        drones.forEach((d) => {
          d.group.position.z += V_Z * dt;
          if (d.group.position.z > 160) {
            d.group.position.z -= 740;
          }
          d.phase += dt * 1.3;
          d.group.position.x = d.baseX + Math.sin(d.phase * 0.9) * 5;
          d.group.position.y = d.baseY + Math.cos(d.phase * 1.5) * 5;
          // 探照燈向地面格網來回掃蕩
          d.cone.rotation.z = Math.sin(d.phase * 1.3) * 0.28;
          d.cone.rotation.x = 0.2 + Math.cos(d.phase * 0.8) * 0.22;
        });

        // 6.7 避雷針紅燈閃爍
        const beaconBlink = Math.sin(now * 0.006) > 0;
        buildingGroup.traverse((child) => {
          if (child.userData && child.userData.isBeacon) {
            child.visible = beaconBlink;
          }
        });
      }

      // 6.75 遠景多平面繪景視差跟隨 (Multiplane Parallax)
      layer1Mesh.position.x = cameraParallax.x * 0.10;
      layer1Mesh.position.y = 160 + cameraParallax.y * 0.10;

      layer2Mesh.position.x = cameraParallax.x * 0.22;
      layer2Mesh.position.y = 130 + cameraParallax.y * 0.22;

      layer3Mesh.position.x = cameraParallax.x * 0.38;
      layer3Mesh.position.y = 100 + cameraParallax.y * 0.38;

      // 局內實戰打牌時：只保留最遠純淨夜空天際線 (Layer 1)，隱藏中遠巨構與全息看板，卡牌視覺極致乾淨
      layer1Mesh.visible = true;
      layer2Mesh.visible = !inGame;
      layer3Mesh.visible = !inGame;

      // 6.8 攝影機視差平滑跟隨 (Parallax)
      camera.position.x += (cameraParallax.x - camera.position.x) * 0.08;
      camera.position.y += ((15 + cameraParallax.y) - camera.position.y) * 0.08;
      camera.lookAt(0, 15, -450);

      if (composer && quality !== 'low') {
        if (bloomPass) {
          const baseBloom = curTheme === 'dystopia' ? 0.6 : 0.85;
          bloomPass.strength = baseBloom * (1.0 + curPulse * 0.3);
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

        // 重新生成遠景 3 層繪景大圖
        layer1Tex.image = generateFarSkylineCanvas(theme);
        layer1Tex.needsUpdate = true;

        layer2Tex.image = generateMidFarMegastructuresCanvas(theme);
        layer2Tex.needsUpdate = true;

        layer3Tex.image = generateFarHologramsCanvas(theme);
        layer3Tex.needsUpdate = true;

        gridTex.image = generateGridCanvas(theme);
        gridTex.needsUpdate = true;

        groundStreakTex.image = generateGroundReflectionCanvas(theme);
        groundStreakTex.needsUpdate = true;

        windowTex.image = generateDenseWindowCanvas(theme);
        windowTex.needsUpdate = true;

        geishaMegaTex.image = generateGeishaMegaCanvas(theme);
        geishaMegaTex.needsUpdate = true;

        marqueeTex.image = generateMarqueeCanvas(theme);
        marqueeTex.needsUpdate = true;

        valhallaTex.image = generateValhallaSignCanvas(theme);
        valhallaTex.needsUpdate = true;

        horizonMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.opacity = theme === 'dystopia' ? 0.35 : 0.5;
        rainMat.color.setHex(theme === 'dystopia' ? 0xe6dcc3 : 0xc8f0ff);
        rainMat.opacity = theme === 'dystopia' ? 0.28 : 0.4;

        // 更新飛車與光軌顏色
        spinners.forEach((s) => {
          const col = theme === 'dystopia'
            ? (s.type === 'primary' ? 0xf2b824 : 0xff4a24)
            : (s.type === 'primary' ? 0x00f0ff : 0xff00aa);
          s.bodyMat.color.setHex(col);
          s.trailMat.color.setHex(col);
        });

        // 更新無人機顏色
        drones.forEach((d) => {
          const col = theme === 'dystopia'
            ? (d.type === 'primary' ? 0xf2b824 : 0xff4a24)
            : (d.type === 'primary' ? 0x00f0ff : 0xff00aa);
          d.rotMat.color.setHex(col);
          d.coneMat.color.setHex(col);
        });

        // 更新避雷針信號燈
        buildingGroup.traverse((child) => {
          if (child.userData && child.userData.isBeacon && child.userData.mat) {
            child.userData.mat.color.setHex(theme === 'dystopia' ? 0xff4a24 : 0xff0055);
          }
        });

        // 更新後處理光暈與發光強度
        if (bloomPass) {
          bloomPass.strength = theme === 'dystopia' ? 0.6 : 0.85;
          bloomPass.threshold = 0.85;
        }
        windowMat.emissiveIntensity = theme === 'dystopia' ? 1.05 : 1.45;
      },
      setQuality: function (q) {
        quality = q === 'low' ? 'low' : 'high';
        if (quality === 'low') {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        } else {
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        }
      },
      updateParallax: function (sway, tilt) {
        cameraParallax.x = (sway || 0) * 35;
        cameraParallax.y = ((tilt || 15) - 15) * 1.2;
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
