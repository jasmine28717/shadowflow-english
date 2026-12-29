/* ShadowFlow v9 — 10 Real-Life Scenario Packs (Related Modifiers, YouTube Context Links & 4-Turn Roleplay Dialogues) */

window.SHADOWFLOW_SCENARIOS = {
  coffee_order: {
    id: "coffee_order",
    title: "☕ 咖啡廳點餐實戰包",
    yt_query: "ordering coffee in english real life cafe barista",
    related_lesson_ids: ["ScnAiHZRcL8", "dC6ZUN1UuNQ", "lGvxmN5LkbA"],
    modifiers: [
      { en: "light ice / less ice", zh: "少冰" },
      { en: "no ice", zh: "去冰" },
      { en: "half sweet", zh: "半糖" },
      { en: "less sweet", zh: "微糖" },
      { en: "unsweetened", zh: "無糖" },
      { en: "sub oat milk", zh: "換燕麥奶" },
      { en: "decaf", zh: "低咖啡因" },
      { en: "an extra shot", zh: "加一份濃縮" },
      { en: "extra hot", zh: "做燙一點" },
      { en: "for here or to go?", zh: "內用還是外帶？" },
      { en: "leave room for cream", zh: "留點空間加奶" },
    ],
    dialogue: [
      { role: "other", speaker: "Barista 店員", en: "Hi there! What can I get started for you today?", zh: "嗨你好！今天想點些什麼呢？" },
      { role: "you", speaker: "You 你", en: "Hey! Can I grab an iced oat latte to go?", zh: "嗨！我可以外帶一杯冰燕麥拿鐵嗎？" },
      { role: "other", speaker: "Barista 店員", en: "Sure thing! Any preference on ice or sweetness?", zh: "沒問題！冰度或甜度有什麼偏好嗎？" },
      { role: "you", speaker: "You 你", en: "Could you do light ice and half sweet, please? That's all, thanks!", zh: "麻煩幫我做少冰半糖！就這樣，謝謝！" },
    ],
  },

  restaurant_dining: {
    id: "restaurant_dining",
    title: "🍽️ 餐廳點餐與結帳實戰包",
    yt_query: "ordering food at a restaurant in english real conversation",
    related_lesson_ids: ["ScnAiHZRcL8", "dC6ZUN1UuNQ"],
    modifiers: [
      { en: "a table for two", zh: "兩位內用" },
      { en: "what's good here?", zh: "這裡招牌是什麼？" },
      { en: "on the side", zh: "醬料另外放" },
      { en: "no cilantro / no onions", zh: "不要香菜／洋蔥" },
      { en: "can I get a refill?", zh: "可以續杯嗎？" },
      { en: "to-go box / box this up", zh: "幫我打包外帶" },
      { en: "split the bill", zh: "分開結帳" },
      { en: "tap to pay", zh: "感應刷卡" },
      { en: "still or sparkling water?", zh: "一般水還是氣泡水？" },
    ],
    dialogue: [
      { role: "other", speaker: "Server 服務生", en: "Welcome in! Ready to order, or do you need a few more minutes?", zh: "歡迎光臨！準備好點餐了嗎，還是需要再看幾分鐘？" },
      { role: "you", speaker: "You 你", en: "Everything looks amazing—what do you recommend for first-timers?", zh: "每道看起來都超讚，第一次來你推薦點什麼？" },
      { role: "other", speaker: "Server 服務生", en: "Our braised beef noodles are a local favorite! Anything to drink?", zh: "我們的紅燒牛肉麵是在地人最愛！要點飲料嗎？" },
      { role: "you", speaker: "You 你", en: "I'll do that, and just tap water please. Also, could we split the bill later?", zh: "那我要點那個，配開水就好。另外等等可以分開結帳嗎？" },
    ],
  },

  shopping_clothes: {
    id: "shopping_clothes",
    title: "🛍️ 逛街試穿與消費實戰包",
    yt_query: "shopping clothes english conversation fitting room store",
    related_lesson_ids: ["f0xLjj8B72A", "erlNbYIAVVc", "ygjwSbkrbv4"],
    modifiers: [
      { en: "just browsing, thanks", zh: "先隨便看看謝謝" },
      { en: "fitting room", zh: "試衣間" },
      { en: "size up / size down", zh: "拿大一號／小一號" },
      { en: "runs small / runs large", zh: "版型偏小／偏大" },
      { en: "on sale / marked down", zh: "特價打折中" },
      { en: "out of stock", zh: "缺貨賣完了" },
      { en: "return policy", zh: "退換貨規定" },
      { en: "tax refund", zh: "退稅" },
      { en: "do you have this in black?", zh: "這款有黑色嗎？" },
    ],
    dialogue: [
      { role: "other", speaker: "Staff 店員", en: "Hey there! Let me know if you need help finding a size.", zh: "嗨你好！如果需要找尺寸隨時跟我說喔。" },
      { role: "you", speaker: "You 你", en: "Thanks! I'm mostly just browsing, but does this jacket come in a smaller size?", zh: "謝謝！我主要先隨便看看，不過這件外套有小一號的嗎？" },
      { role: "other", speaker: "Staff 店員", en: "Let me check—yes, we have one small left! Want to try it on?", zh: "我幫你查一下——有，剛好剩最後一件 S 號！要試穿嗎？" },
      { role: "you", speaker: "You 你", en: "Yes please! Where's the fitting room? And is this marked down today?", zh: "好呀謝謝！試衣間在哪裡？還有這件今天有特價嗎？" },
    ],
  },

  travel_explore: {
    id: "travel_explore",
    title: "✈️ 旅遊入住與在地探索實戰包",
    yt_query: "travel english conversation hotel airport checking in",
    related_lesson_ids: ["ODuEl4oNae0", "kYXiegTXsEs", "YWqU_QwCYCQ"],
    modifiers: [
      { en: "window or aisle seat?", zh: "靠窗還是走道？" },
      { en: "drop off my luggage", zh: "先寄放行李" },
      { en: "early check-in / late check-out", zh: "提早入住／延遲退房" },
      { en: "how far is it on foot?", zh: "走路大概要多久？" },
      { en: "a couple blocks away", zh: "就在幾條街外" },
      { en: "off the beaten path", zh: "私房冷門景點" },
      { en: "hidden gem", zh: "寶藏私房好店" },
      { en: "worth the hype", zh: "完全名不虛傳" },
    ],
    dialogue: [
      { role: "other", speaker: "Front Desk 櫃檯", en: "Welcome! Checking in today? May I see your passport?", zh: "歡迎！今天辦理入住嗎？方便看一下護照嗎？" },
      { role: "you", speaker: "You 你", en: "Here you go! Also, could we drop off our luggage before the room is ready?", zh: "給你！另外房間還沒好前，我們可以先寄放行李嗎？" },
      { role: "other", speaker: "Front Desk 櫃檯", en: "Of course! Are you planning to explore the neighborhood first?", zh: "當然可以！你們打算先在附近逛逛嗎？" },
      { role: "you", speaker: "You 你", en: "Yeah! Do you know any hidden gems or good brunch spots a couple blocks away?", zh: "對呀！你知道附近幾條街內有什麼私房好店或早午餐店嗎？" },
    ],
  },

  workplace_meeting: {
    id: "workplace_meeting",
    title: "💼 外商開會與職場協作實戰包",
    yt_query: "business english meeting phrases real workplace conversation",
    related_lesson_ids: ["R1vskiVDwl4", "jnPfz0WXLIM", "p7HKvqRI_Bo"],
    modifiers: [
      { en: "on the same page", zh: "達成共識／認知一致" },
      { en: "circle back", zh: "稍後再回頭討論" },
      { en: "take this offline", zh: "會後私下對接" },
      { en: "quick heads-up", zh: "提前知會一聲" },
      { en: "action items", zh: "後續待辦事項" },
      { en: "tight turnaround", zh: "交期很緊趕件" },
      { en: "loop someone in", zh: "把某人拉進討論" },
      { en: "hard stop at 3", zh: "三點準時要離席" },
      { en: "touch base", zh: "快速對一下進度" },
    ],
    dialogue: [
      { role: "other", speaker: "Teammate 同事", en: "Hey, do you have five minutes to touch base before the client call?", zh: "嗨，客戶會議前你有五分鐘快速對一下進度嗎？" },
      { role: "you", speaker: "You 你", en: "Sure! Just to make sure we're on the same page, are we locking in the Q2 timeline today?", zh: "好啊！確認一下我們的共識：我們今天要定案 Q2 時程對嗎？" },
      { role: "other", speaker: "Teammate 同事", en: "Yep, though pricing might take longer to debate.", zh: "對，不過報價細節可能會討論比較久。" },
      { role: "you", speaker: "You 你", en: "That's a fair point—let's keep it brief and take pricing offline so we stick to the agenda.", zh: "說得有道理——那我們長話短說，報價留到會後私下討論，才不會偏離議程。" },
    ],
  },

  social_smalltalk: {
    id: "social_smalltalk",
    title: "💬 朋友寒暄與社交破冰實戰包",
    yt_query: "real english conversation small talk catching up with friends",
    related_lesson_ids: ["XnbCSboujF4", "2xMAsJ2tzQ8", "suny-SfWufU"],
    modifiers: [
      { en: "how've you been?", zh: "你最近過得怎樣？" },
      { en: "what's keeping you busy?", zh: "最近都在忙什麼？" },
      { en: "it's been a while", zh: "好一陣子沒見了" },
      { en: "catch up over coffee", zh: "約喝咖啡敘敘舊" },
      { en: "I can totally relate", zh: "我完全懂超有共鳴" },
      { en: "count me in!", zh: "算我一份！" },
      { en: "rain check?", zh: "這次改天再約好嗎？" },
      { en: "no hard feelings", zh: "別介意不傷和氣" },
    ],
    dialogue: [
      { role: "other", speaker: "Friend 朋友", en: "Hey! It's been ages—what's been keeping you busy these days?", zh: "嗨！超久不見——你最近都在忙什麼呀？" },
      { role: "you", speaker: "You 你", en: "Honestly, work has been nonstop, and I've been practicing English every morning!", zh: "老實說工作忙個不停，而且我每天早上都在練英文！" },
      { role: "other", speaker: "Friend 朋友", en: "Oh nice, I can totally relate to the busy schedule. Free next weekend?", zh: "哇太讚了，忙翻的行程我完全懂。下週末有空嗎？" },
      { role: "you", speaker: "You 你", en: "Yes! We should definitely catch up over coffee—count me in!", zh: "有啊！我們一定要約喝咖啡敘舊，算我一份！" },
    ],
  },

  mood_feelings: {
    id: "mood_feelings",
    title: "💛 情緒抒發與暖心聊天實戰包",
    yt_query: "english vlog talking about feelings burnout decompressing",
    related_lesson_ids: ["pHv-Ms-NeHk", "w5KHFU-jIJk", "2xMAsJ2tzQ8"],
    modifiers: [
      { en: "completely wiped out", zh: "徹底累癱沒電了" },
      { en: "social battery is drained", zh: "社交電量耗盡" },
      { en: "need to decompress", zh: "需要放空舒壓" },
      { en: "on the fence", zh: "還在猶豫不決" },
      { en: "bummed out", zh: "覺得可惜失落" },
      { en: "made my day", zh: "今天心情超好" },
      { en: "hang in there", zh: "撐住加油！" },
      { en: "take a breather", zh: "喘口氣休息一下" },
    ],
    dialogue: [
      { role: "other", speaker: "Friend 朋友", en: "Hey, how are you holding up after this crazy week?", zh: "嗨，忙翻這週後你還撐得住嗎？" },
      { role: "you", speaker: "You 你", en: "Not gonna lie, I'm completely wiped out—my social battery is totally drained.", zh: "老實說我徹底累癱了，我的社交電量完全歸零。" },
      { role: "other", speaker: "Friend 朋友", en: "I totally get it. Do you want to skip tonight's party and just chill?", zh: "我完全懂。那今晚派對要不要直接跳過，改在家放空就好？" },
      { role: "you", speaker: "You 你", en: "Oh, that's a huge relief! I really just need a quiet night to decompress.", zh: "喔真是鬆了一大口氣！我現在真的只想安靜放空舒壓。" },
    ],
  },

  everyday_plans: {
    id: "everyday_plans",
    title: "☀️ 日常行程與隨興約會實戰包",
    yt_query: "daily life english vlog running errands weekend plans",
    related_lesson_ids: ["erlNbYIAVVc", "N6iRhDr_pVo", "4fsgqnat758"],
    modifiers: [
      { en: "run some errands", zh: "出門辦點雜事" },
      { en: "play it by ear", zh: "到時候看情況決定" },
      { en: "just wing it", zh: "隨興臨場發揮" },
      { en: "down for whatever", zh: "吃啥去哪我都隨意" },
      { en: "running a bit behind", zh: "快遲到幾分鐘" },
      { en: "call it a day", zh: "今天收工到此為止" },
      { en: "sleep on it", zh: "睡一覺再決定" },
      { en: "fair enough", zh: "有道理說得通" },
    ],
    dialogue: [
      { role: "other", speaker: "Friend 朋友", en: "What's your plan for Saturday? Want to grab lunch?", zh: "週六有什麼計畫？要不要約吃午餐？" },
      { role: "you", speaker: "You 你", en: "I'm gonna run some errands in the morning, then I'm free—I'm down for whatever!", zh: "我早上要去辦點雜事，之後就有空——吃什麼我都隨意！" },
      { role: "other", speaker: "Friend 朋友", en: "Cool, what if it rains? Should we book an indoor spot?", zh: "太好了，那如果下雨呢？要先訂室內餐廳嗎？" },
      { role: "you", speaker: "You 你", en: "Let's just play it by ear and wing it! Text me if you're running behind.", zh: "我們就看天氣隨機應變吧！快遲到的話再傳訊跟我說。" },
    ],
  },

  modern_media: {
    id: "modern_media",
    title: "📱 現代數位生活與追劇聊天包",
    yt_query: "english podcast talking about social media doomscrolling digital detox",
    related_lesson_ids: ["w5KHFU-jIJk", "wZa5CKDWq6U", "k9zTr2MAFRg"],
    modifiers: [
      { en: "fell down a rabbit hole", zh: "越滑越深掉進無底洞" },
      { en: "doomscrolling", zh: "停不下來狂滑手機" },
      { en: "binge-watch", zh: "一口氣狂追劇" },
      { en: "comfort show", zh: "療癒下飯神劇" },
      { en: "spoiler alert", zh: "暴雷警告" },
      { en: "went viral", zh: "一夜爆紅" },
      { en: "digital detox", zh: "數位排毒" },
      { en: "romanticize your life", zh: "幫日常製造儀式感" },
    ],
    dialogue: [
      { role: "other", speaker: "Friend 朋友", en: "You look sleepy today—were you up late last night?", zh: "你今天看起來好睏喔，昨晚很晚睡嗎？" },
      { role: "you", speaker: "You 你", en: "Yeah, I fell down a YouTube rabbit hole and ended up binge-watching travel vlogs!", zh: "對啊，我不小心掉進 YouTube 無底洞，一路狂看旅遊 Vlog！" },
      { role: "other", speaker: "Friend 朋友", en: "Haha, I've been trying to quit doomscrolling before bed too.", zh: "哈哈，我最近也在努力戒掉睡前狂滑手機。" },
      { role: "you", speaker: "You 你", en: "Same! I'm seriously thinking about doing a weekend digital detox.", zh: "我也是！我認真考慮週末來做一場數位排毒。" },
    ],
  },

  opinions_ielts: {
    id: "opinions_ielts",
    title: "🎯 深度觀點與雅思高分對談包",
    yt_query: "ielts speaking band 9 natural opinions discussion phrases",
    related_lesson_ids: ["YWqU_QwCYCQ", "gedoSfZvBgE", "kYXiegTXsEs"],
    modifiers: [
      { en: "not gonna lie", zh: "老實說不騙你" },
      { en: "to be specific", zh: "具體來說" },
      { en: "although it has its perks", zh: "雖然它有好處" },
      { en: "that being said", zh: "話雖如此" },
      { en: "double-edged sword", zh: "雙面刃" },
      { en: "boils down to", zh: "歸根究柢取決於" },
      { en: "take it with a grain of salt", zh: "保留態度聽聽就好" },
      { en: "pros outweigh the cons", zh: "利遠大於弊" },
    ],
    dialogue: [
      { role: "other", speaker: "Partner / Examiner", en: "Do you think remote work is better than working in an office?", zh: "你覺得遠距工作比進辦公室更好嗎？" },
      { role: "you", speaker: "You 你", en: "From my perspective, it's a bit of a double-edged sword.", zh: "從我的角度來看，這有點像是把雙面刃。" },
      { role: "other", speaker: "Partner / Examiner", en: "Interesting—why do you say that?", zh: "很有意思——怎麼說呢？" },
      { role: "you", speaker: "You 你", en: "Although the office has its perks, that being said, hybrid work boils down to flexibility—the pros far outweigh the cons.", zh: "雖然進辦公室有它的好處，但話雖如此，混合辦公歸根究柢贏在彈性——利遠大於弊。" },
    ],
  },
};

window.resolveScenarioForExpr = function (expr) {
  const S = window.SHADOWFLOW_SCENARIOS;
  const id = expr.id || "";
  const p = (expr.phrase || "").toLowerCase();
  const cat = expr.category || "";

  if (id === "hf_19" || p.includes("latte") || p.includes("coffee")) return S.coffee_order;
  if (["hf_20", "hf_22", "hf_23", "hf_63", "hf_64", "hf_65", "hf_66", "hf_67", "hf_68", "hf_69"].includes(id)) return S.restaurant_dining;
  if (id === "hf_24" || cat.includes("購物")) return S.shopping_clothes;
  if (cat.includes("旅遊")) return S.travel_explore;
  if (cat.includes("職場")) return S.workplace_meeting;
  if (cat.includes("人際")) return S.social_smalltalk;
  if (cat.includes("情緒")) return S.mood_feelings;
  if (cat.includes("現代生活")) return S.modern_media;
  if (cat.includes("雅思")) return S.opinions_ielts;
  return S.everyday_plans;
};
