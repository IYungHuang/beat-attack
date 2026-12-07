// Beat Attack — 戴森環篇（霓虹・工程控制室）故事任務資料（Day 1–4）。
// 依循 docs/design/ring-day1-2-prototype.md、ring-day3-4-prototype.md、factions-roster-and-cards.md、story-timeline.md。
// UMD：瀏覽器掛到 globalThis.BA.MISSIONS.ring；Node 以 module.exports 匯出 BA。不碰規則與 cfgHash。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  BA.MISSIONS = BA.MISSIONS || {};

  BA.MISSIONS.ring = {
    faction: 'ring',
    theme: 'neon',
    initialDeck: ['OVERDRIVE', 'CHARGE', 'LOCK'],
    initialBeliefs: ['LUME', 'SCORCH'],
    initialRelationships: {
      cleric: '教廷稽核神職・派發第 7 區段工單與赦免核准印',
      barfriend: '永夜酒吧老友・同梯改造工程師',
      captain: '駐地執法隊長・待命輪調地面護送分隊',
      mom: '地球家屬・北區戶外小農',
    },
    days: [
      {
        day: 1,
        id: 'ring-d1',
        title: 'SEG-19 驗收慶典與第一筆匯款',
        chartId: null, // 待製作人聽歌指定
        novaLevel: 'normal',
        novaRole: '第 7 區段高壓驗收壓力測試系統',
        powerMax: 3,
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'R-01',
          text: 'SEG-19 集光膜提前驗收上線、吸收 94.2% 藍綠光的同時，北港地面有效日照同步下滑 2.1%，遠期冬麥合約急拉。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜合規呈報',
            title: '照常呈報驗收參數完全符合神諭規範',
            desc: '判定容錯較高、稽核警戒不升，穩妥領取區段驗收獎金並匯回地球。',
            rhythmWinBonusMs: 30, // 【推測】
            aiCastMult: 0.85,     // 【推測】
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜封存遙測',
            title: '備份 SEG-19 原始光譜遙測進個人加密槽',
            desc: '稽核警戒微升，但通關後額外留存一份地面減光對照原始紀錄。',
            aiSkillDelta: 0.03,   // 【推測】
            forceAlertUp: 1,
            extraClue: {
              id: 'ring-spectrum-d1',
              text: 'SEG-19 藍綠吸收波段與北港地面日照缺口呈現完全鏡像的 2.1% 衰減曲線。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜超頻衝刺',
            title: '將驗收測試載波超頻拉滿衝刺區段績效',
            desc: '壓測系統反擊更兇，但連擊得分倍率暴漲（搭酒吧老友的冷卻表更強）。',
            aiSkillDelta: 0.05,    // 【推測】
            aiCastMult: 1.2,       // 【推測】
            novaOnBeatDelta: 0.08, // 【推測】
            talent: { flowMult: 0.25 }, // 【推測】
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '地對環通訊機（87.4 MHz）',
            cost: 1,
            energyBonus: 20, // 【推測】
            talent: { ironWall: true }, // 【推測】
            relationship: { mom: '收到提前完工匯款・笑說今年糧價不錯、別省暖燈電費' },
            unlockFlag: 'ring-home-remittance-d1',
          },
          objD: {
            id: 'objD',
            label: '永夜酒吧老友的冷卻補償表',
            cost: 1,
            rhythmWinBonusMs: 20, // 【推測】
            talent: { comboGuard: true, wrongPenaltyPct: 0.25 }, // 【推測】
            synergyWithC: { flowMult: 0.15 }, // 【推測】
            relationship: { barfriend: '拉你去永夜酒吧乾杯慶功・塞來一張改造冷卻補償表' },
            unlockFlag: 'barfriend-cooling-table',
          },
          crt: {
            id: 'crt',
            label: '工程光譜終端（藍綠波段校驗）',
            cost: 1,
            talent: { controlResistPct: 0.25 }, // 【推測】
            aiCastMult: 0.9, // 【推測】
            alertProtect: 1,
            unlockFlag: 'spectrum-verified-d1',
          },
        },
        offDuty: {
          suhe: {
            npcId: 'suhe',
            bondType: 'romance',
            cost: 1,
            title: '蘇禾・7 號醫療艙冷卻夜班',
            summary: '去 7 號醫療艙找排斥檢測技師蘇禾做例行義體檢查，順便帶一杯熱飲。',
            dialogue: '蘇禾替你校準手腕神經接點時忍不住笑出聲：「獎金剛匯回家就敢硬扛高壓驗收？下班還懂得帶熱茶過來，算你有良心。」',
            relationship: { suhe: '醫療艙夜班・冷冽鋼鐵裡的一點體溫' },
          },
          shenlan: {
            npcId: 'shenlan',
            bondType: 'romance',
            cost: 1,
            title: '沈嵐・永夜觀測廊星圖',
            summary: '去觀測廊陪星圖員沈嵐看遠方那條暗橙色地球弧線（與蘇禾多線並行、不互斥）。',
            dialogue: '沈嵐把望遠鏡讓給你：「你看北港那塊亮光。等這輪工程做完，我想跟你一起申請回地面看一次真正的白天。」',
            relationship: { shenlan: '觀測廊星圖・約定一起回地面看白天' },
          },
          barfriend: {
            npcId: 'barfriend',
            bondType: 'informant',
            graceDays: 1,
            cost: 1,
            recoverCost: 2,
            title: '酒吧老友・永夜吧台乾杯',
            summary: '去永夜酒吧陪老友喝一杯合成威士忌，維繫他的義體狀況與消息網（隔日未聯絡將降溫）。',
            dialogue: '老友敲著酒杯：「今天獎金入帳，你能來坐一下比什麼都實在！聽說上面最近在改批發電合約，我再幫你多打聽點風聲。」',
            relationship: { barfriend: '吧台乾杯・線人關係維持熱度' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・被屏蔽的地球轉接延遲',
            summary: '翻查地對環通訊記錄裡多出來的 12 毫秒偏移，追查是誰在地面同步抽電。',
            dialogue: '通訊日誌裡殘留著一個地面加密雜湊——就在你對母親報平安的同一晚，北港似乎正有人在盯著同一條電網。',
            secretClue: 'ring-secret-12ms-d1',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《SEG-19 滿分驗收核准印》',
            morningNote: '教廷核准印亮起溫潤青光，提前驗收獎金準時匯入地球家裡戶頭；酒吧老友敲著合成威士忌酒杯喊你明天繼續衝 SEG-20。',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《SEG-19 附條件驗收單》',
            morningNote: '壓測波形邊緣略微抖動，但稽核還是蓋了章；今晚保留完整 3 格值班配額，準備接手下一截擴張標案。',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《區段超頻警告回執》',
            morningNote: '驗收壓測差點跳脫安全閾值，教廷稽核記了一筆口頭警示，但獎金依舊撥發，工程照常推進 SEG-20。',
          },
        },
      },
      {
        day: 2,
        id: 'ring-d2',
        title: '批發低價電合約與地球家書的裂縫',
        chartId: null,
        novaLevel: 'normal',
        novaRole: '教廷稽核神職合規審查程序',
        powerMax: 3,
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'R-02',
          text: '環依純商業風險考量只與大型室內農企簽低價批發電，客觀上推高地面零售電價並擠垮包含自己家人在內的戶外小農。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜合規對帳',
            title: '按教廷商業費率表逐條核對批發合約',
            desc: '判定容錯較高、稽核警戒不升，平穩通過合規審查。',
            rhythmWinBonusMs: 30,
            aiCastMult: 0.85,
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜調閱電價差',
            title: '順手拉出地面室內農企與小農零售電價對照表',
            desc: '稽核警戒上升，但額外帶回一份批發電擠壓戶外農田的對照證據。',
            aiSkillDelta: 0.03,
            forceAlertUp: 1,
            extraClue: {
              id: 'ring-tariff-gap-d2',
              text: '大型室內農企批發電價僅為戶外小農零售電價的 18%，農貸銀行已停掉十年期農貸。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜強壓審查拍點',
            title: '反向超頻衝過教廷合規審查節點',
            desc: '審查程序反制變兇，但連擊得分倍率暴漲（搭配 VI 停鐘人收益極高）。',
            aiSkillDelta: 0.05,
            aiCastMult: 1.2,
            novaOnBeatDelta: 0.08,
            talent: { flowMult: 0.25 },
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '地對環通訊機（91.2 MHz）',
            cost: 1,
            energyBonus: 20,
            talent: { ironWall: true },
            relationship: { mom: '通話雜訊變重・強撐著說「家裡都好，麥子只是風吹倒了點」' },
            unlockFlag: 'mom-static-call-d2',
          },
          objD: {
            id: 'objD',
            label: '探視出現排斥雜訊的酒吧老友',
            cost: 1,
            unlockCard: {
              id: 'TIMESTOP',
              source: '永夜酒吧老友交付',
              note: '再多超頻半個小時，回頭我請你喝合成威士忌。—— 老友',
            },
            relationship: { barfriend: '機械排斥手腕微微發抖・仍笑著把 VI 停鐘人塞進你工具箱' },
            unlockFlag: 'timestop-unlocked-ring',
          },
          crt: {
            id: 'crt',
            label: '工程終端（結構錠來料與電價路由）',
            cost: 1,
            talent: { controlResistPct: 0.25 },
            aiCastMult: 0.9,
            unlockFlag: 'tariff-route-checked-d2',
          },
        },
        offDuty: {
          suhe: {
            npcId: 'suhe',
            bondType: 'romance',
            cost: 1,
            title: '蘇禾・排斥抑制劑與悄悄話',
            summary: '陪蘇禾整理醫療艙冷卻液庫存，聽她談起這陣子環上義體排斥變多的隱憂。',
            dialogue: '蘇禾靠在玻璃櫃旁輕聲說：「老友那邊我也替他留了一支抑制劑。你別太硬撐，有空就來我這坐坐，至少我這兒沒稽核監聽。」',
            relationship: { suhe: '醫療艙密談・替你與老友留好抑制劑' },
          },
          shenlan: {
            npcId: 'shenlan',
            bondType: 'romance',
            cost: 1,
            title: '沈嵐・背日面雙人觀測窗',
            summary: '與沈嵐並肩坐在觀測窗前對照地球氣象與糧價座標，分享彼此的真實念頭。',
            dialogue: '沈嵐輕輕勾住你的小指：「外面都在說地面小農撐不住了……如果真的必須選邊站，我希望你先保護好自己，也別忘了我。」',
            relationship: { shenlan: '雙人觀測窗・永夜裡彼此確認心意' },
          },
          barfriend: {
            npcId: 'barfriend',
            bondType: 'informant',
            graceDays: 1,
            cost: 1,
            recoverCost: 2,
            title: '酒吧老友・壓住義體排斥',
            summary: '去酒吧照看手腕發抖的老友，穩住他別在稽核加劇時斷線退縮。',
            dialogue: '老友深吸一口氣：「還好你沒忘記下來看我……這批結構錠的來料清單有些不對勁，我明天再想辦法幫你抄出來。」',
            relationship: { barfriend: '照看排斥・線人未曾孤立' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・地面駭客特徵封包',
            summary: '從今日合規審查的殘檔裡，撈出一段來自北港地下室的反制程式碼特徵。',
            dialogue: '那段程式碼的節拍邏輯與你們在環上寫的補償表如出一轍，彷彿地面也有一個跟你做著一樣工作的人。',
            secretClue: 'ring-secret-hacker-d2',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《批發電合規核可書》',
            nextHook: '審查過關，教廷讚許你的區段是模範工程——你卻盯著那張 18% 電價差表，第一次把耳機摘下來沉默了十秒。',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《附註警語的合約副本》',
            nextHook: '稽核要求補交地面電表說明，明天仍保留完整 3 格值班配額，但控制室裡的冷氣好像變得特別冷。',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《合規異常標記》',
            nextHook: '稽核神職盯著你的工單搖頭：「不要用地球人的同情心看商業費率。」下一秒，第 7 區段突然接到上層局部管制通知。',
          },
        },
      },
      {
        day: 3,
        id: 'ring-d3',
        title: '局部管制切斷通話與地面清查令',
        chartId: null,
        novaLevel: 'normal',
        novaRole: '第 7 區段局部管制鎖定閘門',
        powerMax: 3,
        bondApBase: 2,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'R-03',
          text: '切斷你與母親通話的局部管制令（CTRL-LOCK-07），與派往地球北港地下室抓人的駐地執法分隊出自同一份上層清查令。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜低調放行閘門',
            title: '依緊急SOP配合局部封鎖並保留通話紀錄',
            desc: '判定容錯較高、不易推高警戒，在管制網中保住自己與老友的權限。',
            rhythmWinBonusMs: 30,
            aiCastMult: 0.85,
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜攔截派駐座標',
            title: '在閘門關閉前拷貝駐地執法隊降落座標摘要',
            desc: '警戒直接拉高，但必留下執法隊降落北港的完整封包紀錄。',
            aiSkillDelta: 0.03,
            forceAlertUp: 2,
            extraClueAlways: true,
            extraClue: {
              id: 'enforcer-drop-d3',
              text: '駐地執法分隊於 02:41 鎖定北港地下室主配電箱降落，執行來源未公開的緊急清查令。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜強行維持地對環波段',
            title: '過載通訊閘門試圖重接地球通話通道',
            desc: '封鎖閘門反擊極兇，但連擊得分倍率暴漲；打得夠漂亮能穩住信念防線。',
            aiSkillDelta: 0.06,
            aiCastMult: 1.25,
            novaOnBeatDelta: 0.1,
            talent: { flowMult: 0.3 },
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '地對環通訊機（97.6 MHz）',
            cost: 1,
            energyBonus: 20,
            talent: { ironWall: true },
            relationship: { mom: '通話才剛喊出「媽？剛才環內突然發布局部管制——」便遭系統硬生生切斷' },
            unlockFlag: 'ring-call-severed-d3',
          },
          objD: {
            id: 'objD',
            label: '送行即將降落地球的駐地執法隊長',
            cost: 1,
            talent: { comboGuard: true, wrongPenaltyPct: 0.25 },
            synergyWithC: { flowMult: 0.15 },
            unlockCard: {
              id: 'MIRROR',
              source: '駐地執法隊長交付',
              note: '地面防干擾標準程序，執行完畢無需回報細節。—— 執法隊長',
            },
            relationship: { captain: '臨降落前交出 VIII 鏡身備案・神色冷硬卻替你多留了一道遮罩' },
            unlockFlag: 'ring-captain-shield',
          },
          crt: {
            id: 'crt',
            label: '工程終端（CTRL-LOCK-07 時間戳攔截）',
            cost: 1,
            talent: { controlResistPct: 0.25 },
            aiCastMult: 0.9,
            unlockFlag: 'ctrl-lock-traced-d3',
          },
        },
        onResolve: {
          beliefImpact: {
            protectFlag: 'ring-captain-shield',
            routeCProtectsS: true,
            preferredTarget: 'LUME',
            fallbackBelief: 'SCORCH',
            outcomes: {
              S: {
                protected: { flags: { 'ring-steady-d3': true }, beliefEffect: 'reinforce' },
                unprotected: { flags: { 'ring-shaken-warn-d3': true }, beliefEffect: 'reinforce' },
              },
              B: {
                protected: { flags: { 'ring-cushioned-d3': true }, beliefEffect: 'none' },
                unprotected: { beliefEffect: 'shaken' },
              },
              C: {
                protected: { beliefEffect: 'broken' },
                unprotected: { beliefEffect: 'broken' },
              },
            },
          },
        },
        offDuty: {
          suhe: {
            npcId: 'suhe',
            bondType: 'romance',
            cost: 1,
            title: '蘇禾・封鎖警報下的緊急包紮',
            summary: '局部管制剛落下，去醫療艙讓蘇禾檢查被電弧灼傷的手指。',
            dialogue: '蘇禾一邊纏繃帶一邊低聲罵：「什麼局部管制，連家書都敢切斷！你明天要是敢去做什麼危險的事，先從我這拿走最高階護盾參數。」',
            relationship: { suhe: '緊急包紮・封鎖夜裡唯一的避風港' },
          },
          shenlan: {
            npcId: 'shenlan',
            bondType: 'romance',
            cost: 1,
            title: '沈嵐・關燈後的觀測走廊',
            summary: '在警報紅燈閃爍的走廊盡頭找沈嵐，透過手動光學鏡望向被封鎖的北港。',
            dialogue: '沈嵐靠在你身旁：「執法隊降落了，地面一定很亂吧。不管明天結果如何，只要你回來這條走廊，我都會在。」',
            relationship: { shenlan: '紅燈走廊・望向北港的共同守望' },
          },
          barfriend: {
            npcId: 'barfriend',
            bondType: 'informant',
            graceDays: 1,
            cost: 1,
            recoverCost: 2,
            title: '酒吧老友・偷渡高軌貨櫃單',
            summary: '冒著封鎖風險去後巷酒吧見老友，避免他在高壓清查時徹底切斷聯絡。',
            dialogue: '老友壓低帽簷：「我就知道你會來。這是 04:30 北港軌道專列的輸電備忘，別讓稽核神職抓到把柄。」',
            relationship: { barfriend: '後巷密會・交付 04:30 備忘' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・死寂月球的遙測空白',
            summary: '趁管制切換空檔把光學感測器轉向月球，檢視傳說中神諭發源地的真實讀數。',
            dialogue: '示波器上只有一條死寂的水平線——月球沒有任何人工熱源或通訊回波，所有「04:30 協議」究竟從何而來依然成謎。',
            secretClue: 'ring-secret-moon-silence-d3',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《局部管制封鎖存檔》',
            morningNote: '管制解除了，但地球公網已經開始瘋傳一組你不認識的校驗碎片——教廷控制室的警報紅燈一整晚沒熄過。',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《殘缺的管制切換紀錄》',
            morningNote: '耳機裡的忙音停了，但控制室大門被推開——稽核神職抱著一疊地球公網截圖走進來：「這東西被說是對神諭的褻瀆。」',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《強行重撥異常紀錄》',
            morningNote: '重撥被閘門當場切斷、你甚至沒聽到母親最後一句報平安；清晨稽核神職帶著北港貢船護送指令站到你身後。',
          },
        },
      },
      {
        day: 4,
        id: 'ring-d4',
        title: '褻瀆考驗與北港貢船輸電護送',
        chartId: null,
        novaLevel: 'normal',
        novaRole: '戴森環軌道輸電與護送權限鎖控核心',
        powerMax: 3,
        bondApBase: 1,
        bondApCap: 3,
        sRankBonusBondAp: 1,
        clue: {
          id: 'R-04',
          text: '地球外洩的碎片在環內引爆信仰考驗；無論神諭是真是假，第 7 區段都必須在 04:30 維持北港發射港供電與貢船護送秩序。',
        },
        tactics: {
          A: {
            id: 'A',
            tag: '路線 A｜最低限度輸電',
            title: '依最低標準維持軌道供電、暗示執法隊不追擊撤離人群',
            desc: '判定容錯較高、不易推高警戒，在秩序與底線之間保留一線餘地。',
            rhythmWinBonusMs: 30,
            aiCastMult: 0.85,
            alertProtect: 1,
          },
          B: {
            id: 'B',
            tag: '路線 B｜公開區段負荷紀錄',
            title: '將環內改造排斥與地球日照缺口紀錄一併寫入稽核存檔',
            desc: '稽核警戒拉滿，但為環內留下無法抹除的雙面紀錄。',
            aiSkillDelta: 0.03,
            forceAlertUp: 3,
            extraClueAlways: true,
            extraClue: {
              id: 'ring-dual-ledger-d4',
              text: '寫入稽核存檔的雙面紀錄：環需要能源與糧水，地球需要光——沒有誰能先停手。',
            },
          },
          C: {
            id: 'C',
            tag: '路線 C｜全功率壓過秩序考驗',
            title: '全功率穩住第 7 區段輸電脈衝與神諭核准線',
            desc: '鎖控核心反壓極高，但連擊得分倍率暴漲，決定黎明時環內是否維持穩定。',
            aiSkillDelta: 0.06,
            aiCastMult: 1.25,
            novaOnBeatDelta: 0.1,
            talent: { flowMult: 0.35 },
          },
        },
        actions: {
          radio: {
            id: 'radio',
            label: '地對環通訊機（102.8 MHz）',
            cost: 1,
            energyBonus: 20,
            talent: { ironWall: true },
            relationship: { mom: '短暫接通低頻殘訊・只說「別擔心家裡」，卻絕口不提巷口的封鎖線' },
            unlockFlag: 'ring-last-whisper-d4',
          },
          objD: {
            id: 'objD',
            label: '與教廷稽核神職核對第 74 號神諭協議',
            cost: 1,
            reconnectBelief: true,
            unlockCard: {
              id: 'REVERSE',
              source: '教廷稽核神職交付',
              note: '依第 74 號神諭協議核發，異常時段自動執行鎖定。—— 稽核神職',
            },
            relationship: { cleric: '雙手微抖卻語氣平穩地蓋下核准印：「我們都需要相信這一切是有意義的。」' },
            unlockFlag: 'reverse-unlocked-ring',
          },
          crt: {
            id: 'crt',
            label: '工程終端（04:30 軌道輸電閘門時序滑桿）',
            cost: 1,
            talent: { controlResistPct: 0.25 },
            aiCastMult: 0.9,
            unlockFlag: 'orbital-gate-synced-d4',
          },
        },
        onResolve: {
          memory: {
            id: 'ring-eclipse',
            label: '背日面永夜',
            desc: '控制室窗外永遠不落的霓虹冷雨與遠方那道集光弧帶——我們犧牲了太陽，卻不知道有沒有真的被赦免。',
          },
        },
        offDuty: {
          suhe: {
            npcId: 'suhe',
            bondType: 'romance',
            cost: 1,
            title: '蘇禾・永夜結束前的白大褂',
            summary: '04:30 塵埃落定後回到 7 號醫療艙，在安靜下來的儀器聲裡陪蘇禾坐一會。',
            dialogue: '蘇禾把兩杯熱可可擺在檢測檯上：「活下來了就好。這座環還有太多謎沒解開，但接下來的夜班，至少我們是一起的。」',
            relationship: { suhe: '醫療艙熱可可・永夜裡的並肩終章' },
          },
          shenlan: {
            npcId: 'shenlan',
            bondType: 'romance',
            cost: 1,
            title: '沈嵐・望向北港微光的約定',
            summary: '走到觀測廊盡頭找沈嵐，在冷凝雨霧裡看著遠方地球那道暗橙弧線。',
            dialogue: '沈嵐輕握住你的手：「你看，地面那點光還在閃。也許我們還回不去真正的白天，但總有一天會一起走到那裡。」',
            relationship: { shenlan: '永夜弧線・指向地面的共同未來' },
          },
          barfriend: {
            npcId: 'barfriend',
            bondType: 'informant',
            graceDays: 1,
            cost: 1,
            recoverCost: 2,
            title: '酒吧老友・封存最後一瓶酒',
            summary: '回到永夜酒吧與老友碰杯，為這四天生死與共的輪值畫下句點。',
            dialogue: '老友舉起黑鋼酒壺：「不管上面的神諭是真是假，你這朋友我認了。以後第 7 區段有事，老地方隨時找我。」',
            relationship: { barfriend: '酒吧碰杯・生死輪值的見證者' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・向地面發射的逆向校驗波',
            summary: '在制御權歸檔前，向北港發射一組只有地面工程師才解得開的同步標記。',
            dialogue: '訊號穿越暗橙大氣層落下——天上的球究竟會不會合上無人能說破，但兩端已經有人聽見彼此的拍子。',
            secretClue: 'ring-secret-finale-sync-d4',
          },
        },
        outcomes: {
          S: {
            label: '漂亮完成（S / A）',
            evidence: '《第 7 區段全綠燈回報》',
            nextHook: '北港發射港在黎明前傳回地面對峙訊號：有人在三號道岔卸走了部分糧車，執法隊把封鎖線往後退了五十公尺。你望著窗外 1982 年式的霓虹冷雨，第一次分不清該感謝誰。',
          },
          B: {
            label: '勉強過關（B）',
            evidence: '《輸電波動與地面報告》',
            nextHook: '半數貢品專列駛進電磁投射港，其餘車廂留在了地面鐵道旁。酒吧老友遞來半杯合成威士忌：「至少上面給的工單算交差了。」',
          },
          C: {
            label: '搞砸（C / Fail）',
            evidence: '《稽核警示與信仰審查單》',
            nextHook: '第 7 區段輸電脈衝一度失衡，稽核神職把你的名字列進下個月的信仰複審名單；遠方的地球依舊只有一條暗橙色的昏黃弧線。',
          },
        },
      },
    ],
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA.MISSIONS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
