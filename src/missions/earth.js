// Beat Attack — 地球篇（躁動・地下駭客據點）故事任務資料（Day 1–4）。
// 依循 docs/design/earth-day1-prototype.md..earth-day4-prototype.md、factions-roster-and-cards.md、
//      belief-network.md、story-timeline.md、w30-faction-base-design.md。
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
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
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
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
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
            label: 'CRT 殘檔還原／離岸路由追蹤',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】技術分析紅利
            aiCastMult: 0.9, // 【推測】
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
      {
        day: 3,
        id: 'earth-d3',
        title: '反推日照曲線：對賭大戶報價節點',
        chartId: null, // 待製作人聽歌指定
        novaLevel: 'normal',
        novaRole: '北港大戶自營高頻交易與數據封鎖演算法',
        powerMax: 3,
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'C-03',
          text: '從北港結構錠的發射噸位與 42 天驗收期，能反推戴森環下一波遮光擴張與地面遠期糧價暴衝日期。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜低風險穩健',
            title: '沿用老周的遠期期貨對沖窗口穩健切入',
            desc: '判定容錯較高、不易推高外界警戒，穩拿這波反推利潤與完整附件。',
            rhythmWinBonusMs: 30, // 【推測】
            aiCastMult: 0.85,     // 【推測】
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜風險換情報',
            title: '在交易撮合瞬間拷貝港口異常回傳封包副本',
            desc: '外界警戒上升，但通關後額外帶回一份跨出地球網段的簽章摘要。',
            aiSkillDelta: 0.03,   // 【推測】
            forceAlertUp: 1,
            extraClue: {
              id: 'cross-net-sig-d3',
              text: '撮合瞬間截獲的跨地球網段異常回傳簽章摘要。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜高難拚分',
            title: '反向拉盤做空大戶高頻報價節點',
            desc: '對手節拍攻勢極兇，但連擊得分倍率暴漲（搭配老電工交付的 I 過載者收益極高）。',
            aiSkillDelta: 0.05,    // 【推測】
            aiCastMult: 1.2,       // 【推測】
            novaOnBeatDelta: 0.08, // 【推測】
            talent: { flowMult: 0.25 }, // 【推測】
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '短波收音機（95–100 MHz）',
            cost: 1,
            energyBonus: 20, // 【推測】開局緩衝能量 +20
            talent: { ironWall: true }, // 【推測】
            unlockFlag: 'm3-wholesale-power',
          },
          objD: {
            id: 'objD',
            label: '接洽黑市老電工',
            cost: 1,
            talent: { comboGuard: true, wrongPenaltyPct: 0.25 }, // 【推測】
            unlockCard: {
              id: 'OVERDRIVE',
              source: '黑市老電工交付',
              note: '保險絲燒了別來找我，記得先接好地線。—— 老電工',
            },
            relationship: { electrician: '街頭備援建立・幫地下室換上耐壓線圈' },
            unlockFlag: 'electrician-met',
          },
          crt: {
            id: 'crt',
            label: 'CRT 42 天軌道日照反推示波器',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】
            aiCastMult: 0.9, // 【推測】
            unlockFlag: 'seg-containers-unmasked',
          },
        },
        onResolve: {
          unlockCard: {
            id: 'SKIM',
            source: '老周交付',
            note: '這套遠期波動演算法我前公司花三年才寫出來，別弄丟了。—— 老周',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《完整異常參數碎片 M-FRAG-04》',
            morningNote: '老周盯著螢幕收起全部笑意：「等等……光是算明年春天小麥收成，需要用到地球軌道以外的參數嗎？」',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《部分損毀的校驗碎片殘檔》',
            morningNote: '資金進帳減半，碎片中段維度表遭強制切斷；明天 Day 4 仍維持完整 3 格夜班時段，可從 CRT 補抓快取殘片。',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《快取殘片印出稿》',
            morningNote: '阿哲立刻切掉外網主線：「這批封包不是券商自己的東西，剛才那一下可能已經回頭摸到我們的樓下了。」',
          },
        },
      },
      {
        day: 4,
        id: 'earth-d4',
        title: '地下室清查突圍：保住 M-FRAG-04',
        chartId: null, // 待製作人聽歌指定
        novaLevel: 'normal',
        novaRole: '戴森環駐地執法隊長',
        powerMax: 3,
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'C-04',
          text: 'M-FRAG-04 來自往返延遲 2.56 秒的月球校驗模型（用途未知），戴森環駐地執法隊已封鎖巷口準備破門清查。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜低風險撤離',
            title: '切斷總閘隱匿、保住冷備份悄悄撤離',
            desc: '判定容錯較高、不易推高總警戒，保住核心檔案但捨棄地下室桌面設備。',
            rhythmWinBonusMs: 30, // 【推測】
            aiCastMult: 0.85,     // 【推測】
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜孤注廣播',
            title: '撤離前強行向地下公網廣播碎片雜湊與切片',
            desc: '外界警戒直接拉滿，但無論今晚勝負如何，都會替階段四留下無法抹除的外部鐵證。',
            aiSkillDelta: 0.03, // 【推測】
            forceAlertUp: 3,
            extraClueAlways: true,
            extraClue: {
              id: 'public-hash-d4',
              text: '撤離前向地下公網廣播的 M-FRAG-04 碎片雜湊與切片外部鐵證。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜高難正面反制',
            title: '過載地下室陣列反干擾執法隊掃描，替阿哲搶撤退時間',
            desc: '執法隊攻勢極兇，但連擊得分倍率暴漲；打得夠漂亮能明顯減輕阿哲斷後的代價。',
            aiSkillDelta: 0.06,    // 【推測】
            aiCastMult: 1.25,      // 【推測】
            novaOnBeatDelta: 0.1,  // 【推測】
            talent: { flowMult: 0.3 }, // 【推測】
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '攔截緊急短波（100–105 MHz）',
            cost: 1,
            energyBonus: 20, // 【推測】
            talent: { ironWall: true }, // 【推測】
            unlockFlag: 'ring-call-cut',
          },
          objD: {
            id: 'objD',
            label: '協助阿哲改寫跳板並抹除同伴痕跡',
            cost: 1,
            talent: { comboGuard: true, wrongPenaltyPct: 0.25 }, // 【推測】
            synergyWithC: { flowMult: 0.15 }, // 【推測】
            relationship: { azhe: '安全屋暗號已約定・協助佈設假跳板並抹除老周與小滿紀錄' },
            unlockFlag: 'azhe-jumper-protected',
          },
          crt: {
            id: 'crt',
            label: 'CRT 2.56 秒地月延遲探針與原檔備份',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】
            aiCastMult: 0.9, // 【推測】
            unlockFlag: 'mfrag04-full-backup',
          },
        },
        onResolve: {
          memory: {
            id: 'that-night',
            label: '那天晚上',
            desc: '地下室被查封前的暗橙餘暉與門鎖爆開的聲音。',
          },
          unlockFactions: ['ring', 'moon'],
          beliefImpact: {
            protectFlag: 'azhe-jumper-protected',
            routeCProtectsS: true,
            preferredTarget: 'LUME',
            fallbackBelief: 'SCORCH',
            outcomes: {
              S: {
                protected: {
                  relationships: { azhe: '撤離脫身・三天後透過暗號單獨報平安' },
                  flags: { 'azhe-safe-d4': true },
                  beliefEffect: 'reinforce',
                },
                unprotected: {
                  relationships: { azhe: '為斷後切斷所有對外頻段・只剩零星暗網留言暫時失聯' },
                  flags: { 'azhe-missing-d4': true },
                  beliefEffect: 'reinforce',
                },
              },
              B: {
                protected: {
                  relationships: { azhe: '未能一同進安全屋・托人將備用硬體盒交給小滿轉遞（老周與小滿未受牽連）' },
                  flags: { 'azhe-missing-d4': true, 'belief-cushioned-d4': true, 'allies-protected-d4': true },
                  beliefEffect: 'none',
                },
                unprotected: {
                  relationships: { azhe: '失聯／張力上升・未能一起進安全屋，只托人轉交備用硬體盒' },
                  flags: { 'azhe-missing-d4': true },
                  beliefEffect: 'shaken',
                },
              },
              C: {
                protected: {
                  relationships: { azhe: '在巷口配電箱旁為掩護撤離遭執法隊帶走（已抹除老周與小滿紀錄）' },
                  flags: { 'azhe-captured-d4': true, 'allies-protected-d4': true },
                  beliefEffect: 'broken',
                },
                unprotected: {
                  relationships: { azhe: '在巷口配電箱旁為掩護撤離遭執法隊帶走・同伴聯絡痕跡恐已外洩' },
                  flags: { 'azhe-captured-d4': true },
                  beliefEffect: 'broken',
                },
              },
            },
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《完整冷備份與 M-FRAG-04》',
            nextHook: '安全屋顯示器將 2.56 秒月球模型碎片定格在中央——太陽系遠景裡的戴森環與月球正式點亮。',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《加密破損的 M-FRAG-04 備份》',
            nextHook: '你從後巷排水道脫身，安全屋桌上的碎片仍鎖死在 2.56 秒延遲——太陽系遠景裡的戴森環與月球正式點亮。',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《熱感紙與卡匣殘片》',
            nextHook: '阿哲斷後被帶走，安全屋裡老周整晚沒說一句話；殘片上的 2.56 秒校驗碼點亮了太陽系遠景裡的戴森環與月球。',
          },
        },
      },
      {
        day: 5,
        id: 'earth-d5',
        title: '公開：保住公網廣播中繼',
        chartId: null, // 待製作人聽歌指定
        novaLevel: 'normal',
        novaRole: '公網審查與封口清理演算法',
        powerMax: 3,
        bondApBase: 1,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'C-05',
          text: 'M-FRAG-04 公開後迅速分裂成「騙局」與「神蹟」兩派口水戰，北港貢品運糧專列依然照常排班發車。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜低風險穩健',
            title: '守住最後一條民間鏡像中繼',
            desc: '判定容錯較高、不易推高外界警戒，穩穩留住民間鏡像節點。',
            rhythmWinBonusMs: 30, // 【推測】
            aiCastMult: 0.85,     // 【推測】
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜風險換情報',
            title: '攔截並拷貝明晨運糧專列調度表',
            desc: '外界警戒上升，但通關額外帶回明晨北港三號線發車清單。',
            aiSkillDelta: 0.03,   // 【推測】
            forceAlertUp: 1,
            extraClue: {
              id: 'tribute-manifest-d5',
              text: '北港三號地面鐵道將於明晨 04:30 裝運最後一批冬麥與壓載水送往發射港。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜高難拚分',
            title: '在公網反推教廷地上宣講認證節點',
            desc: '審查攻勢更兇，但連擊得分倍率暴漲（搭小滿給的 XVIII 守燼人更強）。',
            aiSkillDelta: 0.05,    // 【推測】
            aiCastMult: 1.2,       // 【推測】
            novaOnBeatDelta: 0.08, // 【推測】
            talent: { flowMult: 0.25 }, // 【推測】
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '短波收音機（103–108 MHz）',
            cost: 1,
            energyBonus: 20, // 【推測】開局緩衝能量 +20
            talent: { ironWall: true }, // 【推測】
            unlockFlag: 'public-split-heard',
          },
          objD: {
            id: 'objD',
            label: '安全屋門口會見小滿',
            cost: 1,
            reconnectBelief: true,
            unlockCard: {
              id: 'EMBER',
              source: '小滿交付',
              note: '田裡撐不住的時候，我們都靠這招把備用電源壓到最省。—— 小滿',
            },
            relationship: { xiaoman: '同陣線・帶來粗麥粥與北港手抄時刻表，替安全屋留住一盞燈' },
            unlockFlag: 'xiaoman-safe-house',
          },
          crt: {
            id: 'crt',
            label: 'CRT 公網輿論簽章分流',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】
            aiCastMult: 0.9, // 【推測】
            alertProtect: 1,
            unlockFlag: 'public-sig-traced',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《公網完整鏡像與發車時刻》',
            morningNote: '鏡像站活過了凌晨清查，卻沒讓任何一台運糧車停下。老周盯著窗外天色：「既然大家都不信數字，明天我們去北港三號鐵道等天亮。」',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《殘存鏡像節點摘要》',
            morningNote: '主站被拔掉一半，只剩零星民間轉發；小滿在桌角圈出北港三號道岔：「明晨四點半，最後兩列車會從這裡換軌。」',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《公網封鎖通告》',
            morningNote: '公網中繼幾乎全滅，整個城市依然準時打卡買單；老周默默收起筆電：「算了，我們去北港軌道邊直接攔。」',
          },
        },
      },
      {
        day: 6,
        id: 'earth-d6',
        title: '貢船：北港地表運糧線攔截',
        chartId: null, // 待製作人聽歌指定
        novaLevel: 'normal',
        novaRole: '戴森環駐地執法隊長（北港地面護送指揮）',
        powerMax: 3,
        bondApBase: 1,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'C-06',
          text: '天亮前 04:30 的兩列糧水貢品專列將於北港三號地面道岔換軌；攔截僅限地球地表，高空對月頻道始終一片死寂。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜就地卸糧',
            title: '切斷三號道岔電力、就地卸糧分給港邊居民',
            desc: '判定容錯較高、不易推高總警戒，優先保住眼前能分走的糧食與人命。',
            rhythmWinBonusMs: 30, // 【推測】
            aiCastMult: 0.85,     // 【推測】
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜公開鐵證',
            title: '攔車同時向全港廣播真實糧價與飢餓數字',
            desc: '外界警戒拉滿，但無論結果如何，都在港區留下無法抹除的現場廣播紀錄。',
            aiSkillDelta: 0.03, // 【推測】
            forceAlertUp: 3,
            extraClueAlways: true,
            extraClue: {
              id: 'earth-finale-broadcast',
              text: '北港三號道岔黎明前的全港廣播紀錄——無人回答天上的球會不會合上。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜正面頂住防線',
            title: '正面抗衡駐地執法隊長，替群眾拆封糧車搶時間',
            desc: '執法隊火力壓迫極高，但連擊得分倍率暴漲，決定黎明前能保下多少車廂。',
            aiSkillDelta: 0.06,    // 【推測】
            aiCastMult: 1.25,      // 【推測】
            novaOnBeatDelta: 0.1,  // 【推測】
            talent: { flowMult: 0.35 }, // 【推測】
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '監聽高空靜默與鐵道短波（80–85 MHz）',
            cost: 1,
            energyBonus: 20, // 【推測】開局緩衝能量 +20
            talent: { ironWall: true }, // 【推測】
            unlockFlag: 'moon-silence-heard',
          },
          objD: {
            id: 'objD',
            label: '接過小滿的淨水濾芯與手電',
            cost: 1,
            talent: { comboGuard: true, wrongPenaltyPct: 0.25 }, // 【推測】
            synergyWithC: { flowMult: 0.15 }, // 【推測】
            unlockCard: {
              id: 'CLEANSE',
              source: '小滿交付',
              note: '天亮前能分掉一車是一車，別讓雜訊把眼睛糊住了。—— 小滿',
            },
            relationship: { xiaoman: '並肩守在北港三號道岔旁・直到天亮' },
            unlockFlag: 'tribute-cleanse-ready',
          },
          crt: {
            id: 'crt',
            label: 'CRT 北港三號道岔時序校準儀',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】
            aiCastMult: 0.9, // 【推測】
            unlockFlag: 'switch-timing-locked',
          },
        },
        onResolve: {
          memory: {
            id: 'tribute-dawn',
            label: '北港黎明',
            desc: '鐵道上的碎麥、散落的干擾器與死寂的夜空——沒有人知道天上的球會不會合上。',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《三號道岔卸糧紀錄》',
            nextHook: '道岔在 04:30 成功切開，兩節糧車在天亮前被港邊居民搬空；駐地執法隊沒有追殺撤離的人群，只是沉默地把封鎖線退回發射港高牆內。',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《半車密封艙殘留清單》',
            nextHook: '只來得及卸下一半密封艙，其餘專列仍在清晨轟隆駛進電磁投射港；老周蹲在鐵軌旁看著遠方暗橙色的環影，久久沒再開口。',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《燒毀的干擾器殘骸》',
            nextHook: '干擾器在最後一刻過載燒毀，人群被脈衝防線逼退到巷口；但天亮時有人在鐵道枕木上撿起那張被踩皺的廣播單，沒有人知道球會不會合上。',
          },
        },
      },
    ],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
