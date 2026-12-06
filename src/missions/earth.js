// Beat Attack — 地球篇（躁動・地下駭客據點）故事任務資料（Day 1–2）。
// 依循 docs/design/earth-day1-prototype.md、earth-day2-prototype.md、factions-roster-and-cards.md、w30-faction-base-design.md。
// UMD：瀏覽器掛到 globalThis.BA.MISSIONS.earth；Node 以 module.exports 匯出 BA。不碰規則與 cfgHash。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  BA.MISSIONS = BA.MISSIONS || {};

  BA.MISSIONS.earth = {
    faction: 'earth',
    theme: 'dystopia',
    initialDeck: ['FORESIGHT', 'FOG', 'ABSORB'],
    initialBeliefs: ['LUME', 'NOCT'],
    initialRelationships: {
      laozhou: '委託合作・帶著期貨明細找上門',
      azhe: '老夥伴・在短波頻道留了暗語',
    },
    days: [
      {
        day: 1,
        id: 'earth-d1',
        title: '潛入券商清算節點',
        chartId: null, // 遵守 world-factions.md §7：待製作人聽歌指定，不硬套未試聽曲目
        novaLevel: 'normal',
        novaRole: '券商夜間動態防火牆與清算掃描程序',
        powerMax: 3,
        clue: {
          id: 'C-01',
          text: 'HX-09 每次掃貨大單，都故意卡在北港電磁投射港高壓抽電降載的 03:00–03:20 二十分鐘內進場。',
        },
        // 轉譯數值均標記【推測】待真人試玩校正；一律透過開局參數注入既有引擎接口，不動 src/engine/ 與 cfgHash。
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜低風險穩健',
            title: '順著降載盲區潛入',
            desc: '判定容錯較高、不易推高外界警戒，適合穩拿 S/A 完整開戶資料。',
            rhythmWinBonusMs: 30, // 【推測】放寬踩拍／長按窗口（ms）
            aiCastMult: 0.85,     // 【推測】NOVA 施法頻率倍率
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜風險換情報',
            title: '硬切北港調度端',
            desc: '外界警戒必定上升，但通關後可額外帶回一份港口貨運線索。',
            aiSkillDelta: 0.03,   // 【推測】NOVA 出手命中微幅提高
            forceAlertUp: 1,
            extraClue: {
              id: 'port-cargo-d1',
              text: '北港電磁質量投射港的夜間高壓彈射與貨運調度疑似替同一批離岸帳戶讓路。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜高難拚分',
            title: '在報價端反設陷阱',
            desc: '對手節拍攻勢更兇，但連擊得分倍率暴漲（搭老周規則表更強）。',
            aiSkillDelta: 0.05,    // 【推測】
            aiCastMult: 1.2,       // 【推測】
            novaOnBeatDelta: 0.08, // 【推測】NOVA 踩拍壓迫提高
            talent: { flowMult: 0.25 }, // 【推測】玩家最高層得分倍率 +25%
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '短波收音機（85–90 MHz）',
            cost: 1,
            energyBonus: 20, // 【推測】開局緩衝能量 +20（40→60）
            talent: { ironWall: true }, // 【推測】每段開頭自動擋掉 NOVA 首次干擾
            relationship: { azhe: '信賴上升・今晚提供跳頻緩衝' },
            unlockFlag: 'azhe-hop-tip',
          },
          objD: {
            id: 'objD',
            label: '解碼精算師便條',
            cost: 1,
            rhythmWinBonusMs: 20, // 【推測】加分窗／容錯再放寬
            talent: { comboGuard: true, wrongPenaltyPct: 0.25 }, // 【推測】每段首失誤護連擊、失誤扣分 -25%
            synergyWithC: { flowMult: 0.15 }, // 【推測】搭路線 C 額外倍率加成
            unlockFlag: 'laozhou-rule-table',
            relationship: { laozhou: '信賴上升・留下舊券商風控規則表' },
          },
          crt: {
            id: 'crt',
            label: '預先掃描券商防火牆',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】受控持續時間 -25%
            aiCastMult: 0.9, // 【推測】略降 NOVA 干擾頻率
            alertProtect: 1,
            unlockFlag: 'firewall-sniff-d1',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《完整 HX-09 開戶資料》',
            morningNote: '老周一大早提著兩杯熱騰騰的合成豆漿配真麥烤餅衝進地下室慶功：「趁還沒漲成奢侈品，最後一次吃真麵粉！」',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《半數塗黑的開戶殘頁》',
            morningNote: '老周看著塗黑一半的開戶殘頁嘆氣，掰了半塊冷烤餅給你：「至少摸到門邊了，今天我們再把另外兩家補齊。」',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《券商異常連線警告截圖》',
            morningNote: '昨晚差點被斷網，阿哲連夜幫你換了一張備用網卡；老周改從港口公開物流端拉回一份貨運提單，一樣指向那組神秘代碼！',
          },
        },
      },
      {
        day: 2,
        id: 'earth-d2',
        title: '潛入 L.C. 外包採購清算代理',
        chartId: null, // 待製作人聽歌指定
        novaLevel: 'normal',
        novaRole: 'L.C. 外包代理的加密帳務驗證系統',
        powerMax: 3,
        clue: {
          id: 'C-02',
          text: 'HX-09 背後不是普通期貨炒家，而是掛在公糧與特約外包名下的採購白手套（ADDR-44B / L.C.）。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜低風險穩健',
            title: '沿用公糧遠期交割分流庫切入',
            desc: '穩健低警戒、判定容錯較高，穩穩帶回外包採購總表。',
            rhythmWinBonusMs: 30, // 【推測】
            aiCastMult: 0.85,     // 【推測】
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜風險換情報',
            title: '直闖 L.C. 離岸匯款總帳',
            desc: '外界警戒上升，但通關額外帶回一份高軌道貨運關聯註記。',
            aiSkillDelta: 0.03,   // 【推測】
            forceAlertUp: 1,
            extraClue: {
              id: 'high-orbit-tag-d2',
              text: 'L.C. 離岸匯款總帳附帶北港高軌道貨運優先額度關聯註記。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜高難拚分',
            title: '干擾清算代理驗證拍點',
            desc: '節拍攻勢密集度提升，但連擊倍率暴漲（搭配 XV 替身收益極高）。',
            aiSkillDelta: 0.05,    // 【推測】
            aiCastMult: 1.2,       // 【推測】
            novaOnBeatDelta: 0.08, // 【推測】
            talent: { flowMult: 0.25 }, // 【推測】
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '短波收音機（90–95 MHz）',
            cost: 1,
            unlockCard: {
              id: 'DECOY',
              source: '阿哲交付',
              note: '這套誘餌腳本我幫你把反射延遲壓到 12 毫秒了，碰到掃描牆就丟出去別客氣。—— 阿哲',
            },
            unlockFlag: 'm3-loan-rumor',
          },
          objD: {
            id: 'objD',
            label: '接見小滿（早麥與紙條）',
            cost: 1,
            relationship: { xiaoman: '初識建立・送來早麥烤餅與港口抄單' },
            unlockFlag: 'xiaoman-port-list',
          },
          crt: {
            id: 'crt',
            label: '交叉追蹤 ADDR-44B 離岸金流',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】
            aiCastMult: 0.9, // 【推測】
            alertProtect: 1,
            unlockFlag: 'shells-unredacted',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《完整外包採購清單》',
            nextHook: '你帶回《完整外包採購清單》！老周第一次收起玩笑：「等一下……買糧的人和往天上運料的人，怎麼走的是同一條帳？」',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《部分加密的採購摘要》',
            nextHook: '你抓到了「高軌道優先額度」關鍵字，明天 Day 3 將保有完整 3 格時段，順著港口貨櫃編碼繼續追查。',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《帳務系統異常警示紀錄》',
            nextHook: '驗證系統把我們踢出來了，老周臉色凝重地收起筆記：「明天開始換掉所有公開頻道接頭，但我們還是抄到了港口調度單號。」',
          },
        },
      },
    ],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
