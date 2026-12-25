/* 貝多媽媽 商品與門市資料（原型）
 * 芽米商品：照「2026 10訂購單-林口」（115.09.01 版）逐項輸入，價格與門市同價（不得低於芽米）
 * 自家商品（滴雞精、木耳飲、月子餐）規格與價格仍是示意，todo:true 標黃點
 * 正式版改由後台資料庫讀取
 */
window.BDM = {
  store: {
    brand: '貝多媽媽',
    brandEn: 'Beadooma',
    slogan: '健康・簡約・媽媽選品',
    company: '貝多行銷',            // TODO 公司全名與統編
    address: '新北市林口區文化三路一段468號',
    phone: '02-7751-5257',           // Khris 確認的對外電話（訂購單上的 02-2600-5619 不用）
    email: 'beedoomama@gmail.com',
    hours: '週一至週日 10:00–20:00', // TODO 示意，用 Google 商家實際時間取代
    line: '@beedoomama',              // TODO LINE 官方帳號 ID
    mapQuery: '貝多媽媽 芽米寶貝 林口門市 文化三路一段468號'
  },

  cnyCutoff: '2027-01-28T23:59:00+08:00', // 年前冷凍宅配最後收單（暫定）
  deliveryAreas: '林口、龜山、新莊、泰山、五股、八里、蘆竹（南崁）',

  // 寄餐活動（40贈8海報）
  keepPromo: { buy: 40, free: 8, freeDelivery: 3, note: '寄餐購買限林口門市' },

  shipping: {
    pickup:  { name: '門市自取', fee: 0, note: '林口門市取貨，現場出示訂單編號' },
    thu:     { name: '週四預約外送', fee: 100, freeOver: 699, todo: true, note: '林口、龜山、新莊、泰山、五股、八里、南崁' },
    frozen:  { name: '冷凍宅配', fee: 190, freeOver: 1900, todo: true, note: '低溫物流，全台本島' },
    ambient: { name: '常溫宅配', fee: 80, freeOver: 999, todo: true, note: '只限常溫商品' },
    keep:    { name: '寄餐（寄放林口門市）', fee: 0, note: '放門市冷凍庫，分次來拿或預約週四外送' }
  },

  categories: [
    { id: 'cny',    name: '新春年貨',   en: 'Lunar New Year', color: 'rose',   desc: '送長輩、送新手爸媽，年前就備好' },
    { id: 'meal',   name: '寶寶粥・泥', en: 'Baby Meals',     color: 'butter', desc: '寶寶泥、高湯粥，依月齡挑' },
    { id: 'adv',    name: '炊飯・燴料・麵', en: 'Next Step',  color: 'sky',    desc: '13 個月以上，練習咀嚼' },
    { id: 'snack',  name: '點心・米餅', en: 'Snacks',         color: 'mint',   desc: '米餅、凍乾、肉鬆、貝果、饅頭' },
    { id: 'mama',   name: '媽媽養生',   en: 'For Mama',       color: 'cream',  desc: '滴雞精、木耳飲、月子養生餐' }
  ],

  /* 系列商品：一個系列一頁，口味用 flavors 選
   * unit = 計價單位；price = 每單位價格；flavor.price 有填就以口味價為準
   * mark：季=季節限定 冬=冬季限定 new=新品
   */
  products: [
    // ── 新春年貨（自家商品，示意）──
    { id: 'cny-chicken', cat: 'cny', name: '新春滴雞精禮盒', spec: '20 入／盒', unit: '盒', price: 1880, list: 2280, temp: 'frozen', art: 'bottle', tag: '年貨熱銷', own: true, todo: true,
      desc: '產後補身、長輩送禮都合適。冷凍保存，隔水加熱即可飲用。', age: '' },
    { id: 'cny-8more', cat: 'cny', name: '8more 白木耳飲 新春箱', spec: '24 瓶／箱', unit: '箱', price: 960, list: 1080, temp: 'ambient', art: 'drink', tag: '自家品牌', own: true, todo: true,
      desc: '店裡自己做的白木耳飲，常溫配送，拜年手提剛好。', age: '' },
    { id: 'cny-snack', cat: 'cny', name: '寶寶新年點心袋', spec: '米餅 4 包＋純豬肉鬆 1 盒', unit: '袋', price: 810, temp: 'ambient', art: 'cracker', tag: '送小孩', todo: true,
      desc: '給親戚家的小朋友，比紅包更貼心。組合內容依現貨搭配。', age: '' },
    { id: 'cny-confine', cat: 'cny', name: '月子養生 年節套組', spec: '養生湯品 7 日份', unit: '組', price: 3980, temp: 'frozen', art: 'pot', tag: '限量', own: true, todo: true,
      desc: '年節期間坐月子的媽媽，不用麻煩家人張羅。', age: '' },

    // ── 寶寶粥・泥 ──
    { id: 'A', cat: 'meal', name: '寶寶泥', spec: '每組 2 包・80g／包', unit: '組', price: 140, temp: 'frozen', art: 'puree', age: '4 個月以上', season: '無調味', veg: true, brand: '芽米寶貝', tag: '第一口',
      desc: '副食品第一口，單一食材打成泥，好觀察過敏。',
      flavors: [['A03','南瓜泥','季'],['A04','地瓜泥'],['A05','馬鈴薯紅蘿蔔泥','季'],['A10','青花菜米泥','季'],['A11','小松菜米泥']] },
    { id: 'B', cat: 'meal', name: '蔬果高湯粥', spec: '每組 2 包・120g／包', unit: '組', price: 160, temp: 'frozen', art: 'bowl', age: '6 個月以上', season: '無調味', veg: true, brand: '芽米寶貝', tag: '入門首選',
      desc: '蔬果熬高湯，米粒煮到軟爛，剛開始吃粥的寶寶最適合。',
      flavors: [['B01','地瓜蘋果藜麥粥'],['B02','地瓜葉地瓜南瓜粥'],['B03','高麗菜黑木耳紅棗粥'],['B06','紫山藥紅豆芋頭粥'],['B09','青花玉米蓮藕粥'],['B10','栗子馬鈴薯紫米粥']] },
    { id: 'C', cat: 'meal', name: '雞骨高湯粥', spec: '每組 2 包・120g／包', unit: '組', price: 160, temp: 'frozen', art: 'bowl', age: '7 個月以上', season: '無調味', brand: '芽米寶貝', tag: '回購王',
      desc: '雞骨慢熬高湯，加入肉類蛋白質，口味最多、最好輪替。',
      flavors: [['C01','黑木耳吻魚菇菇粥'],['C02','高鈣魚仔蔬菜粥'],['C04','紫山藥洋蔥鮭魚粥'],['C05','咕雞咕雞蔬菜粥'],['C06','胡蘿蔔莧籽小雞粥'],['C07','田園蔬菜小牛粥'],['C08','鮮菇小牛藜麥粥'],['C09','蘋果香菇小雞粥'],['C10','高纖蔬食小豬粥'],['C13','根莖野菜吻魚粥'],['C15','酪梨鮭魚蔬菜粥'],['C16','元氣酪梨豬豬粥'],['C20','小米燕麥雞蓉粥'],['C21','台式豬豬羅宋粥'],['C22','枸杞地瓜小雞粥'],['C23','南瓜牛牛玉米粥']] },
    { id: 'CC', cat: 'meal', name: '魚骨高湯粥', spec: '每組 2 包・120g／包', unit: '組', price: 180, temp: 'frozen', art: 'fish', age: '7 個月以上', season: '無調味', brand: '芽米寶貝',
      desc: '魚骨熬湯，去刺魚肉，鮮味足，寶寶比較願意吃。',
      flavors: [['CC01','田園時蔬鯛魚粥'],['CC02','陽光彩蔬鯛魚粥'],['CC03','元氣蔬菜鱸魚粥'],['CC04','黃金鱘龍菇菇粥']] },
    { id: 'I', cat: 'meal', name: '高湯與單品', spec: '每組 3 包・120g／包', unit: '組', price: 140, temp: 'frozen', art: 'pot', age: '6 個月以上', season: '無調味', brand: '芽米寶貝',
      desc: '自己煮副食品的好幫手，高湯、高湯飯、蔬果麵。',
      flavors: [['I01','芽米雞骨高湯（6m+）'],['I02','芽米高湯飯（13m+）'],['I03','天然日曬蔬果麵（13m+，100g／包）']] },

    // ── 炊飯・燴料・麵 ──
    { id: 'D', cat: 'adv', name: '寶寶炊飯', spec: '每組 2 盒・150g／盒', unit: '組', price: 210, temp: 'frozen', art: 'rice', age: '13 個月以上', season: '微調味', brand: '芽米寶貝', tag: '人氣',
      desc: '從粥進階到飯，顆粒感剛好，練習咀嚼。',
      flavors: [['D01','藜麥地瓜鮮菇炊飯'],['D02','彩虹小雞木耳炊飯'],['D03','小豬芋頭藜麥炊飯'],['D04','莧籽牛肉蔬菜炊飯'],['D05','香檸羅勒豬豬炊飯'],['D06','松子青醬雞肉炊飯'],['D07','高麗菜豬肉鹽麴炊飯'],['D08','椰香咖哩雞肉炊飯'],['D09','日式鮭魚菇菇炊飯',null,230],['D10','紅醬牛肉起司炊飯',null,230],['D11','鹽麴海鮮起司炊飯',null,230],['D12','南洋椰香豬肉炊飯']] },
    { id: 'E', cat: 'adv', name: '燴料', spec: '每組 2 包・120g／包', unit: '組', price: 160, temp: 'frozen', art: 'jar', age: '13 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '淋在飯或麵上就是一餐，大人加熱也能一起吃。',
      flavors: [['E01','芽米美味肉燥'],['E03','馬鈴薯燉雞肉燴料'],['E04','鮮嫩小牛蔬菜燴料'],['E05','牛奶鮭魚馬鈴薯燴料'],['E07','義式茄香起司肉醬'],['E08','奶香時蔬雞肉燴料']] },
    { id: 'F', cat: 'adv', name: '烏龍麵食', spec: '每組 2 包・150g／包', unit: '組', price: 195, temp: 'frozen', art: 'noodle', age: '18 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '請依寶寶咀嚼、吞嚥能力，剪成適口大小。',
      flavors: [['F01','豚肉鮮蔬烏龍麵'],['F02','鯛魚蔬菜烏龍麵'],['F03','茄香牛肉烏龍麵'],['F04','日式嫩雞烏龍麵']] },
    { id: 'G', cat: 'adv', name: '芽米八寶粥', spec: '每組 2 包・120g／包', unit: '組', price: 140, temp: 'frozen', art: 'bowl', age: '15 個月以上', season: '微調味', veg: true, brand: '芽米寶貝',
      desc: '甜粥，點心時間或早餐都適合。', flavors: [['G01','芽米八寶粥']] },
    { id: 'J', cat: 'adv', name: '手工水餃', spec: '每包約 25 顆・500g±15g', unit: '包', price: 205, temp: 'frozen', art: 'dumpling', age: '18 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '小顆好入口，冬季限定。', flavors: [['J01','手工高麗菜豬肉水餃','冬'],['J02','手工玉米豬肉水餃','冬']] },

    // ── 點心・米餅 ──
    { id: 'R', cat: 'snack', name: '大家好米餅', spec: '棒狀 45g／米菓棒 40g', unit: '包', price: 140, temp: 'ambient', art: 'stick', age: '', season: '無調味', veg: true, brand: '芽米寶貝', tag: '新口味',
      desc: '常溫好攜帶，出門、搭車安撫神器。',
      flavors: [['R01','棒狀米餅（原味）','new'],['R08','棒狀米餅（藍莓）','new'],['R09','棒狀米餅（香蕉）','new'],['R13','棒狀米餅（蘋果）','new'],['R12','米菓棒（菠菜）','new']] },
    { id: 'S', cat: 'snack', name: '水果凍乾', spec: '12g／包', unit: '包', price: 140, temp: 'ambient', art: 'berry', age: '12 個月以上', season: '無調味', veg: true, brand: '芽米寶貝',
      desc: '整顆水果冷凍乾燥，入口即化。', flavors: [['S01','芽米草莓凍乾'],['S02','芽米蘋果凍乾']] },
    { id: 'Q', cat: 'snack', name: '寶寶純豬肉鬆', spec: '每盒 8 包・13g×8', unit: '盒', price: 250, temp: 'ambient', art: 'jar', age: '12 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '小包裝不怕受潮，拌粥拌飯都好用。', flavors: [['Q01','原味'],['Q02','海藻']] },
    { id: 'K', cat: 'snack', name: '脆皮Q心貝果', spec: '單顆', unit: '個', price: 55, temp: 'frozen', art: 'bagel', age: '18 個月以上', season: '微調味', brand: '芽米寶貝',
      desc: '外脆內Q，回烤一下就好吃。', flavors: [['K01','貝果（原味）80g'],['K02','貝果（起司）90g',null,60]] },
    { id: 'M', cat: 'snack', name: '寶寶饅頭', spec: '每包', unit: '包', price: 182, temp: 'frozen', art: 'bun', age: '', brand: '芽米寶貝',
      desc: '蒸一下就能吃，早餐最省事。', flavors: [['M1','無糖無鹽饅頭'],['M2','無堅果饅頭',null,185],['M3','有堅果饅頭',null,189]] },
    { id: 'Z01', cat: 'snack', name: '袋熊走保溫保冷袋', spec: '單個', unit: '個', price: 250, temp: 'ambient', art: 'bag', age: '', brand: '芽米寶貝',
      desc: '寄餐外帶、出門裝副食品都好用。（門市加購價 $150）' },

    // ── 媽媽養生（自家，示意）──
    { id: 'mm-chicken', cat: 'mama', name: '滴雞精', spec: '10 入', unit: '盒', price: 980, temp: 'frozen', art: 'bottle', own: true, todo: true, age: '',
      desc: '孕期、產後、哺乳期補充。' },
    { id: 'mm-8more', cat: 'mama', name: '8more 白木耳飲', spec: '單瓶', unit: '瓶', price: 45, temp: 'ambient', art: 'drink', own: true, todo: true, age: '',
      desc: '店裡招牌，冰過更好喝。' },
    { id: 'mm-confine', cat: 'mama', name: '孕期月子養生餐', spec: '單日份', unit: '日', price: 680, temp: 'frozen', art: 'pot', own: true, todo: true, age: '',
      desc: '一天份湯品與主食，可預訂連續配送。' }
  ],

  // 首頁「回購清單」
  bestSellers: ['C', 'B', 'D', 'R'],

  // 會員示意資料（正式版從 POS 同步）
  demoMember: {
    name: '王○○', level: '芽芽會員', points: 386, since: '2023-05',
    keep: [
      { item: '雞骨高湯粥', left: 17, total: 48, exp: '2027-03-31' },
      { item: '寶寶炊飯', left: 6, total: 20, exp: '2027-02-28' }
    ],
    orders: [
      { date: '2026-12-18', no: 'S20261218-032', amount: 1260, where: '門市' },
      { date: '2026-11-30', no: 'S20261130-011', amount: 6400, where: '門市' }
    ]
  },

  tips: '肉筋、魚刺、蔬菜粗纖維屬於食材天然構造，生產前都經人工挑除，但無法百分之百去除，吃之前請留意。初期嘗試泥類或粥類，建議加高湯或開水調整濃稠度。13 個月以上系列口感會有明顯顆粒，請放慢速度、小口餵食。'
};
