// W26c 機械聖心（共鳴鍵的 3D 物件，three.js）。純畫面：呼叫端每幀給時間與狀態。W28b 起依主題換模型（setModel）。
// 貼圖由 tools/heart-project.py 把製作人原圖投影到模型；血管是獨立發光層。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const bytes = (s) => { const r = atob(s), u = new Uint8Array(r.length); for (let i = 0; i < r.length; i++) u[i] = r.charCodeAt(i); return u.buffer; };
  const PULSE = 0.1;
  // 跳動幅度，beats＝歌曲走到第幾拍。平常每拍一跳；共振時每拍兩跳，再疊細碎震動
  function heartPulse(beats, live) {
    const rate = live ? 2 : 1, u = (((beats * rate) % 1) + 1) % 1;
    return Math.max(0, PULSE * Math.exp(-u * 5) + (live ? 0.012 * Math.sin(beats * Math.PI * 16) : 0));
  }
  const geos = new Map();
  function geometry(M) {
    if (geos.has(M)) return geos.get(M);
    const mx = Math.max(...M.size), pos = new Int16Array(bytes(M.pos)), nrm = new Int8Array(bytes(M.nrm)), uv = new Uint16Array(bytes(M.uv));
    const P = new Float32Array(pos.length), N = new Float32Array(nrm.length), U = new Float32Array(uv.length);
    for (let i = 0; i < pos.length; i++) P[i] = pos[i] / 32767 * 0.5 * mx;
    for (let i = 0; i < nrm.length; i++) N[i] = nrm[i] / 127;
    for (let i = 0; i < uv.length; i++) U[i] = uv[i] / 65535;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(bytes(M.idx)), 1));
    geos.set(M, geo);
    return geo;
  }
  const TILT = 0.122, YAW0 = -0.035, SWAY = 0.32; // 與原圖對準的角度（模型可用 M.tilt、M.yaw0 覆寫）；只小幅左右轉，側面才不露破綻
  function create(cv, M, reduced) {
    const r = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true });
    r.setClearColor(0, 0);
    if ('outputColorSpace' in r) r.outputColorSpace = THREE.SRGBColorSpace;
    const load = (src, srgb) => { const t = new THREE.TextureLoader().load(src); t.flipY = false; t.anisotropy = 8; if (srgb && 'colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
    cam.position.set(0, 0.02, 2.5);
    const texs = new Map();
    const texOf = (m) => { if (!texs.has(m)) texs.set(m, { map: load(m.tex, true), normalMap: load(m.nrmTex), emissiveMap: load(m.emit, true) }); return texs.get(m); };
    const mat = new THREE.MeshStandardMaterial({ ...texOf(M), normalScale: new THREE.Vector2(0.18, 0.18), metalness: 0.15, roughness: 0.55, emissive: 0xffffff, emissiveIntensity: 1.1 });
    const root = new THREE.Group(), mesh = new THREE.Mesh(geometry(M), mat);
    let model = M;
    const setModel = (m) => { if (m === model) return; model = m; mesh.geometry = geometry(m); Object.assign(mat, texOf(m)); light(); };
    mesh.rotation.y = -Math.PI / 2; root.add(mesh); sc.add(root);
    const amb = new THREE.AmbientLight(0xffffff, 2.1); sc.add(amb);
    const key = new THREE.DirectionalLight(0xfff0d8, 1); key.position.set(0.6, 1, 2); sc.add(key);
    const rimA = new THREE.PointLight(0xbfe8ff, 1.4, 0, 1.6); rimA.position.set(-1.3, 0.5, -0.5); sc.add(rimA);
    const rimB = new THREE.PointLight(0xffc9a0, 1.4, 0, 1.6); rimB.position.set(1.3, -0.2, -0.5); sc.add(rimB);
    let fireAt = -9, failAt = -9, size = 0, lastDraw = 0;
    const glowColor = new THREE.Color(0xffffff), red = new THREE.Color(0xff2a2a);
    function light() { amb.intensity = model.ambient ?? 2.1; key.intensity = model.key ?? 1; glowColor.set(model.glow ?? 0xffffff); } // 模型可覆寫打光與發光色
    light();
    function frame(t, beats, live, now) {
      const s = Math.round(cv.clientWidth);
      if (!s) return;
      const busy = t - fireAt < 0.7 || t - failAt < 0.5;
      if (!busy && now - lastDraw < 15) return; // 120Hz 螢幕平常只畫 60 次
      lastDraw = now;
      if (s !== size) { size = s; r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.setSize(s, s, false); }
      const kick = reduced ? 0 : heartPulse(beats, live), pl = kick / PULSE, f = t - fireAt, x = t - failAt;
      // 按下：猛縮 → 彈出 → 回落
      let q = 1 + kick + (live ? 0.02 : 0);
      if (f >= 0 && f < 0.6 && !reduced) q *= f < 0.07 ? 1 - 0.16 * (f / 0.07) : 0.84 + 0.28 * Math.min((f - 0.07) / 0.1, 1) - 0.12 * Math.min(Math.max(f - 0.17, 0) / 0.43, 1);
      if (x >= 0 && x < 0.3 && !reduced) q *= 1 - 0.07 * (1 - x / 0.3);
      root.scale.setScalar(q);
      root.rotation.y = (model.yaw0 ?? YAW0) + (reduced ? 0 : Math.sin(t * 0.45) * SWAY);
      root.rotation.x = (model.tilt ?? TILT) + (reduced ? 0 : Math.sin(t * 0.31) * 0.03);
      let glow = (live ? 2.6 : 1.1) + (live ? 1.4 : 0.9) * pl;
      if (f >= 0 && f < 0.7) glow += 7 * Math.exp(-f * 6);
      mat.emissive.copy(x >= 0 && x < 0.45 ? red : glowColor);
      if (x >= 0 && x < 0.45) glow = 3.2 * (1 - x / 0.45);
      mat.emissiveIntensity = glow;
      r.render(sc, cam);
    }
    return { frame, setModel, model: () => model, fire: (t) => { fireAt = t; }, fail: (t) => { failAt = t; }, dispose: () => { r.dispose(); } };
  }
  BA.createHeart3d = create;
  BA.heartPulse = heartPulse;
})();
