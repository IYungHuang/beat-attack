// W57 月球篇（靜謐・穹頂內室帳本）正式 UI（掛載於 globalThis.BA.moonStoryUi）
// 依循 docs/design/story-timeline.md、factions-roster-and-cards.md、moon.js。
(function (root) {
  'use strict';
  const BA = root.BA = root.BA || {};

  const BELIEF_LABELS = {
    LUME: '信物・純白光暈',
    NOCT: '信物・月相夜鏡',
    SCORCH: '信物・過載餘燼',
    REND: '信物・裂痕校準',
  };

  const REL_LABELS = {
    auditor: '穹頂內部審查官',
    missingClerk: '失蹤的前任管帳員',
    qingcheng: '清澄（北極溫室維護員）',
    baiyan: '白硯（穹頂檔案校對員）',
    qinshen: '秦審（資深審查官）',
  };

  const KEEPSAKES = {
    qingcheng: { img: 'assets/art/keepsakes/qingcheng-lily.webp', title: '水晶百合標本盒', desc: '清澄放在你窗台的冰藍水晶百合玻璃罩。' },
    baiyan:    { img: 'assets/art/keepsakes/baiyan-weight.webp', title: '無字黃銅砝碼', desc: '白硯留在檔案長廊的基準砝碼。' },
    qinshen:   { img: 'assets/art/keepsakes/qinshen-seal.webp', title: '穹頂合規火漆印', desc: '秦審在石膏柱廊交給你的未上鎖火漆印。' },
  };

  function renderKeepsakesHTML(st) {
    const owned = Object.keys(KEEPSAKES).filter((id) => st.bonds && st.bonds[id] && st.bonds[id].level >= 2);
    if (!owned.length) return '<p style="color:var(--moon-muted);font-size:12.5px;">尚未收到實體信物（與角色羈絆達 Lv.2 即可解鎖留存）。</p>';
    return `<div class="keepsake-grid">${owned.map((id) => {
      const k = KEEPSAKES[id];
      return `<div class="keepsake-card"><img class="keepsake-img" src="${k.img}" alt="${k.title}"><div><div style="font-weight:800;font-size:12.5px;">${k.title}</div><div style="font-size:11.5px;color:var(--moon-muted);">${k.desc}</div></div></div>`;
    }).join('')}</div>`;
  }

  function buildClueTextMap() {
    const map = {};
    const days = (BA.MISSIONS && BA.MISSIONS.moon && BA.MISSIONS.moon.days) || [];
    days.forEach((d) => {
      if (d.clue && d.clue.id) map[d.clue.id] = { title: `線索 ${d.clue.id}`, text: d.clue.text };
      if (d.onResolve && d.onResolve.clue && d.onResolve.clue.id) map[d.onResolve.clue.id] = { title: `線索 ${d.onResolve.clue.id}`, text: d.onResolve.clue.text };
      if (d.offDuty && d.offDuty.secret && d.offDuty.secret.secretClue) {
        const sec = d.offDuty.secret;
        map[sec.secretClue] = { title: sec.title || '暗線密錄', text: sec.dialogue || sec.summary || '已寫入大穹頂密錄。' };
      }
    });
    return map;
  }

  function buildNpcChoices(npcId, act) {
    if (npcId === 'qingcheng') {
      return [
        {
          label: '替她把玻璃罩擦去一層霜霧：「這裡的植物也怕冷嗎？」',
          reply: '清澄輕輕點頭，把玻璃罩往你掌心推近半寸：「只有你會問它們冷不冷。」',
        },
        {
          label: '站近玻璃牆看冰藍花瓣：「下班後我常來陪你守著這裡。」',
          reply: '清澄耳根微微發紅，低頭把剛冒芽的水晶百合標本盒悄悄放到你手裡：「那就說好了，別只在報表出事時才來。」',
        },
      ];
    }
    if (npcId === 'baiyan') {
      return [
        {
          label: '幫她把最上層舊帳冊壓上黃銅砝碼：「一起把這頁對完吧。」',
          reply: '白硯推了推細銀框眼鏡，難得露出放鬆的笑意：「有你在旁邊看著，這張桌子的重量好像輕了一點。」',
        },
        {
          label: '輕聲問她：「三秒按下轉交之後，只有我們還記得那串座標。」',
          reply: '白硯微微頓住，雙頰在冷白燈光下泛起一抹淺紅：「別一個人扛著那三秒的重量，以後每本帳我都陪你留一份底。」',
        },
      ];
    }
    if (npcId === 'qinshen') {
      return [
        {
          label: '照審查規矩平穩回報殘差範圍，不越界追問貴族內室',
          reply: '秦審微微頷首，把霧面審查板扣回臂彎：「做得乾淨。只要帳面不破，就沒人能動你的席位。」',
        },
        {
          label: '把前任管帳員留下的誤差批註角落輕推給他看',
          reply: '秦審盯著那行鉛字沉默兩秒，隨即把一枚尚未蓋鎖的冰藍火漆印滑到你手邊：「聰明人知道什麼時候該閉嘴、什麼時候該留底。」',
        },
      ];
    }
    return [
      { label: '沉著陪伴並記下細節', reply: act.dialogue },
      { label: '在帳頁角落留下只有兩人懂的記號', reply: `${act.dialogue}（彼此都記住了這份靜默的默契。）` },
    ];
  }

  function create(opts) {
    const host = opts && opts.host;
    if (!host) throw new Error('BA.moonStoryUi.create requires host');
    const getState = opts.getState;
    const setState = opts.setState;
    const onBack = opts.onBack || (() => {});
    const onOpenCosmos = opts.onOpenCosmos || (() => {});
    const onSwitchFaction = opts.onSwitchFaction || (() => {});
    const onLaunchMatch = opts.onLaunchMatch || (() => {});

    let propDialog = null;

    function closeDialog() {
      if (propDialog && propDialog.open) propDialog.close();
      if (propDialog) { propDialog.remove(); propDialog = null; }
    }

    function openProp(html, title) {
      closeDialog();
      propDialog = document.createElement('dialog');
      propDialog.className = 'moon-prop-dialog';
      propDialog.innerHTML = `
        <div class="moon-prop-head">
          <div style="font-weight:800;font-size:15px;">${title || '大穹頂檔案檢視'}</div>
          <button type="button" class="moon-btn" id="moonPropClose">收起檔案 ✕</button>
        </div>
        <div class="moon-prop-body" id="moonPropBody">${html}</div>
      `;
      document.body.appendChild(propDialog);
      propDialog.querySelector('#moonPropClose').onclick = closeDialog;
      propDialog.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(); });
      if (typeof propDialog.showModal === 'function') propDialog.showModal();
      else propDialog.setAttribute('open', '');
      return propDialog;
    }

    function mutate(fn) {
      const cur = BA.story.normalize(getState(), 'moon');
      const res = fn(cur);
      if (res && res.state) setState(res.state);
      render();
      return res;
    }

    function render() {
      const st = BA.story.normalize(getState(), 'moon');
      const def = BA.story.getDayDef(st);
      const isOffDuty = st.phase === 'offduty';
      const powerMax = (def && def.powerMax) || 3;
      const bondMax = 3;
      const unlocked = st.unlockedFactions || [];
      const earthSt = BA.story.normalize((opts.getEarthState && opts.getEarthState()) || null, 'earth');
      const hasEarth = true;
      const hasRing = unlocked.includes('ring') || (earthSt.unlockedFactions || []).includes('ring');

      const cellsHtml = Array.from({ length: powerMax }, (_, i) =>
        `<div class="moon-cell${i < st.power ? ' on' : ''}" title="值班精力 ${st.power}/${powerMax}"></div>`
      ).join('');
      const bondCellsHtml = Array.from({ length: bondMax }, (_, i) =>
        `<div class="moon-cell bond${i < (st.bondAp || 0) ? ' on' : ''}" title="休班空檔 ${st.bondAp || 0}/${bondMax}"></div>`
      ).join('');

      const alertText = st.alert === 'high' ? '審查警戒：高' : st.alert === 'med' ? '審查警戒：中' : '審查警戒：低';
      const readyStrike = !isOffDuty && BA.story.strikeCheck(st).ok;
      const tacticObj = st.tacticId && def && def.tactics && def.tactics[st.tacticId];

      host.innerHTML = `
        <div class="moon-stage">
          <div class="moon-dome-grid"></div>
          <div class="moon-hud">
            <button type="button" class="moon-pill-btn" id="moonBackBtn">← 返回主選單</button>
            <div>
              <div style="font-size:11px;color:var(--moon-muted);font-weight:700;">DAY ${st.day}｜${isOffDuty ? '休班空檔' : '大穹頂內室'}</div>
              <div style="font-size:13px;font-weight:800;">${def ? def.title : '靜謐終章'}</div>
            </div>
            <div class="moon-cell-group" aria-label="值班精力">${cellsHtml}<span style="font-size:11.5px;color:var(--moon-muted);margin-left:2px;">值班 ${st.power}/${powerMax}</span></div>
            <div class="moon-cell-group" aria-label="休班空檔">${bondCellsHtml}<span style="font-size:11.5px;color:var(--moon-gold);margin-left:2px;">休班 ${st.bondAp || 0}/${bondMax}</span></div>
            <span style="font-size:12px;font-weight:700;color:var(--moon-accent);">${alertText}</span>
          </div>

          <div class="moon-nav">
            ${hasEarth ? '<button type="button" class="moon-pill-btn" id="moonGoEarthBtn">⇄ 地球據點</button>' : ''}
            ${hasRing ? '<button type="button" class="moon-pill-btn" id="moonGoRingBtn">⇄ 戴森環</button>' : ''}
            <button type="button" class="moon-pill-btn" id="moonCosmosBtn">◎ 太陽系遠景</button>
            ${st.completed ? '<button type="button" class="moon-btn-primary" id="moonFinaleBtn">終章報告</button>' : ''}
          </div>

          <div class="moon-tabletop">
            <button type="button" class="moon-hotspot m-chime" id="moonPrepRadioBtn" title="${def && def.actions && def.actions.radio ? def.actions.radio.label : '內室直通鐘訊'}">
              <img src="assets/art/moon-desk/cutout-chime.webp" alt="內室直通鐘訊">
              <span class="moon-tag">內室鐘訊 <span class="moon-cost-pill ${st.done.radio || (!isOffDuty && st.power <= 1) ? 'cost-done' : 'cost-1'}">${st.done.radio ? '已讀取' : (!isOffDuty && st.power <= 1 ? '留1格出擊' : '1 格')}</span></span>
            </button>

            <button type="button" class="moon-hotspot m-scale" id="moonTacticBtn" title="審核路線決策（A / B）">
              <img src="assets/art/moon-desk/cutout-scale.webp" alt="無字黃銅雙盤天平">
              <span class="moon-tag">路線天平 <span class="moon-cost-pill ${st.tacticId ? 'cost-done' : 'cost-free'}">${tacticObj ? '路線 ' + st.tacticId : '0 格'}</span></span>
            </button>

            <button type="button" class="moon-hotspot m-calibrator" id="moonPrepCrtBtn" title="${def && def.actions && def.actions.crt ? def.actions.crt.label : '穹頂誤差校準儀'}">
              <img src="assets/art/moon-desk/cutout-calibrator.webp" alt="月球相位誤差校準儀">
              <span class="moon-tag">誤差校準儀 <span class="moon-cost-pill ${st.done.crt || (!isOffDuty && st.power <= 1) ? 'cost-done' : 'cost-1'}">${st.done.crt ? '0.000%' : (!isOffDuty && st.power <= 1 ? '留1格出擊' : '1 格')}</span></span>
            </button>

            <button type="button" class="moon-hotspot m-ledger" id="moonLedgerBtn" title="展開糧水與能源總帳（線索對照）">
              <img src="assets/art/moon-desk/cutout-ledger.webp" alt="糧水與能源總帳本">
              <span class="moon-tag">糧水能源總帳 <span class="moon-cost-pill ${st.compared ? 'cost-done' : 'cost-free'}">${st.compared ? '已核對' : '0 格'}</span></span>
            </button>

            <button type="button" class="moon-hotspot m-lily is-romance${isOffDuty && (st.bondAp || 0) > 0 ? ' is-active-glow' : ''}" id="moonOffDutyBtn" title="拜訪穹頂同僚與休班小劇場">
              <img src="assets/art/moon-desk/cutout-lily.webp" alt="北極溫室水晶百合罩">
              <span class="moon-tag">水晶百合｜休班 <span class="moon-cost-pill ${isOffDuty ? 'cost-1' : 'cost-free'}">${isOffDuty ? `${st.bondAp || 0} 格` : '休班'}</span></span>
            </button>

            <button type="button" class="moon-hotspot m-folder" id="moonPrepObjBtn" title="${def && def.actions && def.actions.objD ? def.actions.objD.label : '封存檔案匣'}">
              <img src="assets/art/moon-desk/cutout-folder.webp" alt="封存檔案與基準砝碼">
              <span class="moon-tag">封存檔案匣 <span class="moon-cost-pill ${st.done.objD || (!isOffDuty && st.power <= 1) ? 'cost-done' : 'cost-1'}">${st.done.objD ? '已領取' : (!isOffDuty && st.power <= 1 ? '留1格出擊' : '1 格')}</span></span>
            </button>

            <button type="button" class="moon-hotspot m-archive" id="moonLogBtn" title="開啟值班檔案櫃與實體信物收藏">
              <img src="assets/art/moon-desk/cutout-archive.webp" alt="值班檔案密錄冊">
              <span class="moon-tag">值班檔案櫃 <span class="moon-cost-pill cost-free">0 格</span></span>
            </button>

            <button type="button" class="moon-hotspot m-seal is-main" id="moonStrikeBtn" title="${isOffDuty ? '今日平帳已結束' : '進入合規審查對決'}"${(!isOffDuty && !readyStrike) ? ' disabled style="opacity:0.55;cursor:not-allowed;"' : ''}>
              <img src="assets/art/moon-desk/cutout-seal.webp" alt="大穹頂合規火漆印">
              <span class="moon-tag">${isOffDuty ? '已歸檔簽核' : (def ? def.title : '合規對決')} <span class="moon-cost-pill ${isOffDuty ? 'cost-done' : 'cost-main'}">${isOffDuty ? '完成' : '1 格'}</span></span>
            </button>
          </div>

          <div class="moon-bottom-bar">
            <div style="font-size:12.5px;font-weight:700;color:var(--moon-ink);">
              ${isOffDuty
                ? `今日平帳已結束｜剩餘 <strong>${st.bondAp || 0}</strong> 格休班空檔（點擊桌上「水晶百合」拜訪同僚，或直接推進明日）`
                : (readyStrike
                  ? '已備妥本日路線與帳務核對，點擊右下「合規火漆印」進入審查對決。'
                  : (st.power < 1
                    ? '值班精力不足（0/3）：需保留至少 1 格精力才能蓋下合規火漆印進入審查對決。'
                    : '請先點擊桌上「糧水能源總帳」與「路線天平（A / B）」完成核對（籌備為 3 選 2，請留 1 格出擊）。'))}
            </div>
            <div style="display:flex;gap:8px;flex-shrink:0;">
              ${isOffDuty
                ? `<button type="button" class="moon-btn" id="moonOpenOffDutyNow">開啟休班互動（${st.bondAp || 0} 格）</button>
                   <button type="button" class="moon-btn-primary" id="moonAdvanceDayBtn">${st.day >= 4 ? '封存月球終章 →' : `進入 Day ${st.day + 1} →`}</button>`
                : ''}
            </div>
          </div>
        </div>
      `;

      host.querySelector('#moonBackBtn').onclick = () => { closeDialog(); onBack(); };
      host.querySelector('#moonCosmosBtn').onclick = () => { closeDialog(); onOpenCosmos(); };
      const goEarth = host.querySelector('#moonGoEarthBtn');
      if (goEarth) goEarth.onclick = () => { closeDialog(); onSwitchFaction('earth'); };
      const goRing = host.querySelector('#moonGoRingBtn');
      if (goRing) goRing.onclick = () => { closeDialog(); onSwitchFaction('ring'); };
      host.querySelector('#moonLogBtn').onclick = openLog;
      host.querySelector('#moonOffDutyBtn').onclick = () => openOffDuty(null);
      host.querySelector('#moonLedgerBtn').onclick = openLedger;
      host.querySelector('#moonTacticBtn').onclick = openTactics;
      host.querySelector('#moonPrepRadioBtn').onclick = () => runPrep('radio');
      host.querySelector('#moonPrepObjBtn').onclick = () => runPrep('objD');
      host.querySelector('#moonPrepCrtBtn').onclick = () => openCalibrator({ mode: 'duty', prepId: 'crt', cost: 1, title: '穹頂誤差校準儀（0.000% 平衡）' });
      const finaleBtn = host.querySelector('#moonFinaleBtn');
      if (finaleBtn) finaleBtn.onclick = openFinale;
      const openOffNow = host.querySelector('#moonOpenOffDutyNow');
      if (openOffNow) openOffNow.onclick = () => openOffDuty(null);
      const advBtn = host.querySelector('#moonAdvanceDayBtn');
      if (advBtn) advBtn.onclick = () => {
        const res = mutate((cur) => BA.story.endOffDuty(cur));
        if (res && res.completed) openFinale();
      };
      const strikeBtn = host.querySelector('#moonStrikeBtn');
      if (strikeBtn) strikeBtn.onclick = () => {
        if (isOffDuty) openOffDuty(null);
        else openBriefing();
      };
    }

    function openLedger() {
      const st = BA.story.normalize(getState(), 'moon');
      const def = BA.story.getDayDef(st);
      if (!def) return;
      const dlg = openProp(`
        <div class="moon-quote-box"><strong>本日線索（${def.clue.id}）：</strong>${def.clue.text}</div>
        <div style="font-size:13px;color:var(--moon-muted);margin:8px 0;">
          比對規則：核對糧水遠期表與能源配額表的系統抹平殘差，確認後即可選用 A / B 路線。
        </div>
        <button type="button" class="moon-btn-primary" id="moonConfirmCompare">${st.compared ? '已完成帳頁對照（關閉）' : '確認完成帳頁核對 ✓'}</button>
      `, `Day ${st.day}｜糧水與能源總帳對照`);
      dlg.querySelector('#moonConfirmCompare').onclick = () => {
        if (!st.compared || !st.redStringLinked) {
          mutate((cur) => {
            let r = cur.compared ? { state: cur } : BA.story.markCompared(cur);
            if (!r.state.redStringLinked) r = BA.story.linkRedString(r.state);
            return r;
          });
        }
        closeDialog();
      };
    }

    function openTactics() {
      const st = BA.story.normalize(getState(), 'moon');
      const def = BA.story.getDayDef(st);
      if (!def || !def.tactics) return;
      const dlg = openProp(`
        ${['A', 'B'].map((k) => {
          const t = def.tactics[k];
          if (!t) return '';
          return `<button type="button" class="moon-option${st.tacticId === k ? ' selected' : ''}" data-tactic="${k}">
            <div style="font-weight:800;font-size:14px;">${t.tag}｜${t.title}</div>
            <div style="font-size:12.5px;color:var(--moon-muted);margin-top:4px;">${t.desc}</div>
          </button>`;
        }).join('')}
      `, `Day ${st.day}｜路線決策`);
      dlg.querySelectorAll('[data-tactic]').forEach((btn) => {
        btn.onclick = () => {
          const tid = btn.getAttribute('data-tactic');
          mutate((cur) => BA.story.pickTactic(cur, tid));
          closeDialog();
        };
      });
    }

    function runPrep(prepId) {
      const st = BA.story.normalize(getState(), 'moon');
      if (st.phase === 'offduty') {
        openProp('<p>今日平帳已結束，請使用休班小劇場或推進至明日。</p>', '內室籌備');
        return;
      }
      if (st.done[prepId]) {
        const def = BA.story.getDayDef(st);
        const p = def && def.actions && def.actions[prepId];
        openProp(`<div class="moon-quote-box">${(p && p.briefingText) || '此籌備項目已完成核對。'}</div>`, p ? p.label : '內室籌備');
        return;
      }
      if (st.power <= 1) {
        openProp('<div class="moon-quote-box"><strong>須保留最後 1 格值班精力</strong><br>每日 3 格值班精力為「籌備 3 選 2 ＋ 保留 1 格蓋下合規火漆印出擊」。目前剩餘 1 格，請直接點擊右下角「合規火漆印」進入審查對決。</div>', '保留出擊精力');
        return;
      }
      const res = mutate((cur) => BA.story.performPrep(cur, prepId));
      if (!res || !res.ok) {
        openProp('<p>目前沒有足夠的值班精力執行此籌備（需要 1 格）。</p>', '值班精力不足');
        return;
      }
      const def = BA.story.getDayDef(res.state);
      const p = def && def.actions && def.actions[prepId];
      openProp(`<div class="moon-quote-box"><strong>已完成籌備：</strong>${(p && p.label) || prepId}<br>${(p && p.briefingText) || '已寫入本日審查簡報。'}</div>`, '籌備完成');
    }

    function openCalibrator(cfg) {
      const st = BA.story.normalize(getState(), 'moon');
      const prepKey = (cfg && cfg.prepId) || 'crt';
      if (cfg && cfg.mode === 'duty' && st.done[prepKey]) {
        openProp('<div class="moon-quote-box"><strong>已完成誤差校準：</strong>本日已鎖定 0.000% 平衡相位，加成已寫入簡報。</div>', (cfg && cfg.title) || '穹頂誤差校準儀');
        return;
      }
      if (cfg && cfg.mode === 'duty' && st.power <= 1) {
        openProp('<div class="moon-quote-box"><strong>須保留最後 1 格值班精力</strong><br>每日 3 格值班精力為「籌備 3 選 2 ＋ 保留 1 格蓋下合規火漆印出擊」。目前剩餘 1 格，請直接點擊右下角「合規火漆印」進入審查對決。</div>', '保留出擊精力');
        return;
      }
      const isMoonSilence = cfg && cfg.secretClue === 'moon-secret-farside-array-d3';
      const targetOffset = isMoonSilence ? 0 : 12;
      let curVal = -18;
      let locked = false;

      const dlg = openProp(`
        <div style="font-size:13px;color:var(--moon-muted);margin-bottom:8px;">
          ${isMoonSilence ? '調整月球背面監聽陣列相位至 ±2 ms 內，讀取對地球通訊真實頻率。' : '拖曳平衡滑桿或點擊 −1/+1 微調，將殘差波形相位對齊至 ±2 ms 內即可鎖定。'}
        </div>
        <svg class="moon-calibrator-svg" viewBox="0 0 420 110" id="moonCalSvg">
          <path id="moonWaveBase" fill="none" stroke="#5cc4ff" stroke-width="2" d=""></path>
          <path id="moonWaveDrift" fill="none" stroke="#f0b65a" stroke-width="2" stroke-dasharray="5,4" d=""></path>
        </svg>
        <div style="display:flex;align-items:center;gap:8px;margin-top:10px;">
          <button type="button" class="moon-btn" id="moonCalMinus" style="padding:4px 10px;">−1</button>
          <input type="range" min="-30" max="30" value="-18" id="moonCalSlider" style="flex:1;">
          <button type="button" class="moon-btn" id="moonCalPlus" style="padding:4px 10px;">+1</button>
          <span id="moonCalReadout" style="font-weight:800;font-size:13px;min-width:128px;text-align:right;">誤差：30 ms</span>
        </div>
        <div id="moonCalStatus" style="margin-top:10px;font-size:13px;"></div>
      `, (cfg && cfg.title) || '穹頂誤差校準儀');

      const baseEl = dlg.querySelector('#moonWaveBase');
      const driftEl = dlg.querySelector('#moonWaveDrift');
      const slider = dlg.querySelector('#moonCalSlider');
      const minusBtn = dlg.querySelector('#moonCalMinus');
      const plusBtn = dlg.querySelector('#moonCalPlus');
      const readout = dlg.querySelector('#moonCalReadout');
      const statusEl = dlg.querySelector('#moonCalStatus');

      function wavePath(amp, phase) {
        let d = '';
        for (let x = 0; x <= 420; x += 6) {
          const y = 55 + Math.sin((x / 34) + phase) * amp;
          d += (x === 0 ? 'M ' : ' L ') + x + ',' + y.toFixed(1);
        }
        return d;
      }

      function redraw(v) {
        const diff = Math.abs(v - targetOffset);
        if (locked && isMoonSilence) {
          baseEl.setAttribute('d', 'M 0,55 L 420,55');
          driftEl.setAttribute('d', 'M 0,55 L 420,55');
          baseEl.setAttribute('stroke', '#7ee0ff');
          readout.textContent = '讀數歸零：0.00 Hz 靜默線';
          return;
        }
        baseEl.setAttribute('d', wavePath(24, 0));
        driftEl.setAttribute('d', wavePath(24, (v - targetOffset) * 0.14));
        readout.textContent = `相位誤差：${diff} ms`;
        if (!locked && diff <= 2) {
          locked = true;
          slider.disabled = true;
          if (minusBtn) minusBtn.disabled = true;
          if (plusBtn) plusBtn.disabled = true;
          if (cfg && cfg.mode === 'secret') {
            const res = mutate((cur) => BA.story.performOffDuty(cur, 'secret'));
            if (isMoonSilence) redraw(v);
            statusEl.innerHTML = `<div class="moon-quote-box"><strong>已寫入暗線紀錄：${cfg.title || '大穹頂密錄'}</strong><br>${isMoonSilence ? '背面陣列對地球頻道維持完全靜默（0.00 Hz）——這就是神聖性的最後一道防線。' : '已封存原始誤差座標。'}</div>
              <button type="button" class="moon-btn-primary" id="moonCalBackOff">返回休班總覽 →</button>`;
            dlg.querySelector('#moonCalBackOff').onclick = () => openOffDuty(null);
            if (!res || !res.ok) statusEl.innerHTML = '<p>休班空檔不足或已紀錄過此暗線。</p>';
          } else {
            mutate((cur) => BA.story.performPrep(cur, cfg.prepId || 'crt'));
            statusEl.innerHTML = '<div class="moon-quote-box"><strong>已鎖定 0.000% 平衡相位！</strong>（籌備加成已寫入本日簡報）</div>';
          }
        }
      }

      redraw(curVal);
      slider.addEventListener('input', () => {
        curVal = Number(slider.value);
        redraw(curVal);
      });
      if (minusBtn) minusBtn.onclick = () => {
        if (locked) return;
        curVal = Math.max(-30, curVal - 1);
        slider.value = String(curVal);
        redraw(curVal);
      };
      if (plusBtn) plusBtn.onclick = () => {
        if (locked) return;
        curVal = Math.min(30, curVal + 1);
        slider.value = String(curVal);
        redraw(curVal);
      };
    }

    function openLog() {
      const st = BA.story.normalize(getState(), 'moon');
      const clueMap = buildClueTextMap();
      const cluesHtml = st.clues.length
        ? st.clues.map((c) => {
          const entry = clueMap[c];
          const label = entry ? entry.title : '密錄線索';
          const body = entry ? entry.text : '已寫入大穹頂密錄。';
          return `<div class="moon-quote-box"><strong>${label}</strong>：${body}</div>`;
        }).join('')
        : '<p style="color:var(--moon-muted);font-size:13px;">尚未紀錄線索或暗線。</p>';
      const relHtml = Object.keys(st.relationships || {}).map((k) =>
        `<div style="font-size:13px;padding:4px 0;border-bottom:1px dashed #d7e2ee;"><strong>${REL_LABELS[k] || k}</strong>：${st.relationships[k]}</div>`
      ).join('');
      openProp(`
        <h4 style="margin:0 0 6px 0;">已記錄線索與暗線</h4>${cluesHtml}
        <h4 style="margin:12px 0 4px 0;">實體信物收藏</h4>${renderKeepsakesHTML(st)}
        <h4 style="margin:12px 0 6px 0;">穹頂關係備忘</h4>${relHtml}
      `, `值班檔案櫃｜Day ${st.day}`);
    }

    function openOffDuty(focusNpc) {
      const st = BA.story.normalize(getState(), 'moon');
      const def = BA.story.getDayDef(st);
      const off = (def && def.offDuty) || {};
      const syn = BA.story.getRomanceSynergy(st, 2);
      const canAct = st.phase === 'offduty' && (st.bondAp || 0) > 0;

      if (focusNpc && off[focusNpc]) {
        const act = off[focusNpc];
        if (act.bondType === 'secret' && act.secretClue === 'moon-secret-farside-array-d3') {
          openCalibrator({
            mode: 'secret',
            secretClue: act.secretClue,
            title: act.title,
          });
          return;
        }
        const choices = buildNpcChoices(focusNpc, act);
        const b = (st.bonds && st.bonds[focusNpc]) || { level: 1, cooled: false };
        const initImg = (b.cooled && act.bondType === 'informant')
          ? `assets/art/portraits/${focusNpc}-tense.webp`
          : `assets/art/portraits/${focusNpc}.webp`;

        const dlg = openProp(`
          <div class="vn-stage">
            <div>
              <img class="vn-portrait" id="moonVnPortrait" src="${initImg}" alt="${REL_LABELS[focusNpc] || focusNpc}">
              <div id="moonVnMeta" style="font-size:12px;color:var(--moon-muted);margin-top:6px;"><strong>${REL_LABELS[focusNpc] || focusNpc}</strong> · Lv.${b.level}</div>
            </div>
            <div>
              <h3 style="margin:0 0 8px 0;">${act.title}</h3>
              <p style="font-size:13.5px;color:var(--moon-muted);margin-top:0;">${act.summary}</p>
              <div class="moon-quote-box">${act.dialogue}</div>
              <div id="moonVnChoices">
                ${choices.map((ch, idx) => `<button type="button" class="moon-option" data-vn-choice="${idx}">${ch.label}</button>`).join('')}
                <div style="margin-top:6px;"><button type="button" class="moon-btn" id="moonVnBackBefore">← 返回休班總覽</button></div>
              </div>
              <div id="moonVnOutcome"></div>
            </div>
          </div>
        `, `休班空檔小劇場｜${REL_LABELS[focusNpc] || focusNpc}`);

        const backBefore = dlg.querySelector('#moonVnBackBefore');
        if (backBefore) backBefore.onclick = () => openOffDuty(null);

        dlg.querySelectorAll('[data-vn-choice]').forEach((btn) => {
          btn.onclick = () => {
            const idx = Number(btn.getAttribute('data-vn-choice'));
            const r = mutate((cur) => BA.story.performOffDuty(cur, focusNpc));
            if (!r || !r.ok) {
              dlg.querySelector('#moonVnOutcome').innerHTML = '<p style="color:#b02a37;">無法執行此互動（休班空檔不足或本日已拜訪）。</p>';
              return;
            }
            const expr = idx === 0 ? 'warm' : (act.bondType === 'romance' ? 'close' : 'warm');
            const pImg = dlg.querySelector('#moonVnPortrait');
            if (pImg) {
              pImg.src = `assets/art/portraits/${focusNpc}-${expr}.webp`;
              pImg.classList.remove('is-react');
              void pImg.offsetWidth;
              pImg.classList.add('is-react');
            }
            const newSyn = BA.story.getRomanceSynergy(r.state, 2);
            const newLv = (r.bondChange && r.bondChange.toLevel) || (r.state.bonds && r.state.bonds[focusNpc] && r.state.bonds[focusNpc].level) || 0;
            const metaEl = dlg.querySelector('#moonVnMeta');
            if (metaEl) metaEl.innerHTML = `<strong>${REL_LABELS[focusNpc] || focusNpc}</strong> · Lv.${newLv}`;
            const ks = KEEPSAKES[focusNpc];
            const ksHtml = ks
              ? (newLv >= 2
                ? `<div class="keepsake-card" style="margin-top:8px;"><img class="keepsake-img" src="${ks.img}" alt="${ks.title}"><div><div style="font-weight:800;font-size:12px;color:var(--moon-accent);">信物留存｜${ks.title}</div><div style="font-size:11.5px;color:var(--moon-muted);">${ks.desc}</div></div></div>`
                : '<div style="margin-top:8px;font-size:11.5px;color:var(--moon-muted);">（羈絆達 Lv.2 將解鎖實體信物收藏）</div>')
              : '';
            dlg.querySelector('#moonVnChoices').style.display = 'none';
            dlg.querySelector('#moonVnOutcome').innerHTML = `
              <div class="moon-quote-box">
                <div>${choices[idx].reply}</div>
                <div style="margin-top:4px;">目前羈絆等級：<strong>Lv.${newLv}</strong>（剩餘 ${r.state.bondAp} 格）</div>
                ${r.bondChange && r.bondChange.recoveredFromCooling ? '<div><strong>★ 線人關係已回暖！</strong></div>' : ''}
                ${newSyn.active ? '<div><strong>★ 雙線感情加成已啟動！</strong></div>' : ''}
              </div>
              ${ksHtml}
              <div style="margin-top:12px;"><button type="button" class="moon-btn-primary" id="moonVnReturn">返回休班總覽 →</button></div>
            `;
            dlg.querySelector('#moonVnReturn').onclick = () => openOffDuty(null);
          };
        });
        return;
      }

      const cardsHtml = Object.keys(off).map((id) => {
        const act = off[id];
        const done = !!(st.bondDone && st.bondDone[id]);
        const cost = act.cost || 1;
        const avatar = (act.npcId && ['qingcheng', 'baiyan', 'qinshen'].includes(act.npcId))
          ? `<img class="offduty-avatar" src="assets/art/portraits/${act.npcId}.webp" alt="${REL_LABELS[act.npcId] || id}">`
          : (act.bondType === 'secret'
            ? '<img class="offduty-avatar" src="assets/art/moon-desk/prop-silence-badge.webp" alt="深空靜默遙測板">'
            : '');
        return `<button type="button" class="offduty-card${done ? ' done' : ''}" data-off-id="${id}"${(!canAct || done) ? ' disabled' : ''}>
          ${avatar}
          <div style="font-weight:800;font-size:13px;">${act.title}</div>
          <div style="font-size:11.5px;color:var(--moon-muted);">${act.summary}</div>
          <div style="font-size:11.5px;font-weight:700;color:var(--moon-accent);">${done ? '已完成' : `消耗 ${cost} 格休班空檔`}</div>
        </button>`;
      }).join('');

      const dlg = openProp(`
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <div>剩餘休班空檔：<strong>${st.bondAp || 0}</strong> 格 ${syn.active ? '｜ <strong style="color:var(--moon-accent);">★ 雙線感情加成已啟動</strong>' : ''}</div>
          ${st.phase !== 'offduty' ? '<span style="font-size:12px;color:var(--moon-muted);">（完成今日對決後才進入休班空檔）</span>' : ''}
        </div>
        <div class="offduty-grid">${cardsHtml}</div>
      `, `Day ${st.day}｜休班空檔小劇場`);

      dlg.querySelectorAll('[data-off-id]').forEach((btn) => {
        btn.onclick = () => openOffDuty(btn.getAttribute('data-off-id'));
      });
    }

    function openBriefing() {
      const st = BA.story.normalize(getState(), 'moon');
      const def = BA.story.getDayDef(st);
      const params = BA.story.buildMatchParams(st);
      const meta = params.meta || {};
      const b = meta.bondSupport || {};
      const t = (params.growth && params.growth.talent) || {};
      const titleText = meta.title || (def && def.title) || '合規審查對決';
      const novaRoleText = meta.novaRole || (def && def.novaRole) || '穹頂合規終端';
      const novaLvLabel = params.novaLevel === 'hard' ? '高壓' : (params.novaLevel === 'easy' ? '初階' : '標準');
      const alertLabel = st.alert === 'high' ? '高' : (st.alert === 'med' ? '中' : '低');
      const tacticObj = st.tacticId && def && def.tactics && def.tactics[st.tacticId];
      const tacticText = tacticObj
        ? `${tacticObj.tag}｜${tacticObj.title}`
        : (st.tacticId ? `路線 ${st.tacticId}` : '未選定');
      const energyNote = params.energy > 40 ? '（已含籌備與羈絆加成）' : '';

      const bondParts = [];
      if (b.energyBonus) bondParts.push(`起始能量 +${b.energyBonus}`);
      if (t.controlResistPct) bondParts.push(`控制抗性 +${Math.round(t.controlResistPct * 100)}%`);
      if (b.rhythmWinBonusMs) bondParts.push(`節奏判定 +${b.rhythmWinBonusMs}ms`);
      if (b.synergyActive || t.comboGuard) bondParts.push('雙線感情護盾（開局防斷一次）');
      const bondLine = bondParts.length
        ? `<div class="moon-quote-box"><strong>★ 休班羈絆支援已生效：</strong>${bondParts.join('、')}</div>`
        : '';

      const donePreps = Object.keys(st.done || {}).filter((k) => st.done[k] && def && def.actions && def.actions[k])
        .map((k) => def.actions[k].label);
      const prepLine = donePreps.length
        ? `<div class="moon-quote-box"><strong>已納入內室籌備：</strong>${donePreps.join('；')}</div>`
        : '';

      const dlg = openProp(`
        <div class="moon-quote-box">
          <strong>Day ${st.day}｜${titleText}</strong><br>
          對手協定：${novaRoleText}（${novaLvLabel}）<br>
          執行路線：${tacticText}<br>
          起始能量：${params.energy}${energyNote}｜審查警戒：${alertLabel}
        </div>
        ${prepLine}
        ${bondLine}
        <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:12px;">
          <button type="button" class="moon-btn" id="moonBriefCancel">再檢查帳目</button>
          <button type="button" class="moon-btn-primary" id="moonBriefGo">開始審查對決 →</button>
        </div>
      `, `Day ${st.day}｜出擊簡報`);

      dlg.querySelector('#moonBriefCancel').onclick = closeDialog;
      dlg.querySelector('#moonBriefGo').onclick = () => {
        closeDialog();
        onLaunchMatch(st);
      };
    }

    function openFinale() {
      const st = BA.story.normalize(getState(), 'moon');
      const ep = BA.story.buildFinaleEpilogue(st);
      const allLines = []
        .concat(ep.romanceLines || [])
        .concat(ep.synergyLine ? [ep.synergyLine] : [])
        .concat(ep.informantLines || [])
        .concat(ep.secretLine ? [ep.secretLine] : []);
      openProp(`
        <div class="moon-quote-box">
          <strong>月球篇終章｜沉默穹頂的最後一頁帳</strong><br>
          三條平行時間線（地球、戴森環、月球）在此收束——貴族從未下場，神諭真假依舊不說破，但你手上的那頁帳記住了所有人的名字。
        </div>
        ${allLines.map((l) => `<div class="moon-quote-box">${l}</div>`).join('')}
        <h4 style="margin:12px 0 4px 0;">實體信物收藏</h4>
        ${renderKeepsakesHTML(st)}
      `, '月球篇・終章報告');
    }

    return { render, closeDialog, openLog, openOffDuty, openFinale };
  }

  BA.moonStoryUi = { create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
