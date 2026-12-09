// W50 戴森環・第 7 區段工程控制室正式介面（掛載於 #storyDesk[data-faction="ring"]，直連 BA.story 與主遊戲對決／太陽系遠景）
(function () {
  'use strict';
  const BA = (globalThis.BA = globalThis.BA || {});

  const BELIEFS = [
    { id: 'LUME',   name: '流明・還會有明天',     token: '太陽能標校燈', effect: '對決護盾：抵擋對手的干擾控制效果。' },
    { id: 'NOCT',   name: '宵・等，總會等到',       token: '月相懷錶',     effect: '吸取能量：穩定連擊時從對手吸取能量。' },
    { id: 'REND',   name: '裂爪・不照你的節拍走',   token: '節拍器',       effect: '干擾節奏：延遲對手出牌並打亂出招時機。' },
    { id: 'SCORCH', name: '灼痕・每一筆我都記得',   token: '過載熔絲',     effect: '高壓施壓：提高對手出牌所需的能量費用。' },
  ];

  const CARD_META = {
    OVERDRIVE: { name: 'I 過載者（超頻）',     art: 'assets/art/arcana/overclock.webp', source: '環工程基礎配置',   effect: '爆發：一段時間內將節拍命中得分乘以 1.5 倍。' },
    CHARGE:    { name: 'XIX 蓄電聖徒（充能）', art: 'assets/art/arcana/charge.webp',    source: '環工程基礎配置',   effect: '續航：立即回復大量工程能量。' },
    LOCK:      { name: 'III 獄卒（鎖控）',     art: 'assets/art/arcana/lock.webp',      source: '教廷合規標準組',   effect: '壓制：鎖定對手一條節拍軌道。' },
    TIMESTOP:  { name: 'VI 停鐘人（時停）',    art: 'assets/art/arcana/timestop.webp',  source: '永夜酒吧老友交付', effect: '控制：凍結時間軸並獲得高連擊操作視窗。' },
    MIRROR:    { name: 'VIII 鏡身（反射）',    art: 'assets/art/arcana/mirror.webp',    source: '駐地執法隊長交付', effect: '反制：將對手下一次干擾效果反彈回去。' },
    REVERSE:   { name: 'XVI 倒懸者（逆轉）',   art: 'assets/art/arcana/reverse.webp',   source: '教廷稽核神職交付', effect: '干擾：顛倒目標視野並製造節拍陷阱。' },
  };

  const REL_LABELS = {
    cleric: '白修（教廷稽核神職）',
    barfriend: '陳烈（永夜酒吧老友）',
    captain: '程鋒（駐地執法隊長）',
    mom: '地球家屬（母親）',
    suhe: '蘇禾（7 號醫療艙技師）',
    shenlan: '沈嵐（觀測廊星圖員）',
  };

  const KEEPSAKES = {
    suhe:      { img: 'assets/art/keepsakes/suhe-ampoule.webp', title: '冷卻抑制劑安瓶', desc: '蘇禾在 7 號醫療艙替你標號預留的備用安瓶。' },
    shenlan:   { img: 'assets/art/keepsakes/shenlan-slide.webp', title: '地球星圖玻璃底片', desc: '沈嵐標記著北港暗橙微光的珍藏底片。' },
    barfriend: { img: 'assets/art/keepsakes/barfriend-flask.webp', title: '陳烈的黑鋼酒壺', desc: '永夜酒吧吧台碰杯後留下的老友信物。' },
  };

  function renderKeepsakesHTML(st) {
    const owned = Object.keys(KEEPSAKES).filter((id) => st.bonds && st.bonds[id] && st.bonds[id].level >= 2);
    if (!owned.length) return '<p style="color:var(--ring-muted);font-size:12.5px;">尚未收到實體信物（與角色羈絆達 Lv.2 即可解鎖留存）。</p>';
    return `<div class="keepsake-grid">${owned.map((id) => {
      const k = KEEPSAKES[id];
      return `<div class="keepsake-card"><img class="keepsake-img" src="${k.img}" alt="${k.title}"><div><div style="font-weight:800;font-size:12.5px;color:var(--ring-ink);">${k.title}</div><div style="font-size:11.5px;color:var(--ring-muted);">${k.desc}</div></div></div>`;
    }).join('')}</div>`;
  }

  function buildClueTextMap() {
    const map = {};
    const days = (BA.MISSIONS && BA.MISSIONS.ring && BA.MISSIONS.ring.days) || [];
    days.forEach((d) => {
      if (d.clue && d.clue.id) map[d.clue.id] = d.clue.text;
      if (d.tactics) {
        Object.keys(d.tactics).forEach((k) => {
          const ec = d.tactics[k] && d.tactics[k].extraClue;
          if (ec && ec.id) map[ec.id] = ec.text;
        });
      }
    });
    return map;
  }

  const DAY_UI = {
    1: {
      docATitle: 'SEG-19 驗收工單',
      docBTitle: '地面光照遙測表',
      crtTitle: '工程光譜終端',
      objDTitle: '永夜酒吧老友',
      strikeTitle: 'SEG-19 驗收壓測',
      radioTarget: 87.4,
      radioBand: '85–90 MHz',
      panelLeftTitle: '第 7 區段・SEG-19 驗收與獎金結算工單',
      panelRightTitle: '地面農業光照與北港投射港連動遙測',
      pinLTitle: '工單 A｜SEG-19 提前 14 天驗收',
      pinLDesc: '藍綠光吸收 94.2%・獎金匯回地球戶頭',
      pinRTitle: '遙測 B｜北港日照與糧價急拉',
      pinRDesc: '有效日照 -2.1%・遠期冬麥合約跳漲',
      rowsL: () => [
        { text: 'SEG-15 | 維修巡檢工單 | 備用散熱片更換         | 正常結案', key: null },
        { text: 'SEG-19 | 集光膜驗收單 | 藍綠吸收 94.2%・提前匯款 | 核准撥發', key: 'seg19' },
        { text: 'SEG-17 | 軌道姿態微調 | 例行離心補償           | 正常結案', key: null },
        { text: 'SEG-19 | 紅橙透射校驗 | 放行紅外與暗橙波段     | 標記同步', key: 'seg19' },
        { text: 'SEG-18 | 冷凝水回收管 | 7 號泵壓正常           | 正常結案', key: null },
      ],
      rowsR: () => [
        { text: 'MET-01 | 南港氣象浮標 | 海面濕度例行回報       | 無異常', key: null },
        { text: 'MET-04 | 北港日照測站 | 有效日照 -2.1%・偏暗橙 | 與 SEG-19 同步', key: 'seg19' },
        { text: 'MET-02 | 西區市政電表 | 日間基礎負載平穩       | 無異常', key: null },
        { text: 'AGR-09 | 遠期冬麥合約 | 預售價格急拉 +6.2%     | 同期波動', key: 'seg19' },
        { text: 'MET-07 | 港區潮汐感測 | 春潮常規波動           | 無異常', key: null },
      ],
      radioTranscript: () => `
        <div class="quote-box"><strong>地球來電（母親）：</strong><br>「收到匯款了！這陣子糧價不錯，家裡今年收成應該能賣個好價錢吧？你在上面別太拚，該喝熱湯就喝！」</div>
        <div class="quote-box"><strong>酒吧老友加密訊息：</strong><br>「提前驗收獎金入帳啦！今晚下班過來喝一杯，記得把冷卻補償表帶進壓測。」</div>`,
    },
    2: {
      docATitle: '批發供電合約表',
      docBTitle: '結構錠與零售電價',
      crtTitle: '批發電路由終端',
      objDTitle: '酒吧老友（排斥雜訊）',
      strikeTitle: '教廷合規審查對決',
      radioTarget: 91.2,
      radioBand: '90–95 MHz',
      panelLeftTitle: '第 7 區段・地球批發供電合約簽署清單',
      panelRightTitle: '北港結構錠來料與地面零售電價表',
      pinLTitle: '合約 A｜大型室內農企批發低價電',
      pinLDesc: '按信用風險核給 18% 超低批發電價',
      pinRTitle: '遙測 B｜戶外小農零售電價暴漲',
      pinRDesc: '農貸停辦・母親來電說麥子抽高倒伏',
      rowsL: () => [
        { text: 'CTR-04 | 工業冷鏈園區   | 常規調峰供電合約     | 已簽署', key: null },
        { text: 'CTR-11 | 大型室內農企   | 長期低價批發電(18%)  | 信用優良核准', key: 'tariff2' },
        { text: 'CTR-07 | 港區貨櫃吊車   | 離峰備援電力協議     | 已簽署', key: null },
        { text: 'CTR-12 | 高密度水耕聯盟 | 長期低價批發電(18%)  | 壓低糧價上限', key: 'tariff2' },
        { text: 'CTR-09 | 市政照明迴路   | 一般浮動計費         | 已簽署', key: null },
      ],
      rowsR: () => [
        { text: 'MAT-02 | 常規鋼材入庫   | 貨輪正常靠港         | 無異常', key: null },
        { text: 'MAT-09 | SEG-20/21 結構錠 | 投射港抽電推高零售電 | 小農難負擔', key: 'tariff2' },
        { text: 'MAT-05 | 醫用冷卻液補給 | 定期艙位運輸         | 無異常', key: null },
        { text: 'FIN-03 | 北區十年期農貸 | 無預警全面停貸       | 戶外小農受創', key: 'tariff2' },
        { text: 'MAT-08 | 區段外殼備品   | 例行倉儲盤點         | 無異常', key: null },
      ],
      radioTranscript: () => `
        <div class="quote-box"><strong>地球來電（母親）：</strong><br>「對了，怎麼這幾天通話雜音越來越重？……沒事沒事，家裡都好，你照顧自己。」（背景聽見鄰居在抱怨銀行停掉農貸）</div>
        <div class="quote-box"><strong>教廷合規提示：</strong><br>「批發電價僅依商業信用核定，無需回應地面小農零售電價變動。」</div>`,
    },
    3: {
      docATitle: '局部管制封鎖令',
      docBTitle: '執法分隊派駐單',
      crtTitle: '管制時間戳攔截',
      objDTitle: '送行駐地執法隊長',
      strikeTitle: '突圍局部管制閘門',
      radioTarget: 97.6,
      radioBand: '95–100 MHz',
      panelLeftTitle: '教廷第 7 區段・局部通訊管制封鎖令',
      panelRightTitle: '駐地執法分隊（CORONA-ENF）地面派駐單',
      pinLTitle: '封鎖令 A｜CTRL-LOCK-07 切斷家書',
      pinLDesc: '02:40 強制切斷所有對地民間通訊波段',
      pinRTitle: '派駐單 B｜02:41 鎖定北港地下室',
      pinRDesc: '執法隊長降落執行未公開來源的清查令',
      rowsL: () => [
        { text: 'SYS-11 | 區段氣閘保養   | 例行氣壓測試         | 正常', key: null },
        { text: 'CTRL-LOCK-07 | 對地語音封鎖 | 02:40 切斷所有家書 | 緊急生效', key: 'lock3' },
        { text: 'SYS-14 | 散熱翼面轉向   | 避開微流星群         | 正常', key: null },
        { text: 'CTRL-LOCK-08 | 帳務鏡像屏蔽 | 僅對環內工程師鎖定 | 緊急生效', key: 'lock3' },
        { text: 'SYS-19 | 飲水循環過濾   | 菌落數達標           | 正常', key: null },
      ],
      rowsR: () => [
        { text: 'DSP-01 | 港區例行巡檢員 | 檢查軌道貨櫃封條     | 常規輪值', key: null },
        { text: 'DSP-07 | 駐地執法分隊   | 02:41 鎖定北港配電箱 | 破門清查', key: 'lock3' },
        { text: 'DSP-03 | 醫療改造技師   | 7 號艙室排斥檢測     | 常規輪值', key: null },
        { text: 'DSP-09 | 地面執法指揮   | 攜帶地面防干擾程序   | 奉令降落', key: 'lock3' },
        { text: 'DSP-05 | 運輸艙調度員   | 核對空貨櫃回程       | 常規輪值', key: null },
      ],
      radioTranscript: () => `
        <div class="quote-box"><strong>對地通話（突然中斷）：</strong><br>「媽？剛才環內突然發布局部管制，訊號——」<br><span style="color:var(--ring-red);">[CTRL-LOCK-07 強制切斷・只剩漫長忙音]</span></div>
        <div class="quote-box"><strong>駐地執法隊長頻道：</strong><br>「我們已經降落北港上空，執行上層清查令；別在閘門上硬碰。」</div>`,
    },
    4: {
      docATitle: '褻瀆警報通報單',
      docBTitle: '貢品輸電排程表',
      crtTitle: '軌道輸電閘門滑桿',
      objDTitle: '教廷稽核神職會面',
      strikeTitle: '軌道輸電與護送權限',
      radioTarget: 102.8,
      radioBand: '100–105 MHz',
      panelLeftTitle: '第 7 區段・地球碎片外洩與神諭合規通報',
      panelRightTitle: '北港電磁投射港・04:30 貢品專列輸電排程',
      pinLTitle: '警報 A｜M-FRAG-04 碎片引發質疑',
      pinLDesc: '有人視為褻瀆、有人視為神諭真確的考驗',
      pinRTitle: '排程 B｜04:30 北港三號道岔供電',
      pinRDesc: '駐地執法隊長於地面守住貢品進港線',
      rowsL: () => [
        { text: 'AUD-01 | 日常能耗月報   | 區段功耗誤差 0.1%    | 已歸檔', key: null },
        { text: 'AUD-09 | 公網碎片外洩   | 雜湊引發環內信仰質疑 | 高優先警戒', key: 'gate4' },
        { text: 'AUD-03 | 冷卻塔濾網報修 | 已排程更換           | 已歸檔', key: null },
        { text: 'AUD-12 | 第 74 號神諭協議 | 要求區段全功率穩住 | 強制執行', key: 'gate4' },
        { text: 'AUD-06 | 輪值津貼核發   | 正常發放             | 已歸檔', key: null },
      ],
      rowsR: () => [
        { text: 'PWR-02 | 南港市政供電線 | 常規離峰配額         | 正常', key: null },
        { text: 'PWR-09 | 北港三號道岔   | 04:30 貢品專列供電   | 執法護送中', key: 'gate4' },
        { text: 'PWR-04 | 西區冷凍倉儲   | 常規供電             | 正常', key: null },
        { text: 'PWR-11 | 投射港電磁加速 | 04:30 軌道貨櫃上行   | 不可中斷', key: 'gate4' },
        { text: 'PWR-07 | 港區照明備援   | 待機                 | 正常', key: null },
      ],
      radioTranscript: () => `
        <div class="quote-box"><strong>低頻殘訊（母親）：</strong><br>「……家裡都還好，別擔心……」（背景隱約聽見遠處火車鳴笛，她對三號道岔的封鎖隻字不提）</div>
        <div class="quote-box"><strong>教廷稽核神職：</strong><br>「神諭是真是假我們都不敢問，但環上幾萬條命全靠這套秩序撐著。04:30 的輸電閘門，不要失手。」</div>`,
    },
  };

  function beliefNameOf(id) {
    const b = BELIEFS.find((x) => x.id === id);
    return b ? b.name : id;
  }

  function outcomeLabel(o) {
    return o === 'S' ? '漂亮完成（S）' : o === 'B' ? '勉強過關（B）' : '突圍撤離（C）';
  }

  function create(opts) {
    const host = opts && opts.host;
    if (!host) throw new Error('BA.ringStoryUi.create requires host');

    const CLUE_TEXT = buildClueTextMap();
    const ui = { selL: null, selR: null, pinL: false, pinR: false };
    let lastAfterResult = null;

    host.dataset.faction = 'ring';
    host.innerHTML = `
      <div class="ring-stage" id="ringStage">
        <div class="ring-arc-glow" aria-hidden="true"></div>
        <div class="console-hud">
          <div class="cell-group" id="ringCellGroup" aria-label="值班配額"></div>
          <span class="hud-tag" id="ringHudDayPower">DAY 1｜配額 3/3</span>
          <div class="audit-wrap">
            <span class="audit-led" id="ringAuditLed"></span>
            <span class="hud-tag" id="ringHudAudit">教廷稽核：低</span>
          </div>
        </div>
        <div class="console-top-actions">
          <button type="button" class="console-btn" id="ringDeskBack">← 返回主選單</button>
          <button type="button" class="console-btn" id="ringDeskCosmos">◎ 太陽系遠景</button>
          <button type="button" class="console-btn is-switch" id="ringSwitchEarth">⇄ 地球據點</button>
          <button type="button" class="console-btn is-switch" id="ringSwitchMoon" hidden>⇄ 月球穹頂</button>
          <button type="button" class="console-btn" id="ringBtnReset">重啟控制室</button>
        </div>

        <div class="mod-grid">
          <button type="button" class="hotspot m-comms" id="modRadio">
            <img src="assets/art/ring-desk/earth-comms.webp?v=2" alt="地對環通訊機">
            <span class="tag">地對環通訊機 <span class="cost-pill cost-1" id="costRadio">1 格</span></span>
          </button>
          <button type="button" class="hotspot m-route" id="modRoute">
            <img src="assets/art/ring-desk/patch-bay.webp?v=2" alt="工單匯流板">
            <span class="tag">工單匯流板 <span class="cost-pill cost-free" id="costRoute">0 格</span></span>
          </button>
          <button type="button" class="hotspot m-term" id="modCrt">
            <img src="assets/art/ring-desk/spectrum-scope.webp?v=2" alt="工程光譜終端">
            <span class="tag"><span id="titleCrt">工程光譜終端</span> <span class="cost-pill cost-1" id="costCrt">1 格</span></span>
          </button>

          <button type="button" class="hotspot m-doc-a" id="modDocA">
            <img src="assets/art/ring-desk/work-slate-a.webp?v=2" alt="區段工單板">
            <span class="tag"><span id="titleDocA">SEG-19 驗收工單</span> <span class="cost-pill cost-free">0 格</span></span>
          </button>
          <button type="button" class="hotspot m-doc-b" id="modDocB">
            <img src="assets/art/ring-desk/work-slate-b.webp?v=2" alt="地面遙測板">
            <span class="tag"><span id="titleDocB">地面光照遙測表</span> <span class="cost-pill cost-free">0 格</span></span>
          </button>
          <button type="button" class="hotspot m-obj-d is-person" id="modObjD">
            <img id="imgObjD" src="assets/art/ring-desk/whiskey-coil.webp?v=2" alt="同梯與教廷信物">
            <span class="tag"><span id="titleObjD">永夜酒吧老友</span> <span class="cost-pill cost-1" id="costObjD">1 格</span></span>
          </button>

          <button type="button" class="hotspot m-log" id="modLog">
            <img src="assets/art/ring-desk/duty-journal.webp?v=2" alt="值班日誌">
            <span class="tag">值班日誌 <span class="cost-pill cost-free">0 格</span></span>
          </button>
          <button type="button" class="hotspot m-deck" id="modDeck">
            <img src="assets/art/ring-desk/relik-deckbox.webp?v=2" alt="霓虹牌組匣">
            <span class="tag">霓虹牌組匣 <span class="cost-pill cost-free">0 格</span></span>
          </button>
          <button type="button" class="hotspot m-strike is-main" id="modStrike">
            <img src="assets/art/ring-desk/override-switch.webp?v=2" alt="主線行動啟動盒">
            <span class="tag"><span id="titleStrike">SEG-19 驗收壓測</span> <span class="cost-pill cost-main" id="costStrike">1 格</span></span>
          </button>
        </div>

        <div class="console-memo" id="ringConsoleMemo"></div>
      </div>

      <dialog class="ring-prop-dialog" id="ringPropDialog" closedby="any" aria-label="控制室面板檢視">
        <div class="modal-stage" id="ringStageModal"></div>
      </dialog>
    `;

    const dlg = host.querySelector('#ringPropDialog');
    const stage = host.querySelector('#ringStageModal');

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
      dlg.addEventListener('pointerup', (e) => { if (pressedOutside && isOutside(e)) dlg.close(); });
    }
    dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target === stage) dlg.close(); });

    const getSt = () => opts.getState();
    const setSt = (next) => opts.setState(next);

    function openModal(html) {
      stage.innerHTML = `<button type="button" class="close-btn" id="btnRingClose">返回控制室 ✕</button>${html}`;
      const closeBtn = host.querySelector('#btnRingClose');
      closeBtn.onclick = () => dlg.close();
      if (!dlg.open) dlg.showModal();
      closeBtn.focus({ preventScroll: true });
    }

    function closeDialog() {
      if (dlg.open) dlg.close();
    }

    function renderDesk() {
      const st = getSt();
      const dd = BA.story.getDayDef(st);
      const dNum = dd ? dd.day : 4;
      const dui = DAY_UI[dNum];

      host.querySelector('#ringStage').classList.toggle('day3-lock', dNum >= 3);

      const cells = host.querySelector('#ringCellGroup');
      cells.innerHTML = '';
      const pMax = (dd && dd.powerMax) || 3;
      const bCap = (dd && dd.bondApCap) || 3;
      const isOffDuty = !st.completed && st.phase === 'offduty';
      const cellMax = isOffDuty ? bCap : pMax;
      for (let i = 0; i < cellMax; i++) {
        const c = document.createElement('div');
        if (isOffDuty) c.className = 'power-cell' + (i < st.bondAp ? ' offduty-on' : '');
        else c.className = 'power-cell' + (!st.completed && i < st.power ? ' on' : '');
        cells.appendChild(c);
      }
      host.querySelector('#ringHudDayPower').textContent = st.completed
        ? '戴森環終章｜背日面永夜'
        : isOffDuty
          ? `DAY ${dNum}｜休班連線 ${st.bondAp}/${bCap}`
          : `DAY ${dNum}｜配額 ${st.power}/${pMax}`;

      const led = host.querySelector('#ringAuditLed');
      led.className = 'audit-led' + (st.alert === 'warn' ? ' warn' : (st.alert === 'mid' || st.alert === 'high') ? ' high' : '');
      host.querySelector('#ringHudAudit').textContent = `教廷稽核：${BA.story.ALERT_LABELS[st.alert] || '低'}`;

      const isReserved = (prepId) => {
        if (st.completed || st.done[prepId] || !BA.story.canPerformPrep) return false;
        const chk = BA.story.canPerformPrep(st, prepId);
        return !!(chk && !chk.ok && chk.reason === 'reserve-for-strike');
      };
      const pillLabel = (prepId) => {
        if (st.completed) return st.done[prepId] ? '已完成' : '已封存';
        if (st.done[prepId]) return '已完成';
        return isReserved(prepId) ? '留1格出擊' : '1 格';
      };
      const pillClass = (prepId) => 'cost-pill ' + ((st.done[prepId] || st.completed || isReserved(prepId)) ? 'cost-done' : 'cost-1');
      host.querySelector('#costRadio').textContent = pillLabel('radio');
      host.querySelector('#costRadio').className = pillClass('radio');
      host.querySelector('#costCrt').textContent = pillLabel('crt');
      host.querySelector('#costCrt').className = pillClass('crt');
      host.querySelector('#costObjD').textContent = pillLabel('objD');
      host.querySelector('#costObjD').className = pillClass('objD');
      host.querySelector('#costRoute').textContent = st.tacticId ? `路線 ${st.tacticId}` : '0 格';
      host.querySelector('#costStrike').textContent = st.completed ? '已結案' : '1 格';

      host.querySelector('#titleDocA').textContent = dui.docATitle;
      host.querySelector('#titleDocB').textContent = dui.docBTitle;
      host.querySelector('#titleCrt').textContent = dui.crtTitle;
      host.querySelector('#titleObjD').textContent = dui.objDTitle;
      host.querySelector('#titleStrike').textContent = dui.strikeTitle;
      const imgObjD = host.querySelector('#imgObjD');
      if (imgObjD) {
        imgObjD.src = dNum <= 2 ? 'assets/art/ring-desk/whiskey-coil.webp?v=2' : 'assets/art/ring-desk/oracle-seal.webp?v=2';
        imgObjD.alt = dui.objDTitle;
      }

      const memo = host.querySelector('#ringConsoleMemo');
      if (st.completed) {
        memo.innerHTML = '<strong>戴森環終章｜背日面永夜：</strong>第 7 區段控制室恢復平靜，遠方地球依舊是一條暗橙弧線。點右下主線面板可重看終章報告。';
      } else if (st.phase === 'offduty') {
        memo.innerHTML = `<strong>休班連線（DAY ${dNum}）：</strong>今日壓測已收工，剩 <strong>${st.bondAp} 格</strong>暖色休班空檔（感情線多線並行・老友未聯絡將降溫）。 <button type="button" class="btn-cyan" id="ringReopenOffDuty" style="margin-left:8px;padding:3px 9px;font-size:11.5px;">開啟休班連線</button>`;
        const reopenBtn = host.querySelector('#ringReopenOffDuty');
        if (reopenBtn) reopenBtn.onclick = () => openOffDuty();
      } else if (!st.compared) {
        memo.innerHTML = `<strong>值班提示（DAY ${dNum}）：</strong>先開啟中間「${dui.docATitle}」與「${dui.docBTitle}」交叉比對工單與遙測（0 格免費）。`;
      } else if (!st.redStringLinked || !st.tacticId) {
        memo.innerHTML = '<strong>匯流待接：</strong>面板比對已吻合！請點上方「工單匯流板」接通光纖並決定今日處置路線。';
      } else {
        const t = dd.tactics[st.tacticId];
        memo.innerHTML = st.power <= 1
          ? `<strong>今日處置：${t.title}</strong>（只剩最後 1 格配額，已保留給今日壓測／對決，點右下紅色面板啟動）。`
          : `<strong>今日處置：${t.title}</strong>（剩 ${st.power} 格配額）。可做一項籌備或點右下啟動主線對決。`;
      }
    }

    function openDualPanels() {
      ui.selL = null; ui.selR = null;
      const st = getSt();
      const dd = BA.story.getDayDef(st);
      const dNum = dd ? dd.day : 4;
      const dui = DAY_UI[dNum];
      openModal(`
        <div id="ringPaperFb" style="clear:both;">
          ${st.compared || st.completed ? '' : '<div class="flow-strip" style="border-color:#345679;"><div><strong>交叉比對：</strong>左右面板各點選一列可互相印證的異常項目，吻合後自動解鎖工單匯流板。</div></div>'}
        </div>
        <div class="dual-panels">
          <div class="sheet-panel" id="ringPanelL">
            ${st.compared || st.completed ? '<div class="stamp-match">吻合</div>' : ''}
            <h3>${dui.panelLeftTitle}</h3>
            <div class="ledger-list">${dui.rowsL().map((r) => `<button type="button" class="ledger-row" data-side="L" data-key="${r.key || ''}">${r.text}</button>`).join('')}</div>
          </div>
          <div class="sheet-panel" id="ringPanelR">
            ${st.compared || st.completed ? '<div class="stamp-match">吻合</div>' : ''}
            <h3>${dui.panelRightTitle}</h3>
            <div class="ledger-list">${dui.rowsR().map((r) => `<button type="button" class="ledger-row" data-side="R" data-key="${r.key || ''}">${r.text}</button>`).join('')}</div>
          </div>
        </div>
      `);
      const check = () => {
        const cur = getSt();
        if (cur.completed || !ui.selL || !ui.selR) return;
        const fb = host.querySelector('#ringPaperFb');
        if (ui.selL && ui.selL === ui.selR) {
          const res = BA.story.markCompared(cur);
          if (res.ok) setSt(res.state);
          renderDesk();
          if (!stage.querySelector('#ringPanelL .stamp-match')) {
            stage.querySelector('#ringPanelL').insertAdjacentHTML('afterbegin', '<div class="stamp-match">吻合</div>');
            stage.querySelector('#ringPanelR').insertAdjacentHTML('afterbegin', '<div class="stamp-match">吻合</div>');
          }
          const curDd = BA.story.getDayDef(getSt());
          fb.innerHTML = `<div class="flow-strip"><div><strong>吻合成立：</strong>${curDd.clue.text}</div><button type="button" class="btn-cyan" id="goRouteBoard">前往工單匯流板 →</button></div>`;
          stage.querySelector('#goRouteBoard').onclick = openRouteBoard;
        } else {
          fb.innerHTML = '<div class="flow-strip" style="border-color:var(--ring-amber);"><div>這兩筆屬常規項目或時間軸對不上，再核對一次。</div></div>';
        }
      };
      stage.querySelectorAll('.ledger-row').forEach((b) => {
        b.onclick = () => {
          if (getSt().completed) return;
          const side = b.dataset.side;
          stage.querySelectorAll(`.ledger-row[data-side="${side}"]`).forEach((x) => x.classList.remove('circled'));
          b.classList.add('circled');
          if (side === 'L') ui.selL = b.dataset.key; else ui.selR = b.dataset.key;
          check();
        };
      });
    }

    function openRouteBoard() {
      const st = getSt();
      if (st.completed) {
        openModal('<div class="panel-box"><h3>工單匯流板（已結案）</h3><p>第 7 區段 Day 1–4 工程紀錄已全數歸檔至值班日誌。</p></div>');
        return;
      }
      if (!st.compared) {
        openModal('<div class="panel-box"><h3>工單匯流板</h3><p>請先打開「面板 A」與「面板 B」完成交叉比對。</p><button type="button" class="btn-cyan" id="goPanels">開啟雙面板比對</button></div>');
        stage.querySelector('#goPanels').onclick = openDualPanels;
        return;
      }
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      const tactics = ['A', 'B', 'C'].map((k) => dd.tactics[k]);
      openModal(`
        <div class="panel-box">
          <h3 style="margin-top:0;color:var(--ring-cyan);">工單匯流板（DAY ${dd.day}）</h3>
          <div style="font-size:13px;color:var(--ring-muted);">依序點選左右兩個節點接通光纖，選擇今日工程處置路線：</div>
          <div class="fiber-canvas" id="fiberCanvas">
            <svg class="fiber-svg" id="fiberSvg"></svg>
            <button type="button" class="node-card ${ui.pinL || st.redStringLinked ? 'pinned' : ''}" id="nodeL"><strong>${dui.pinLTitle}</strong><div style="font-size:12px;color:var(--ring-muted);margin-top:4px;">${dui.pinLDesc}</div></button>
            <button type="button" class="node-card ${ui.pinR || st.redStringLinked ? 'pinned' : ''}" id="nodeR"><strong>${dui.pinRTitle}</strong><div style="font-size:12px;color:var(--ring-muted);margin-top:4px;">${dui.pinRDesc}</div></button>
          </div>
          <div id="ringTacticWrap" style="display:${st.redStringLinked ? 'block' : 'none'};">
            <div class="tactic-grid">
              ${tactics.map((t) => `<button type="button" class="tactic-card ${st.tacticId === t.id ? 'picked' : ''}" data-tid="${t.id}"><div style="font-size:11px;color:var(--ring-cyan);font-weight:800;">${t.tag}</div><div style="font-weight:800;margin:4px 0;">${t.title}</div><div style="font-size:12px;color:var(--ring-muted);">${t.desc}</div></button>`).join('')}
            </div>
          </div>
        </div>
      `);
      const drawFiber = () => {
        if (!getSt().redStringLinked) return;
        const svg = stage.querySelector('#fiberSvg');
        const box = stage.querySelector('#fiberCanvas').getBoundingClientRect();
        const l = stage.querySelector('#nodeL').getBoundingClientRect();
        const r = stage.querySelector('#nodeR').getBoundingClientRect();
        const x1 = l.right - box.left, y1 = l.top + l.height / 2 - box.top;
        const x2 = r.left - box.left, y2 = r.top + r.height / 2 - box.top;
        svg.innerHTML = `<path d="M ${x1} ${y1} C ${(x1+x2)/2} ${y1-22}, ${(x1+x2)/2} ${y2+22}, ${x2} ${y2}" fill="none" stroke="#37e8ff" stroke-width="2.5" stroke-dasharray="6 4"/>`;
      };
      if (st.redStringLinked) requestAnimationFrame(drawFiber);
      const tryLink = () => {
        const cur = getSt();
        if (ui.pinL && ui.pinR && !cur.redStringLinked) {
          const res = BA.story.linkRedString(cur);
          if (res.ok) {
            setSt(res.state);
            renderDesk();
            stage.querySelector('#ringTacticWrap').style.display = 'block';
            requestAnimationFrame(drawFiber);
          }
        }
      };
      stage.querySelector('#nodeL').onclick = (e) => { ui.pinL = true; e.currentTarget.classList.add('pinned'); tryLink(); };
      stage.querySelector('#nodeR').onclick = (e) => { ui.pinR = true; e.currentTarget.classList.add('pinned'); tryLink(); };
      stage.querySelectorAll('.tactic-card').forEach((b) => {
        b.onclick = () => {
          const res = BA.story.pickTactic(getSt(), b.dataset.tid);
          if (res.ok) {
            setSt(res.state);
            stage.querySelectorAll('.tactic-card').forEach((x) => x.classList.remove('picked'));
            b.classList.add('picked');
            renderDesk();
          }
        };
      });
    }

    function openRadio() {
      const st = getSt();
      if (st.completed) { openModal('<div class="panel-box"><h3>地對環通訊機（已封存）</h3><p>終章前最後一通低頻殘訊已記錄於值班日誌。</p></div>'); return; }
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      if (st.done.radio) { openModal(`<div class="panel-box"><h3>地對環通訊機（已鎖定 ${dui.radioTarget} MHz）</h3>${dui.radioTranscript()}</div>`); return; }
      if (st.power <= 1) { openModal('<div class="panel-box"><p>只剩最後 1 格值班配額，必須保留給今日壓測／對決。</p><button type="button" class="btn-red" id="goStrikeR">前往主線對決 →</button></div>'); stage.querySelector('#goStrikeR').onclick = openStrike; return; }
      openModal(`
        <div class="panel-box">
          <h3 style="margin-top:0;color:var(--ring-cyan);">地對環通訊機（載波區間 ${dui.radioBand}・消耗 1 格）</h3>
          <div style="font-family:monospace;font-size:24px;color:var(--ring-amber);" id="ringFreqVal">82.0 MHz</div>
          <div class="sig-meter-wrap">
            <span style="font-size:11.5px;color:var(--ring-muted);">訊號強度</span>
            <div class="sig-meter-bar"><div class="sig-meter-fill" id="ringSigFill"></div></div>
            <span style="font-size:11.5px;color:var(--ring-cyan);min-width:64px;text-align:right;" id="ringSigStatus">雜訊搜尋</span>
          </div>
          <input type="range" class="neon-slider" id="ringFreqSlider" min="80" max="108" step="0.2" value="82">
          <div id="ringRadioHint" style="font-size:12.5px;color:var(--ring-muted);">調整通訊載波至清晰頻點…</div>
          <div id="ringRadioMsg"></div>
        </div>
      `);
      const sl = stage.querySelector('#ringFreqSlider');
      const sigFill = stage.querySelector('#ringSigFill');
      const sigStatus = stage.querySelector('#ringSigStatus');
      const updateSig = (f) => {
        const dist = Math.abs(f - dui.radioTarget);
        const pct = Math.max(6, Math.min(100, Math.round(100 - dist * 12)));
        sigFill.style.width = pct + '%';
        sigStatus.textContent = dist <= 0.3 ? '清晰鎖定' : dist <= 1.2 ? '極為接近' : dist <= 3.5 ? '訊號漸強' : '雜訊搜尋';
      };
      updateSig(82);
      sl.oninput = () => {
        const f = Number(sl.value);
        stage.querySelector('#ringFreqVal').textContent = `${f.toFixed(1)} MHz`;
        updateSig(f);
        const cur = getSt();
        if (Math.abs(f - dui.radioTarget) <= 0.3 && !cur.done.radio) {
          const res = BA.story.performPrep(cur, 'radio');
          if (res.ok) {
            setSt(res.state);
            renderDesk();
            sl.disabled = true;
            stage.querySelector('#ringRadioHint').innerHTML = '<strong style="color:var(--ring-cyan);">載波鎖定！已消耗 1 格值班配額。</strong>';
            stage.querySelector('#ringRadioMsg').innerHTML = dui.radioTranscript();
          }
        }
      };
    }

    function openCrt() {
      const st = getSt();
      if (st.completed) { openModal('<div class="panel-box"><h3>工程光譜終端（已歸檔）</h3><p>第 7 區段所有工程遙測已歸檔。</p></div>'); return; }
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      if (st.done.crt) { openModal(`<div class="panel-box"><h3>${dui.crtTitle}（已完成）</h3><p>今日遙測校驗完成，已壓制對手控制干擾並降低稽核警戒。</p></div>`); return; }
      if (st.power <= 1) { openModal('<div class="panel-box"><p>只剩最後 1 格值班配額，必須保留給今日壓測／對決。</p><button type="button" class="btn-red" id="goStrikeC">前往主線對決 →</button></div>'); stage.querySelector('#goStrikeC').onclick = openStrike; return; }
      if (dd.day < 4) {
        const prompts = {
          1: ['比對三組光譜封包，點選「藍綠吸收 94.2%・紅橙放行」的區段紀錄：', 'PKT-15 // 例行散熱', 'PKT-19 // SEG-19 藍綠吸收 94.2%', 'PKT-17 // 姿態微調'],
          2: ['追蹤批發電合約路由，點選「大型室內農企 18% 低價批發」閘道：', 'RT-04 // 市政照明', 'RT-11 // 室內農企批發閘道(18%)', 'RT-07 // 港區吊車'],
          3: ['點選發起局部通訊切斷與北港派駐的封包識別碼：', 'SYS-11 // 氣閘測試', 'CTRL-LOCK-07 // 對地封鎖與執法派駐', 'SYS-19 // 水循環'],
        }[dd.day];
        openModal(`
          <div class="panel-box">
            <h3 style="margin-top:0;color:var(--ring-cyan);">${dui.crtTitle}（消耗 1 格）</h3>
            <p style="font-size:13px;">${prompts[0]}</p>
            <button type="button" class="port-btn" data-ok="false"><span>${prompts[1]}</span><span>SEQ #01</span></button>
            <button type="button" class="port-btn" data-ok="true"><span>${prompts[2]}</span><span>SEQ #02</span></button>
            <button type="button" class="port-btn" data-ok="false"><span>${prompts[3]}</span><span>SEQ #03</span></button>
            <div id="ringCrtMsg" style="margin-top:8px;font-size:13px;color:var(--ring-cyan);"></div>
          </div>
        `);
        stage.querySelectorAll('.port-btn').forEach((b) => {
          b.onclick = () => {
            if (b.dataset.ok === 'true') {
              const res = BA.story.performPrep(getSt(), 'crt');
              if (res.ok) {
                setSt(res.state);
                renderDesk();
                stage.querySelectorAll('.port-btn').forEach((x) => { x.disabled = true; });
                stage.querySelector('#ringCrtMsg').textContent = '> 校驗鎖定完成，控制抵抗提升。';
              }
            } else {
              stage.querySelector('#ringCrtMsg').textContent = '> 非目標封包，請再對照工單紀錄。';
            }
          };
        });
      } else {
        openModal(`
          <div class="panel-box">
            <h3 style="margin-top:0;color:var(--ring-cyan);">軌道輸電閘門時序滑桿（對準 04:30 ±2 分鐘・消耗 1 格）</h3>
            <div style="font-family:monospace;font-size:20px;color:var(--ring-amber);" id="ringGateVal">04:00</div>
            <input type="range" class="neon-slider" id="ringGateSlider" min="0" max="60" step="1" value="0">
            <div id="ringCrtMsg" style="font-size:13px;color:var(--ring-cyan);"></div>
          </div>
        `);
        const sl = stage.querySelector('#ringGateSlider');
        const fmtGate = (m) => (m >= 60 ? '05:00' : `04:${String(m).padStart(2, '0')}`);
        sl.oninput = () => {
          const m = Number(sl.value);
          stage.querySelector('#ringGateVal').textContent = fmtGate(m);
          const cur = getSt();
          if (Math.abs(m - 30) <= 2 && !cur.done.crt) {
            const res = BA.story.performPrep(cur, 'crt');
            if (res.ok) {
              setSt(res.state);
              renderDesk();
              sl.disabled = true;
              stage.querySelector('#ringCrtMsg').textContent = `> GATE SYNCED @ ${fmtGate(m)}`;
            }
          }
        };
      }
    }

    function openObjD() {
      const st = getSt();
      if (st.completed) { openModal('<div class="panel-box"><h3>人物紀錄（已歸檔）</h3><p>所有往來紀錄已封存於值班日誌。</p></div>'); return; }
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      if (st.done.objD) { openModal(`<div class="panel-box"><h3>${dui.objDTitle}（已完成）</h3><p>今日人員互動已完成並同步至日誌與牌匣。</p></div>`); return; }
      if (st.power <= 1) { openModal('<div class="panel-box"><p>只剩最後 1 格值班配額，必須保留給今日壓測／對決。</p><button type="button" class="btn-red" id="goStrikeD">前往主線對決 →</button></div>'); stage.querySelector('#goStrikeD').onclick = openStrike; return; }
      const desc = {
        1: '永夜酒吧老友敲著酒杯：「SEG-19 漂亮啊！拿著這張冷卻補償表，超頻時記得先看節拍。」',
        2: '酒吧老友手腕因機械排斥微微發抖，仍笑著把 VI 停鐘人（TIMESTOP）塞給你：「別讓審查官把你卡死。」',
        3: '駐地執法隊長臨降落地球前交給你 VIII 鏡身（MIRROR）：「地面防干擾標準程序，執行完畢無需回報細節。」',
        4: '教廷稽核神職遞出 XVI 倒懸者（REVERSE），同時幫你重新穩住信念：「我們都需要相信這一切是有意義的。」',
      }[dd.day];
      openModal(`
        <div class="panel-box">
          <h3 style="margin-top:0;color:var(--ring-amber);">${dui.objDTitle}（消耗 1 格）</h3>
          <p>${desc}</p>
          <button type="button" class="btn-cyan" id="btnRingObjD">消耗 1 格完成互動</button>
          <div id="ringObjDMsg" style="margin-top:10px;"></div>
        </div>
      `);
      stage.querySelector('#btnRingObjD').onclick = (e) => {
        const res = BA.story.performPrep(getSt(), 'objD');
        if (res.ok) {
          setSt(res.state);
          renderDesk();
          e.currentTarget.disabled = true;
          e.currentTarget.textContent = '已完成互動';
          const cardNote = res.unlockedCard ? `<div><strong>已解鎖大牌：${res.unlockedCard.id}</strong>（${res.unlockedCard.note}）</div>` : '<div>已更新夥伴關係與對局補償。</div>';
          const recNote = res.reconnectedBelief ? `<div style="color:var(--ring-cyan);margin-top:4px;">已重新接回斷線／動搖信念：${beliefNameOf(res.reconnectedBelief.id)}</div>` : '';
          stage.querySelector('#ringObjDMsg').innerHTML = `<div class="quote-box">${cardNote}${recNote}</div>`;
        }
      };
    }

    function openLog() {
      const st = getSt();
      const bHtml = BELIEFS.map((b) => {
        const bs = BA.story.getBeliefState(st, b.id);
        const picked = st.beliefs.includes(b.id);
        return `<button type="button" class="belief-chip ${picked ? 'picked' : ''} ${bs !== 'linked' ? bs : ''}" data-bid="${b.id}"><span class="belief-title"><strong>${b.name}</strong></span>［${BA.story.BELIEF_STATE_LABELS[bs] || bs}］<div style="font-size:11.5px;color:var(--ring-muted);margin-top:3px;">${b.effect}</div></button>`;
      }).join('');
      const relHtml = Object.entries(st.relationships).map(([k, v]) => {
        const lbl = REL_LABELS[k] || k;
        const text = typeof v === 'string' && v.startsWith(lbl + '・') ? v.slice(lbl.length + 1) : v;
        return `<li><strong>${lbl}：</strong>${text}</li>`;
      }).join('');
      const memHtml = st.memories.length ? st.memories.map((m) => `<div class="quote-box"><strong>記憶｜${(st.memoryNotes[m] && st.memoryNotes[m].label) || m}：</strong>${(st.memoryNotes[m] && st.memoryNotes[m].desc) || ''}</div>`).join('') : '<p style="color:var(--ring-muted);font-size:12.5px;">尚無特殊記憶節點</p>';
      const clueHtml = st.clues.length
        ? `<ul style="margin:0;padding-left:18px;font-size:12.5px;color:var(--ring-muted);">${st.clues.map((cid) => `<li>${CLUE_TEXT[cid] || cid}</li>`).join('')}</ul>`
        : '<p style="font-size:12.5px;color:var(--ring-muted);">尚無已記錄線索</p>';
      const syn = BA.story.getRomanceSynergy(st);
      const bondKeys = Object.keys(st.bonds || {});
      const bondHtml = bondKeys.length
        ? bondKeys.map((bid) => {
          const b = st.bonds[bid];
          const typeLbl = b.type === 'romance' ? '感情線（並行）' : '線人';
          const status = b.type === 'informant' ? (b.cooled ? ' · <span style="color:var(--ring-red);">已降溫（需 2 格補救）</span>' : ' · 熱度正常') : '';
          return `<li><strong>${REL_LABELS[bid] || bid}：</strong>［${typeLbl} Lv.${b.level}］${status}</li>`;
        }).join('')
        : '<li style="color:var(--ring-muted);">尚無休班羈絆紀錄（完成壓測後進入休班連線）</li>';
      openModal(`
        <div class="panel-box">
          <h3 style="margin-top:0;color:var(--ring-cyan);">值班日誌（信念網・人物關係・記憶）</h3>
          <div class="belief-grid" id="ringBeliefWrap">${bHtml}</div>
          <div id="ringBeliefFb" style="min-height:18px;font-size:12px;color:var(--ring-amber);margin-top:6px;"></div>
          <h4 style="margin:12px 0 4px 0;">記憶節點</h4>${memHtml}
          <h4 style="margin:12px 0 6px 0;">雙軌羈絆與感情並行${syn.active ? '（★ 雙線感情加成已啟動）' : ''}</h4><ul style="margin:0;padding-left:18px;font-size:13px;">${bondHtml}</ul>
          <h4 style="margin:12px 0 4px 0;">實體信物收藏</h4>${renderKeepsakesHTML(st)}
          <h4 style="margin:12px 0 6px 0;">人物關係</h4><ul style="margin:0;padding-left:18px;font-size:13px;">${relHtml}</ul>
          <h4 style="margin:12px 0 6px 0;">已記錄線索</h4>${clueHtml}
        </div>
      `);
      stage.querySelectorAll('.belief-chip').forEach((b) => {
        b.onclick = () => {
          const cur = getSt();
          const id = b.dataset.bid;
          if (BA.story.getBeliefState(cur, id) === 'broken') {
            stage.querySelector('#ringBeliefFb').textContent = '此信念已暫時斷線，需待後續故事節點重連。';
            return;
          }
          let list = cur.beliefs.slice();
          if (list.includes(id)) { if (list.length <= 1) return; list = list.filter((x) => x !== id); }
          else { if (list.length >= 2) list.shift(); list.push(id); }
          const res = BA.story.pickBeliefs(cur, list);
          if (res.ok) {
            setSt(res.state);
            stage.querySelectorAll('.belief-chip').forEach((x) => x.classList.toggle('picked', res.state.beliefs.includes(x.dataset.bid)));
          }
        };
      });
    }

    function openDeck() {
      const st = getSt();
      openModal(`
        <div class="panel-box">
          <h3 style="margin-top:0;color:var(--ring-cyan);">霓虹牌組匣（賽博聖像・共 ${st.deck.length} 張）</h3>
          <div class="deck-grid">
            ${st.deck.map((cid) => {
              const m = CARD_META[cid] || { name: cid, art: 'assets/art/arcana/overclock.webp', source: '', effect: '' };
              const n = st.cardNotes[cid] || {};
              return `<div class="card-item"><img class="card-art" src="${m.art}" alt="${m.name}"><div><div style="font-size:11px;color:var(--ring-cyan);font-weight:800;">${n.source || m.source}</div><div style="font-weight:800;margin:2px 0;">${m.name}</div><div style="font-size:12px;color:var(--ring-muted);">${m.effect}</div>${n.note ? `<div class="sticky-note">${n.note}</div>` : ''}</div></div>`;
            }).join('')}
          </div>
        </div>
      `);
    }

    function openStrike() {
      const st = getSt();
      if (st.completed) { renderFinale(lastAfterResult && lastAfterResult.res ? lastAfterResult.res : { state: st, outcome: st.outcomes['4'] || 'S' }); return; }
      const chk = BA.story.strikeCheck(st);
      if (!chk.ok && chk.reason === 'need-compare') {
        openModal('<div class="panel-box"><h3>尚未比對工單</h3><p>請先打開「面板 A」與「面板 B」完成交叉比對。</p><button type="button" class="btn-cyan" id="goDualFromS">開啟雙面板</button></div>');
        stage.querySelector('#goDualFromS').onclick = openDualPanels;
        return;
      }
      if (!chk.ok) { openModal('<div class="panel-box"><p>配額已耗盡，無法啟動壓測。</p></div>'); return; }
      if (chk.sparePower > 0) {
        openModal(`
          <div class="panel-box">
            <h3 style="margin-top:0;color:var(--ring-amber);">確定現在啟動行動嗎？</h3>
            <p>尚餘 <strong>${st.power} 格</strong>值班配額，現在出擊將略過剩餘籌備。</p>
            <div style="display:flex;gap:10px;margin-top:12px;">
              <button type="button" class="btn-ghost" id="ringBackPrep">先回控制室</button>
              <button type="button" class="btn-red" id="ringForceStrike">照樣啟動</button>
            </div>
          </div>
        `);
        stage.querySelector('#ringBackPrep').onclick = () => dlg.close();
        stage.querySelector('#ringForceStrike').onclick = openStrikePrep;
      } else {
        openStrikePrep();
      }
    }

    function openStrikePrep() {
      const st = getSt();
      const dd = BA.story.getDayDef(st);
      const mp = BA.story.buildMatchParams(st);
      const t = dd.tactics[st.tacticId || 'A'];
      const loadoutNames = mp.loadout.map((id) => (CARD_META[id] && CARD_META[id].name) || id).join('、');
      const b = (mp.meta && mp.meta.bondSupport) || {};
      const tl = (mp.growth && mp.growth.talent) || {};
      const bondParts = [];
      if (b.energyBonus) bondParts.push(`起始能量 +${b.energyBonus}`);
      if (tl.controlResistPct) bondParts.push(`控制抗性 +${Math.round(tl.controlResistPct * 100)}%`);
      if (b.rhythmWinBonusMs) bondParts.push(`節奏判定 +${b.rhythmWinBonusMs}ms`);
      if (b.synergyActive || tl.comboGuard) bondParts.push('雙線感情護盾（開局防斷一次）');
      const bondLine = bondParts.length
        ? `<br><strong style="color:var(--ring-amber);">★ 休班羈絆支援已生效：</strong>${bondParts.join('、')}`
        : '';
      const energyNote = mp.energy > 40 ? '（已含籌備與羈絆加成）' : '';
      openModal(`
        <div class="panel-box" style="border-top-color:var(--ring-red);">
          <h3 style="margin-top:0;color:var(--ring-red);">主線行動｜Day ${dd.day}：${dd.title}</h3>
          <div class="quote-box">
            <strong>對手（NOVA）：</strong>${dd.novaRole}<br>
            <strong>今日路線：</strong>${t ? t.title : '路線 A'}<br>
            <strong>出戰卡組：</strong>${loadoutNames} ｜ <strong>起始能量：</strong>${mp.energy}${energyNote}${bondLine}
          </div>
          <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;">
            <button type="button" class="btn-red" id="ringLaunchMatch">啟動實機節拍對決 →</button>
            <button type="button" class="btn-ghost" id="ringCancelLaunch">再調整一下</button>
          </div>
        </div>
      `);
      stage.querySelector('#ringCancelLaunch').onclick = () => dlg.close();
      stage.querySelector('#ringLaunchMatch').onclick = () => {
        closeDialog();
        if (opts.onLaunchMatch) opts.onLaunchMatch(getSt());
      };
    }

    function openOffDuty(after) {
      const st = getSt();
      if (st.phase !== 'offduty' || st.completed) return;
      const dd = BA.story.getDayDef(st);
      const dNum = dd ? dd.day : st.day;
      const bCap = (dd && dd.bondApCap) || 3;
      const out = (after && after.outcome) || st.outcomes[String(dNum)] || '';
      const syn = BA.story.getRomanceSynergy(st);
      const offMap = (dd && dd.offDuty) || {};
      const res = after && after.res;

      const bonusBadge = out === 'S' ? ' <span style="color:var(--ring-amber);font-weight:800;">（含 S 評價俐落收工 +1 格）</span>' : '';
      const hookHtml = (res && res.hook) ? `<div class="quote-box">${res.hook}</div>` : '';
      const cardHtml = (res && res.unlockedCard) ? `<div class="quote-box"><strong>解鎖大牌：</strong>${res.unlockedCard.id}（${res.unlockedCard.note || res.unlockedCard.source}）</div>` : '';
      const synHtml = syn.active ? `<div class="offduty-banner"><strong>★ 雙線感情加成已啟動：</strong>多線並行共鳴（${syn.npcs.map((id) => REL_LABELS[id] || id).join(' ＋ ')}），終章將觸發疊加照應。</div>` : '';

      const cardsHtml = Object.keys(offMap).map((aid) => {
        const act = offMap[aid];
        const done = !!(st.bondDone && st.bondDone[aid]);
        const npcId = act.npcId || null;
        const b = npcId && st.bonds && st.bonds[npcId];
        const cooled = !!(b && b.cooled);
        const cost = BA.story.getBondCost(st, npcId, act.cost == null ? 1 : act.cost);
        const pillCls = act.bondType === 'romance' ? 'bond-romance' : act.bondType === 'secret' ? 'bond-secret' : 'bond-informant';
        const pillTxt = act.bondType === 'romance' ? '感情線・多線並行' : act.bondType === 'secret' ? '暗藏線' : '線人關係';
        const lvTxt = b ? ` · Lv.${b.level}` : '';
        const statusTxt = done ? '已完成' : cooled ? `已降溫・需 ${cost} 格補救` : `${cost} 格`;
        const thumbHtml = npcId
          ? `<img class="offduty-avatar" src="assets/art/portraits/${npcId}.webp?v=2" alt="${REL_LABELS[npcId] || npcId}">`
          : '<div class="offduty-wave-icon">SYNC</div>';
        return `<button type="button" class="offduty-card ${done ? 'done' : ''} ${cooled ? 'cooled' : ''}" data-offid="${aid}" ${done ? 'disabled' : ''}>
          <div class="offduty-card-inner">
            ${thumbHtml}
            <div style="flex:1;min-width:0;">
              <div><span class="bond-pill ${pillCls}">${pillTxt}${lvTxt}</span><strong style="float:right;font-size:11.5px;color:var(--ring-amber);">${statusTxt}</strong></div>
              <div style="font-weight:800;margin:4px 0;">${act.title}</div>
              <div style="font-size:12px;color:var(--ring-muted);">${act.summary}</div>
            </div>
          </div>
        </button>`;
      }).join('');

      const nextNum = dNum < 4 ? dNum + 1 : null;
      openModal(`
        <div class="panel-box" id="ringOffDutyPanel" style="border-top-color:var(--ring-amber);">
          <h3 style="margin-top:0;color:var(--ring-amber);">DAY ${dNum} 休班連線｜剩餘 <span id="ringOffDutyAp">${st.bondAp}</span>/${bCap} 格${bonusBadge}</h3>
          ${hookHtml}${cardHtml}${synHtml}
          <div style="font-size:13px;color:var(--ring-muted);">點選角色進入對話小劇場（多線並行不互搶）；點選暗藏線可校準軌道波形。</div>
          <div class="offduty-grid" id="ringOffDutyGrid">${cardsHtml}</div>
          <div id="ringOffDutyFeedback" style="min-height:20px;"></div>
          <div style="margin-top:12px;display:flex;justify-content:flex-end;">
            <button type="button" class="btn-cyan" id="ringEndOffDuty">${nextNum ? `結束休班 → 進入 Day ${nextNum}` : '結束休班 → 檢視戴森環終章'}</button>
          </div>
        </div>
      `);

      function openVnScene(aid, act) {
        const cur = getSt();
        const npcId = act.npcId;
        const b = npcId && cur.bonds && cur.bonds[npcId];
        const cost = BA.story.getBondCost(cur, npcId, act.cost == null ? 1 : act.cost);
        if (cur.bondAp < cost) {
          const fb = stage.querySelector('#ringOffDutyFeedback');
          if (fb) fb.innerHTML = `<div class="quote-box">休班空檔不足（需要 ${cost} 格）。可結束休班進入下一輪值。</div>`;
          return;
        }
        const VN_CHOICES_BY_NPC = {
          suhe: [
            { label: '「別把權限卡鎖冷櫃啦，我乖乖讓妳調好脈衝再走。」', reply: '蘇禾把額頭上的護目鏡拉下來遮住笑意，嘴上卻仍不饒人：「算你識相，這支冷卻抑制劑拿去，別讓排斥指數飆紅。」' },
            { label: '「老友那邊也拜託妳多照看，第 7 區段不能少了妳。」', reply: '她指尖輕觸感測腕環點了點頭：「放心吧，在這座永夜的環上，至少我這裡永遠替你們留著燈。」' },
          ],
          shenlan: [
            { label: '「真正的白天是暖金色的——到時我帶妳去看北港的海。」', reply: '沈嵐小心翼翼把星圖玻璃底片收進懷裡，輕聲應道：「嗯，說好了。到時候可不許在觀測廊放我鴿子。」' },
            { label: '「下面那道暗橙弧線沒熄掉，我們兩個也沒有。」', reply: '她眼神裡映著遠方地球微弱的橘光：「聽你這麼說，好像這條背日面走廊也沒有那麼冷了。」' },
          ],
          barfriend: [
            { label: '「再超頻半小時？行，這杯合成威士忌算我請你的。」', reply: '陳烈舉起黑鋼扁酒壺笑出聲：「夠意思！只要你還肯來吧台坐一下，第 7 區段的風聲我永遠替你盯著。」' },
            { label: '「手臂排斥別硬撐，蘇禾那邊替你留了抑制劑。」', reply: '陳烈收起吊兒郎當的笑意，重重拍了拍你的肩：「謝了兄弟……還有人把我們當活人看就夠了。」' },
          ],
        };
        const choices = VN_CHOICES_BY_NPC[npcId] || [
          { label: '「休班時間就別提稽核單了，單純陪你待一會。」', reply: '對方靠向暖色燈影：「在這座永夜的環上，這句話比任何豁免令都管用。」' },
          { label: '「不管上面怎麼壓，我們這條線不會斷。」', reply: '對方眼神發亮：「說好了，明天輪值結束我還在老地方等你。」' },
        ];
        const initPortrait = (b && b.cooled)
          ? `assets/art/portraits/${npcId}-tense.webp?v=2`
          : `assets/art/portraits/${npcId}.webp?v=2`;
        openModal(`
          <div class="panel-box" id="ringVnScene" style="border-top-color:var(--ring-amber);">
            <div class="vn-stage">
              <div>
                <img class="vn-portrait" id="ringVnPortrait" src="${initPortrait}" alt="${REL_LABELS[npcId] || npcId}">
                <div id="ringVnMeta" style="margin-top:6px;font-size:12px;text-align:center;color:var(--ring-muted);"><strong>${REL_LABELS[npcId] || npcId}</strong>${b ? ` · Lv.${b.level}` : ''}</div>
              </div>
              <div>
                <h3 style="margin-top:0;color:var(--ring-amber);">${act.title}（消耗 ${cost} 格）</h3>
                <div style="font-size:12.5px;color:var(--ring-muted);">${act.summary}</div>
                <div class="quote-box">${act.dialogue}</div>
                <div class="vn-choices" id="ringVnChoices">
                  ${choices.map((c, idx) => `<button type="button" class="vn-choice-btn" data-choice="${idx}">${c.label}</button>`).join('')}
                </div>
                <div id="ringVnPreBackWrap" style="margin-top:8px;"><button type="button" class="btn-ghost" id="ringVnBackBefore">← 返回休班總覽</button></div>
                <div id="ringVnOutcome" style="margin-top:10px;"></div>
              </div>
            </div>
          </div>
        `);
        const backBefore = stage.querySelector('#ringVnBackBefore');
        if (backBefore) backBefore.onclick = () => openOffDuty(null);
        stage.querySelectorAll('.vn-choice-btn').forEach((cbtn) => {
          cbtn.onclick = () => {
            const idx = Number(cbtn.dataset.choice);
            const r = BA.story.performOffDuty(getSt(), aid);
            if (!r.ok) return;
            const preBackWrap = stage.querySelector('#ringVnPreBackWrap');
            if (preBackWrap) preBackWrap.style.display = 'none';
            setSt(r.state);
            renderDesk();
            const newSyn = BA.story.getRomanceSynergy(r.state);
            const recNote = r.bondChange && r.bondChange.recoveredFromCooling ? '<div><strong style="color:var(--ring-cyan);">★ 線人關係已回暖！</strong></div>' : '';
            const synNote = newSyn.active ? '<div><strong style="color:var(--ring-amber);">★ 雙線感情加成已啟動！</strong></div>' : '';
            const lvNote = r.bondChange ? `<div>目前羈絆等級：<strong>Lv.${r.bondChange.toLevel}</strong>（剩餘 ${r.state.bondAp} 格）</div>` : '';
            const expr = idx === 0 ? 'warm' : (act.bondType === 'romance' ? 'close' : 'warm');
            const pImg = stage.querySelector('#ringVnPortrait');
            if (pImg) {
              pImg.src = `assets/art/portraits/${npcId}-${expr}.webp?v=2`;
              pImg.classList.remove('is-react');
              void pImg.offsetWidth;
              pImg.classList.add('is-react');
            }
            const ks = KEEPSAKES[npcId];
            const newLv = (r.bondChange && r.bondChange.toLevel) || (r.state.bonds && r.state.bonds[npcId] && r.state.bonds[npcId].level) || 0;
            const ksHtml = ks
              ? (newLv >= 2
                ? `<div class="keepsake-card" style="margin-top:8px;"><img class="keepsake-img" src="${ks.img}" alt="${ks.title}"><div><div style="font-weight:800;font-size:12px;color:var(--ring-cyan);">信物留存｜${ks.title}</div><div style="font-size:11.5px;color:var(--ring-muted);">${ks.desc}</div></div></div>`
                : '<div style="margin-top:8px;font-size:11.5px;color:var(--ring-muted);">（羈絆達 Lv.2 將解鎖實體信物收藏）</div>')
              : '';
            const metaEl = stage.querySelector('#ringVnMeta');
            if (metaEl && r.bondChange) metaEl.innerHTML = `<strong>${REL_LABELS[npcId] || npcId}</strong> · Lv.${r.bondChange.toLevel}`;
            const choicesWrap = stage.querySelector('#ringVnChoices');
            if (choicesWrap) choicesWrap.style.display = 'none';
            stage.querySelector('#ringVnOutcome').innerHTML = `
              <div class="quote-box" style="border-left-color:var(--ring-cyan);">
                <div>${choices[idx].reply}</div>
                ${lvNote}${recNote}${synNote}
              </div>
              ${ksHtml}
              <div style="margin-top:12px;">
                <button type="button" class="btn-cyan" id="ringVnReturn">返回休班連線 →</button>
              </div>
            `;
            stage.querySelector('#ringVnReturn').onclick = () => openOffDuty(null);
          };
        });
      }

      function openSecretWave(aid, act) {
        const cur = getSt();
        const cost = act.cost == null ? 1 : act.cost;
        if (cur.bondAp < cost) {
          const fb = stage.querySelector('#ringOffDutyFeedback');
          if (fb) fb.innerHTML = `<div class="quote-box">休班空檔不足（需要 ${cost} 格）。可結束休班進入下一輪值。</div>`;
          return;
        }
        const wavePath = (shiftPx) => {
          const pts = [];
          for (let x = 0; x <= 420; x += 10) {
            const y = 55 + Math.sin((x + shiftPx * 3.5) * 0.045) * 28 + Math.cos((x + shiftPx * 3.5) * 0.09) * 10;
            pts.push(`${x},${y.toFixed(1)}`);
          }
          return 'M ' + pts.join(' L ');
        };
        openModal(`
          <div class="panel-box" id="ringSecretWave" style="border-top-color:var(--ring-cyan);">
            <h3 style="margin-top:0;color:var(--ring-cyan);">${act.title}（示波器相位對齊・消耗 ${cost} 格）</h3>
            <p style="font-size:13px;color:var(--ring-muted);margin:0 0 8px 0;">左右拖曳下方的相位滑桿，將「地面回傳波（琥珀）」與「軌道基準波（青藍）」誤差對齊至 <strong>±2 ms 以內</strong>：</p>
            <div class="wave-scope-box">
              <svg class="wave-scope-svg" viewBox="0 0 420 110" preserveAspectRatio="none">
                <path id="ringWaveRef" d="${wavePath(0)}" fill="none" stroke="#37e8ff" stroke-width="2" opacity="0.65"/>
                <path id="ringWaveUser" d="${wavePath(18)}" fill="none" stroke="#ffaa3b" stroke-width="2.5"/>
              </svg>
              <div style="display:flex;justify-content:space-between;font-family:monospace;font-size:12px;margin-top:6px;">
                <span style="color:var(--ring-cyan);">基準目標：0 ms</span>
                <span id="ringWaveErr" style="color:var(--ring-amber);">目前誤差：+18 ms</span>
              </div>
              <input type="range" class="neon-slider" id="ringWaveSlider" min="-30" max="30" step="1" value="18">
            </div>
            <div id="ringSecretOutcome"></div>
          </div>
        `);
        const sl = stage.querySelector('#ringWaveSlider');
        const userWave = stage.querySelector('#ringWaveUser');
        const errLbl = stage.querySelector('#ringWaveErr');
        let solved = false;
        sl.oninput = () => {
          if (solved) return;
          const off = Number(sl.value);
          userWave.setAttribute('d', wavePath(off));
          errLbl.textContent = `目前誤差：${off >= 0 ? '+' : ''}${off} ms`;
          if (Math.abs(off) <= 2) {
            solved = true;
            sl.disabled = true;
            const isMoonSilence = act.secretClue === 'ring-secret-moon-silence-d3';
            const refWave = stage.querySelector('#ringWaveRef');
            if (isMoonSilence) {
              if (refWave) refWave.setAttribute('d', 'M 0,55 L 420,55');
              userWave.setAttribute('d', 'M 0,55 L 420,55');
              errLbl.textContent = '讀數歸零：死寂水平線（0.00 Hz）';
            } else {
              userWave.setAttribute('d', wavePath(0));
              errLbl.textContent = '相位同步鎖定（±2 ms）！';
            }
            userWave.setAttribute('stroke', '#37e8ff');
            errLbl.style.color = '#37e8ff';
            const r = BA.story.performOffDuty(getSt(), aid);
            if (r.ok) {
              setSt(r.state);
              renderDesk();
            }
            stage.querySelector('#ringSecretOutcome').innerHTML = `
              <div class="quote-box" style="border-left-color:var(--ring-cyan);">
                <div>${act.dialogue}</div>
                ${act.secretClue ? `<div style="margin-top:4px;"><strong>已寫入暗線紀錄：</strong>${act.title || '暗線密錄'}</div>` : ''}
              </div>
              <div style="margin-top:12px;">
                <button type="button" class="btn-cyan" id="ringSecretReturn">返回休班連線 →</button>
              </div>
            `;
            stage.querySelector('#ringSecretReturn').onclick = () => openOffDuty(null);
          }
        };
      }

      stage.querySelectorAll('.offduty-card').forEach((btn) => {
        btn.onclick = () => {
          const aid = btn.dataset.offid;
          const act = offMap[aid];
          if (!act) return;
          if (act.npcId) openVnScene(aid, act);
          else openSecretWave(aid, act);
        };
      });

      stage.querySelector('#ringEndOffDuty').onclick = () => {
        const endRes = BA.story.endOffDuty(getSt());
        if (!endRes.ok) return;
        setSt(endRes.state);
        renderDesk();
        if (endRes.completed) {
          renderFinale({ state: endRes.state, outcome: endRes.state.outcomes['4'] || 'S' });
        } else {
          const coolNote = endRes.cooledBonds && endRes.cooledBonds.length
            ? `<div class="quote-box" style="border-left-color:var(--ring-red);"><strong>線人降溫提醒：</strong>${endRes.cooledBonds.map((id) => REL_LABELS[id] || id).join('、')} 因多日未聯絡已降溫，下次聯絡需花 2 格補救。</div>`
            : '';
          openModal(`
            <div class="panel-box" id="ringAfterResult">
              <h3 style="margin-top:0;color:var(--ring-cyan);">DAY ${endRes.nextDay} 值班｜承接 Day ${dNum}</h3>
              ${coolNote}
              <p>值班配額已恢復至 <strong>${endRes.state.power}/3 格</strong>｜教廷稽核：<strong>${BA.story.ALERT_LABELS[endRes.state.alert] || '低'}</strong>。</p>
              <button type="button" class="btn-cyan" id="ringStartNextDay">進入 Day ${endRes.nextDay} 控制室</button>
            </div>
          `);
          stage.querySelector('#ringStartNextDay').onclick = () => dlg.close();
        }
      };
    }

    function renderAfterResult(after) {
      lastAfterResult = after;
      const res = after.res;
      if (!res || !res.ok) return;
      const st = res.state || getSt();
      ui.selL = null; ui.selR = null; ui.pinL = false; ui.pinR = false;
      if (st.phase === 'offduty' && !st.completed) {
        openOffDuty(after);
        return;
      }
      if (st.completed) {
        renderFinale(res);
        return;
      }
      const extras = [];
      if (res.unlockedCard) extras.push(`<div class="quote-box"><strong>解鎖大牌：</strong>${res.unlockedCard.id}（${res.unlockedCard.note || res.unlockedCard.source}）</div>`);
      if (res.memoryAdded) extras.push(`<div class="quote-box"><strong>記憶節點：</strong>${res.memoryAdded.label} —— ${res.memoryAdded.desc}</div>`);
      if (res.beliefChange) extras.push(`<div class="quote-box" style="border-left-color:var(--ring-red);"><strong>信念波動：</strong>${beliefNameOf(res.beliefChange.beliefId)}（${BA.story.BELIEF_STATE_LABELS[res.beliefChange.to] || res.beliefChange.to}）</div>`);
      openModal(`
        <div class="panel-box" id="ringAfterResult">
          <h3 style="margin-top:0;color:var(--ring-cyan);">DAY ${res.nextDay} 值班｜承接前日「${outcomeLabel(after.outcome)}」</h3>
          <div class="quote-box">${res.hook || '值班配額已恢復。'}</div>
          ${extras.join('')}
          <p>值班配額已恢復至 <strong>${st.power}/3 格</strong>｜教廷稽核：<strong>${BA.story.ALERT_LABELS[st.alert] || '低'}</strong>。</p>
          <button type="button" class="btn-cyan" id="ringStartNextDay">進入 Day ${res.nextDay} 控制室</button>
        </div>
      `);
      stage.querySelector('#ringStartNextDay').onclick = () => dlg.close();
    }

    function renderFinale(res) {
      const st = (res && res.state) || getSt();
      const epi = BA.story.buildFinaleEpilogue(st);
      const epiHtml = []
        .concat(epi.romanceLines.map((l) => `<div class="quote-box" style="border-left-color:#ff82a9;">${l}</div>`))
        .concat(epi.synergyLine ? [`<div class="offduty-banner">${epi.synergyLine}</div>`] : [])
        .concat(epi.informantLines.map((l) => `<div class="quote-box">${l}</div>`))
        .concat(epi.secretLine ? [`<div class="quote-box" style="border-left-color:var(--ring-cyan);">${epi.secretLine}</div>`] : [])
        .join('');
      openModal(`
        <div class="panel-box" id="ringFinaleSummary" style="border-top-color:var(--ring-amber);">
          <h3 style="margin-top:0;color:var(--ring-amber);">戴森環篇終章結算｜背日面永夜</h3>
          <div class="quote-box">${(res && res.hook) || '第 7 區段值班紀錄已歸檔。'}</div>
          ${epiHtml}
          <ul>
            <li><strong>記憶節點：</strong>${st.memoryNotes['ring-eclipse'] ? `「${st.memoryNotes['ring-eclipse'].label}」—— ${st.memoryNotes['ring-eclipse'].desc}` : '「背日面永夜」'}</li>
            <li><strong>牌組匣：</strong>${st.deck.join('、')}</li>
            <li><strong>累計線索：</strong>${st.clues.length} 條（${st.clues.map((cid) => CLUE_TEXT[cid] || cid).join('；')}）</li>
          </ul>
          <h4 style="margin:10px 0 4px 0;color:var(--ring-cyan);">留存信物</h4>${renderKeepsakesHTML(st)}
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:12px;">
            <button type="button" class="btn-cyan" id="ringReplayAll">重開戴森環篇（Day 1–4）</button>
            <button type="button" class="btn-ghost" id="ringGoEarthBtn">返回地球據點</button>
          </div>
        </div>
      `);
      stage.querySelector('#ringReplayAll').onclick = () => {
        dlg.close();
        setSt(BA.story.freshState('ring'));
        ui.selL = null; ui.selR = null; ui.pinL = false; ui.pinR = false;
        lastAfterResult = null;
        renderDesk();
      };
      stage.querySelector('#ringGoEarthBtn').onclick = () => {
        dlg.close();
        if (opts.onSwitchFaction) opts.onSwitchFaction('earth');
      };
    }

    host.querySelector('#ringDeskBack').onclick = () => { if (opts.onBack) opts.onBack(); };
    host.querySelector('#ringDeskCosmos').onclick = () => { if (opts.onOpenCosmos) opts.onOpenCosmos(); };
    host.querySelector('#ringSwitchEarth').onclick = () => { if (opts.onSwitchFaction) opts.onSwitchFaction('earth'); };
    const swMoon = host.querySelector('#ringSwitchMoon');
    if (swMoon) {
      const earthSt = BA.story.normalize((opts.getEarthState && opts.getEarthState()) || null, 'earth');
      const curSt = BA.story.normalize((opts.getState && opts.getState()) || null, 'ring');
      swMoon.hidden = !(opts.onSwitchFaction && ((earthSt.unlockedFactions || []).includes('moon') || (curSt.unlockedFactions || []).includes('moon')));
      swMoon.onclick = () => { if (opts.onSwitchFaction) opts.onSwitchFaction('moon'); };
    }
    host.querySelector('#ringBtnReset').onclick = () => {
      setSt(BA.story.freshState('ring'));
      ui.selL = null; ui.selR = null; ui.pinL = false; ui.pinR = false;
      lastAfterResult = null;
      renderDesk();
    };
    host.querySelector('#modDocA').onclick = openDualPanels;
    host.querySelector('#modDocB').onclick = openDualPanels;
    host.querySelector('#modRoute').onclick = openRouteBoard;
    host.querySelector('#modRadio').onclick = openRadio;
    host.querySelector('#modCrt').onclick = openCrt;
    host.querySelector('#modObjD').onclick = openObjD;
    host.querySelector('#modLog').onclick = openLog;
    host.querySelector('#modDeck').onclick = openDeck;
    host.querySelector('#modStrike').onclick = openStrike;

    function render(renderOpts) {
      renderDesk();
      if (renderOpts && renderOpts.afterResult) renderAfterResult(renderOpts.afterResult);
      else if (getSt().phase === 'offduty' && !getSt().completed) openOffDuty(null);
    }

    return { render, closeDialog, isDialogOpen: () => dlg.open };
  }

  BA.ringStoryUi = { create };
})();
