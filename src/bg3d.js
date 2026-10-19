// Beat Attack v0.5 — WebGL 3D 賽博龐克夜城背景渲染引擎 (Three.js)
// 結合真實相片級賽博龐克紋理、外牆巨幅 LED 藝伎屏、PLUG IN NOW 圓柱跑馬燈、VALHALLA 懸臂招牌、
// 電路窗格矩陣、遠景夜城天際線、動態點光源光影、斜切雨絲粒子與濕滑地表倒影。
// 永遠坐落於背景深處 (Z: -300 ~ -700)，兩側分佈 (|x| >= 170)，絕不干擾前景 3D 牌桌與卡牌。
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

    // 1. 渲染器 (高動態範圍、真實色彩管線)
    const renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

    // 2. 場景與相機
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 1, 2500);
    camera.position.set(0, 15, 120);
    camera.lookAt(0, 15, -450);

    // 3. 環境、深黑大氣與霧氣 (高對比度夜景)
    let curTheme = opts.theme || 'neon';
    const fogNeon = new THREE.FogExp2(0x04030a, 0.0015);
    const fogDystopia = new THREE.FogExp2(0x0c0b09, 0.0020);
    scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

    // 暗調環境光 (拒絕泛白，確保黑夜深邃感)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.22);
    scene.add(ambientLight);

    // 微弱頂部冷光
    const dirLight = new THREE.DirectionalLight(0xddeeff, 0.45);
    dirLight.position.set(60, 150, -100);
    scene.add(dirLight);

    // 賽博龐克立體彩色點光源 (Colored PointLights: 照亮兩側大樓邊界與濕地)
    const cyanLight = new THREE.PointLight(curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff, 3.6, 600, 1.2);
    cyanLight.position.set(-185, 75, -280);
    scene.add(cyanLight);

    const pinkLight = new THREE.PointLight(curTheme === 'dystopia' ? 0xff4a24 : 0xff0077, 3.8, 600, 1.2);
    pinkLight.position.set(185, 85, -220);
    scene.add(pinkLight);

    const groundLight = new THREE.PointLight(curTheme === 'dystopia' ? 0xf2b824 : 0x38bdf8, 2.2, 450, 1.2);
    groundLight.position.set(0, -35, -160);
    scene.add(groundLight);

    // ======================================================================
    // 4. 次世代貼圖管線 (結合真實相片資產與離線 Canvas 回退)
    // ======================================================================
    const TEX = BA.TEXTURES || {};
    const texLoader = new THREE.TextureLoader();

    function getTexture(key, fallbackCanvasFn, wrapS, wrapT, repX, repY) {
      let tex;
      if (TEX[key]) {
        tex = texLoader.load(TEX[key]);
      } else if (fallbackCanvasFn) {
        tex = new THREE.CanvasTexture(fallbackCanvasFn(curTheme));
      } else {
        const dummyCv = document.createElement('canvas');
        dummyCv.width = 16; dummyCv.height = 16;
        tex = new THREE.CanvasTexture(dummyCv);
      }
      if (wrapS) tex.wrapS = wrapS;
      if (wrapT) tex.wrapT = wrapT;
      if (repX && repY) tex.repeat.set(repX, repY);
      return tex;
    }

    // 4.1 合成波橫紋落日 (Synthwave Sun Canvas)
    function generateSunCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      const cx = 256, cy = 256, r = 240;

      const grad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
      if (theme === 'dystopia') {
        grad.addColorStop(0, '#fff4b8');
        grad.addColorStop(0.22, '#f2b824');
        grad.addColorStop(0.58, '#e07818');
        grad.addColorStop(1, '#9e1a06');
      } else {
        grad.addColorStop(0, '#ffffdd');
        grad.addColorStop(0.2, '#ffe066');
        grad.addColorStop(0.48, '#ff3b30');
        grad.addColorStop(0.72, '#ff0077');
        grad.addColorStop(1, '#6600cc');
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000000';
      const numStripes = 11;
      for (let i = 0; i < numStripes; i++) {
        const t = i / (numStripes - 1);
        const progress = 0.44 + Math.pow(t, 1.25) * 0.52;
        const y = (cy - r) + progress * (2 * r);
        const h = 4.5 + Math.pow(t, 1.6) * 16;
        ctx.fillRect(0, y, 512, h);
      }
      ctx.restore();
      return cv;
    }

    // 4.2 太陽光暈 (Halo)
    function generateHaloCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      const hgrad = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
      if (theme === 'dystopia') {
        hgrad.addColorStop(0, 'rgba(242, 184, 36, 0.7)');
        hgrad.addColorStop(0.32, 'rgba(224, 120, 24, 0.38)');
        hgrad.addColorStop(0.68, 'rgba(158, 26, 6, 0.12)');
        hgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        hgrad.addColorStop(0, 'rgba(255, 60, 160, 0.7)');
        hgrad.addColorStop(0.28, 'rgba(255, 30, 90, 0.4)');
        hgrad.addColorStop(0.65, 'rgba(110, 0, 220, 0.18)');
        hgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = hgrad;
      ctx.fillRect(0, 0, 512, 512);
      return cv;
    }

    // 4.3 地面透視方格網 (Grid Canvas)
    function generateGridCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);

      const mainColor = theme === 'dystopia' ? 'rgba(242,184,36,0.85)' : 'rgba(0,240,255,0.85)';
      const subColor = theme === 'dystopia' ? 'rgba(230,220,195,0.25)' : 'rgba(210,100,255,0.35)';

      ctx.strokeStyle = mainColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(0, 0, 512, 512);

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

    // 載入次世代相片級貼圖
    const geishaTex = getTexture('geisha', null, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
    const marqueeTex = getTexture('marquee', null, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping);
    const windowsTex = getTexture('windows', null, THREE.RepeatWrapping, THREE.RepeatWrapping, 2, 2);
    const valhallaTex = getTexture('valhallaStreet', null, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
    const wetRoadTex = getTexture('wetRoad', null, THREE.RepeatWrapping, THREE.RepeatWrapping, 4, 8);
    const cyborgTex = getTexture('cyborgEye', null, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);
    const skylineFarTex = getTexture('skylineFar', null, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping);

    // ======================================================================
    // 5. 創建 3D 物件群 (遠景天際線 + 太陽 + 地面 + 兩側巨構走廊)
    // ======================================================================

    // 5.1 遠方高密度夜城全景天際線 (Far Megalopolis Skyline Backdrop, 參考圖 1 氛圍)
    const skylineGeo = new THREE.PlaneGeometry(1400, 480);
    const skylineMat = new THREE.MeshBasicMaterial({
      map: skylineFarTex,
      transparent: true,
      opacity: curTheme === 'dystopia' ? 0.6 : 0.85,
      fog: false,
    });
    const skylineMesh = new THREE.Mesh(skylineGeo, skylineMat);
    skylineMesh.position.set(0, 125, -535);
    scene.add(skylineMesh);

    // 5.2 橫紋落日 (Synthwave Striped Sun)
    let sunTex = new THREE.CanvasTexture(generateSunCanvas(curTheme));
    const sunGeo = new THREE.PlaneGeometry(210, 210);
    const sunMat = new THREE.MeshBasicMaterial({
      map: sunTex,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const sunMesh = new THREE.Mesh(sunGeo, sunMat);
    sunMesh.position.set(0, 95, -500);
    scene.add(sunMesh);

    // 太陽背後體積光暈 (Bloom Halo Sprite)
    let haloTex = new THREE.CanvasTexture(generateHaloCanvas(curTheme));
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.set(450, 450, 1);
    haloSprite.position.set(0, 95, -505);
    scene.add(haloSprite);

    // 5.3 濕滑柏油地表與 3D 透視方格網 (Wet Asphalt Ground + Flowing Grid)
    // 濕滑瀝青底層 (具有真實水窪倒影反光質感，參考圖 2)
    const asphaltGeo = new THREE.PlaneGeometry(1600, 1600);
    const asphaltMat = new THREE.MeshStandardMaterial({
      map: wetRoadTex,
      roughness: 0.18,
      metalness: 0.82,
      color: curTheme === 'dystopia' ? 0x221e18 : 0x161828,
    });
    const asphaltMesh = new THREE.Mesh(asphaltGeo, asphaltMat);
    asphaltMesh.rotation.x = -Math.PI / 2;
    asphaltMesh.position.set(0, -60.8, -350);
    scene.add(asphaltMesh);

    // 發光方格透視網 (疊加於濕地之上，經典街機推進)
    let gridTex = new THREE.CanvasTexture(generateGridCanvas(curTheme));
    gridTex.wrapS = THREE.RepeatWrapping;
    gridTex.wrapT = THREE.RepeatWrapping;
    gridTex.repeat.set(28, 28);

    const floorGeo = new THREE.PlaneGeometry(1600, 1600);
    const floorMat = new THREE.MeshBasicMaterial({
      map: gridTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.set(0, -60, -350);
    scene.add(floorMesh);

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

    // ======================================================================
    // 5.4 兩側相片級賽博龐克巨構大樓群 (Photorealistic Megastructures)
    // ======================================================================

    // 高自發光標準材質 (令窗格與霓虹在黑夜中猛烈發光，對標參考圖)
    const windowMat = new THREE.MeshStandardMaterial({
      map: windowsTex,
      emissiveMap: windowsTex,
      emissive: new THREE.Color(curTheme === 'dystopia' ? 0xf2b824 : 0xffffff),
      emissiveIntensity: curTheme === 'dystopia' ? 0.95 : 1.25,
      roughness: 0.32,
      metalness: 0.68,
    });

    const edgeMat = new THREE.LineBasicMaterial({
      color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
      transparent: true,
      opacity: curTheme === 'dystopia' ? 0.4 : 0.6,
    });

    const buildings = [];
    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    function createMegastructure(side, initialZ, typeIdx) {
      const root = new THREE.Group();
      const isLeft = side === 'left';
      let bMesh = null;
      let w = 85, h = 185, d = 85;

      if (typeIdx === 0) {
        // [巨構 A: 泰瑞爾階梯巨塔 + 外牆真實 LED 藝伎巨屏 (參考圖 1 靈魂)]
        w = 100; h = 205; d = 90;
        const bodyGeo = new THREE.BoxGeometry(w, h, d);
        const bodyMesh = new THREE.Mesh(bodyGeo, windowMat);
        bodyMesh.position.y = -60 + h / 2;
        root.add(bodyMesh);

        // 外牆巨幅 LED 藝伎屏 (朝向中央街道走廊)
        const screenGeo = new THREE.PlaneGeometry(w * 0.92, h * 0.82);
        const screenMat = new THREE.MeshBasicMaterial({
          map: geishaTex,
          side: THREE.DoubleSide,
        });
        const screenMesh = new THREE.Mesh(screenGeo, screenMat);
        screenMesh.position.set(isLeft ? (w / 2 + 1.2) : -(w / 2 + 1.2), -60 + h * 0.52, 0);
        screenMesh.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
        root.add(screenMesh);

        // 頂部 Spire 通訊針塔 + 閃爍紅燈
        const antGeo = new THREE.CylinderGeometry(0.8, 2, 45, 6);
        const antMat = new THREE.MeshBasicMaterial({ color: 0x666666 });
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
        // [巨構 B: 圓柱摩天塔 + 真實自轉「PLUG IN NOW」跑馬燈 (參考圖 1 核心)]
        w = 75; h = 220; d = 75;
        const cylGeo = new THREE.CylinderGeometry(w / 2, w / 2, h, 28);
        const cylMesh = new THREE.Mesh(cylGeo, windowMat);
        cylMesh.position.y = -60 + h / 2;
        root.add(cylMesh);

        // 環形自轉跑馬燈套層
        const ringGeo = new THREE.CylinderGeometry(w / 2 + 1.5, w / 2 + 1.5, h * 0.52, 28, 1, true);
        const ringMat = new THREE.MeshBasicMaterial({
          map: marqueeTex,
          side: THREE.DoubleSide,
        });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = -60 + h * 0.58;
        root.add(ringMesh);

        // 頂部圓錐發光雷達穹頂
        const domeGeo = new THREE.ConeGeometry(w / 2, 38, 24);
        const domeMat = new THREE.MeshBasicMaterial({
          color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
          wireframe: true,
        });
        const dome = new THREE.Mesh(domeGeo, domeMat);
        dome.position.set(0, -60 + h + 19, 0);
        root.add(dome);

      } else if (typeIdx === 2) {
        // [巨構 C: 賽博街區要塞 + 真實「VALHALLA」立體霓虹招牌 (參考圖 2 核心)]
        w = 85; h = 170; d = 80;
        const boxGeo = new THREE.BoxGeometry(w, h, d);
        const boxMesh = new THREE.Mesh(boxGeo, windowMat);
        boxMesh.position.y = -60 + h / 2;
        root.add(boxMesh);

        // 懸臂「VALHALLA」街區招牌燈箱 (真實圖 2 紋理)
        const signGeo = new THREE.BoxGeometry(36, 18, 5);
        const signMat = new THREE.MeshBasicMaterial({ map: valhallaTex });
        const signMesh = new THREE.Mesh(signGeo, signMat);
        signMesh.position.set(isLeft ? (w / 2 + 10) : -(w / 2 + 10), -60 + 60, 10);
        signMesh.rotation.y = isLeft ? 0.25 : -0.25;
        root.add(signMesh);

        const wireLine = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMat);
        boxMesh.add(wireLine);

      } else if (typeIdx === 3) {
        // [巨構 D: 弧面要塞 + 真實生化人光學眼 HUD 投影 (參考圖 2 核心)]
        w = 90; h = 195; d = 80;
        const baseGeo = new THREE.BoxGeometry(w, h, d);
        const baseMesh = new THREE.Mesh(baseGeo, windowMat);
        baseMesh.position.y = -60 + h / 2;
        root.add(baseMesh);

        // 弧面光學眼 HUD 全息屏幕
        const arcGeo = new THREE.CylinderGeometry(w * 0.6, w * 0.6, h * 0.45, 16, 1, true, 0, Math.PI * 0.65);
        const arcMat = new THREE.MeshBasicMaterial({
          map: cyborgTex,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        const arcMesh = new THREE.Mesh(arcGeo, arcMat);
        arcMesh.position.set(isLeft ? (w / 2 + 2) : -(w / 2 + 2), -60 + h * 0.62, 0);
        arcMesh.rotation.y = isLeft ? Math.PI * 0.35 : -Math.PI * 0.35;
        root.add(arcMesh);

      } else {
        // [巨構 E: 雙子科技摩天樓 + 浮空連廊天橋 (Skybridge)]
        w = 95; h = 185; d = 65;
        const t1 = new THREE.Mesh(new THREE.BoxGeometry(40, h, d), windowMat);
        t1.position.set(-26, -60 + h / 2, 0);
        root.add(t1);

        const t2 = new THREE.Mesh(new THREE.BoxGeometry(40, h * 0.88, d), windowMat);
        t2.position.set(26, -60 + (h * 0.88) / 2, 0);
        root.add(t2);

        const bridge = new THREE.Mesh(
          new THREE.BoxGeometry(34, 14, 28),
          new THREE.MeshBasicMaterial({ color: curTheme === 'dystopia' ? 0x242018 : 0x141630 })
        );
        bridge.position.set(0, -60 + h * 0.65, 0);
        root.add(bridge);

        const bLine = new THREE.LineSegments(new THREE.EdgesGeometry(bridge.geometry), edgeMat);
        bridge.add(bLine);
      }

      // 橫向嚴格限制：絕對不進入中央打牌通道 (|x| >= 175)
      const x = isLeft ? -180 - Math.random() * 125 : 180 + Math.random() * 125;
      root.position.set(x, 0, initialZ);

      buildingGroup.add(root);
      buildings.push({ root, side, w, h, d, bMesh, typeIdx });
    }

    // 左右各 7 座巨構，均勻梯次分佈於 Z: -580 ~ +90
    const leftZ = [-560, -460, -360, -260, -160, -60, +40];
    const rightZ = [-510, -410, -310, -210, -110, -10, +90];
    leftZ.forEach((z, i) => createMegastructure('left', z, i % 5));
    rightZ.forEach((z, i) => createMegastructure('right', z, (i + 2) % 5));

    // 5.5 斜切立體雨絲粒子系統 (Volumetric Angular Rain, 參考圖 2 核心)
    const rainCount = 750;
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
      opacity: curTheme === 'dystopia' ? 0.2 : 0.28,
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
    // 飛行車道 1 & 2：街區峽谷立體空域 (位於中央卡牌與大樓內牆之間的通透空隙 |x|: 105 ~ 110, y: 55 ~ 65)
    createSpinner(-108, 55, -420, 110, 'primary');
    createSpinner(108, 65, -250, 70, 'secondary');
    // 飛行車道 3 & 4：超高空夜空巡航道 (高於所有摩天大廈屋頂與天線 y: 230 ~ 250，橫越天際無碰撞)
    createSpinner(-180, 230, -100, -195, 'primary');
    createSpinner(175, 245, -320, 120, 'secondary');

    // 5.7 巡邏無人機與立體掃描探照燈 (Searchlight Cone)
    const drones = [];
    function createDrone(baseX, baseY, baseZ, type) {
      const g = new THREE.Group();
      const colorHex = curTheme === 'dystopia'
        ? (type === 'primary' ? 0xf2b824 : 0xff4a24)
        : (type === 'primary' ? 0x00f0ff : 0xff00aa);

      const dGeo = new THREE.BoxGeometry(8, 2.5, 8);
      const dMat = new THREE.MeshBasicMaterial({ color: 0x222222 });
      const dMesh = new THREE.Mesh(dGeo, dMat);
      g.add(dMesh);

      const rotMat = new THREE.MeshBasicMaterial({ color: colorHex });
      [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([rx, rz]) => {
        const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 6), rotMat);
        rMesh.position.set(rx, 1, rz);
        g.add(rMesh);
      });

      const coneGeo = new THREE.ConeGeometry(42, 130, 18, 1, true);
      coneGeo.translate(0, -65, 0);
      const coneMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.38,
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

    function renderFrame(now) {
      animId = requestAnimationFrame(renderFrame);
      if (document.hidden) return;

      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // 6.1 地板流動與物理推進同調 (Zero Foot-Sliding)
      const V_Z = 135;
      const tileLen = 1600 / 28;
      gridOffset += (V_Z * dt) / tileLen;
      gridTex.offset.y = gridOffset % 1;
      wetRoadTex.offset.y = (gridOffset * 0.4) % 1;

      // 6.2 柱狀塔環形跑馬燈平滑自轉 (Continuous Marquee Rotation)
      marqueeTex.offset.x = (marqueeTex.offset.x + dt * 0.12) % 1;

      // 6.3 兩側夜城巨構建築迎面呼嘯奔流 (Z 軸前進與池化循環)
      buildings.forEach((b) => {
        b.root.position.z += V_Z * dt;
        if (b.root.position.z > 160) {
          b.root.position.z -= 740;
          b.root.position.x = b.side === 'left' ? -180 - Math.random() * 125 : 180 + Math.random() * 125;
        }
      });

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

      // 6.5 點光源呼吸脈衝 (PointLight Pulse)
      cyanLight.intensity = 3.2 + Math.sin(now * 0.004) * 0.5;
      pinkLight.intensity = 3.5 + Math.cos(now * 0.0035) * 0.6;

      // 6.6 3D 穿梭飛車 (Spinners) 相對速度立體巡航
      spinners.forEach((s) => {
        s.group.position.z += (V_Z + s.relSpeed) * dt;
        s.group.position.y = s.baseY + Math.sin(now * 0.003 + s.seed) * 3;
        if (s.relSpeed >= 0 && s.group.position.z > 180) {
          s.group.position.z = -580;
        } else if (s.relSpeed < 0 && s.group.position.z < -600) {
          s.group.position.z = 160;
        }
      });

      // 6.7 巡邏無人機隊列前進與立體掃描探照燈
      drones.forEach((d) => {
        d.group.position.z += V_Z * dt;
        if (d.group.position.z > 160) {
          d.group.position.z -= 740;
        }
        d.phase += dt * 1.3;
        d.group.position.x = d.baseX + Math.sin(d.phase * 0.9) * 5;
        d.group.position.y = d.baseY + Math.cos(d.phase * 1.5) * 5;
        d.cone.rotation.z = Math.sin(d.phase * 1.3) * 0.28;
        d.cone.rotation.x = 0.2 + Math.cos(d.phase * 0.8) * 0.22;
      });

      // 6.8 避雷針紅燈閃爍
      const beaconBlink = Math.sin(now * 0.006) > 0;
      buildingGroup.traverse((child) => {
        if (child.userData && child.userData.isBeacon) {
          child.visible = beaconBlink;
        }
      });

      // 6.9 攝影機視差平滑跟隨 (Parallax)
      camera.position.x += (cameraParallax.x - camera.position.x) * 0.08;
      camera.position.y += ((15 + cameraParallax.y) - camera.position.y) * 0.08;
      camera.lookAt(0, 15, -450);

      renderer.render(scene, camera);
    }

    animId = requestAnimationFrame(renderFrame);

    // ======================================================================
    // 7. API 介面
    // ======================================================================
    return {
      setTheme: function (theme) {
        curTheme = theme;
        scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

        sunTex.image = generateSunCanvas(theme);
        sunTex.needsUpdate = true;

        haloTex.image = generateHaloCanvas(theme);
        haloTex.needsUpdate = true;

        gridTex.image = generateGridCanvas(theme);
        gridTex.needsUpdate = true;

        skylineMat.opacity = theme === 'dystopia' ? 0.6 : 0.85;
        asphaltMat.color.setHex(theme === 'dystopia' ? 0x221e18 : 0x161828);

        windowMat.emissive.setHex(theme === 'dystopia' ? 0xf2b824 : 0xffffff);
        windowMat.emissiveIntensity = theme === 'dystopia' ? 0.95 : 1.25;

        horizonMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.opacity = theme === 'dystopia' ? 0.4 : 0.6;
        rainMat.color.setHex(theme === 'dystopia' ? 0xe6dcc3 : 0xc8f0ff);
        rainMat.opacity = theme === 'dystopia' ? 0.2 : 0.28;

        cyanLight.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        pinkLight.color.setHex(theme === 'dystopia' ? 0xff4a24 : 0xff0077);
        groundLight.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x38bdf8);

        spinners.forEach((s) => {
          const col = theme === 'dystopia'
            ? (s.type === 'primary' ? 0xf2b824 : 0xff4a24)
            : (s.type === 'primary' ? 0x00f0ff : 0xff00aa);
          s.bodyMat.color.setHex(col);
          s.trailMat.color.setHex(col);
        });

        drones.forEach((d) => {
          const col = theme === 'dystopia'
            ? (d.type === 'primary' ? 0xf2b824 : 0xff4a24)
            : (d.type === 'primary' ? 0x00f0ff : 0xff00aa);
          d.rotMat.color.setHex(col);
          d.coneMat.color.setHex(col);
        });

        buildingGroup.traverse((child) => {
          if (child.userData && child.userData.isBeacon && child.userData.mat) {
            child.userData.mat.color.setHex(theme === 'dystopia' ? 0xff4a24 : 0xff0055);
          }
        });
      },
      updateParallax: function (sway, tilt) {
        cameraParallax.x = (sway || 0) * 35;
        cameraParallax.y = ((tilt || 15) - 15) * 1.2;
      },
      resize: function (w, h) {
        width = w || canvas.clientWidth || window.innerWidth;
        height = h || canvas.clientHeight || window.innerHeight;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      },
      destroy: function () {
        if (animId) cancelAnimationFrame(animId);
        renderer.dispose();
      },
    };
  }

  BA.createBg3D = createBg3D;
})(typeof globalThis !== 'undefined' ? globalThis : this);
