// W46c 地球篇地下室查案桌面正式介面（掛載於 #storyDesk，直連 BA.story 與主遊戲對決／太陽系遠景）
(function () {
  'use strict';
  const BA = (globalThis.BA = globalThis.BA || {});

  const BELIEFS = [
    { id: 'LUME',   name: '流明・還會有明天',     token: '手搖手電筒', effect: '對決護盾：抵擋對手的干擾控制效果。' },
    { id: 'NOCT',   name: '宵・等，總會等到',       token: '月相懷錶',   effect: '吸取能量：穩定連擊時從對手吸取能量。' },
    { id: 'REND',   name: '裂爪・不照你的節拍走',   token: '節拍器',     effect: '干擾節奏：延遲對手出牌並打亂出招時機。' },
    { id: 'SCORCH', name: '灼痕・每一筆我都記得',   token: '打火機',     effect: '高壓施壓：提高對手出牌所需的能量費用。' },
  ];

  // 卷宗顯示用：內部代號（FORESIGHT、LUME…）與 AI 數值不給玩家看，換成畫面上的中文名與白話強度
  const beliefNamesOf = (ids) => (ids || []).map((id) => { const b = BELIEFS.find((x) => x.id === id); return b ? b.name : id; }).join(' ＋ ') || '（未攜帶）';
  const cardNamesOf = (ids) => (ids || []).map((id) => (CARD_META[id] && CARD_META[id].name) || id).join('、');
  const novaGuardLabel = (skill) => (skill < 0.3 ? '鬆散' : skill < 0.5 ? '警戒' : skill < 0.7 ? '嚴密' : '全面封鎖');

  const CARD_META = {
    FORESIGHT: {
      name: 'IV 先知（預知視界）',
      art: 'assets/art/arcana-earth/foresight.webp',
      defaultSource: '據點基礎配置',
      effect: '看穿下一張即將翻出的牌面，提前預備反制。',
      defaultNote: null,
    },
    FOG: {
      name: 'II 迷霧（霧化）',
      art: 'assets/art/arcana-earth/fog.webp',
      defaultSource: '黑市取得',
      effect: '攻擊：令對手下一小節牌面模糊，增加判讀壓力。',
      defaultNote: null,
    },
    ABSORB: {
      name: 'VII 聖杯（干擾吸收）',
      art: 'assets/art/arcana-earth/absorb.webp',
      defaultSource: '據點基礎配置',
      effect: '反制：抵銷並吸收敵方干擾轉化為自身能量。',
      defaultNote: null,
    },
    DECOY: {
      name: 'XV 替身（誘餌）',
      art: 'assets/art/arcana-earth/decoy.webp',
      defaultSource: '阿哲交付',
      effect: '防禦：替你擋下對手下一次干擾或控制效果。',
      defaultNote: null,
    },
    OVERDRIVE: {
      name: 'I 過載者（超頻）',
      art: 'assets/art/arcana-earth/overclock.webp',
      defaultSource: '黑市老電工交付',
      effect: '爆發：一段時間內將節拍命中得分乘以 1.5 倍。',
      defaultNote: null,
    },
    SKIM: {
      name: 'XVII 稅吏（竊分）',
      art: 'assets/art/arcana-earth/skim.webp',
      defaultSource: '老周交付',
      effect: '干擾：對目標執行竊分抽成，逆轉高壓分數線。',
      defaultNote: null,
    },
    EMBER: {
      name: 'XVIII 守燼人（餘燼）',
      art: 'assets/art/arcana-earth/ember.webp',
      defaultSource: '小滿交付',
      effect: '續航：壓低備用消耗並在長線拉鋸中維持穩定節奏輸出。',
      defaultNote: null,
    },
    CLEANSE: {
      name: 'XIV 洗禮者（淨化）',
      art: 'assets/art/arcana-earth/cleanse.webp',
      defaultSource: '小滿交付',
      effect: '淨化：清除身上所有負面干擾與遮蔽效果，重整拍點視野。',
      defaultNote: null,
    },
  };

  const REL_LABELS = {
    laozhou: '老周（失業精算師）',
    azhe: '阿哲（據點硬體手）',
    xiaoman: '小滿（務農家庭女兒）',
    linwei: '林微（地下電台夜班 DJ）',
    electrician: '黑市老電工',
  };

  const KEEPSAKES = {
    xiaoman: { img: 'assets/art/keepsakes/xiaoman-wheat.webp', title: '一束冬麥穗', desc: '小滿別在你領口的金黃麥穗。' },
    linwei:  { img: 'assets/art/keepsakes/linwei-cassette.webp', title: '雙面手寫錄音帶', desc: '林微留給地下播音室的夜班 B 面。' },
    laozhou: { img: 'assets/art/keepsakes/laozhou-ledger.webp', title: '舊風控摺頁與紅藍筆', desc: '老周前公司留下的遠期曲線草稿。' },
  };

  function renderKeepsakesHTML(st) {
    const owned = Object.keys(KEEPSAKES).filter((id) => st.bonds && st.bonds[id] && st.bonds[id].level >= 2);
    if (!owned.length) return '<div style="font-size:12.5px;opacity:0.75;">尚未收到實體信物（與角色羈絆達 Lv.2 即可解鎖留存）。</div>';
    return `<div class="keepsake-grid">${owned.map((id) => {
      const k = KEEPSAKES[id];
      return `<div class="keepsake-card"><img class="keepsake-img" src="${k.img}" alt="${k.title}"><div><div style="font-weight:800;font-size:12.5px;">${k.title}</div><div style="font-size:11.5px;opacity:0.85;">${k.desc}</div></div></div>`;
    }).join('')}</div>`;
  }

  const FACTION_LABELS = {
    earth: '地球（躁動・地下駭客據點）',
    ring: '戴森環（霓虹・工程控制室）',
    moon: '月球（靜謐・穹頂內室帳本）',
  };

  const CLUE_LABELS = {
    'port-cargo-d1': '北港貨運線索',
    'high-orbit-tag-d2': '高軌道貨運註記',
    'cross-net-sig-d3': '跨網特徵封包',
    'public-hash-d4': '公網廣播雜湊鐵證',
    'tribute-manifest-d5': '明晨運糧專列調度表',
    'earth-finale-broadcast': '北港黎明全港廣播紀錄',
  };

  function buildClueTextMap() {
    const map = {};
    const days = (BA.MISSIONS && BA.MISSIONS.earth && BA.MISSIONS.earth.days) || [];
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
      docATag: '期貨成交明細',
      docBTag: '分區供電表',
      docBAlt: '北港供電分流公告',
      crtTag: '掃描券商防火牆',
      crtTitle: 'CRT 終端｜夜間清算封包時間戳抓取',
      objDTag: '老周的加密便條',
      objDImg: 'assets/art/earth-desk/envelope-top.webp',
      objDAlt: '老周的加密便條',
      strikeTag: '潛入券商節點',
      radioTarget: 87.4,
      radioBand: '85–90 MHz',
      paperLeftTitle: '遠期冬麥期貨・搓合明細表',
      paperLeftNote: '老周紅筆：「自己比比看，有人確定第四季一定會漲。」',
      paperRightTitle: '市電調度中心・四月降載表',
      paperRightNote: '牆角藍筆：「每次投射港一抽電，整條街的路燈都在閃。」',
      pinLTitle: '剪報 A｜HX-09 異常掃貨',
      pinLDesc: '03:12–03:15 凌晨高溢價掃單',
      pinRTitle: '剪報 B｜北港投射港降載',
      pinRDesc: '03:00–03:20 高壓彈射干擾',
      bgmName: '《深夜潛入・券商清算節點》（明快潛行感，節拍中帶倒數張力）',
      rowsL: () => [
        { text: '04/12 10:15 | KD-14（常規現貨） |   210 口 | 溢價 +0.3%', key: null },
        { text: '04/12 03:14 | HX-09（非農商）   | 1,800 口 | 溢價 +6.2%', key: 'hx09' },
        { text: '04/18 14:40 | MT-02（區域農會） |   340 口 | 溢價 +0.5%', key: null },
        { text: '04/19 03:12 | HX-09（非農商）   | 2,400 口 | 溢價 +7.8%', key: 'hx09' },
        { text: '04/26 03:15 | HX-09（非農商）   | 3,100 口 | 溢價 +9.1%', key: 'hx09' },
      ],
      rowsR: () => [
        { text: '04/11 13:00–14:30 | 南港冷凍倉儲變電站 | 例行檢修', key: null },
        { text: '04/12 03:00–03:20 | 北港電磁投射港     | 結構錠彈射分流', key: 'hx09' },
        { text: '04/17 22:00–23:00 | 西區貨運站         | 備用迴路切換', key: null },
        { text: '04/19 03:00–03:20 | 北港電磁投射港     | 結構錠彈射分流', key: 'hx09' },
        { text: '04/26 03:00–03:20 | 北港電磁投射港     | 結構錠彈射分流', key: 'hx09' },
      ],
      crtDoneText: () => '已鎖定 HX-09 夜間清算通道的驗證週期與封包特徵，削弱控制干擾且不易推高警戒。',
      radioTranscript: () => `
        <div class="paper-quote"><strong>頻道 A（環上轉接家書）：</strong><br>「媽，是我！我們這段趕工提早驗收，教廷剛把獎金匯回地球戶頭了。聽說地面這陣子糧價不錯，家裡今年收成應該能賣個好價錢吧？別省電費了，該開暖燈就開，下個月休輪我再打給妳！」</div>
        <div class="paper-quote"><strong>頻道 B（阿哲的加密留言）：</strong><br>「夜班的，聽得到嗎？券商機房今晚凌晨例行換了動態跳頻，別硬撞，順著他們清算報表的拍子切進去。——阿哲」</div>`,
    },
    2: {
      docATag: 'HX-09 查核摘要',
      docBTag: '公糧招標公告',
      docBAlt: '北區公糧與特約外包招標公告',
      crtTag: '追蹤離岸金流',
      crtTitle: 'CRT 終端｜ADDR-44B 殘檔還原／多跳路由',
      objDTag: '小滿的麥穗與紙條',
      objDImg: 'assets/art/earth-desk/wheat-note.webp',
      objDAlt: '小滿的麥穗與紙條',
      strikeTag: '潛入外包代理',
      radioTarget: 91.2,
      radioBand: '90–95 MHz',
      paperLeftTitle: 'HX-09 關聯法人查核明細',
      paperLeftNote: '老周紅筆：「資本額低得可憐，錢肯定不是從地面農會出來的。」',
      paperRightTitle: '北港物資調度署・季度招標明細',
      paperRightNote: '公告邊角蓋著去年冬天的橘紅驗訖章。',
      pinLTitle: '剪報 A｜HX-09 紙上公司',
      pinLDesc: (st) => (st && st.outcomes['1'] === 'B' && !st.done.crt ? '青穗與塗黑紙上公司共用 ADDR-44B' : '青穗、北辰共用 ADDR-44B'),
      pinRTitle: '剪報 B｜公糧特約外包',
      pinRDesc: '得標窗口同為 ADDR-44B',
      bgmName: '《高壓驗證・L.C. 離岸代理》（工業冷冽拍點，驗證牆密集連擊）',
      rowsL: (st) => {
        const masked = st.outcomes['1'] === 'B' && !st.done.crt;
        return [
          { text: '法人：豐年儲運   | 代碼：PORT-11A | 代理：東區聯保事務所', key: null },
          { text: '法人：青穗貿易   | 代碼：ADDR-44B | 代理：L.C. 離岸清算代理', key: 'addr44b' },
          { text: '法人：海港糧棧   | 代碼：WHSE-07C | 代理：北港公證行', key: null },
          { text: `法人：${masked ? '██████' : '北辰倉儲'}   | 代碼：ADDR-44B | 代理：L.C. 離岸清算代理`, key: 'addr44b' },
          { text: '法人：大地冷鏈   | 代碼：COLD-22K | 代理：市立農信社', key: null },
        ];
      },
      rowsR: () => [
        { text: '標案：南港防洪閘門修繕   | 窗口：GOV-02X | 代理：市政工程處', key: null },
        { text: '標案：西區夜間路燈維運   | 窗口：UTIL-9C | 代理：市立電力工會', key: null },
        { text: '標案：公糧儲運暨特約外包 | 窗口：ADDR-44B | 代理：L.C. 離岸清算代理', key: 'addr44b' },
        { text: '標案：北區冷鏈倉儲租賃   | 窗口：COLD-18 | 代理：農產聯合社', key: null },
        { text: '標案：港區氣象浮標採購   | 窗口：MAR-05  | 代理：港務局後勤科', key: null },
      ],
      crtDoneText: (st) => `> SNIFF OK! 已擷取 L.C. 離岸閘道特徵${st.outcomes['1'] === 'B' ? '，並同步補齊昨晚塗黑的兩家空殼公司名稱（北辰倉儲等）' : ''}，今晚不易推高外界警戒。`,
      radioTranscript: () => `
        <div class="paper-quote"><strong>頻道 A（北區小農互助會廣播）：</strong><br>「銀行今天無預警停掉十年期農貸了，說是『大氣候風險無法分散』，可糧價明明還在漲啊……」</div>
        <div class="paper-quote"><strong>頻道 B（阿哲留言）：</strong><br>「幫你改了一套誘餌腳本塞進牌盒裡了，遇到清算驗證牆直接丟出去！——阿哲」<br><em>（牌組盒已新增 <strong>XV 替身</strong>，附阿哲便利貼）</em></div>`,
    },
    3: {
      docATag: '建材結構錠出口單',
      docBTag: '日照減量旬報',
      docBAlt: '北半球農情監測與日照減量旬報',
      crtTag: '軌道日照示波器',
      crtTitle: 'CRT 終端｜42 天軌道日照反推示波器',
      objDTag: '黑市老電工線圈',
      objDImg: 'assets/art/earth-desk/knob.webp',
      objDAlt: '黑市老電工留下的陶瓷保險絲與耐壓線圈',
      strikeTag: '對賭大戶報價節點',
      radioTarget: 97.6,
      radioBand: '95–100 MHz',
      paperLeftTitle: '北港調度署／投射港・結構錠出口明細',
      paperLeftNote: (st) => `老周鉛筆算式：「同一批公糧白手套的優先額度，上天後居然變成了結構錠……」${st && st.flags['xiaoman-port-list'] ? '（已併入小滿抄單的北港裝船紀錄）' : ''}`,
      paperRightTitle: '北半球農情監測站・有效日照減量旬報',
      paperRightNote: '褪色黃條：「從他們把土彈上去，到天上那塊完工開始擋光——中間剛好隔著四十二天驗收期。」',
      pinLTitle: '剪報 A｜SEG-19/20/21 結構錠',
      pinLDesc: '01/28・02/25・03/11 優先額度彈射',
      pinRTitle: '剪報 B｜42 天後日照驟降',
      pinRDesc: '03/11・04/08・04/22 遠期糧價急拉',
      bgmName: '《反推日照曲線・對賭大戶報價》（明快反殺律動，尾段轉冷）',
      rowsL: (st) => {
        const masked = st.outcomes['2'] === 'B' && !st.done.crt;
        return [
          { text: '01/14 批次 CIV-08 | 常規海堤補強鋼材         |  1,200 噸 | 南港沿海工區', key: null },
          { text: '01/28 批次 SEG-19 | 高純矽酸鹽結構錠（優先）   |  8,400 噸 | 高軌道集光節點', key: 'seg42' },
          { text: '02/11 批次 CLD-04 | 市區室內冷鏈鋼架備品       |    950 噸 | 西區農企倉儲', key: null },
          { text: `02/25 批次 ${masked ? '██████' : 'SEG-20'} | 高純矽酸鹽結構錠（優先）   |  9,100 噸 | 高軌道集光節點`, key: 'seg42' },
          { text: `03/11 批次 ${masked ? '██████' : 'SEG-21'} | 高純矽酸鹽結構錠（優先）   | 10,600 噸 | 高軌道集光節點`, key: 'seg42' },
        ];
      },
      rowsR: () => [
        { text: '02/19 北港站 | 有效日照 -0.4%（常規春陰雲層）      | 現貨波動 +0.2%', key: null },
        { text: '03/11 北港站 | 有效日照 -2.1%（藍綠波段缺口・偏暗橙）| 遠期合約急拉 +4.8%', key: 'seg42' },
        { text: '03/25 西區站 | 有效日照 -0.6%（常規海霧）          | 現貨波動 +0.4%', key: null },
        { text: '04/08 北港站 | 有效日照 -2.9%（黃昏微光帶加寬）      | 遠期合約急拉 +6.3%', key: 'seg42' },
        { text: '04/22 北港站 | 有效日照 -3.8%（麥穗異常抽高）        | 遠期合約急拉 +8.5%', key: 'seg42' },
      ],
      crtDoneText: (st) => `> TRACE OK! SEG-21 校驗指向極不尋常的高延遲網段${st.outcomes['2'] === 'B' ? '，並從港務快取補齊被遮罩的 SEG-20 / SEG-21 貨櫃編碼' : ''}。已先壓制對手控制時間與警戒。`,
      radioTranscript: () => `
        <div class="paper-quote"><strong>頻道 A（環上轉接家書第二通）：</strong><br>「媽！這期趕工獎金提早匯回來了！對了，怎麼這幾天通話雜音越來越重？……」母親停了一秒輕聲回答：「家裡都好，你照顧自己。」</div>
        <div class="paper-quote"><strong>頻道 B（本地經濟新聞）：</strong><br>「大型室內農企與環簽署長期批發低價供電合約，穩定壓住糧價上限；戶外小農持續面臨零售電價高漲與農貸緊縮。」<br><em>（已接入阿哲留下的夜間線路緩衝：開局能量 +20、首擊防護）</em></div>`,
    },
    4: {
      docATag: 'M-FRAG-04 碎片頁',
      docBTag: '中繼封包探針表',
      docBAlt: '地下室閘道器深夜異常回溯探針截獲清單',
      crtTag: '地月延遲探針',
      crtTitle: 'CRT 終端｜M-FRAG-04 迴波探針與封存',
      objDTag: '阿哲冷備份與紙條',
      objDImg: 'assets/art/earth-desk/tape-1.webp',
      objDAlt: '阿哲的離線冷備份卡匣與小滿皺紙條',
      strikeTag: '破門清查突圍',
      radioTarget: 102.8,
      radioBand: '100–105 MHz',
      paperLeftTitle: '異常附件 M-FRAG-04・模型校驗切片表',
      paperLeftNote: '老周紅筆圈破紙面：「地球這邊沒有任何伺服器會有 2.56 秒往返延遲……這不是給人買賣麥子算的東西。」',
      paperRightTitle: '地下室閘道器・異常回溯探針截獲清單',
      paperRightNote: '阿哲急筆：「這不是交易所的人——是剛從軌道下來的執法隊，他們直接拿著我們家的門牌號來的。」',
      pinLTitle: '剪報 A｜2.56s 月球校驗碎片',
      pinLDesc: 'LUN-REF-00 / ORB-COV-94 高維無標籤切片',
      pinRTitle: '剪報 B｜CORONA-ENF 破門鎖定',
      pinRDesc: '簽章 SIG-LUN0 鎖死地下室主配電箱',
      bgmName: '《地下室清查突圍・保住 M-FRAG-04》（高壓迫近與撤離緊繃律動）',
      rowsL: (st) => {
        const masked = st.outcomes['3'] === 'B' && !st.done.crt;
        return [
          { text: 'DOM-AGR-12 | RTT 0.04s | 維度 12    | 區域小麥產量與倉儲回歸', key: null },
          { text: 'DOM-SHP-07 | RTT 0.09s | 維度 18    | 北港貨運潮汐與船期修正', key: null },
          { text: `LUN-REF-00 | RTT 2.56s | 維度 ${masked ? '████ ' : '4,096'} | [NO-LABEL / 封存校驗層]`, key: 'rtt256' },
          { text: 'DOM-PWR-03 | RTT 0.06s | 維度 14    | 市區工業零售電價波動', key: null },
          { text: `ORB-COV-94 | RTT 2.56s | 維度 ${masked ? '████ ' : '8,192'} | [NO-LABEL / 全域邊界同步]`, key: 'rtt256' },
        ];
      },
      rowsR: () => [
        { text: '02:14:08 路由 EX-BOT-11  | 簽章 PUB-204  | 常規價格爬蟲（已阻擋）', key: null },
        { text: '02:41:19 路由 CORONA-ENF | 簽章 SIG-LUN0 | 鎖定地下室主配電箱編號（執行中）', key: 'rtt256' },
        { text: '02:49:52 路由 ADS-SYS-04 | 簽章 PUB-088  | 商網流量探測（已阻擋）', key: null },
        { text: '02:56:03 路由 MET-SYNC-9 | 簽章 PUB-317  | 公開氣象同步請求（略過）', key: null },
        { text: '03:04:11 路由 CORONA-ENF | 簽章 SIG-LUN0 | 通知霓虹駐地執法分隊切管巷口', key: 'rtt256' },
      ],
      crtDoneText: (st) => `> BACKUP LOCKED! 已完整封存 M-FRAG-04${st.outcomes['3'] === 'B' ? '並補齊昨晚切斷的 4,096／8,192 維度表' : ''}；檔案內沒有任何商業註解或文字說明，只剩無法歸類的冰冷維度與封存簽章。`,
      radioTranscript: () => `
        <div class="paper-quote"><strong>頻道 A（環上轉接家書——突然中斷）：</strong><br>「媽？剛才環內突然發布局部管制，訊號——」<br><span style="color:var(--sd-red-bright);">[系統斷線提示音・只剩漫長忙音]</span></div>
        <div class="paper-quote"><strong>頻道 B（阿哲切入執法加密波段）：</strong><br>「他們拿的是霓虹教廷核發的地面防干擾標準程序，注意看節拍陷阱！——阿哲」<br><em>（開局獲得能量緩衝 +20 與首擊防護）</em></div>`,
    },
    5: {
      docATag: '公網迴響監測表',
      docBTag: '調度與公關備忘',
      docBAlt: '北港調度署與教廷公關備忘',
      crtTag: '輿論簽章分流',
      crtTitle: 'CRT 終端｜公網輿論認證簽章分流',
      objDTag: '安全屋門口的小滿',
      objDImg: 'assets/art/earth-desk/wheat-note.webp',
      objDAlt: '小滿帶來的粗麥粥與北港時刻抄本',
      strikeTag: '保住公網中繼',
      radioTarget: 105.4,
      radioBand: '103–108 MHz',
      paperLeftTitle: '地下公網・M-FRAG-04 迴響監測表',
      paperLeftNote: '老周苦笑：「一半人罵我們造假炒流量，另一半人跪著轉發當神蹟，沒人看數字本身。」',
      paperRightTitle: '北港調度署・教廷公關與運輸備忘',
      paperRightNote: '小滿手抄邊注：「他們昨天剛貼完『感恩奉獻』海報，今天照樣排明晨三號線運糧車。」',
      pinLTitle: '剪報 A｜#偽造騙局 vs #神蹟校驗',
      pinLDesc: '同一份碎片在公網被拆成兩派口水戰',
      pinRTitle: '剪報 B｜三號線貢品專列照發',
      pinRDesc: '04:30 北港三號地面道岔照常排班',
      bgmName: '《公開之後的冷街・中繼守衛》（疏離清冷拍點，中段帶反抗推力）',
      rowsL: () => [
        { text: 'THREAD-104 | 熱度  12K | 農產市集・菜價抱怨   | 自然沉底', key: null },
        { text: 'MIRROR-409 | 熱度 840K | #偽造天幕騙局        | 轉貼為娛樂剪輯（無法問責）', key: 'pubsplit' },
        { text: 'THREAD-218 | 熱度  19K | 室內水耕商業推播     | 常規廣告流量', key: null },
        { text: 'MIRROR-512 | 熱度 910K | #天啟神蹟校驗碼      | 被外圍頻道收編為「神諭確證」', key: 'pubsplit' },
        { text: 'THREAD-305 | 熱度   8K | 港區貨運招工資訊     | 常規徵才列表', key: null },
      ],
      rowsR: () => [
        { text: 'NOTE-01 06:10 | 市立水務局     | 南港管線例行換閥', key: null },
        { text: 'NOTE-08 07:05 | 教廷地上宣講處 | 發放「神蹟確證」折頁（引用同段雜湊）', key: 'pubsplit' },
        { text: 'NOTE-14 08:20 | 北港氣象站     | 發布沿海微霧預報', key: null },
        { text: 'NOTE-19 09:00 | 北港貢品集散處 | 核發明晨 04:30 三號線運糧專列通行證', key: 'pubsplit' },
        { text: 'NOTE-22 09:40 | 西區公車站     | 增開早班通勤接駁車', key: null },
      ],
      crtDoneText: () => '> TRACE OK! 兩派熱搜背後的推波金流與宣講簽章同源，已鎖定審查節點干擾特徵並壓低警戒。',
      radioTranscript: () => `
        <div class="paper-quote"><strong>頻道 A（地下互助會夜間廣播）：</strong><br>「大家不用再轉那份表了，城裡人只當看戲……明天凌晨四點半，北港三號道岔那邊我們自己去擋。」</div>
        <div class="paper-quote"><strong>頻道 B（小滿的短訊轉譯）：</strong><br>「我把阿哲留下的備用路由接上安全屋了，開局能量先幫你撐住！——小滿」<br><em>（開局獲得能量緩衝 +20 與首擊防護）</em></div>`,
    },
    6: {
      docATag: '三號線調度單',
      docBTag: '護送交接紀錄',
      docBAlt: '北港地面護送隊與發射港交接紀錄',
      crtTag: '道岔時序校準',
      crtTitle: 'CRT 終端｜北港三號地面道岔時序同步',
      objDTag: '小滿的濾芯與手電',
      objDImg: 'assets/art/earth-desk/envelope-top.webp',
      objDAlt: '小滿交來的淨水濾芯與鐵道手電筒',
      strikeTag: '攔下三號道岔',
      radioTarget: 82.6,
      radioBand: '80–85 MHz',
      paperLeftTitle: '北港三號地面運糧線・黎明前調度單',
      paperLeftNote: '老周紅筆畫線：「我們上不了天，唯一能碰到的只有腳下這兩列地面車廂。」',
      paperRightTitle: '駐地護送隊與發射港・地面交接紀錄',
      paperRightNote: '小滿鉛筆小字：「高空對月頻道整晚靜悄悄的，天上沒有任何回應。」',
      pinLTitle: '剪報 A｜04:30 優先糧水專列',
      pinLDesc: 'TRN-409 / TRN-410 經三號地面道岔進港',
      pinRTitle: '剪報 B｜地面執法進駐與上行靜默',
      pinRDesc: 'CORONA-ENF 守死地面道岔・月球端無回傳',
      bgmName: '《北港黎明・三號道岔》（沉重而決絕的黎明節拍，留下一道微光）',
      rowsL: () => [
        { text: 'TRN-102 01:20 | 南港冷鏈支線     | 市區凍肉與乳品         | 已放行', key: null },
        { text: 'TRN-409 04:30 | 北港三號地面道岔 | 冬麥與飲水密封艙(優先) | 護送隊已進駐', key: 'trnd6' },
        { text: 'TRN-215 02:45 | 西區工業支線     | 變壓器備品             | 已放行', key: null },
        { text: 'TRN-410 04:45 | 北港三號地面道岔 | 軌道倉壓載水車組(優先) | 護送隊已進駐', key: 'trnd6' },
        { text: 'TRN-308 03:50 | 港區通勤線       | 空車調回               | 正常', key: null },
      ],
      rowsR: () => [
        { text: 'LOG-881 03:10 | 市政清潔車           | 南門   | 常規通行', key: null },
        { text: 'LOG-902 04:15 | 駐地執法分隊(地面)   | 三號亭 | 脈衝盾牌上線（僅守地面發射線）', key: 'trnd6' },
        { text: 'LOG-889 03:40 | 港務油罐車           | 西門   | 常規通行', key: null },
        { text: 'LOG-907 04:28 | 發射港地面裝載台     | 三號終端 | 上行單向靜默（月球端無指令回傳）', key: 'trnd6' },
        { text: 'LOG-895 04:00 | 早班接駁巴士         | 北門   | 改道繞行', key: null },
      ],
      crtDoneText: () => '> SWITCH SYNCED! 已將三號道岔換軌脈衝卡進 04:30 視窗，削弱執法隊地面干擾持續時間。',
      radioTranscript: () => `
        <div class="paper-quote"><strong>頻道 A（高空對月監聽頻段）：</strong><br><span style="color:#a49e8e;">[沙沙宇宙底噪……空白載波……持續 120 秒毫無任何指令回傳。月球始終一片死寂。]</span></div>
        <div class="paper-quote"><strong>頻道 B（小滿在鐵道邊的低聲回報）：</strong><br>「我們就在三號道岔旁邊。天亮前能分掉一車是一車……我們準備好了。」<br><em>（開局獲得能量緩衝 +20 與首擊防護）</em></div>`,
    },
  };

  function outcomeLabel(code) {
    if (code === 'S') return '漂亮完成（S / A）';
    if (code === 'B') return '勉強過關（B）';
    if (code === 'C') return '搞砸（C / Fail）';
    return '';
  }

  function alertLampClass(alert) {
    if (alert === 'warn') return ' warn';
    if (alert === 'mid' || alert === 'high') return ' high';
    return '';
  }

  function formatTalents(growth) {
    if (!growth || !growth.talent) return '無額外加減（依純節奏交鋒）';
    const t = growth.talent;
    const parts = [];
    if (t.flowMult) parts.push(`高連擊倍率 +${Math.round(t.flowMult * 100)}%`);
    if (t.ironWall) parts.push('鐵壁首擊免疫');
    if (t.comboGuard) parts.push('首失誤護連擊');
    if (t.wrongPenaltyPct) parts.push(`誤拍扣分 -${Math.round(t.wrongPenaltyPct * 100)}%`);
    if (t.controlResistPct) parts.push(`受控縮短 ${Math.round(t.controlResistPct * 100)}%`);
    return parts.length ? parts.join(' · ') : '無';
  }

  function create(opts) {
    opts = opts || {};
    const host = opts.host;
    if (!host) throw new Error('BA.storyUi.create requires host');
    // 卷宗的 BGM：有實際曲名就寫曲名，劇本的曲目描述改當「氣氛」（避免和結果頁的曲名對不上）
    const songLine = (mp, mood) => {
      const title = opts.songTitleFor ? opts.songTitleFor(mp) : '';
      if (!title) return mood;
      const m = String(mood || '').match(/（(.+)）\s*$/);
      return `《${title}》${m ? `（氣氛：${m[1]}）` : ''}`;
    };

    const CLUE_TEXT = buildClueTextMap();
    let ui = { selL: null, selR: null, pinL: false, pinR: false };

    host.innerHTML = `
      <div class="desk-stage" id="storyDeskStage">
        <div class="window-shaft" aria-hidden="true"></div>
        <div class="story-top-left">
          <button type="button" class="desk-back-tag" id="storyDeskBack">← 退回海報牆</button>
          <div class="diegetic-panel" title="點擊紙張與紅線推論皆免費；使用器材、破譯與出擊會消耗 1 盞夜班燈泡">
            <div class="bulb-group" id="storyBulbGroup"></div>
            <span class="tape-label" id="storyTapeDayPower">DAY 1｜夜班時段 3/3</span>
            <div class="alert-lamp-wrap">
              <div class="alert-lamp" id="storyAlertLamp"></div>
              <span class="tape-label" id="storyTapeAlert">外界警戒：低</span>
            </div>
          </div>
        </div>
        <div class="story-top-right">
          <button type="button" class="metal-cosmos-btn" id="storySwitchRing" hidden>⇄ 切換戴森環控制室</button>
          <button type="button" class="metal-cosmos-btn" id="storySwitchMoon" hidden>⇄ 切換月球大穹頂</button>
          <button type="button" class="metal-cosmos-btn" id="storyDeskCosmos">◎ 太陽系遠景</button>
        </div>

        <button type="button" class="hotspot hs-radio" id="storyHsRadio">
          <img src="assets/art/earth-desk/radio.webp" alt="短波收音機">
          <span class="tag" id="storyTagRadio">短波收音機 <span class="cost cost-1">1 格</span></span>
        </button>
        <button type="button" class="hotspot hs-cork" id="storyHsCork">
          <img src="assets/art/earth-desk/corkboard-corner.webp" alt="紅線推理板">
          <span class="tag" id="storyTagCork">紅線軟木板 <span class="cost cost-free">0 格</span></span>
        </button>
        <button type="button" class="hotspot hs-crt" id="storyHsCrt">
          <img src="assets/art/earth-desk/crt-terminal.webp" alt="綠色 CRT 終端機">
          <span class="tag" id="storyTagCrt">掃描券商防火牆 <span class="cost cost-1">1 格</span></span>
        </button>
        <button type="button" class="hotspot hs-doc-a" id="storyHsDocA">
          <img src="assets/art/earth-desk/sheet.webp" alt="期貨成交回報單">
          <span class="tag" id="storyTagDocA">期貨成交明細 <span class="cost cost-free">0 格</span></span>
        </button>
        <button type="button" class="hotspot hs-doc-b" id="storyHsDocB">
          <img id="storyImgDocB" src="assets/art/earth-desk/list-thin.webp" alt="北港供電分流公告">
          <span class="tag" id="storyTagDocB">分區供電表 <span class="cost cost-free">0 格</span></span>
        </button>
        <button type="button" class="hotspot hs-obj-d" id="storyHsObjD">
          <img id="storyImgObjD" src="assets/art/earth-desk/envelope-top.webp" alt="老周的加密便條">
          <span class="tag" id="storyTagObjD">老周的加密便條 <span class="cost cost-1">1 格</span></span>
        </button>
        <button type="button" class="hotspot hs-notebook" id="storyHsNotebook">
          <img src="assets/art/earth-desk/notebook-top.webp" alt="心得筆記本">
          <span class="tag">心得筆記本 <span class="cost cost-free">0 格</span></span>
        </button>
        <button type="button" class="hotspot hs-deck" id="storyHsDeck">
          <img src="assets/art/earth-desk/cardbox-top.webp" alt="牌組盒">
          <span class="tag">牌組盒 <span class="cost cost-free">0 格</span></span>
        </button>
        <button type="button" class="hotspot hs-strike" id="storyHsStrike">
          <img src="assets/art/earth-desk/mission-folder.webp" alt="任務卷宗與行動卡帶">
          <span class="tag" id="storyTagStrike">潛入券商節點 <span class="cost cost-main">1 格</span></span>
        </button>

        <div class="desk-memo" id="storyDeskMemo"></div>
      </div>
    `;

    let dlg = document.getElementById('storyPropDialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'storyPropDialog';
      dlg.className = 'story-dlg';
      dlg.setAttribute('closedby', 'any');
      dlg.setAttribute('aria-label', '桌面實物檢視');
      dlg.innerHTML = '<div class="prop-stage" id="storyPropStage"></div>';
      document.body.appendChild(dlg);
    }
    const stage = document.getElementById('storyPropStage');

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      dlg.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e); });
      dlg.addEventListener('pointerup', (e) => { if (pressedOutside && isOutside(e)) dlg.close(); });
    }
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg || e.target === stage) dlg.close();
    });

    const getSt = () => opts.getState();
    const setSt = (next) => opts.setState(next);

    function openProp(html) {
      stage.innerHTML = `<button type="button" class="put-back-btn" id="storyBtnPutBack">放回桌面 ✕</button>${html}`;
      document.getElementById('storyBtnPutBack').onclick = () => dlg.close();
      if (!dlg.open) dlg.showModal();
    }

    function closeProp() {
      if (dlg.open) dlg.close();
    }

    function renderDesk() {
      const st = getSt();
      const dd = BA.story.getDayDef(st);
      const dNum = dd ? dd.day : 6;
      const dui = DAY_UI[dNum];

      document.getElementById('storyDeskStage').classList.toggle('day4-dusk', dNum >= 4);

      const bulbs = document.getElementById('storyBulbGroup');
      bulbs.innerHTML = '';
      const pMax = (dd && dd.powerMax) || 3;
      const bCap = (dd && dd.bondApCap) || 3;
      const isOffDuty = !st.completed && st.phase === 'offduty';
      const cellMax = isOffDuty ? bCap : pMax;
      for (let i = 0; i < cellMax; i++) {
        const b = document.createElement('div');
        if (isOffDuty) b.className = 'bulb' + (i < st.bondAp ? ' offduty-on' : '');
        else b.className = 'bulb' + (!st.completed && i < st.power ? ' on' : '');
        bulbs.appendChild(b);
      }
      document.getElementById('storyTapeDayPower').textContent = st.completed
        ? '地球篇終章｜北港黎明'
        : isOffDuty
          ? `DAY ${dNum}｜下班空檔 ${st.bondAp}/${bCap}`
          : `DAY ${dNum}｜夜班時段 ${st.power}/${pMax}`;

      const lamp = document.getElementById('storyAlertLamp');
      lamp.className = 'alert-lamp' + alertLampClass(st.alert);
      document.getElementById('storyTapeAlert').textContent = `外界警戒：${BA.story.ALERT_LABELS[st.alert] || '低'}`;

      const cosmosBtn = document.getElementById('storyDeskCosmos');
      const hasMoreFactions = (st.unlockedFactions || []).length > 1;
      cosmosBtn.classList.toggle('has-unlock', hasMoreFactions);
      cosmosBtn.textContent = hasMoreFactions ? '◎ 太陽系遠景（已點亮新天體）' : '◎ 太陽系遠景';
      const switchRingBtn = document.getElementById('storySwitchRing');
      if (switchRingBtn) switchRingBtn.hidden = !(opts.onSwitchFaction && (st.unlockedFactions || []).includes('ring'));
      const switchMoonBtn = document.getElementById('storySwitchMoon');
      if (switchMoonBtn) switchMoonBtn.hidden = !(opts.onSwitchFaction && (st.unlockedFactions || []).includes('moon'));

      document.getElementById('storyImgDocB').alt = dui.docBAlt;
      const imgObjD = document.getElementById('storyImgObjD');
      imgObjD.src = dui.objDImg;
      imgObjD.alt = dui.objDAlt;

      const prepTag = (prepId, doneTxt) => {
        if (st.done[prepId]) return { cls: 'cost-done', txt: doneTxt };
        const chk = BA.story.canPerformPrep ? BA.story.canPerformPrep(st, prepId) : null;
        if (chk && !chk.ok && chk.reason === 'reserve-for-strike') return { cls: 'cost-done', txt: '留1格出擊' };
        return { cls: 'cost-1', txt: '1 格' };
      };
      const radioTag = prepTag('radio', '已截聽');
      const crtTag = prepTag('crt', '已完成');
      const objDTag = prepTag('objD', '已完成');

      document.getElementById('storyTagRadio').innerHTML = `短波收音機 <span class="cost ${radioTag.cls}">${radioTag.txt}</span>`;
      document.getElementById('storyTagCork').innerHTML = `紅線軟木板 <span class="cost cost-free">${st.tacticId ? '路線 ' + st.tacticId : '0 格'}</span>`;
      document.getElementById('storyTagCrt').innerHTML = `${dui.crtTag} <span class="cost ${crtTag.cls}">${crtTag.txt}</span>`;
      document.getElementById('storyTagDocA').innerHTML = `${dui.docATag} <span class="cost cost-free">0 格</span>`;
      document.getElementById('storyTagDocB').innerHTML = `${dui.docBTag} <span class="cost cost-free">0 格</span>`;
      document.getElementById('storyTagObjD').innerHTML = `${dui.objDTag} <span class="cost ${objDTag.cls}">${objDTag.txt}</span>`;
      document.getElementById('storyTagStrike').innerHTML = st.completed
        ? `${dui.strikeTag} <span class="cost cost-done">已結案</span>`
        : `${dui.strikeTag} <span class="cost cost-main">1 格</span>`;

      const memo = document.getElementById('storyDeskMemo');
      if (st.completed) {
        memo.innerHTML = '<strong>地球篇終章｜北港黎明：</strong>三號地面道岔的對峙已落幕，沒人知道天上的球會不會合上。點右上「◎ 太陽系遠景」可前往戴森環／月球視角，或點右下卷宗重看終章報告。';
      } else if (st.phase === 'offduty') {
        memo.innerHTML = `<strong>下班空檔（DAY ${dNum}）：</strong>今夜對決已收工，剩 <strong>${st.bondAp} 格</strong>暖色空檔（感情線多線並行・線人未聯絡會降溫）。 <button type="button" class="paper-btn-red" id="storyReopenOffDuty" style="margin-left:8px;padding:3px 9px;font-size:11.5px;">開啟下班空檔</button>`;
        const reopenBtn = document.getElementById('storyReopenOffDuty');
        if (reopenBtn) reopenBtn.onclick = () => openOffDuty();
      } else if (!st.compared) {
        if (dNum === 1) {
          memo.innerHTML = '<strong>桌邊便條：</strong>老周（失業精算師）塞來一份期貨明細說有異常；阿哲（守線路的老夥伴）在短波留了暗語。點桌上兩份單據比對看看（0 格免費）。';
        } else {
          const prevOutcome = st.outcomes[String(dNum - 1)];
          memo.innerHTML = prevOutcome
            ? `<strong>DAY ${dNum} 晨記：</strong>承接昨晚「${outcomeLabel(prevOutcome)}」。先把桌上兩份明細並排比對（0 格免費），找出異常關聯。`
            : `<strong>DAY ${dNum} 晨記：</strong>先把桌上兩份明細並排比對（0 格免費），找出異常關聯。`;
        }
      } else if (!st.redStringLinked || !st.tacticId) {
        memo.innerHTML = '<strong>紅線待連：</strong>兩份單據已經蓋上「吻合」紅印！點上方軟木板拉出紅線，決定今晚的戰術切入路線。';
      } else {
        const t = dd.tactics[st.tacticId];
        memo.innerHTML = st.power <= 1
          ? `<strong>今晚切入：${t.title}</strong>（只剩最後 1 盞燈泡，已保留給今晚出擊，點右下紅色任務夾出發）。`
          : `<strong>今晚切入：${t.title}</strong>（剩 ${st.power} 盞燈泡）。可繼續籌備或點右下紅色任務夾出擊。`;
      }
    }

    function openDualPapers() {
      ui.selL = null;
      ui.selR = null;
      const st = getSt();
      const dd = BA.story.getDayDef(st);
      const dNum = dd ? dd.day : 4;
      const dui = DAY_UI[dNum];
      const rowsL = dui.rowsL(st);
      const rowsR = dui.rowsR(st);

      openProp(`
        <div id="storyPaperFeedback" style="clear:both;margin-bottom:10px;"></div>
        <div class="dual-papers">
          <div class="real-paper tilt-l" id="storyPaperLeft">
            ${st.compared || st.completed ? '<div class="stamp-match">吻合</div>' : ''}
            <h3>${dui.paperLeftTitle}</h3>
            <div class="paper-sub">用紅筆點選你認為異常的一列：</div>
            <div class="ledger-list">
              ${rowsL.map((r) => `<button type="button" class="ledger-row" data-side="L" data-key="${r.key || ''}">${r.text}</button>`).join('')}
            </div>
            <div class="hand-note">${typeof dui.paperLeftNote === 'function' ? dui.paperLeftNote(st) : dui.paperLeftNote}</div>
          </div>
          <div class="real-paper tilt-r" id="storyPaperRight">
            ${st.compared || st.completed ? '<div class="stamp-match">吻合</div>' : ''}
            <h3>${dui.paperRightTitle}</h3>
            <div class="paper-sub">用紅筆點選與左側對應的異常列：</div>
            <div class="ledger-list">
              ${rowsR.map((r) => `<button type="button" class="ledger-row" data-side="R" data-key="${r.key || ''}">${r.text}</button>`).join('')}
            </div>
            <div class="hand-note">${dui.paperRightNote}</div>
          </div>
        </div>
      `);

      const checkMatch = () => {
        const cur = getSt();
        if (cur.completed || !ui.selL || !ui.selR) return;
        const fb = document.getElementById('storyPaperFeedback');
        if (ui.selL && ui.selL === ui.selR) {
          const res = BA.story.markCompared(cur);
          if (res.ok) setSt(res.state);
          renderDesk();
          if (!document.querySelector('#storyPaperLeft .stamp-match')) {
            document.getElementById('storyPaperLeft').insertAdjacentHTML('afterbegin', '<div class="stamp-match">吻合</div>');
            document.getElementById('storyPaperRight').insertAdjacentHTML('afterbegin', '<div class="stamp-match">吻合</div>');
          }
          const updated = getSt();
          if (opts.onCompared) opts.onCompared(updated);
          const curDd = BA.story.getDayDef(updated);
          const clueText = (curDd && curDd.clue && curDd.clue.text) || '';
          fb.innerHTML = `
            <div class="flow-strip">
              <div><strong>吻合成立：</strong>${clueText}</div>
              <button type="button" class="paper-btn-red" id="storyGoCorkFlow">釘上紅線軟木板 →</button>
            </div>`;
          document.getElementById('storyGoCorkFlow').onclick = openCorkboard;
        } else {
          fb.innerHTML = '<div class="flow-strip" style="border-left-color:#7a5a26;"><div>這兩列看起來屬於常規業務或時段對不上，再仔細掃過兩張明細表試試！</div></div>';
        }
      };

      stage.querySelectorAll('.ledger-row').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (getSt().completed) return;
          const side = btn.dataset.side;
          stage.querySelectorAll(`.ledger-row[data-side="${side}"]`).forEach((b) => b.classList.remove('circled'));
          btn.classList.add('circled');
          if (side === 'L') ui.selL = btn.dataset.key;
          else ui.selR = btn.dataset.key;
          checkMatch();
        });
      });
    }

    function openCorkboard() {
      const st = getSt();
      if (st.completed) {
        openProp('<div class="real-corkboard"><h3 style="margin-top:0;">紅線軟木板（已封存撤離）</h3><p>地球篇階段一至三的查案線索已轉入安全屋筆記本，太陽系遠景中的戴森環與月球已點亮。</p></div>');
        return;
      }
      if (!st.compared) {
        openProp(`
          <div class="real-corkboard">
            <h3 style="margin-top:0;">紅線軟木板</h3>
            <p>軟木板上還缺交叉比對的證據剪報。先攤開桌上的兩份明細表，用紅筆圈出異常吧。</p>
            <button type="button" class="paper-btn-red" id="storyGoPapersFromCork">攤開兩份明細表</button>
          </div>`);
        document.getElementById('storyGoPapersFromCork').onclick = openDualPapers;
        return;
      }

      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      const tactics = ['A', 'B', 'C'].map((k) => dd.tactics[k]);

      openProp(`
        <div class="real-corkboard">
          <h3 style="margin:0 0 6px 0;">紅線軟木板（DAY ${dd.day}）</h3>
          <div style="font-size:13px;color:#d6c8ab;">${st.redStringLinked ? '紅線已接通！選擇今晚對決的切入路線（無標準答案對錯，依你的牌組與風險承受度決定）：' : '依序點一下左右兩張證據剪報，用紅線把線索連起來：'}</div>
          <div class="cork-canvas" id="storyCorkCanvas">
            <svg class="red-string-svg" id="storyRedSvg"></svg>
            <button type="button" class="pin-card l ${ui.pinL || st.redStringLinked ? 'pinned' : ''}" id="storyPinCardL">
              <span class="pushpin"></span>
              <strong>${dui.pinLTitle}</strong>
              <div style="font-size:12.5px;margin-top:4px;">${typeof dui.pinLDesc === 'function' ? dui.pinLDesc(st) : dui.pinLDesc}</div>
            </button>
            <button type="button" class="pin-card r ${ui.pinR || st.redStringLinked ? 'pinned' : ''}" id="storyPinCardR">
              <span class="pushpin"></span>
              <strong>${dui.pinRTitle}</strong>
              <div style="font-size:12.5px;margin-top:4px;">${dui.pinRDesc}</div>
            </button>
          </div>
          <div id="storyTacticWrap" style="display:${st.redStringLinked ? 'block' : 'none'};">
            <div class="tactic-grid">
              ${tactics.map((t) => `
                <button type="button" class="tactic-card ${st.tacticId === t.id ? 'picked' : ''}" data-tid="${t.id}">
                  <span class="tactic-pin"></span>
                  <span class="tactic-tag">${t.tag}</span>
                  <div style="font-weight:800;font-size:14px;margin-bottom:4px;">${t.title}</div>
                  <div style="font-size:12.5px;line-height:1.45;">${t.desc}</div>
                </button>
              `).join('')}
            </div>
          </div>
        </div>
      `);

      const drawRedString = () => {
        const cur = getSt();
        if (!cur.redStringLinked) return;
        const svg = document.getElementById('storyRedSvg');
        const boxEl = document.getElementById('storyCorkCanvas');
        if (!svg || !boxEl) return;
        const box = boxEl.getBoundingClientRect();
        const p1 = document.querySelector('#storyPinCardL .pushpin').getBoundingClientRect();
        const p2 = document.querySelector('#storyPinCardR .pushpin').getBoundingClientRect();
        const x1 = p1.left + p1.width * 0.5 - box.left;
        const y1 = p1.top + p1.height * 0.42 - box.top;
        const x2 = p2.left + p2.width * 0.5 - box.left;
        const y2 = p2.top + p2.height * 0.42 - box.top;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - 24;
        const d = `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;
        const dShadow = `M ${x1 + 3} ${y1 + 6} Q ${mx + 3} ${my + 8} ${x2 + 3} ${y2 + 6}`;
        svg.innerHTML = `
          <defs><filter id="storyRopeBlur" x="-10%" y="-20%" width="120%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter></defs>
          <path d="${dShadow}" fill="none" stroke="rgba(10, 6, 4, 0.72)" stroke-width="4.5" stroke-linecap="round" filter="url(#storyRopeBlur)"/>
          <path d="${d}" fill="none" stroke="#78180b" stroke-width="4.2" stroke-linecap="round"/>
          <path d="${d}" fill="none" stroke="#c9361c" stroke-width="2.4" stroke-dasharray="5 3" stroke-linecap="round"/>
          <path d="M ${x1} ${y1} q -10 8 -14 16 M ${x2} ${y2} q 11 7 13 15" fill="none" stroke="#8a1d0d" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="${x1}" cy="${y1}" r="5.5" fill="none" stroke="#78180b" stroke-width="2.5"/>
          <circle cx="${x2}" cy="${y2}" r="5.5" fill="none" stroke="#78180b" stroke-width="2.5"/>
        `;
      };
      if (st.redStringLinked) requestAnimationFrame(drawRedString);

      const tryLink = () => {
        const cur = getSt();
        if (ui.pinL && ui.pinR && !cur.redStringLinked) {
          const res = BA.story.linkRedString(cur);
          if (res.ok) {
            setSt(res.state);
            renderDesk();
            document.getElementById('storyTacticWrap').style.display = 'block';
            requestAnimationFrame(drawRedString);
          }
        }
      };
      document.getElementById('storyPinCardL').onclick = (e) => { ui.pinL = true; e.currentTarget.classList.add('pinned'); tryLink(); };
      document.getElementById('storyPinCardR').onclick = (e) => { ui.pinR = true; e.currentTarget.classList.add('pinned'); tryLink(); };

      stage.querySelectorAll('.tactic-card').forEach((btn) => {
        btn.addEventListener('click', () => {
          const res = BA.story.pickTactic(getSt(), btn.dataset.tid);
          if (res.ok) {
            setSt(res.state);
            stage.querySelectorAll('.tactic-card').forEach((b) => b.classList.remove('picked'));
            btn.classList.add('picked');
            renderDesk();
          }
        });
      });
    }

    function openRadio() {
      const st = getSt();
      if (st.completed) {
        openProp('<div class="real-radio"><h3 style="margin-top:0;color:var(--sd-teal);">短波收音機（已遺留於地下室）</h3><p>最後一次攔截到的緊急波段仍停在 102.8 MHz。</p></div>');
        return;
      }
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      if (st.done.radio) {
        openProp(`<div class="real-radio"><h3 style="margin-top:0;color:var(--sd-teal);">短波收音機（已鎖定 ${dui.radioTarget} MHz）</h3>${dui.radioTranscript()}</div>`);
        return;
      }
      if (st.power <= 1) {
        openProp('<div class="real-radio"><p>只剩最後 1 盞夜班燈泡，必須留給今晚的行動出擊。</p><button type="button" class="paper-btn-red" id="storyGoStrikeFromRadio">打開任務卷宗 →</button></div>');
        document.getElementById('storyGoStrikeFromRadio').onclick = openStrike;
        return;
      }
      openProp(`
        <div class="real-radio">
          <div class="radio-glass">
            <div class="freq-row">
              <div>
                <div style="font-size:12px;color:#a49e8e;">載波偵測區間：${dui.radioBand}</div>
                <div class="freq-readout" id="storyFreqVal">82.0 MHz</div>
              </div>
              <div class="sig-meter">
                <span>訊號強度</span>
                <div class="sig-bar-bg"><div class="sig-bar-fill" id="storySigFill"></div></div>
                <span id="storySigPct">0%</span>
              </div>
            </div>
            <canvas class="wave-canvas" id="storyWaveCanvas" width="600" height="88"></canvas>
          </div>
          <input type="range" class="retro-slider" id="storyFreqSlider" min="80" max="108" step="0.2" value="82">
          <div id="storyLockHint" style="font-size:12px;color:#d6ccb4;">轉動黃銅旋鈕觀察波形收斂，鎖定清晰頻道將消耗 1 盞夜班燈泡…</div>
          <div id="storyRadioMsg"></div>
        </div>
      `);
      const slider = document.getElementById('storyFreqSlider');
      const readout = document.getElementById('storyFreqVal');
      const sigFill = document.getElementById('storySigFill');
      const sigPct = document.getElementById('storySigPct');
      const canvas = document.getElementById('storyWaveCanvas');
      const ctx = canvas.getContext('2d');

      function drawWave() {
        const f = Number(slider.value);
        const dist = Math.abs(f - dui.radioTarget);
        const clarity = Math.max(0, 1 - dist / 4.5);
        ctx.fillStyle = '#070907';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = dist <= 0.3 ? '#33d1c0' : '#ff4a24';
        ctx.lineWidth = 2;
        ctx.beginPath();
        const t = performance.now() * 0.005;
        for (let x = 0; x < canvas.width; x += 4) {
          const noise = (1 - clarity) * (Math.random() - 0.5) * 44;
          const signal = clarity * Math.sin(x * 0.045 + t) * 28;
          const y = 44 + signal + noise;
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();
        if (dlg.open && document.getElementById('storyWaveCanvas')) requestAnimationFrame(drawWave);
      }
      requestAnimationFrame(drawWave);

      slider.addEventListener('input', () => {
        const f = Number(slider.value);
        const dist = Math.abs(f - dui.radioTarget);
        const pct = Math.max(4, Math.min(100, Math.round((1 - dist / 8) * 100)));
        readout.textContent = `${f.toFixed(1)} MHz`;
        sigFill.style.width = `${pct}%`;
        sigFill.style.background = dist <= 0.3 ? '#33d1c0' : pct > 60 ? '#e59838' : '#d93b1c';
        sigPct.textContent = `${pct}%`;

        const cur = getSt();
        if (dist <= 0.3 && !cur.done.radio) {
          const res = BA.story.performPrep(cur, 'radio');
          if (res.ok) {
            setSt(res.state);
            renderDesk();
            document.getElementById('storyLockHint').innerHTML = '<strong style="color:var(--sd-teal);">訊號鎖定！已消耗 1 盞夜班燈泡。</strong>';
            document.getElementById('storyRadioMsg').innerHTML = dui.radioTranscript();
            slider.disabled = true;
          }
        }
      });
    }

    function openCrt() {
      const st = getSt();
      if (st.completed) {
        openProp('<div class="real-crt"><div class="crt-screen"><h3 style="margin-top:0;">安全屋監看終端 [LOCKED]</h3><p>M-FRAG-04 校驗模型鎖定在 2.56 秒往返延遲，太陽系遠景已更新。</p></div></div>');
        return;
      }
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      if (st.done.crt) {
        openProp(`<div class="real-crt"><div class="crt-screen"><h3 style="margin-top:0;">${dui.crtTitle} [COMPLETED]</h3><p>${dui.crtDoneText(st)}</p></div></div>`);
        return;
      }
      if (st.power <= 1) {
        openProp('<div class="real-crt"><div class="crt-screen"><p>ERR_RESERVE_POWER: 只剩最後 1 盞夜班燈泡，必須留給今晚的行動出擊。</p><button type="button" class="paper-btn-red" id="storyGoStrikeFromCrt">打開任務卷宗 →</button></div></div>');
        document.getElementById('storyGoStrikeFromCrt').onclick = openStrike;
        return;
      }

      const completeCrt = (msgHtml) => {
        const res = BA.story.performPrep(getSt(), 'crt');
        if (res.ok) {
          setSt(res.state);
          renderDesk();
          const msgEl = document.getElementById('storyCrtMsg');
          if (msgEl) msgEl.innerHTML = msgHtml || dui.crtDoneText(res.state);
        }
      };

      if (dd.day === 1) {
        openProp(`
          <div class="real-crt">
            <div class="crt-screen">
              <h3 style="margin-top:0;">${dui.crtTitle}（消耗 1 格時段）</h3>
              <p style="font-size:13px;">已截獲三個券商夜間封包紀錄，點選與 <strong>HX-09 凌晨進場時間（03:14）</strong> 吻合的封包段：</p>
              <button type="button" class="port-btn" data-ok="false"><span>[02:11:09 UTC] BATCH-CLR-01</span><span>SEQ #4018・結算檔歸檔</span></button>
              <button type="button" class="port-btn" data-ok="true"><span>[03:13:58 UTC] NODE-HX09-GW</span><span>SEQ #8849・備用電源切換窗口</span></button>
              <button type="button" class="port-btn" data-ok="false"><span>[04:45:20 UTC] MKT-FEED-09</span><span>SEQ #1102・亞洲盤前報價廣播</span></button>
              <div id="storyCrtMsg" style="margin-top:10px;font-size:13px;"></div>
            </div>
          </div>
        `);
        stage.querySelectorAll('.port-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (btn.dataset.ok === 'true') {
              stage.querySelectorAll('.port-btn').forEach((b) => { b.disabled = true; });
              completeCrt();
            } else {
              document.getElementById('storyCrtMsg').textContent = '> 時間戳與 HX-09（03:14）不符，再對照一次封包時間。';
            }
          });
        });
        return;
      }

      if (dd.day === 2) {
        const isMasked = st.outcomes['1'] === 'B';
        if (isMasked) {
          openProp(`
            <div class="real-crt">
              <div class="crt-screen">
                <h3 style="margin-top:0;">${dui.crtTitle} [殘檔還原模式]（消耗 1 格時段）</h3>
                <p style="font-size:13px;">偵測到昨晚塗黑的開戶殘頁雜湊，點選下方受損區塊執行暴力還原：</p>
                <button type="button" class="port-btn" id="storyBtnRestoreD2"><span>[ADDR-44B // BLOCK 02–03] ██████ / ██████</span><span>點擊執行還原</span></button>
                <div id="storyCrtMsg" style="margin-top:10px;font-size:13px;"></div>
              </div>
            </div>
          `);
          document.getElementById('storyBtnRestoreD2').addEventListener('click', (e) => {
            const b = e.currentTarget;
            b.disabled = true;
            b.innerHTML = '<span>[ADDR-44B // RESTORED] 北辰倉儲 / 聯運農科</span><span>DECODED OK</span>';
            completeCrt();
          });
        } else {
          openProp(`
            <div class="real-crt">
              <div class="crt-screen">
                <h3 style="margin-top:0;">${dui.crtTitle} [三跳路由表]（消耗 1 格時段）</h3>
                <p style="font-size:13px;">追蹤 ADDR-44B 資金轉發路徑，點選最終落點的清關中繼節點完成鎖定：</p>
                <button type="button" class="port-btn" data-ok="false"><span>HOP 1：地面商業銀行代收帳戶</span><span>已結清（表層）</span></button>
                <button type="button" class="port-btn" data-ok="false"><span>HOP 2：L.C. 離岸清算代理事務所</span><span>轉發節點</span></button>
                <button type="button" class="port-btn" data-ok="true"><span>HOP 3：ORBIT-CLR-09 高軌道清關中繼</span><span>最終資金落點</span></button>
                <div id="storyCrtMsg" style="margin-top:10px;font-size:13px;"></div>
              </div>
            </div>
          `);
          stage.querySelectorAll('.port-btn').forEach((btn) => {
            btn.addEventListener('click', () => {
              if (btn.dataset.ok === 'true') {
                stage.querySelectorAll('.port-btn').forEach((b) => { b.disabled = true; });
                completeCrt();
              } else {
                document.getElementById('storyCrtMsg').textContent = '> 這只是表層或中繼轉發，點選最終資金落點（HOP 3）。';
              }
            });
          });
        }
        return;
      }

      if (dd.day === 3) {
        openProp(`
          <div class="real-crt">
            <div class="crt-screen">
              <h3 style="margin-top:0;">${dui.crtTitle}（消耗 1 格時段）</h3>
              <p style="font-size:13px;">綠線：北港結構錠彈射噸位 ｜ 琥珀線：有效日照驟降曲線。<br>拖動相位移滑桿找出兩條曲線完全重合的天數差（預期約 40–44 天）：</p>
              <div class="crt-lag-row">
                <span>相位移：<strong id="storyCrtLagVal">+0 天</strong></span>
                <span>吻合度：<strong id="storyCrtCorrVal">18.2%</strong></span>
              </div>
              <input type="range" class="retro-slider" id="storyCrtLagSlider" min="0" max="60" step="1" value="0">
              <canvas class="crt-canvas" id="storyCrtLagCanvas" width="560" height="140"></canvas>
              <div id="storyCrtMsg" style="margin-top:8px;font-size:13px;">拖動滑桿使兩條波形重合以完成反推…</div>
            </div>
          </div>
        `);
        const slider = document.getElementById('storyCrtLagSlider');
        const lagEl = document.getElementById('storyCrtLagVal');
        const corrEl = document.getElementById('storyCrtCorrVal');
        const canvas = document.getElementById('storyCrtLagCanvas');
        const ctx = canvas.getContext('2d');

        const drawLag = (lag) => {
          const w = canvas.width;
          const h = canvas.height;
          ctx.fillStyle = '#050a06';
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = 'rgba(130, 249, 159, 0.12)';
          ctx.lineWidth = 1;
          for (let gx = 0; gx < w; gx += 56) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
          for (let gy = 0; gy < h; gy += 35) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
          const curveFn = (tNorm) => (
            Math.exp(-Math.pow((tNorm - 0.25) * 9, 2)) * 0.72 +
            Math.exp(-Math.pow((tNorm - 0.56) * 10, 2)) * 0.85 +
            Math.exp(-Math.pow((tNorm - 0.82) * 9, 2)) * 0.95
          );
          ctx.strokeStyle = '#82f99f';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 4) {
            const y = h - 18 - curveFn(x / w) * (h - 36);
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();

          const shiftNorm = (42 - lag) / 140;
          ctx.strokeStyle = Math.abs(lag - 42) <= 2 ? '#33d1c0' : '#e59838';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          for (let x = 0; x <= w; x += 4) {
            const y = h - 18 - curveFn((x / w) - shiftNorm) * (h - 36);
            if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };

        drawLag(0);
        slider.addEventListener('input', () => {
          const lag = Number(slider.value);
          const dist = Math.abs(lag - 42);
          const corr = Math.max(12, Math.min(99.6, 99.4 - dist * 2.1));
          lagEl.textContent = `+${lag} 天`;
          corrEl.textContent = `${corr.toFixed(1)}%`;
          drawLag(lag);
          if (dist <= 2 && !getSt().done.crt) {
            slider.disabled = true;
            completeCrt(`<strong>CORRELATION 99.4%｜LAG = +${lag} DAYS</strong><br>${dui.crtDoneText(getSt())}`);
          }
        });
        return;
      }

      if (dd.day === 4) {
        openProp(`
          <div class="real-crt">
            <div class="crt-screen">
              <h3 style="margin-top:0;">${dui.crtTitle}（消耗 1 格時段）</h3>
              <p style="font-size:13px;">對 <strong>M-FRAG-04</strong> 發射時間戳迴波探針，量測其真實物理往返延遲（RTT）並強制冷封存原檔：</p>
              <div class="crt-probe-readout" id="storyCrtProbeVal">RTT = --- ms</div>
              <button type="button" class="port-btn" id="storyBtnPingProbe"><span>[EXEC] 對 M-FRAG-04 發射迴波探針</span><span>START PING</span></button>
              <div id="storyCrtMsg"></div>
            </div>
          </div>
        `);
        document.getElementById('storyBtnPingProbe').addEventListener('click', (e) => {
          e.currentTarget.disabled = true;
          const valEl = document.getElementById('storyCrtProbeVal');
          const steps = ['RTT = 14 ms ...', 'RTT = 640 ms ...', 'RTT = 1,580 ms ...', 'RTT = 2,560 ms（單程光距 ~384,000 km）'];
          let idx = 0;
          const tick = () => {
            if (!document.getElementById('storyCrtProbeVal')) return;
            valEl.textContent = steps[idx];
            idx += 1;
            if (idx < steps.length) {
              setTimeout(tick, 90);
            } else {
              completeCrt(`
                <div class="crt-alert-flash">[ALERT] 偵測到 CORONA-ENF 反向封包鎖定：本棟地下室主配電箱！</div>
                <div style="margin-top:8px;font-size:13px;">${dui.crtDoneText(getSt())}</div>
              `);
            }
          };
          tick();
        });
        return;
      }

      if (dd.day === 5) {
        openProp(`
          <div class="real-crt">
            <div class="crt-screen">
              <h3 style="margin-top:0;">${dui.crtTitle}（消耗 1 格時段）</h3>
              <p style="font-size:13px;">比對公網「#偽造騙局」與「#神蹟校驗」推播樣本，點選與教廷地上宣講處共用同一組金鑰簽章的節點：</p>
              <button type="button" class="port-btn" data-ok="false"><span>NODE-MKT-02 // 農產期貨民間論壇</span><span>SIG: PUB-LOCAL-19</span></button>
              <button type="button" class="port-btn" data-ok="true"><span>NODE-PR-88 // 雙邊熱搜交叉鏡像群</span><span>SIG: CORONA-PR-04</span></button>
              <button type="button" class="port-btn" data-ok="false"><span>NODE-WX-05 // 北港公開氣象訂閱源</span><span>SIG: MET-OPEN-01</span></button>
              <div id="storyCrtMsg" style="margin-top:10px;font-size:13px;"></div>
            </div>
          </div>
        `);
        stage.querySelectorAll('.port-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (btn.dataset.ok === 'true') {
              stage.querySelectorAll('.port-btn').forEach((b) => { b.disabled = true; });
              completeCrt();
            } else {
              document.getElementById('storyCrtMsg').textContent = '> 這只是民間或常規公開節點，找帶有同源認證簽章（CORONA-PR）的節點。';
            }
          });
        });
        return;
      }

      // Day 6：北港三號地面道岔時序同步
      openProp(`
        <div class="real-crt">
          <div class="crt-screen">
            <h3 style="margin-top:0;">${dui.crtTitle}（消耗 1 格時段）</h3>
            <p style="font-size:13px;">把北港三號地面道岔的切電脈衝對準 <strong>04:30</strong> 專列換軌視窗（誤差 ±2 分鐘內）：</p>
            <div class="crt-lag-row">
              <span>設定時刻：<strong id="storySwitchTimeVal">04:00</strong></span>
              <span>同步偏差：<strong id="storySwitchErrVal">-30 分鐘</strong></span>
            </div>
            <input type="range" class="retro-slider" id="storySwitchSlider" min="0" max="60" step="1" value="0">
            <div id="storyCrtMsg" style="margin-top:8px;font-size:13px;">拖動滑桿對準 04:30 換軌瞬間…</div>
          </div>
        </div>
      `);
      const swSlider = document.getElementById('storySwitchSlider');
      const swVal = document.getElementById('storySwitchTimeVal');
      const swErr = document.getElementById('storySwitchErrVal');
      swSlider.addEventListener('input', () => {
        const m = Number(swSlider.value);
        const diff = m - 30;
        swVal.textContent = `04:${String(m).padStart(2, '0')}`;
        swErr.textContent = `${diff >= 0 ? '+' : ''}${diff} 分鐘`;
        if (Math.abs(diff) <= 2 && !getSt().done.crt) {
          swSlider.disabled = true;
          completeCrt(`<strong>SYNC LOCKED @ 04:${String(m).padStart(2, '0')}</strong><br>${dui.crtDoneText(getSt())}`);
        }
      });
    }

    function objDDoneHTML(dNum) {
      if (dNum === 1) {
        return '<div class="paper-quote-light"><strong>老周的前公司離職備忘：</strong><br>原來老周因為算出遠期模型異常、擋到公司高層財路才被裁掉。裡面夾著一張<strong>舊券商風控規則表</strong>——今晚首失誤護連擊、失誤扣分減輕，搭路線 C 倍率更高。<div class="sticky-note">已經選了別條路線也沒關係：出擊前回到紅線軟木板，切入路線隨時可以改。</div></div>';
      }
      if (dNum === 2) {
        return '<div class="paper-quote-light"><strong>門邊的對話：</strong><br>小滿笑著把溫熱的麵餅放上桌：「今年麥子長得特別高卻細細的，風一吹就倒一片，大家都以為只是缺肥。」她留下了一張北港裝船清單的抄本（Day 3 查港務線索可用）。</div>';
      }
      if (dNum === 3) {
        return '<div class="paper-quote-light"><strong>黑市老電工：</strong><br>老電工幫地下室換上耐壓線圈，順手把改裝超頻腳本塞進牌盒 → <strong>已解鎖大牌 I 過載者（OVERDRIVE）</strong>！<div class="sticky-note">保險絲燒了別來找我，記得先接好地線。—— 老電工</div></div>';
      }
      if (dNum === 4) {
        return '<div class="paper-quote-light"><strong>與阿哲約定安全屋暗號：</strong><br>你替阿哲把通聯紀錄全部導向空轉假跳板，徹底抹除老周與小滿的個人痕跡，替今晚撤離穩住信念防線與夥伴安危。</div>';
      }
      if (dNum === 5) {
        return '<div class="paper-quote-light"><strong>安全屋門口的粗麥粥：</strong><br>小滿把溫熱的陶鍋與手抄時刻表交給你，順手把改裝節能腳本塞進牌盒 → <strong>已解鎖 XVIII 守燼人（EMBER）</strong>（若之前有信念動搖／斷線，也在此重新接回）。<div class="sticky-note">田裡撐不住的時候，我們都靠這招把備用電源壓到最省。—— 小滿</div></div>';
      }
      return '<div class="paper-quote-light"><strong>鐵道旁的濾芯與手電：</strong><br>小滿把淨水濾芯和防霧手電塞進你手裡 → <strong>已解鎖 XIV 洗禮者（CLEANSE）</strong>！<div class="sticky-note">天亮前能分掉一車是一車，別讓雜訊把眼睛糊住了。—— 小滿</div></div>';
    }

    function openObjD() {
      const st = getSt();
      if (st.completed) {
        openProp('<div class="real-paper"><h3 style="margin-top:0;">安全屋隨身卡匣</h3><p>阿哲塞進你背包的離線冷備份仍安穩躺著；那場破門突圍已經結束。</p></div>');
        return;
      }
      const dd = BA.story.getDayDef(st);
      const dNum = dd.day;
      if (st.done.objD) {
        openProp(`<div class="real-paper tilt-l"><h3 style="margin-top:0;">${DAY_UI[dNum].objDTag}（已完成）</h3>${objDDoneHTML(dNum)}</div>`);
        return;
      }
      if (st.power <= 1) {
        openProp('<div class="real-paper"><p>只剩最後 1 盞夜班燈泡，必須留給今晚的行動出擊。</p><button type="button" class="paper-btn-red" id="storyGoStrikeFromObjD">打開任務卷宗 →</button></div>');
        document.getElementById('storyGoStrikeFromObjD').onclick = openStrike;
        return;
      }

      if (dNum === 1) {
        openProp(`
          <div class="real-paper tilt-l">
            <h3>老周的加密便條（消耗 1 格時段）</h3>
            <p>「小鬼，別只顧著喝冷咖啡。這單成了，夠我們買三個月穩定電。——老周」</p>
            <p style="font-size:13px;">信封內頁印著殘缺金鑰前綴 <code>[ 8F-3A-?? ]</code>，點選與其吻合的破譯表頭：</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="paper-btn-ink" data-ok="false">表頭 A：4C-10-D2</button>
              <button type="button" class="paper-btn-ink" data-ok="true">表頭 B：8F-3A-9C</button>
            </div>
            <div id="storyObjDMsg"></div>
          </div>
        `);
        stage.querySelectorAll('[data-ok]').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (btn.dataset.ok === 'true') {
              const res = BA.story.performPrep(getSt(), 'objD');
              if (res.ok) {
                setSt(res.state);
                renderDesk();
                document.getElementById('storyObjDMsg').innerHTML = objDDoneHTML(1);
                stage.querySelectorAll('[data-ok]').forEach((b) => { b.disabled = true; });
              }
            } else {
              document.getElementById('storyObjDMsg').innerHTML = '<p style="color:var(--sd-red);font-size:12.5px;">金鑰前綴對不上，再看一次 8F-3A。</p>';
            }
          });
        });
      } else {
        if (dNum === 2) {
          openProp(`
            <div class="real-paper tilt-r">
              <h3>門口的一束早麥與紙條（消耗 1 格時段）</h3>
              <p>「聽阿哲說你們這幾天熬夜沒怎麼吃東西，順路帶了家裡剛割的早麥磨成麵餅放門口。方便的話晚點聊兩句？——小滿」</p>
              <button type="button" class="paper-btn-red" id="storyBtnObjDAction">花 1 格時段開門聊聊</button>
              <div id="storyObjDMsg"></div>
            </div>
          `);
        } else if (dNum === 3) {
          openProp(`
            <div class="real-paper tilt-l">
              <h3>黑市老電工的陶瓷保險絲與紙條（消耗 1 格時段）</h3>
              <p>「小鬼，你們地下室總閘快撐不住那些老電腦了。巷口電箱那邊我有門路，需要加壓拉滿的時候過來找我。——黑市老電工」</p>
              <button type="button" class="paper-btn-red" id="storyBtnObjDAction">花 1 格接好地線並換上耐壓線圈</button>
              <div id="storyObjDMsg"></div>
            </div>
          `);
        } else if (dNum === 4) {
          openProp(`
            <div class="real-paper tilt-r">
              <h3>阿哲的冷備份卡匣與小滿的皺紙條（消耗 1 格時段）</h3>
              <p>小滿：「北港今晚突然封了三條路，你們還好嗎？」／阿哲：「這顆冷備份先收好，我出去巷口拉假跳電把掃描引開！」</p>
              <button type="button" class="paper-btn-red" id="storyBtnObjDAction">花 1 格協助改寫假跳板並抹除同伴紀錄</button>
              <div id="storyObjDMsg"></div>
            </div>
          `);
        } else if (dNum === 5) {
          openProp(`
            <div class="real-paper tilt-l">
              <h3>安全屋門口的小滿與粗麥粥（消耗 1 格時段）</h3>
              <p>「大家都不信公網數字也沒關係。我從調度處抄來明晨三號線發車表——先把這碗熱粥喝完吧。」</p>
              <button type="button" class="paper-btn-red" id="storyBtnObjDAction">花 1 格開門接應小滿（解鎖 XVIII 守燼人／重連信念）</button>
              <div id="storyObjDMsg"></div>
            </div>
          `);
        } else {
          openProp(`
            <div class="real-paper tilt-r">
              <h3>小滿遞來的淨水濾芯與鐵道手電（消耗 1 格時段）</h3>
              <p>「三號道岔那邊全是灰和雜訊，拿著這組濾芯和濾光片——至少在天亮前把眼睛擦亮。」</p>
              <button type="button" class="paper-btn-red" id="storyBtnObjDAction">花 1 格整備鐵道裝備（解鎖 XIV 洗禮者）</button>
              <div id="storyObjDMsg"></div>
            </div>
          `);
        }
        const actionBtn = document.getElementById('storyBtnObjDAction');
        if (actionBtn) {
          actionBtn.onclick = (e) => {
            const res = BA.story.performPrep(getSt(), 'objD');
            if (res.ok) {
              setSt(res.state);
              renderDesk();
              e.currentTarget.disabled = true;
              document.getElementById('storyObjDMsg').innerHTML = objDDoneHTML(dNum);
            }
          };
        }
      }
    }

    function renderBeliefGridHTML(st) {
      return BELIEFS.map((b) => {
        const bs = BA.story.getBeliefState(st, b.id);
        const picked = st.beliefs.includes(b.id);
        const reinforced = !!st.flags['belief-reinforced:' + b.id];
        const badge = bs === 'broken'
          ? '<span class="belief-badge broken">斷線</span>'
          : bs === 'shaken'
            ? '<span class="belief-badge shaken">動搖</span>'
            : reinforced
              ? '<span class="belief-badge reinforced">強化</span>'
              : '';
        return `
          <button type="button" class="belief-chip ${picked ? 'picked' : ''} ${bs !== 'linked' ? bs : ''}" data-bid="${b.id}">
            <span class="belief-title"><strong>${b.name}</strong></span>${badge}（${b.token}）
            <div class="belief-fx">${b.effect}</div>
          </button>
        `;
      }).join('');
    }

    function bindBeliefPicker(containerId, feedbackId, onChanged) {
      const wrap = document.getElementById(containerId);
      const fb = feedbackId ? document.getElementById(feedbackId) : null;
      if (!wrap) return;
      wrap.querySelectorAll('.belief-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cur = getSt();
          const id = btn.dataset.bid;
          const bState = BA.story.getBeliefState(cur, id);
          if (bState === 'broken') {
            if (fb) fb.textContent = `「${BELIEFS.find((x) => x.id === id).name}」已在故事線斷線（保留紅筆劃線痕跡），暫時不能帶進故事對決（自由模式回憶宮殿不受影響）。`;
            return;
          }
          let nextList = cur.beliefs.slice();
          if (nextList.includes(id)) {
            if (nextList.length <= 1) {
              if (fb) fb.textContent = '故事對決至少須保留 1 條信念。';
              return;
            }
            nextList = nextList.filter((x) => x !== id);
          } else {
            if (nextList.length >= 2) nextList.shift();
            nextList.push(id);
          }
          const res = BA.story.pickBeliefs(cur, nextList);
          if (res.ok) {
            setSt(res.state);
            if (fb) fb.textContent = '';
            wrap.querySelectorAll('.belief-chip').forEach((x) => {
              x.classList.toggle('picked', res.state.beliefs.includes(x.dataset.bid));
            });
            if (onChanged) onChanged(res.state);
          } else if (fb && res.reason === 'belief-broken') {
            fb.textContent = '已斷線的信念無法在故事模式出戰。';
          }
        });
      });
    }

    function openNotebook() {
      const st = getSt();
      const relHtml = Object.entries(st.relationships)
        .map(([k, v]) => `<li><strong>${REL_LABELS[k] || k}</strong>：${v}</li>`)
        .join('');
      const cluesHtml = st.clues.length
        ? st.clues.map((cid) => `<li><strong>${CLUE_LABELS[cid] || cid}</strong>：${CLUE_TEXT[cid] || cid}</li>`).join('')
        : '<li style="color:#a49e8e;">尚未拉出線索</li>';
      const memHtml = st.memories.length
        ? st.memories.map((mid) => {
          const mn = st.memoryNotes[mid] || {};
          return `<div class="memory-card"><strong>記憶｜${mn.label || mid}</strong>：${mn.desc || ''}</div>`;
        }).join('')
        : '<div style="font-size:12.5px;color:#a49e8e;">尚未凝結特殊記憶節點</div>';
      const facHtml = st.unlockedFactions.map((fid) => `<li>${FACTION_LABELS[fid] || fid}</li>`).join('');
      const syn = BA.story.getRomanceSynergy(st);
      const bondKeys = Object.keys(st.bonds || {});
      const bondHtml = bondKeys.length
        ? bondKeys.map((bid) => {
          const b = st.bonds[bid];
          const typeLbl = b.type === 'romance' ? '感情線（並行）' : '線人';
          const status = b.type === 'informant' ? (b.cooled ? ' · <span style="color:#ff8a7a;">已降溫（需 2 格補救）</span>' : ' · 熱度正常') : '';
          return `<li><strong>${REL_LABELS[bid] || bid}</strong>［${typeLbl} Lv.${b.level}］${status}</li>`;
        }).join('')
        : '<li style="color:#a49e8e;">尚無下班羈絆紀錄（完成今晚對決後進入下班空檔）</li>';

      openProp(`
        <div class="real-leather">
          <h3 style="margin:0 0 6px 0;">心得筆記本（信念網・記憶・關係）</h3>
          <p style="margin:0 0 8px 0;font-size:13px;color:#d6c8ab;">關係節點與記憶支撐你的內心；點選 <strong>1～2 條未斷線信念</strong> 帶進今晚的節拍對決：</p>
          <div class="belief-grid" id="storyNbBeliefWrap">${renderBeliefGridHTML(st)}</div>
          <div id="storyBeliefFeedback" style="margin-top:6px;min-height:18px;font-size:12px;color:#f3dc79;"></div>
          <h4 style="margin:12px 0 4px 0;">記憶節點</h4>
          ${memHtml}
          <h4 style="margin:12px 0 6px 0;">雙軌羈絆與感情並行${syn.active ? '（★ 雙線感情加成已啟動）' : ''}</h4>
          <ul style="margin:0;padding-left:18px;font-size:13px;">${bondHtml}</ul>
          <h4 style="margin:12px 0 4px 0;">實體信物收藏</h4>
          ${renderKeepsakesHTML(st)}
          <h4 style="margin:12px 0 6px 0;">人物關係</h4>
          <ul style="margin:0;padding-left:18px;font-size:13px;">${relHtml}</ul>
          <h4 style="margin:12px 0 6px 0;">已釘線索</h4>
          <ul style="margin:0;padding-left:18px;font-size:13px;">${cluesHtml}</ul>
          <h4 style="margin:12px 0 6px 0;">可前往陣營</h4>
          <ul style="margin:0;padding-left:18px;font-size:13px;">${facHtml}</ul>
        </div>
      `);
      bindBeliefPicker('storyNbBeliefWrap', 'storyBeliefFeedback');
    }

    function openDeck() {
      const st = getSt();
      openProp(`
        <div class="real-leather" style="background:linear-gradient(135deg,#252320,#171614);border-color:#524b3f;">
          <h3 style="margin:0 0 6px 0;">牌組盒（行動手段庫）</h3>
          <p style="margin:0;font-size:13px;color:#cfc4ab;">目前可帶進節拍對決的手段與同伴交給你的腳本（共 ${st.deck.length} 張）：</p>
          <div class="deck-grid">
            ${st.deck.map((cid) => {
              const meta = CARD_META[cid] || { name: cid, art: 'assets/art/arcana-earth/fog.webp', defaultSource: '', effect: '' };
              const noteInfo = st.cardNotes[cid] || {};
              const source = noteInfo.source || meta.defaultSource;
              const note = noteInfo.note || meta.defaultNote;
              return `
                <div class="card-item">
                  <img class="card-art" src="${meta.art}" alt="${meta.name}">
                  <div>
                    <div style="font-size:11px;font-weight:800;color:#7a1d0c;">${source}</div>
                    <div style="font-weight:800;font-size:13.5px;margin:2px 0;">${meta.name}</div>
                    <div style="font-size:12px;line-height:1.4;">${meta.effect}</div>
                    ${note ? `<div class="sticky-note">${note}</div>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `);
    }

    function renderCompletionDialog(res) {
      const st = (res && res.state) || getSt();
      const out = (res && res.outcome) || st.outcomes['6'] || st.outcomes['4'] || 'S';
      const beliefSummary = BELIEFS
        .filter((b) => st.beliefs.includes(b.id) || st.beliefStates[b.id])
        .map((b) => {
          const sCode = BA.story.getBeliefState(st, b.id);
          return `${b.name}（${BA.story.BELIEF_STATE_LABELS[sCode] || sCode}）`;
        })
        .join('、');

      const epi = BA.story.buildFinaleEpilogue(st);
      const epiHtml = []
        .concat(epi.romanceLines.map((l) => `<div class="paper-quote-light" style="border-left-color:#c24b2c;">${l}</div>`))
        .concat(epi.synergyLine ? [`<div class="offduty-banner">${epi.synergyLine}</div>`] : [])
        .concat(epi.informantLines.map((l) => `<div class="paper-quote-light">${l}</div>`))
        .concat(epi.secretLine ? [`<div class="paper-quote-light" style="border-left-color:var(--sd-teal);">${epi.secretLine}</div>`] : [])
        .join('');

      openProp(`
        <div class="real-paper" id="storyAct1Summary">
          <h3 style="margin-top:0;">地球篇終章結算｜階段五「貢船」收束（${outcomeLabel(out)}）</h3>
          <div class="paper-quote-light">${(res && res.hook) || '北港三號地面道岔的對峙落幕——沒有人知道天上的球會不會合上。'}</div>
          ${epiHtml}
          <ul>
            <li><strong>同伴近況：</strong>阿哲：${st.relationships.azhe || ''} ／ 小滿：${st.relationships.xiaoman || ''}</li>
            <li><strong>記憶節點：</strong>${st.memoryNotes['tribute-dawn'] ? `「${st.memoryNotes['tribute-dawn'].label}」—— ${st.memoryNotes['tribute-dawn'].desc}` : '「北港黎明」'}</li>
            <li><strong>信念網狀態：</strong>${beliefSummary}</li>
            <li><strong>累計線索 / 牌組：</strong>${st.clues.length} 條線索 ｜ ${st.deck.length} 張大牌（${st.deck.join('、')}）</li>
          </ul>
          <h4 style="margin:10px 0 4px 0;">留存信物</h4>
          ${renderKeepsakesHTML(st)}
          <div class="unlock-banner">
            <div><strong>太陽系遠景已開放其他兩大陣營視角：</strong></div>
            <div>● <strong>戴森環（霓虹・工程控制室）</strong> ｜ ● <strong>月球大穹頂（靜謐・穹頂內室帳本）</strong></div>
          </div>
          <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;">
            <button type="button" class="paper-btn-red" id="storyOpenCosmosAct1">開啟太陽系遠景（前往戴森環／月球）</button>
            <button type="button" class="paper-btn-ink" id="storyOpenNbAfterD4">檢視心得筆記本（看記憶／關係／陣營）</button>
          </div>
        </div>
      `);
      document.getElementById('storyOpenCosmosAct1').onclick = () => {
        closeProp();
        if (opts.onOpenCosmos) opts.onOpenCosmos();
      };
      document.getElementById('storyOpenNbAfterD4').onclick = openNotebook;
    }

    function openStrikePrep() {
      const st = getSt();
      const dd = BA.story.getDayDef(st);
      const dui = DAY_UI[dd.day];
      const tacticKey = st.tacticId || 'A';
      const tactic = dd.tactics[tacticKey];
      const mp = BA.story.buildMatchParams(st, { seed: 100 + dd.day });
      const b = (mp.meta && mp.meta.bondSupport) || {};
      const tl = (mp.growth && mp.growth.talent) || {};
      const bondParts = [];
      if (b.energyBonus) bondParts.push(`起始能量 +${b.energyBonus}`);
      if (tl.controlResistPct) bondParts.push(`控制抗性 +${Math.round(tl.controlResistPct * 100)}%`);
      if (b.rhythmWinBonusMs) bondParts.push(`節奏判定 +${b.rhythmWinBonusMs}ms`);
      if (b.synergyActive || tl.comboGuard) bondParts.push('雙線感情護盾（開局防斷一次）');
      const bondLine = bondParts.length
        ? `<br><strong style="color:#b84c14;">★ 休班羈絆支援已生效：</strong>${bondParts.join('、')}`
        : '';
      const energyNote = mp.energy > 40 ? '（已含籌備與羈絆加成）' : '';

      openProp(`
        <div class="real-dossier">
          <div class="dossier-inner">
            <h3 style="margin:0 0 8px 0;">任務卷宗｜Day ${dd.day}：${dd.title}</h3>
            <div class="paper-quote-light" style="margin-top:0;">
              <strong>行動卡帶 BGM：</strong>${songLine(mp, dui.bgmName)}<br>
              <strong>面對對手（NOVA）：</strong>${dd.novaRole}<br>
              <strong>切入路線：</strong>${tactic.title}（${tactic.desc.replace(/。$/, '')}）${bondLine}
            </div>
            <div class="param-strip" id="storyParamStrip">
              <div><strong>行動狀態預覽：</strong></div>
              <div>起始能量：${mp.energy}${energyNote} ｜ 踩拍窗：±${mp.rhythm ? mp.rhythm.winMs : 120} ms ｜ NOVA 防線：${novaGuardLabel(mp.ai.skill)}</div>
              <div>桌面／路線增益：${formatTalents(mp.growth)}</div>
              <div>出戰卡組：${cardNamesOf(mp.loadout)} ｜ 出戰信念：<span id="storyPrepPetsLabel">${beliefNamesOf(mp.pets)}</span></div>
            </div>
            <p style="margin:10px 0 4px 0;"><strong>攜帶 1～2 條信念（可點選切換）：</strong></p>
            <div class="belief-grid" id="storyPrepBeliefWrap">${renderBeliefGridHTML(st)}</div>
            <div id="storyPrepBeliefFeedback" style="margin-top:5px;min-height:16px;font-size:12px;color:var(--sd-red);"></div>
            <div class="launch-row">
              <button type="button" class="paper-btn-red" id="storyLaunchMatch">展開行動 · 進入節奏對決</button>
              <button type="button" class="paper-btn-ink" id="storyCancelStrike">先回桌面調整</button>
            </div>
          </div>
        </div>
      `);
      // 通話卡要等 dialog 開著才播：原生 modal 在 top layer，卡片要掛進 dialog 才不會被遮罩蓋住（#5）
      if (opts.onStrikePrep) opts.onStrikePrep(getSt());
      bindBeliefPicker('storyPrepBeliefWrap', 'storyPrepBeliefFeedback', (nextSt) => {
        const updatedMp = BA.story.buildMatchParams(nextSt, { seed: 100 + dd.day });
        const lbl = document.getElementById('storyPrepPetsLabel');
        if (lbl && updatedMp) lbl.textContent = beliefNamesOf(updatedMp.pets);
      });
      document.getElementById('storyCancelStrike').onclick = closeProp;
      document.getElementById('storyLaunchMatch').onclick = () => {
        // 沒做過教學 1：先由阿哲的紙條勸去練手（試玩 2026-12-09：第一印象是被丟進對局的挫折）
        if (opts.needsTutorial && opts.needsTutorial()) { openTutorialNudge(); return; }
        const latest = getSt();
        closeProp();
        if (opts.onLaunchMatch) opts.onLaunchMatch(latest);
      };
    }

    function openTutorialNudge() {
      const T = (k) => (BA.t ? BA.t(k) : k);
      openProp(`
        <div class="real-paper tilt-l" id="storyNudge" style="max-width:520px;margin:0 auto;">
          <h3 style="margin-top:0;">${T('story.nudge.title')}</h3>
          <div class="sticky-note">${T('story.nudge.body')}</div>
          <div style="display:flex;gap:10px;margin-top:12px;flex-wrap:wrap;">
            <button type="button" class="paper-btn-red" id="storyNudgeGo">${T('story.nudge.go')}</button>
            <button type="button" class="paper-btn-ink" id="storyNudgeSkip">${T('story.nudge.skip')}</button>
          </div>
        </div>
      `);
      document.getElementById('storyNudgeGo').onclick = () => {
        closeProp();
        if (opts.onGoTutorial) opts.onGoTutorial();
      };
      document.getElementById('storyNudgeSkip').onclick = () => {
        if (opts.onSkipTutorial) opts.onSkipTutorial();
        closeProp();
        if (opts.onLaunchMatch) opts.onLaunchMatch(getSt());
      };
    }

    function openStrike() {
      const st = getSt();
      if (st.completed) {
        renderCompletionDialog({ state: st, outcome: st.outcomes['4'] || 'S' });
        return;
      }
      const chk = BA.story.strikeCheck(st);
      if (!chk.ok && chk.reason === 'need-compare') {
        openProp('<div class="real-dossier"><div class="dossier-inner"><h3 style="margin-top:0;">尚未鎖定目標節點</h3><p>先攤開桌上的兩份明細表，用紅筆比對出異常關聯再出發。</p><button type="button" class="paper-btn-red" id="storyGoDualS">攤開兩份明細表</button></div></div>');
        document.getElementById('storyGoDualS').onclick = openDualPapers;
        return;
      }
      if (!chk.ok) {
        openProp('<div class="real-dossier"><div class="dossier-inner"><p>夜班燈泡已全熄，無法直接出擊。</p><button type="button" class="paper-btn-red" id="storyResetNightPower">重整今晚時段（恢復 3 盞燈泡）</button></div></div>');
        document.getElementById('storyResetNightPower').onclick = () => {
          const cur = getSt();
          const ddNow = BA.story.getDayDef(cur);
          cur.power = (ddNow && ddNow.powerMax) || 3;
          cur.done = { radio: false, objD: false, crt: false };
          setSt(cur);
          renderDesk();
          closeProp();
        };
        return;
      }
      if (chk.sparePower > 0) {
        const pending = chk.remainingPrep.map((x) => x.label);
        openProp(`
          <div class="real-dossier">
            <div class="dossier-inner">
              <h3 style="margin-top:0;">確定現在就出發嗎？</h3>
              <p>目前還有 <strong>${st.power} 盞</strong>夜班燈泡，現在出擊會直接結束今晚並略過剩餘 <strong>${chk.sparePower} 格</strong>籌備時間。</p>
              ${pending.length ? `<p>桌上還有還沒處理的事：<strong>${pending.join('、')}</strong>。</p>` : ''}
              <div style="display:flex;gap:10px;margin-top:12px;">
                <button type="button" class="paper-btn-ink" id="storyBackPrep">先回去籌備</button>
                <button type="button" class="paper-btn-red" id="storyForceStrike">照樣現在出擊</button>
              </div>
            </div>
          </div>
        `);
        document.getElementById('storyBackPrep').onclick = closeProp;
        document.getElementById('storyForceStrike').onclick = openStrikePrep;
      } else {
        openStrikePrep();
      }
    }

    function openOffDuty(afterResult) {
      const st = getSt();
      if (st.phase !== 'offduty' || st.completed) return;
      const dd = BA.story.getDayDef(st);
      const dNum = dd ? dd.day : st.day;
      const bCap = (dd && dd.bondApCap) || 3;
      const out = (afterResult && afterResult.outcome) || st.outcomes[String(dNum)] || '';
      const syn = BA.story.getRomanceSynergy(st);
      // 任務退件（C）時，有 ifFailed 的空檔改用失敗版台詞（例：小滿不該說「第一桶金進帳」）
      const offMap = {};
      Object.entries((dd && dd.offDuty) || {}).forEach(([k, a]) => { offMap[k] = (out === 'C' && a.ifFailed) ? { ...a, ...a.ifFailed } : a; });
      const res = afterResult && afterResult.res;

      const bonusBadge = out === 'S' ? ' <span style="color:#b84c14;font-weight:800;">（含 S 評價俐落收工 +1 格）</span>' : '';
      const hookHtml = (res && (res.hook || res.alertNote)) ? `<div class="paper-quote-light">${[res.hook, res.alertNote].filter(Boolean).join('<br>')}</div>` : '';
      const cardHtml = (res && res.unlockedCard) ? `<div class="paper-quote-light" style="border-left-color:var(--sd-teal);"><strong>獲得新手段：</strong><strong>${res.unlockedCard.id}</strong>——<em>「${res.unlockedCard.note}」</em></div>` : '';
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
          ? `<img class="offduty-avatar" src="assets/art/portraits/${npcId}.webp" alt="${REL_LABELS[npcId] || npcId}">`
          : '<div class="offduty-wave-icon">12ms</div>';
        return `<button type="button" class="offduty-card ${done ? 'done' : ''} ${cooled ? 'cooled' : ''}" data-offid="${aid}" ${done ? 'disabled' : ''}>
          <div class="offduty-card-inner">
            ${thumbHtml}
            <div style="flex:1;min-width:0;">
              <div><span class="bond-pill ${pillCls}">${pillTxt}${lvTxt}</span><strong style="float:right;font-size:11.5px;">${statusTxt}</strong></div>
              <div style="font-weight:800;margin:4px 0;">${act.title}</div>
              <div style="font-size:12px;color:#4a4337;">${act.summary}</div>
            </div>
          </div>
        </button>`;
      }).join('');

      const nextNum = dNum < 6 ? dNum + 1 : null;
      openProp(`
        <div class="real-paper" id="storyOffDutyPanel">
          <h3 style="margin-top:0;">DAY ${dNum} 下班空檔｜剩餘 <span id="storyOffDutyAp">${st.bondAp}</span>/${bCap} 格${bonusBadge}</h3>
          ${hookHtml}${cardHtml}${synHtml}
          <div style="font-size:13px;color:#4a4337;">點選人物進入互動場景（多線並行不互搶）；點選暗藏線可校準示波器波形。</div>
          <div class="offduty-grid" id="storyOffDutyGrid">${cardsHtml}</div>
          <div id="storyOffDutyFeedback" style="min-height:20px;"></div>
          <div style="margin-top:12px;display:flex;justify-content:flex-end;">
            <button type="button" class="paper-btn-red" id="storyEndOffDuty">${nextNum ? `結束下班空檔 → 進入 Day ${nextNum}` : '結束下班空檔 → 檢視第一幕結算'}</button>
          </div>
        </div>
      `);

      function openVnScene(aid, act) {
        const cur = getSt();
        const npcId = act.npcId;
        const b = npcId && cur.bonds && cur.bonds[npcId];
        const cost = BA.story.getBondCost(cur, npcId, act.cost == null ? 1 : act.cost);
        if (cur.bondAp < cost) {
          const fb = document.getElementById('storyOffDutyFeedback');
          if (fb) fb.innerHTML = `<div class="paper-quote-light">空檔不足（需要 ${cost} 格）。可結束今晚前往下一天。</div>`;
          return;
        }
        const VN_CHOICES_BY_NPC = {
          xiaoman: [
            { label: '「先別急著收，這碗熱湯趁熱喝完再談明天的事。」', reply: '小滿耳尖微紅，把圍裙袖口往下拉了拉：「真是的，每次都是你先塞吃的給我……那今晚的帳，明天再算吧。」' },
            { label: '「麥田的事我也在查了，別一個人硬扛著。」', reply: '她指尖攥緊衣角裡的冬麥穗，眼神軟了下來：「……謝謝你沒把我當成只會操心家裡的小女孩。」' },
          ],
          linwei: [
            { label: '「這段底噪我收下了，換我點一首妳想放的歌。」', reply: '林微挑眉笑了一聲，順手把耳機另一邊掛回你耳畔：「算你有眼光，這卷雙面錄音帶的 B 面我只留給這間鐵皮屋。」' },
            { label: '「風聲越緊越要守住頻段，我會盯緊網管那頭。」', reply: '她手指輕敲推桿：「別只留一段錄音給我——明晚下班，記得上來聽我把收尾的雜訊洗乾淨。」' },
          ],
          laozhou: [
            { label: '「曲線不會說謊，這份舊帳我會替你盯到最後。」', reply: '老周推了推鼻樑上的玳瑁眼鏡，嘴角難得露出一絲笑意：「很好，只要還有人看得出那 12 毫秒的貓膩，我這把老骨頭就還沒白費。」' },
            { label: '「最近別跑太勤，茶我帶來了，你先顧好自己。」', reply: '他把茶包壓進馬克杯裡，低聲嘆了口氣：「這世道難得還有人記得來陪老頭子對帳……明晚後門的參數我再幫你壓低一成。」' },
          ],
        };
        const choices = VN_CHOICES_BY_NPC[npcId] || [
          { label: '「今晚先不聊案子，我也想多聽聽你的事。」', reply: '對方微微點頭，神情明顯放鬆了些：「那這段空檔，就留給我們自己吧。」' },
          { label: '「這陣子辛苦了，有我在後面撐著。」', reply: '對方把話記進心裡：「有你這句準話，明晚的仗就好打多了。」' },
        ];
        const initPortrait = (b && b.cooled)
          ? `assets/art/portraits/${npcId}-tense.webp`
          : `assets/art/portraits/${npcId}.webp`;
        openProp(`
          <div class="real-paper" id="storyVnScene">
            <div class="vn-stage">
              <div>
                <img class="vn-portrait" id="storyVnPortrait" src="${initPortrait}" alt="${REL_LABELS[npcId] || npcId}">
                <div id="storyVnMeta" style="margin-top:6px;font-size:12px;text-align:center;color:#4a4337;"><strong>${REL_LABELS[npcId] || npcId}</strong>${b ? ` · Lv.${b.level}` : ''}</div>
              </div>
              <div>
                <h3 style="margin-top:0;">${act.title}（消耗 ${cost} 格）</h3>
                <div style="font-size:12.5px;color:#4a4337;">${act.summary}</div>
                <div class="paper-quote-light">${act.dialogue}</div>
                <div class="vn-choices" id="storyVnChoices">
                  ${choices.map((c, idx) => `<button type="button" class="vn-choice-btn" data-choice="${idx}">${c.label}</button>`).join('')}
                </div>
                <div id="storyVnPreBackWrap" style="margin-top:8px;"><button type="button" class="paper-btn-ink" id="storyVnBackBefore">← 返回下班總覽</button></div>
                <div id="storyVnOutcome" style="margin-top:10px;"></div>
              </div>
            </div>
          </div>
        `);
        const backBefore = document.getElementById('storyVnBackBefore');
        if (backBefore) backBefore.onclick = () => openOffDuty(null);
        stage.querySelectorAll('.vn-choice-btn').forEach((cbtn) => {
          cbtn.onclick = () => {
            const idx = Number(cbtn.dataset.choice);
            const r = BA.story.performOffDuty(getSt(), aid);
            if (!r.ok) return;
            const preBackWrap = document.getElementById('storyVnPreBackWrap');
            if (preBackWrap) preBackWrap.style.display = 'none';
            setSt(r.state);
            renderDesk();
            const newSyn = BA.story.getRomanceSynergy(r.state);
            const recNote = r.bondChange && r.bondChange.recoveredFromCooling ? '<div><strong>★ 線人關係已回暖！</strong></div>' : '';
            const synNote = newSyn.active ? '<div><strong>★ 雙線感情加成已啟動！</strong></div>' : '';
            const lvNote = r.bondChange ? `<div>目前羈絆等級：<strong>Lv.${r.bondChange.toLevel}</strong>（剩餘 ${r.state.bondAp} 格）</div>` : '';
            const expr = idx === 0 ? 'warm' : (act.bondType === 'romance' ? 'close' : 'warm');
            const pImg = document.getElementById('storyVnPortrait');
            if (pImg) {
              pImg.src = `assets/art/portraits/${npcId}-${expr}.webp`;
              pImg.classList.remove('is-react');
              void pImg.offsetWidth;
              pImg.classList.add('is-react');
            }
            const ks = KEEPSAKES[npcId];
            const newLv = (r.bondChange && r.bondChange.toLevel) || (r.state.bonds && r.state.bonds[npcId] && r.state.bonds[npcId].level) || 0;
            const ksHtml = ks
              ? (newLv >= 2
                ? `<div class="keepsake-card" style="margin-top:8px;"><img class="keepsake-img" src="${ks.img}" alt="${ks.title}"><div><div style="font-weight:800;font-size:12px;">信物留存｜${ks.title}</div><div style="font-size:11.5px;">${ks.desc}</div></div></div>`
                : '<div style="margin-top:8px;font-size:11.5px;opacity:0.75;">（羈絆達 Lv.2 將解鎖實體信物收藏）</div>')
              : '';
            const metaEl = document.getElementById('storyVnMeta');
            if (metaEl && r.bondChange) metaEl.innerHTML = `<strong>${REL_LABELS[npcId] || npcId}</strong> · Lv.${r.bondChange.toLevel}`;
            const choicesWrap = document.getElementById('storyVnChoices');
            if (choicesWrap) choicesWrap.style.display = 'none';
            document.getElementById('storyVnOutcome').innerHTML = `
              <div class="paper-quote-light" style="border-left-color:#c24b2c;">
                <div>${choices[idx].reply}</div>
                ${lvNote}${recNote}${synNote}
              </div>
              ${ksHtml}
              <div style="margin-top:12px;">
                <button type="button" class="paper-btn-red" id="storyVnReturn">返回下班空檔 →</button>
              </div>
            `;
            document.getElementById('storyVnReturn').onclick = () => openOffDuty(null);
          };
        });
      }

      function openSecretWave(aid, act) {
        const cur = getSt();
        const cost = act.cost == null ? 1 : act.cost;
        if (cur.bondAp < cost) {
          const fb = document.getElementById('storyOffDutyFeedback');
          if (fb) fb.innerHTML = `<div class="paper-quote-light">空檔不足（需要 ${cost} 格）。可結束今晚前往下一天。</div>`;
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
        openProp(`
          <div class="real-paper" id="storySecretWave">
            <h3 style="margin-top:0;">${act.title}（示波器相位對齊・消耗 ${cost} 格）</h3>
            <p style="font-size:13px;margin:0 0 8px 0;">左右拖曳下方的相位滑桿，將「實測封包波（琥珀）」與「基準波（青綠）」誤差對齊至 <strong>±2 ms 以內</strong>：</p>
            <div class="wave-scope-box">
              <svg class="wave-scope-svg" viewBox="0 0 420 110" preserveAspectRatio="none">
                <path d="${wavePath(0)}" fill="none" stroke="#37e8ff" stroke-width="2" opacity="0.65"/>
                <path id="storyWaveUser" d="${wavePath(18)}" fill="none" stroke="#ffaa3b" stroke-width="2.5"/>
              </svg>
              <div style="display:flex;justify-content:space-between;font-family:monospace;font-size:12px;margin-top:6px;">
                <span>基準目標：0 ms</span>
                <span id="storyWaveErr" style="color:#ffaa3b;">目前誤差：+18 ms</span>
              </div>
              <input type="range" id="storyWaveSlider" min="-30" max="30" step="1" value="18" style="width:100%;margin-top:8px;accent-color:#37e8ff;">
            </div>
            <div id="storySecretOutcome"></div>
          </div>
        `);
        const sl = document.getElementById('storyWaveSlider');
        const userWave = document.getElementById('storyWaveUser');
        const errLbl = document.getElementById('storyWaveErr');
        let solved = false;
        sl.oninput = () => {
          if (solved) return;
          const off = Number(sl.value);
          userWave.setAttribute('d', wavePath(off));
          errLbl.textContent = `目前誤差：${off >= 0 ? '+' : ''}${off} ms`;
          if (Math.abs(off) <= 2) {
            solved = true;
            sl.disabled = true;
            userWave.setAttribute('stroke', '#37e8ff');
            errLbl.style.color = '#37e8ff';
            errLbl.textContent = '相位同步鎖定（±2 ms）！';
            const r = BA.story.performOffDuty(getSt(), aid);
            if (r.ok) {
              setSt(r.state);
              renderDesk();
            }
            document.getElementById('storySecretOutcome').innerHTML = `
              <div class="paper-quote-light" style="border-left-color:var(--sd-teal);">
                <div>${act.dialogue}</div>
                ${act.secretClue ? `<div style="margin-top:4px;"><strong>已寫入暗線紀錄：</strong>${act.title || '暗線密錄'}</div>` : ''}
              </div>
              <div style="margin-top:12px;">
                <button type="button" class="paper-btn-red" id="storySecretReturn">返回下班空檔 →</button>
              </div>
            `;
            document.getElementById('storySecretReturn').onclick = () => openOffDuty(null);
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

      document.getElementById('storyEndOffDuty').onclick = () => {
        const endRes = BA.story.endOffDuty(getSt());
        if (!endRes.ok) return;
        setSt(endRes.state);
        renderDesk();
        if (endRes.completed) {
          renderCompletionDialog({ state: endRes.state, outcome: endRes.state.outcomes['6'] || 'S' });
        } else {
          const coolNote = endRes.cooledBonds && endRes.cooledBonds.length
            ? `<div class="paper-quote-light" style="border-left-color:#b33838;"><strong>線人降溫提醒：</strong>${endRes.cooledBonds.map((id) => REL_LABELS[id] || id).join('、')} 因多日未聯絡已降溫，下次聯絡需花 2 格補救。</div>`
            : '';
          const nextDd = BA.story.getDayDef(endRes.state);
          const nextDui = DAY_UI[endRes.nextDay];
          openProp(`
            <div class="real-paper" id="storyMorningHook">
              <h3 style="margin-top:0;">DAY ${endRes.nextDay} 清晨｜承接 Day ${dNum}</h3>
              ${coolNote}
              <p><strong>${nextDd.title}</strong>｜夜班時段恢復完整 <strong>${endRes.state.power}/${nextDd.powerMax || 3} 格</strong>｜外界警戒：<strong>${BA.story.ALERT_LABELS[endRes.state.alert]}</strong>。</p>
              <p style="font-size:13px;">桌上已擺上《${nextDui.docATag}》與《${nextDui.docBTag}》。</p>
              <button type="button" class="paper-btn-red" id="storyStartNextDay">進入 Day ${endRes.nextDay} 桌面</button>
            </div>
          `);
          dlg.addEventListener('close', () => { if (opts.onDayDesk) opts.onDayDesk(getSt()); }, { once: true });
          document.getElementById('storyStartNextDay').onclick = closeProp;
        }
      };
    }

    function showAfterResult(afterResult) {
      if (!afterResult || !afterResult.res || !afterResult.res.ok) return;
      const res = afterResult.res;
      const st = res.state || getSt();
      if (st.phase === 'offduty' && !st.completed) {
        openOffDuty(afterResult);
        return;
      }
      const out = afterResult.outcome || res.outcome || 'S';
      const prevDay = (afterResult.meta && afterResult.meta.day) || (res.nextDay ? res.nextDay - 1 : 4);

      if (res.nextDay) {
        const nextDd = BA.story.getDayDef(st);
        const nextDui = DAY_UI[res.nextDay];
        const cardBlock = res.unlockedCard
          ? `<div class="paper-quote-light" style="border-left-color:var(--sd-teal);"><strong>獲得新手段：</strong><strong>${res.unlockedCard.id}</strong>——<em>「${res.unlockedCard.note}」</em></div>`
          : '';
        const unlockBlock = (res.unlockedFactions && res.unlockedFactions.length)
          ? `<div class="unlock-banner"><div><strong>太陽系遠景正式解鎖新陣營：</strong>戴森環（霓虹）與月球（靜謐）現已點亮！你可隨時切往其他陣營，或繼續留在地球安全屋推進階段四「公開」。</div><div style="margin-top:8px;"><button type="button" class="paper-btn-ink" id="storyMorningCosmos">開啟太陽系遠景</button></div></div>`
          : '';
        openProp(`
          <div class="real-paper" id="storyMorningHook">
            <h3 style="margin-top:0;">DAY ${res.nextDay} 清晨｜承接 Day ${prevDay}：${outcomeLabel(out)}</h3>
            <div class="paper-quote-light">${res.hook || ''}</div>
            ${cardBlock}
            ${unlockBlock}
            <p><strong>${nextDd.title}</strong>｜夜班時段恢復完整 <strong>${st.power}/${nextDd.powerMax || 3} 格</strong>｜外界警戒：<strong>${BA.story.ALERT_LABELS[st.alert]}</strong>。</p>
            <p style="font-size:13px;">桌上已擺上《${nextDui.docATag}》與《${nextDui.docBTag}》。</p>
            <button type="button" class="paper-btn-red" id="storyStartNextDay">進入 Day ${res.nextDay} 桌面</button>
          </div>
        `);
        let goingCosmos = false;
        dlg.addEventListener('close', () => { if (!goingCosmos && opts.onDayDesk) opts.onDayDesk(getSt()); }, { once: true });
        const morningCosmosBtn = document.getElementById('storyMorningCosmos');
        if (morningCosmosBtn) {
          morningCosmosBtn.onclick = () => {
            goingCosmos = true;
            closeProp();
            if (opts.onOpenCosmos) opts.onOpenCosmos();
          };
        }
        document.getElementById('storyStartNextDay').onclick = closeProp;
      } else {
        renderCompletionDialog({ state: st, outcome: out, hook: res.hook });
      }
    }

    document.getElementById('storyDeskBack').addEventListener('click', () => {
      closeProp();
      if (opts.onBack) opts.onBack();
    });
    document.getElementById('storyDeskCosmos').addEventListener('click', () => {
      closeProp();
      if (opts.onOpenCosmos) opts.onOpenCosmos();
    });
    const swRing = document.getElementById('storySwitchRing');
    if (swRing) {
      swRing.addEventListener('click', () => {
        closeProp();
        if (opts.onSwitchFaction) opts.onSwitchFaction('ring');
      });
    }
    const swMoon = document.getElementById('storySwitchMoon');
    if (swMoon) {
      swMoon.addEventListener('click', () => {
        closeProp();
        if (opts.onSwitchFaction) opts.onSwitchFaction('moon');
      });
    }
    document.getElementById('storyHsDocA').addEventListener('click', openDualPapers);
    document.getElementById('storyHsDocB').addEventListener('click', openDualPapers);
    document.getElementById('storyHsCork').addEventListener('click', openCorkboard);
    document.getElementById('storyHsRadio').addEventListener('click', openRadio);
    document.getElementById('storyHsCrt').addEventListener('click', openCrt);
    document.getElementById('storyHsObjD').addEventListener('click', openObjD);
    document.getElementById('storyHsNotebook').addEventListener('click', openNotebook);
    document.getElementById('storyHsDeck').addEventListener('click', openDeck);
    document.getElementById('storyHsStrike').addEventListener('click', openStrike);

    return {
      render(renderOpts) {
        ui = { selL: null, selR: null, pinL: false, pinR: false };
        renderDesk();
        if (renderOpts && renderOpts.afterResult) {
          showAfterResult(renderOpts.afterResult);
        } else if (getSt().phase === 'offduty' && !getSt().completed) {
          openOffDuty(null);
        }
      },
      closeDialog: closeProp,
      isDialogOpen: () => dlg.open,
    };
  }

  BA.storyUi = { create };
})();
