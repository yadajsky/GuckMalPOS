/**
 * Static Configuration, Brand Themes, Kitchen Prep Specs & Settings Definitions
 */

const SAUCES = ['ซอสมะเขือเทศ', 'ซอสพริก', 'มายองเนส', 'ทาร์ทาร์ซอส'];

const SAUCE_ICONS = {
  'ซอสมะเขือเทศ': '🍅',
  'ซอสพริก': '🌶️',
  'มายองเนส': '🥣',
  'ทาร์ทาร์ซอส': '🥒'
};

const CHN = ['In-store', 'Grab', 'Lineman', 'Shopee'];

const BRAND_META = {
  chicken: {
    name: 'Guck mal! Chicken',
    short: 'Guck mal!',
    icon: '🍗',
    primary: '#E62E2D',
    primarySoft: '#FFF0F0',
    accent: '#F5A623',
    accentSoft: '#FFF8EB',
    bg: '#FAF7F2'
  },
  cheesecake: {
    name: 'Kuu Kuu Cheesecake',
    short: 'Kuu Kuu',
    icon: '🧀',
    primary: '#D94E4E',
    primarySoft: '#FDF0F0',
    accent: '#F0A830',
    accentSoft: '#FFF8EA',
    bg: '#FDF8F3'
  }
};

// Kitchen preparation piece counts & air fryer parameters (from Guck_mal_Prep.txt)
const MENU_PREP_SPECS = {
  'Guck mal! Crispy Thigh': {
    brand: 'chicken',
    pieces: 'สะโพกไก่กรอบ 1 ชิ้น',
    shortPortion: 'สะโพก 1 ชิ้น',
    temp: '200°C',
    time: '16 นาที',
    instruction: 'หม้อทอด 200°C ทอด 16 นาที'
  },
  'Guck mal! Boneless Bites': {
    brand: 'chicken',
    pieces: 'ชังกี้ไบท์ 7 ชิ้น',
    shortPortion: 'ชังกี้ไบท์ 7 ชิ้น',
    temp: '200°C',
    time: '8 นาที',
    instruction: 'หม้อทอด 200°C ทอด 8 นาที'
  },
  'Guck mal! Wedge Fries': {
    brand: 'chicken',
    pieces: 'Wedge Fries 100g',
    shortPortion: '100g',
    temp: '200°C',
    time: '12 นาที',
    instruction: 'หม้อทอด 200°C ทอด 12 นาที'
  },
  'Guck mal! Chicken Pop': {
    brand: 'chicken',
    pieces: 'ไก่ป๊อบ 8 ชิ้น',
    shortPortion: 'ไก่ป๊อบ 8 ชิ้น',
    temp: '200°C',
    time: '6 นาที',
    instruction: 'หม้อทอด 200°C ทอด 6 นาที'
  },
  'Guck mal! Chicken Nuggets': {
    brand: 'chicken',
    pieces: 'นักเก็ต 6 ชิ้น',
    shortPortion: 'นักเก็ต 6 ชิ้น',
    temp: '200°C',
    time: '12 นาที',
    instruction: 'หม้อทอด 200°C ทอด 12 นาที'
  },
  'Guck mal! Crispy Sticks': {
    brand: 'chicken',
    pieces: 'ชิกกี้สติก 7 ชิ้น',
    shortPortion: 'ชิกกี้สติก 7 ชิ้น',
    temp: '200°C',
    time: '6 นาที',
    instruction: 'หม้อทอด 200°C ทอด 6 นาที'
  },
  'Guck mal! Thighny Sticks': {
    brand: 'chicken',
    pieces: 'สะโพกไก่กรอบ 1 ชิ้น + ชิกกี้สติก 6 ชิ้น',
    shortPortion: 'สะโพก 1 + สติก 6',
    temp: '200°C',
    time: '16 นาที',
    instruction: 'หม้อทอด 200°C 16 นาที (ผ่านไป 1.5 นาทีเอา stick ออก)'
  },
  'Guck mal! Thighny Bites': {
    brand: 'chicken',
    pieces: 'สะโพกไก่กรอบ 1 ชิ้น + ชังกี้ไบท์ 7 ชิ้น',
    shortPortion: 'สะโพก 1 + ชังกี้ 7',
    temp: '200°C',
    time: '16 นาที',
    instruction: 'หม้อทอด 200°C 16 นาที (ผ่านไป 1.5 นาทีเอา ชังกี้ไบท์ ออก)'
  },
  'Guck mal! Duo Snacks': {
    brand: 'chicken',
    pieces: 'ไก่ป๊อบ 8 ชิ้น + นักเก็ต 5 ชิ้น',
    shortPortion: 'ป๊อบ 8 + นักเก็ต 5',
    temp: '200°C',
    time: '7 นาที',
    instruction: 'หม้อทอด 200°C 7 นาที (เอาป๊อบออกตอนเหลือ 1 นาที)'
  },
  'Guck mal! Happy Trio': {
    brand: 'chicken',
    pieces: 'สะโพกไก่กรอบ 1 ชิ้น + ชังกี้ไบท์ 7 ชิ้น + นักเก็ต 5 ชิ้น',
    shortPortion: 'สะโพก 1 + ชังกี้ 7 + นักเก็ต 5',
    temp: '200°C',
    time: '16 นาที',
    instruction: 'หม้อทอด 200°C 16 นาที (ผ่านไป 1.5 นาทีเอา ชังกี้ไบท์ ออก ผ่านไป 1.5 นาทีเอา นักเก็ต ออก)'
  },
  'Guck mal! Party Trio': {
    brand: 'chicken',
    pieces: 'ชังกี้ไบท์ 7 ชิ้น + ไก่ป๊อบ 7 ชิ้น + ชิกกี้สติก 6 ชิ้น',
    shortPortion: 'ชังกี้ 7 + ป๊อบ 7 + สติก 6',
    temp: '200°C',
    time: '6 นาที',
    instruction: 'หม้อทอด 200°C ทอด 6 นาที'
  },
  'Rice': {
    brand: 'chicken',
    pieces: 'ข้าวสวย 150g',
    shortPortion: '150g',
    temp: '-',
    time: '-',
    instruction: 'ตักใส่กล่องพร้อมเสิร์ฟ'
  },
  'Cheesecake 10 cm': {
    brand: 'cheesecake',
    pieces: 'เค้ก 1 ก้อน (10 ซม.)',
    shortPortion: '1 ก้อน (10 cm)',
    temp: 'แช่เย็น',
    time: '-',
    instruction: 'บรรจุกล่องกลมพร้อมช้อน 2 คัน'
  },
  'Biscoff topping': {
    brand: 'cheesecake',
    pieces: 'Biscoff 2 แท่ง (15.6g)',
    shortPortion: '2 แท่ง',
    temp: '-',
    time: '-',
    instruction: 'บรรจุกระปุกบิสคอฟ'
  }
};

