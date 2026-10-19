// Beat Attack v0.5 — WebGL 3D 賽博龐克夜城背景渲染引擎 (Three.js)
// 包含地平線橫紋落日、3D 流動透視方格網、兩側巨構天際線、穿梭飛車、無人機探照燈與 AR 藝伎全像。
// 永遠坐落於背景深處 (Z: -300 ~ -700)，絕不干擾前景 3D 牌桌與卡牌。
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

    // 1. 渲染器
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
    const camera = new THREE.PerspectiveCamera(48, width / height, 1, 2000);
    camera.position.set(0, 15, 120);
    camera.lookAt(0, 15, -450);

    // 3. 環境與霧氣
    let curTheme = opts.theme || 'neon';
    const fogNeon = new THREE.FogExp2(0x080614, 0.0016);
    const fogDystopia = new THREE.FogExp2(0x12100d, 0.0022);
    scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const dirLight = new THREE.DirectionalLight(0xffeedd, 0.8);
    dirLight.position.set(50, 120, -100);
    scene.add(dirLight);

    // 4. 輔助程序式貼圖生成器
    function generateSunCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      const cx = 256, cy = 256, r = 240;

      // 漸層填充 (經典賽博龐克合成波日落)
      const grad = ctx.createLinearGradient(0, cy - r, 0, cy + r);
      if (theme === 'dystopia') {
        grad.addColorStop(0, '#fff4b8'); // 亮白金
        grad.addColorStop(0.22, '#f2b824'); // 鈉黃
        grad.addColorStop(0.58, '#e07818'); // 焦橘
        grad.addColorStop(1, '#9e1a06'); // 警示赤紅
      } else {
        grad.addColorStop(0, '#ffffdd'); // 白光頂
        grad.addColorStop(0.2, '#ffe066'); // 亮金
        grad.addColorStop(0.48, '#ff3b30'); // 霓紅
        grad.addColorStop(0.72, '#ff0077'); // 洋紅
        grad.addColorStop(1, '#6600cc'); // 賽博深紫
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // 切割經典復古百葉窗橫紋（越接近底部越粗，透明切條）
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = '#000000';
      const numStripes = 11;
      for (let i = 0; i < numStripes; i++) {
        const t = i / (numStripes - 1); // 0 ~ 1
        const progress = 0.44 + Math.pow(t, 1.25) * 0.52;
        const y = (cy - r) + progress * (2 * r);
        const h = 4.5 + Math.pow(t, 1.6) * 16;
        ctx.fillRect(0, y, 512, h);
      }
      ctx.restore();

      return cv;
    }

    function generateHaloCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      const hgrad = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
      if (theme === 'dystopia') {
        hgrad.addColorStop(0, 'rgba(242, 184, 36, 0.6)');
        hgrad.addColorStop(0.32, 'rgba(224, 120, 24, 0.3)');
        hgrad.addColorStop(0.68, 'rgba(158, 26, 6, 0.12)');
        hgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        hgrad.addColorStop(0, 'rgba(255, 60, 160, 0.6)');
        hgrad.addColorStop(0.28, 'rgba(255, 30, 90, 0.35)');
        hgrad.addColorStop(0.65, 'rgba(110, 0, 220, 0.18)');
        hgrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = hgrad;
      ctx.fillRect(0, 0, 512, 512);
      return cv;
    }

    function generateGridCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 512; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 512, 512);

      const mainColor = theme === 'dystopia' ? 'rgba(242,184,36,0.65)' : 'rgba(0,240,255,0.7)';
      const subColor = theme === 'dystopia' ? 'rgba(230,220,195,0.22)' : 'rgba(200,90,255,0.3)';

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

    function generateFacadeCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 512;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = theme === 'dystopia' ? '#111210' : '#0c0a1a';
      ctx.fillRect(0, 0, 256, 512);

      // 矩陣窗光點陣
      const cols = 8, rows = 24;
      const dx = 256 / cols, dy = 512 / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (Math.random() < 0.35) continue; // 部分隨機熄滅
          if (theme === 'dystopia') {
            ctx.fillStyle = Math.random() < 0.2 ? '#ff4a24' : '#f2b824';
          } else {
            ctx.fillStyle = Math.random() < 0.25 ? '#ff00aa' : (Math.random() < 0.7 ? '#00f0ff' : '#ffe066');
          }
          ctx.fillRect(c * dx + 6, r * dy + 4, dx - 12, dy - 8);
        }
      }
      return cv;
    }

    function generateGeishaCanvas(theme) {
      const cv = document.createElement('canvas');
      cv.width = 256; cv.height = 384;
      const ctx = cv.getContext('2d');
      ctx.clearRect(0, 0, 256, 384);

      const color = theme === 'dystopia' ? '#33d1c0' : '#00f0ff';
      const accent = theme === 'dystopia' ? '#f2b824' : '#ff00aa';

      // 邊框
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, 244, 372);

      // 幾何髮髻與側面剪影線條
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      // 島田髷
      ctx.ellipse(128, 120, 70, 50, 0, 0, Math.PI * 2);
      ctx.stroke();

      // 金屬髮簪
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(70, 70); ctx.lineTo(190, 80);
      ctx.stroke();

      // 側臉與頸部輪廓
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(110, 140);
      ctx.quadraticCurveTo(145, 170, 140, 210);
      ctx.quadraticCurveTo(155, 230, 135, 270);
      ctx.lineTo(165, 330);
      ctx.stroke();

      // 和服領
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.moveTo(90, 280); ctx.lineTo(170, 340);
      ctx.moveTo(80, 310); ctx.lineTo(180, 360);
      ctx.stroke();

      // 掃描線
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      for (let y = 0; y < 384; y += 4) {
        ctx.fillRect(0, y, 256, 2);
      }

      // 標題字
      ctx.fillStyle = color;
      ctx.font = 'bold 16px monospace';
      ctx.fillText('// GHOST PROTOCOL', 20, 40);
      ctx.fillStyle = accent;
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('新港市 · AR', 20, 355);

      return cv;
    }

    // 5. 創建 3D 物件
    // 5.1 橫紋落日 (Synthwave Striped Sun)
    // 放置於地平線上方 (y: 95, z: -500)，不受霧氣遮蔽 (fog: false)，經典醒目
    let sunTex = new THREE.CanvasTexture(generateSunCanvas(curTheme));
    const sunGeo = new THREE.PlaneGeometry(220, 220);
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
    haloSprite.scale.set(460, 460, 1);
    haloSprite.position.set(0, 95, -505);
    scene.add(haloSprite);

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

    // 5.3 兩側 3D 幾何巨構大樓群 (Megastructures)
    let facadeTex = new THREE.CanvasTexture(generateFacadeCanvas(curTheme));
    facadeTex.wrapS = THREE.RepeatWrapping;
    facadeTex.wrapT = THREE.RepeatWrapping;
    const buildingMat = new THREE.MeshStandardMaterial({
      color: curTheme === 'dystopia' ? 0x161512 : 0x121024,
      roughness: 0.8,
      metalness: 0.2,
      map: facadeTex,
    });

    // 賽博龐克高樓霓虹外框線 (Luminous Wireframe Trim)
    const edgeMat = new THREE.LineBasicMaterial({
      color: curTheme === 'dystopia' ? 0xf2b824 : 0x00f0ff,
      transparent: true,
      opacity: curTheme === 'dystopia' ? 0.35 : 0.5,
    });

    const buildingGroup = new THREE.Group();
    scene.add(buildingGroup);

    // 左側大樓群（避開中間 x: -110 ~ 110，留出打牌視野）
    function addTower(x, z, w, h, d, opts) {
      opts = opts || {};
      const geo = opts.pyramid ? new THREE.CylinderGeometry(w * 0.35, w, h, 4) : new THREE.BoxGeometry(w, h, d);
      const mesh = new THREE.Mesh(geo, buildingMat);
      mesh.position.set(x, -60 + h / 2, z);

      // 線框輪廓
      const edgeGeo = new THREE.EdgesGeometry(geo);
      const edgeLine = new THREE.LineSegments(edgeGeo, edgeMat);
      mesh.add(edgeLine);

      buildingGroup.add(mesh);

      // 屋頂天線／避雷信號針
      if (opts.antenna) {
        const antGeo = new THREE.CylinderGeometry(0.5, 1, 30, 6);
        const antMat = new THREE.MeshBasicMaterial({ color: 0x888888 });
        const antMesh = new THREE.Mesh(antGeo, antMat);
        antMesh.position.set(x, -60 + h + 15, z);
        buildingGroup.add(antMesh);

        // 閃爍信號燈 (Beacon)
        const bGeo = new THREE.SphereGeometry(2.5, 8, 8);
        const bMat = new THREE.MeshBasicMaterial({ color: curTheme === 'dystopia' ? 0xff4a24 : 0xff0055 });
        const bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.position.set(x, -60 + h + 30, z);
        bMesh.userData.isBeacon = true;
        bMesh.userData.mat = bMat;
        buildingGroup.add(bMesh);
      }
      return mesh;
    }

    // 左側巨構：Tyrell 金字塔大樓、新港塔、深層高樓
    addTower(-220, -420, 110, 170, 90, { pyramid: true });
    addTower(-150, -340, 50, 220, 50, { antenna: true });
    addTower(-310, -480, 80, 150, 70, {});
    addTower(-180, -280, 45, 130, 45, {});

    // 右側巨構：企業總部大廈、雙子塔與高架塔
    addTower(160, -350, 60, 240, 55, { antenna: true });
    addTower(240, -440, 75, 180, 75, {});
    addTower(320, -500, 90, 160, 80, { antenna: true });
    addTower(190, -290, 40, 120, 40, {});

    // 5.4 浮空 AR 全息藝伎看板（位於左側大樓牆面）
    let geishaTex = new THREE.CanvasTexture(generateGeishaCanvas(curTheme));
    const geishaGeo = new THREE.PlaneGeometry(42, 63);
    const geishaMat = new THREE.MeshBasicMaterial({
      map: geishaTex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const geishaMesh = new THREE.Mesh(geishaGeo, geishaMat);
    geishaMesh.position.set(-122, 55, -338);
    geishaMesh.rotation.y = 0.25;
    scene.add(geishaMesh);

    // 5.5 穿梭飛車 (Spinners) 與動態光軌
    const spinners = [];
    function createSpinner(y, z, dir, speed, type) {
      const g = new THREE.Group();
      const colorHex = curTheme === 'dystopia'
        ? (type === 'primary' ? 0xf2b824 : 0xff4a24)
        : (type === 'primary' ? 0x00f0ff : 0xff00aa);

      // 飛車本體
      const bodyGeo = new THREE.BoxGeometry(10, 3, 5);
      const bodyMat = new THREE.MeshBasicMaterial({ color: colorHex });
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      g.add(body);

      // 車尾光軌 (Trail)
      const trailGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(-dir * 45, 0, 0),
      ]);
      const trailMat = new THREE.LineBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.8,
        linewidth: 2,
      });
      const trail = new THREE.Line(trailGeo, trailMat);
      g.add(trail);

      g.position.set(dir > 0 ? -450 : 450, y, z);
      scene.add(g);
      spinners.push({ group: g, dir, speed, z, y, type, bodyMat, trailMat });
    }
    createSpinner(35, -280, 1, 95, 'primary');
    createSpinner(75, -390, -1, 110, 'secondary');

    // 5.6 巡邏無人機與體積探照燈 (Searchlight Cone)
    const drones = [];
    function createDrone(baseX, baseY, baseZ, type) {
      const g = new THREE.Group();
      const colorHex = curTheme === 'dystopia'
        ? (type === 'primary' ? 0xf2b824 : 0xff4a24)
        : (type === 'primary' ? 0x00f0ff : 0xff00aa);

      // 無人機體
      const dGeo = new THREE.BoxGeometry(8, 2.5, 8);
      const dMat = new THREE.MeshBasicMaterial({ color: 0x333333 });
      const dMesh = new THREE.Mesh(dGeo, dMat);
      g.add(dMesh);

      // 4 個旋翼發光點
      const rotMat = new THREE.MeshBasicMaterial({ color: colorHex });
      [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([rx, rz]) => {
        const rMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.5, 6), rotMat);
        rMesh.position.set(rx, 1, rz);
        g.add(rMesh);
      });

      // 體積探照燈錐體 (Cone)
      const coneGeo = new THREE.ConeGeometry(38, 120, 16, 1, true);
      coneGeo.translate(0, -60, 0); // 將原點移至圓錐頂點
      const coneMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const coneMesh = new THREE.Mesh(coneGeo, coneMat);
      g.add(coneMesh);

      g.position.set(baseX, baseY, baseZ);
      scene.add(g);
      drones.push({ group: g, cone: coneMesh, baseX, baseY, baseZ, phase: Math.random() * Math.PI * 2, type, rotMat, coneMat });
    }
    createDrone(-90, 65, -260, 'primary');
    createDrone(95, 80, -360, 'secondary');

    // 6. 動態渲染與更新循環
    let lastTime = performance.now();
    let gridOffset = 0;
    let animId = null;
    let cameraParallax = { x: 0, y: 0 };

    function renderFrame(now) {
      animId = requestAnimationFrame(renderFrame);
      if (document.hidden) return; // 背景分頁節流

      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      // 6.1 地板流動動畫
      gridOffset += dt * 0.45;
      gridTex.offset.y = gridOffset % 1;

      // 6.2 飛車移動巡航
      spinners.forEach((s) => {
        s.group.position.x += s.dir * s.speed * dt;
        if (s.dir > 0 && s.group.position.x > 450) s.group.position.x = -450;
        if (s.dir < 0 && s.group.position.x < -450) s.group.position.x = 450;
        // 輕微起伏
        s.group.position.y = s.y + Math.sin(now * 0.003 + s.z) * 3;
      });

      // 6.3 無人機懸停與探照燈掃描
      drones.forEach((d) => {
        d.phase += dt * 1.2;
        d.group.position.y = d.baseY + Math.sin(d.phase) * 4;
        d.group.position.x = d.baseX + Math.cos(d.phase * 0.7) * 8;
        // 探照燈向地面掃動
        d.cone.rotation.z = Math.sin(d.phase * 1.5) * 0.22;
        d.cone.rotation.x = Math.cos(d.phase) * 0.18;
      });

      // 6.4 避雷針紅燈閃爍
      const beaconBlink = Math.sin(now * 0.006) > 0;
      buildingGroup.traverse((child) => {
        if (child.userData && child.userData.isBeacon) {
          child.visible = beaconBlink;
        }
      });

      // 6.5 全息廣告呼吸脈衝
      geishaMesh.material.opacity = 0.75 + Math.sin(now * 0.005) * 0.2;

      // 6.6 攝影機視差平滑跟隨 (Parallax)
      camera.position.x += (cameraParallax.x - camera.position.x) * 0.08;
      camera.position.y += ((15 + cameraParallax.y) - camera.position.y) * 0.08;
      camera.lookAt(0, 15, -450);

      renderer.render(scene, camera);
    }

    animId = requestAnimationFrame(renderFrame);

    // 7. API 介面
    return {
      setTheme: function (theme) {
        curTheme = theme;
        scene.fog = curTheme === 'dystopia' ? fogDystopia : fogNeon;

        // 重新生成太陽與貼圖
        sunTex.image = generateSunCanvas(theme);
        sunTex.needsUpdate = true;

        haloTex.image = generateHaloCanvas(theme);
        haloTex.needsUpdate = true;

        gridTex.image = generateGridCanvas(theme);
        gridTex.needsUpdate = true;

        facadeTex.image = generateFacadeCanvas(theme);
        facadeTex.needsUpdate = true;

        geishaTex.image = generateGeishaCanvas(theme);
        geishaTex.needsUpdate = true;

        horizonMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        buildingMat.color.setHex(theme === 'dystopia' ? 0x161512 : 0x121024);
        edgeMat.color.setHex(theme === 'dystopia' ? 0xf2b824 : 0x00f0ff);
        edgeMat.opacity = theme === 'dystopia' ? 0.35 : 0.5;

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
      },
      updateParallax: function (sway, tilt) {
        // sway: -1 ~ 1, tilt: 5 ~ 30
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
