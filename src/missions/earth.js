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
        offDuty: {
          xiaoman: {
            npcId: 'xiaoman',
            bondType: 'romance',
            cost: 1,
            title: '小滿・巷口熱豆漿攤',
            summary: '第一桶金剛進帳，去港邊夜市陪她吃宵夜慶功，聊聊這陣子還亮著的日子。',
            dialogue: '小滿把剛出鍋的煎包推過來：「賺到第一筆了？別急著存進鐵盒，今晚先吃飽！」',
            relationship: { xiaoman: '夜市宵夜・第一桶金的亮色時光' },
            ifFailed: { // 任務退件時改用（試玩回報：退件了小滿卻說第一桶金進帳）
              summary: '第一單沒成，帶著一身冷汗去港邊夜市找她，什麼都不用說。',
              dialogue: '小滿把剛出鍋的煎包推過來：「沒成就沒成，明天再來。今晚先吃飽，別一個人悶著。」',
            },
          },
          linwei: {
            npcId: 'linwei',
            bondType: 'romance',
            cost: 1,
            title: '林微・地下電台試播室',
            summary: '去頂樓鐵皮屋陪夜班 DJ 林微校準 FM 播音台（與小滿多線並行、不互斥）。',
            dialogue: '林微摘下一邊耳機笑著看你：「剛才 87.4 MHz 的底噪是你切過去的吧？下班還肯上來聽歌，算你懂夜班的人。」',
            relationship: { linwei: '夜班電台・並肩聽見同一個頻段' },
          },
          laozhou: {
            npcId: 'laozhou',
            bondType: 'informant',
            graceDays: 2,
            cost: 1,
            recoverCost: 2,
            title: '老周・對帳與維繫線人',
            summary: '替老周帶去一包熱茶與夜間紀錄，穩住他的精算人脈（超過 2 天未聯絡將降溫）。',
            dialogue: '老周把舊風控表折好收進袖口：「只要你還記得回來對一次帳，我這把老骨頭就替你盯住券商後門。」',
            relationship: { laozhou: '持續對帳・情報網維持熱度' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・錄音帶裡的「12 毫秒」',
            summary: '拆開地下室舊磁帶盒，追查阿哲提到卻沒說破的夜間延遲異常。',
            dialogue: '磁帶尾端藏著一段未署名的軌道轉接時標：北港投射港抽電的瞬間，全城網路都會空白 12 毫秒。',
            secretClue: 'secret-12ms-d1',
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
        offDuty: {
          xiaoman: {
            npcId: 'xiaoman',
            bondType: 'romance',
            cost: 1,
            title: '小滿・北港堤岸夜走',
            summary: '陪小滿沿著港邊舊堤防散步，聽她說家裡麥田最近抽高的怪事。',
            dialogue: '小滿把麥穗別在你衣領上：「風一吹就倒，爸說可能是今年日照怪怪的……還好晚上有你陪我走這段路。」',
            relationship: { xiaoman: '堤岸夜走・收下她別上的麥穗' },
          },
          linwei: {
            npcId: 'linwei',
            bondType: 'romance',
            cost: 1,
            title: '林微・頂樓天線與黑膠',
            summary: '幫林微修好被海風吹歪的天線，在天台聽一張老派合成器情歌黑膠。',
            dialogue: '林微把外套披到你肩上：「別每次都一個人扛夜班，明天若要硬闖離岸帳務，我留一條備用暗頻給你。」',
            relationship: { linwei: '天台黑膠・替你預留夜間暗頻' },
          },
          laozhou: {
            npcId: 'laozhou',
            bondType: 'informant',
            graceDays: 2,
            cost: 1,
            recoverCost: 2,
            title: '老周・空殼名錄私下核對',
            summary: '與老周核對 L.C. 外包代理的離岸帳戶碎片，維繫情報熱度。',
            dialogue: '老周壓低聲音：「這些名字在券商時期就出現過了。你若一直不來找我，有些舊同事可就不肯再開口。」',
            relationship: { laozhou: '私下核對・預備交付遠期演算法' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・高空家書的發射源',
            summary: '比對昨夜短波裡那通「環上兒子匯獎金」的轉接跳點，追查其真實區段。',
            dialogue: '中繼站標記指向高軌道第 7 區段——地上糧價的波動，與那頭工程師拿到的提早驗收獎金竟落在同一天。',
            secretClue: 'secret-ring-link-d2',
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
        offDuty: {
          xiaoman: {
            npcId: 'xiaoman',
            bondType: 'romance',
            cost: 1,
            title: '小滿・幫家裡搶收與熱湯',
            summary: '去北區農田幫小滿家扛完受損的麥袋，在她家矮桌喝一碗熱薑湯。',
            dialogue: '小滿擦掉你臉上的灰笑著說：「電價漲成這樣，但你人來了我就沒那麼怕。等這陣子過去，一起去看海吧。」',
            relationship: { xiaoman: '農舍熱湯・在裂縫裡約定看海' },
          },
          linwei: {
            npcId: 'linwei',
            bondType: 'romance',
            cost: 1,
            title: '林微・停電前的最後播音',
            summary: '在港區輪流停電的夜裡，進播音室陪林微用蓄電池播完她的節目。',
            dialogue: '林微握住你的手按在推桿上：「整條街都黑了，只有這支麥克風還熱著。你要去哪裡查案，我都會把訊號送到你耳機裡。」',
            relationship: { linwei: '蓄電池播音・黑暗中不曾斷線' },
          },
          laozhou: {
            npcId: 'laozhou',
            bondType: 'informant',
            graceDays: 2,
            cost: 1,
            recoverCost: 2,
            title: '老周・安撫舊精算人脈',
            summary: '在封鎖前夕聯絡老周與他的舊線人，確認公網廣播中繼站安全。',
            dialogue: '老周點頭：「你還肯抽空過來喝這杯苦茶，就代表我們還沒散。明晚不論上面派誰來，我都會幫你留一份備份。」',
            relationship: { laozhou: '穩住人脈・公網備份已就緒' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・未公開的軌道貨櫃編號',
            summary: '把離岸帳務裡的貨櫃編號與北港結構錠來料比對，拼出異常流向。',
            dialogue: '同一批結構錠的去向標記為「SEG-20/21」，與公網雜湊裡流出的第 7 區段封鎖時間完全重合。',
            secretClue: 'secret-cargo-d3',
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
        offDuty: {
          xiaoman: {
            npcId: 'xiaoman',
            bondType: 'romance',
            cost: 1,
            title: '小滿・安全屋屋簷下的低語',
            summary: '清查過後到安全屋外的屋簷下找小滿，替她披上乾外套。',
            dialogue: '小滿靠在你肩上小聲說：「剛才真的嚇壞了……還好你沒有掉隊。不管天上發生什麼，我都站在你這邊。」',
            relationship: { xiaoman: '屋簷低語・共患難後的默契' },
          },
          linwei: {
            npcId: 'linwei',
            bondType: 'romance',
            cost: 1,
            title: '林微・轉移秘密發射機',
            summary: '幫林微把備用廣播機搬進巷底防空洞，在蠟燭微光裡調校頻率。',
            dialogue: '林微輕聲問：「如果明天真的要跟全港硬碰硬，你會記得回來找我嗎？別只留一段錄音給我。」',
            relationship: { linwei: '燭光調頻・約定明天一定要回來' },
          },
          laozhou: {
            npcId: 'laozhou',
            bondType: 'informant',
            graceDays: 2,
            cost: 1,
            recoverCost: 2,
            title: '老周・重整公網散落線人',
            summary: '在強光清查後聯繫老周，重新串起被嚇散的港區線人網路。',
            dialogue: '老周嘆了口氣卻笑出來：「能把那份雜湊釘進公網已經夠狠了，接下來兩天，我會替你把港區眼睛盯緊。」',
            relationship: { laozhou: '重整情報網・撐過執法清查' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・執法隊長遺落的通訊殘碼',
            summary: '解析清查行動時從執法小隊通訊裡漏出的三組加密識別碼。',
            dialogue: '識別碼顯示地面與高軌道的封鎖指令竟是同步觸發的，且兩端都留有「04:30」的預留時窗。',
            secretClue: 'secret-0430-d4',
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
        offDuty: {
          xiaoman: {
            npcId: 'xiaoman',
            bondType: 'romance',
            cost: 1,
            title: '小滿・決戰前夜的便當',
            summary: '在封鎖收緊的深夜，只能選一個最想見的人——去巷口拿小滿留給你的熱飯糰。',
            dialogue: '小滿把溫熱的飯糰塞進你手心：「明天三號道岔一定很危險，答應我，不管結果怎樣都要活著走回來。」',
            relationship: { xiaoman: '前夜飯糰・以生命作約定' },
          },
          linwei: {
            npcId: 'linwei',
            bondType: 'romance',
            cost: 1,
            title: '林微・最後一首點播曲',
            summary: '在全城封網前走進林微的地下播音室，聽她只放給你一個人的歌。',
            dialogue: '林微關掉監聽喇叭貼近你耳邊：「明天 04:30，我會把所有頻段都替你撐開。回來以後，換你請我喝杯熱的。」',
            relationship: { linwei: '專屬點播・把頻段替你撐開到天亮' },
          },
          laozhou: {
            npcId: 'laozhou',
            bondType: 'informant',
            graceDays: 2,
            cost: 1,
            recoverCost: 2,
            title: '老周・運糧專列最終暗樁',
            summary: '向老周確認三號道岔周邊的撤離暗道與最後補給點。',
            dialogue: '老周把鑰匙交給你：「安全門我已經替你撬鬆了，真撐不住就往西側涵洞撤，別硬吃這班車。」',
            relationship: { laozhou: '最終暗樁・替你留好撤離暗門' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・未拆封的環上求救殘片',
            summary: '從公網清理殘渣裡拼出另一端戴森環工程師留下的校驗註記。',
            dialogue: '註記末尾寫著一行小字：「第 7 區段沒有收到異常指令，真正鎖死家書的是更高層協議。」',
            secretClue: 'secret-ring-truth-d5',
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
        offDuty: {
          xiaoman: {
            npcId: 'xiaoman',
            bondType: 'romance',
            cost: 1,
            title: '小滿・黎明港邊的並肩',
            summary: '天色微亮，去北港舊堤邊找小滿，在碎麥與海風裡確認彼此都還在。',
            dialogue: '小滿牽住你的手看著東方微光：「天上的球還是沒人說得準，但至少今天早上的風是暖的。」',
            relationship: { xiaoman: '黎明並肩・裂縫中不滅的光' },
          },
          linwei: {
            npcId: 'linwei',
            bondType: 'romance',
            cost: 1,
            title: '林微・晨光裡重新開台',
            summary: '回到頂樓鐵皮屋，陪林微把黎明後第一段沒有雑訊的音樂送上空氣。',
            dialogue: '林微靠著控制台微笑：「聽到了嗎？全港的收音機都在響。謝謝你昨晚真的走回來了。」',
            relationship: { linwei: '黎明開台・整座港口都聽見你的節拍' },
          },
          laozhou: {
            npcId: 'laozhou',
            bondType: 'informant',
            graceDays: 2,
            cost: 1,
            recoverCost: 2,
            title: '老周・最後一杯早茶',
            summary: '跟老周在港邊早點攤碰面，把這六天的帳本碎片全部封存。',
            dialogue: '老周抿了一口熱茶：「天還沒塌，帳也還沒算完——但至少這一次，我們沒有讓他們安靜地把這頁翻過去。」',
            relationship: { laozhou: '黎明早茶・六日帳本共同見證' },
          },
          secret: {
            bondType: 'secret',
            cost: 1,
            title: '暗線・留給環上另一端的訊號',
            summary: '把北港地面發射的最後一段校驗波朝高軌道發送，替兩端留下未說破的連繫。',
            dialogue: '電波穿過雲層射向那條暗金色的環帶——你不知道誰會收到，但你知道另一頭也有人正盯著示波器。',
            secretClue: 'secret-earth-finale-signal',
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