const DEFAULT_SETTINGS = {
  gp: 0.321,
  bundle: 0.17,
  bundle_2: 0.17,
  bundle_3: 0.15,
  tartar_in: 10,
  tartar_dl: 15,
  preheat: 3,
  order_edit_hours: 24,
  inv_chicken: 2843,
  inv_cheesecake: 4685,
  open_net_chicken: 2479.09,
  open_net_cheesecake: 2052.33,
  open_profit_chicken: 1280.23,
  open_profit_cheesecake: 863.14
};

// Standard presets merged with existing investment item names in Settings
const DEFAULT_INVEST_ITEMS = {
  chicken: [
    'Packaging & Boxes',
    'Air Fryer / Kitchen Equipment',
    'Cooking Oil & Utilities',
    'Raw Chicken Stock',
    'Marketing & Ads'
  ],
  cheesecake: [
    'Cake Boxes & Spoons',
    'Baking Equipment & Moulds',
    'Cream Cheese & Dairy Stock',
    'Marketing & Ads'
  ]
};

const SETTING_GROUPS = [
  {
    title: '🛵 Delivery Commissions & Surcharges',
    desc: 'Platform fee percentages and extra sauce pricing rules',
    items: [
      { key: 'gp', title: 'Delivery App GP Fee (%)', desc: 'Commission deducted on Grab, Lineman, and Shopee orders (e.g. 32.1%)', unit: '%', isPct: true },
      { key: 'bundle_2', title: 'Chicken Custom Set — 2 Menus Discount (%)', desc: 'Discount when 2 single chicken menus are bundled (applies only to chicken)', unit: '%', isPct: true },
      { key: 'bundle_3', title: 'Chicken Custom Set — 3+ Menus Discount (%)', desc: 'Discount when 3+ single chicken menus are bundled (applies only to chicken)', unit: '%', isPct: true },
      { key: 'bundle', title: 'Custom Set Bundle Fallback Discount (%)', desc: 'Fallback discount for custom bundle sets', unit: '%', isPct: true },
      { key: 'tartar_in', title: 'Tartar Sauce Surcharge — In-Store', desc: 'Extra charge per item for dine-in / takeaway', unit: '฿' },
      { key: 'tartar_dl', title: 'Tartar Sauce Surcharge — Delivery', desc: 'Extra charge per item on delivery channels', unit: '฿' }
    ]
  },
  {
    title: '🔒 Operational Controls & Order Security',
    desc: 'Audit rules and modification time limits for submitted orders',
    items: [
      { key: 'order_edit_hours', title: 'Order Edit & Cancel Time Limit', desc: 'Hours after placement during which orders can be edited/cancelled (0 = unlimited)', unit: 'hrs' }
    ]
  },
  {
    title: '🔥 Kitchen & Prep Timing',
    desc: 'Equipment warm-up parameters for order prep schedules',
    items: [
      { key: 'preheat', title: 'Air Fryer Preheat Duration', desc: 'Warm-up time added once per batch in the cooking timeline', unit: 'min' }
    ]
  },
  {
    title: '🏦 Starting Capital & Pre-POS Opening Balances',
    desc: 'Initial investment amounts and historical figures recorded before launching this POS',
    items: [
      { key: 'inv_chicken', title: 'Guck mal! Chicken — Initial Startup Capital', desc: 'Base equipment & setup investment before dated log entries below', unit: '฿' },
      { key: 'inv_cheesecake', title: 'Kuu Kuu Cheesecake — Initial Startup Capital', desc: 'Base baking equipment & setup investment before dated log entries below', unit: '฿' },
      { key: 'open_net_chicken', title: 'Guck mal! Chicken — Pre-POS Cumulative Net Sales', desc: 'Net sales logged before launching POS (counts toward payback)', unit: '฿' },
      { key: 'open_net_cheesecake', title: 'Kuu Kuu Cheesecake — Pre-POS Cumulative Net Sales', desc: 'Net sales logged before launching POS (counts toward payback)', unit: '฿' },
      { key: 'open_profit_chicken', title: 'Guck mal! Chicken — Pre-POS Cumulative Net Profit', desc: 'Net profit earned prior to launching POS', unit: '฿' },
      { key: 'open_profit_cheesecake', title: 'Kuu Kuu Cheesecake — Pre-POS Cumulative Net Profit', desc: 'Net profit earned prior to launching POS', unit: '฿' }
    ]
  }
];

// Initial chicken purchase table provided by owner:
// - totalFull (ราคาเต็ม × จำนวน) → used for Stock / WAC cost calculation
// - totalNet  (ราคาหลังลด × จำนวน) → used for Investment calculation
const INITIAL_CHICKEN_PURCHASES = [
  { id: 'Init#01', date: '2026-10-23', raw: 'กล่องเบอร์เกอร์คราฟท์ Burger Box B (50 ใบ)', name: 'กล่อง', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', fullUnitPrice: 110, totalFull: 110, netUnitPrice: 87, totalNet: 87 },
  { id: 'Init#02', date: '2026-10-23', raw: 'ตะเกียบซองกระดาษ ismore สีดำ (100 คู่)', name: 'ตะเกียบ', packs: 1, packSize: 100, qtyAdded: 100, unit: 'pair', fullUnitPrice: 51, totalFull: 51, netUnitPrice: 50, totalNet: 50 },
  { id: 'Init#03', date: '2026-10-23', raw: 'ถ้วยน้ำจิ้มฝาติด ตราแมว 2oz (50 ชิ้น)', name: 'ถ้วยน้ำจิ้ม', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', fullUnitPrice: 23, totalFull: 23, netUnitPrice: 17, totalNet: 17 },
  { id: 'Init#04', date: '2026-10-23', raw: 'ถุงหูหิ้วใสไฮโซ LL 6x14 นิ้ว (50 ใบ)', name: 'ถุงพลาสติก', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', fullUnitPrice: 39, totalFull: 39, netUnitPrice: 39, totalNet: 39 },
  { id: 'Init#05', date: '2026-11-01', raw: 'แมคเคน มันฝรั่งเวดจ์ผับสไตล์ 750 ก.', name: 'Wegde Fries Mccain', packs: 1, packSize: 750, qtyAdded: 750, unit: 'g', fullUnitPrice: 211, totalFull: 211, netUnitPrice: 180, totalNet: 180 },
  { id: 'Init#06', date: '2026-11-02', raw: 'ซันแวลเล่ย์ นักเก็ตไก่', name: 'นักเก็ต', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 209, totalFull: 209, netUnitPrice: 209, totalNet: 209 },
  { id: 'Init#07', date: '2026-11-02', raw: 'ซันแวลเล่ย์ ชิกเก้นสติ๊ก 1 กก.', name: 'Chicky Stick', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 209, totalFull: 209, netUnitPrice: 209, totalNet: 209 },
  { id: 'Init#08', date: '2026-11-02', raw: 'ซันแวลเล่ย์ ชังค์กี้ไบท์ (1 แถม 1 ราคา 229 บาท หาร 2)', name: 'ชังกี้ไบท์', packs: 2, packSize: 1000, qtyAdded: 2000, unit: 'g', fullUnitPrice: 114.5, totalFull: 229, netUnitPrice: 114.5, totalNet: 229 },
  { id: 'Init#09', date: '2026-11-02', raw: 'ซันแวลเล่ย์ เนื้อสะโพกไก่กรอบ 1 กก.', name: 'เนื้อสะโพกไก่กรอบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 189, totalFull: 189, netUnitPrice: 184, totalNet: 184 },
  { id: 'Init#10', date: '2026-11-02', raw: 'ซันแวลเล่ย์ ไก่ป๊อป รสดั้งเดิม 1 กก.', name: 'ไก่ป๊อบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 169, totalFull: 169, netUnitPrice: 169, totalNet: 169 },
  { id: 'Init#11', date: '2026-11-14', raw: 'ซันแวลเล่ย์ ไก่ป๊อปดั้งเดิม 1 กก.', name: 'ไก่ป๊อบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 169, totalFull: 169, netUnitPrice: 164, totalNet: 164 },
  { id: 'Init#12', date: '2026-11-14', raw: 'ซันแวลเล่ย์ ไก่ทอดแช่แข็ง 1 กก. สะโพกไก่กรอบ', name: 'เนื้อสะโพกไก่กรอบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 199, totalFull: 199, netUnitPrice: 182, totalNet: 182 },
  { id: 'Init#13', date: '2026-11-14', raw: 'ซันแวลเล่ย์ นักเก็ตไก่ 1 กก.', name: 'นักเก็ต', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 195, totalFull: 195, netUnitPrice: 178, totalNet: 178 },
  { id: 'Init#14', date: '2026-11-14', raw: 'ถ้วยน้ำจิ้มฝาติด ตราแมว 2oz (50 ชิ้น)', name: 'ถ้วยน้ำจิ้ม', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', fullUnitPrice: 23, totalFull: 23, netUnitPrice: 17, totalNet: 17 },
  { id: 'Init#15', date: '2026-11-18', raw: 'ซันแวลเล่ย์ ชิกเก้นสติ๊ก 1 กก.', name: 'Chicky Stick', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 229, totalFull: 229, netUnitPrice: 194, totalNet: 194 },
  { id: 'Init#16', date: '2026-11-25', raw: 'กล่องเบอร์เกอร์คราฟท์ Burger Box B (50 ใบ)', name: 'กล่อง', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', fullUnitPrice: 110, totalFull: 110, netUnitPrice: 77, totalNet: 77 },
  { id: 'Init#17', date: '2026-11-28', raw: 'ซันแวลเล่ย์ ชังค์กี้ไบท์ 1000 ก.', name: 'ชังกี้ไบท์', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 229, totalFull: 229, netUnitPrice: 204, totalNet: 204 },
  { id: 'Init#18', date: '2026-12-04', raw: 'ซันแวลเล่ย์ เนื้อสะโพกไก่กรอบแช่แข็ง 1 กก.', name: 'เนื้อสะโพกไก่กรอบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 189, totalFull: 189, netUnitPrice: 188.5, totalNet: 188.5 },
  { id: 'Init#19', date: '2026-12-04', raw: 'ซันแวลเล่ย์ นักเก็ตไก่แช่แข็ง 1 กก.', name: 'นักเก็ต', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 169, totalFull: 169, netUnitPrice: 168.5, totalNet: 168.5 },
  { id: 'Init#20', date: '2026-12-16', raw: 'ซันแวลเล่ย์ ชิกเก้นสติ๊กแช่แข็ง 1000 ก.', name: 'Chicky Stick', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', fullUnitPrice: 179, totalFull: 179, netUnitPrice: 173, totalNet: 173 }
];
