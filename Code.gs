const IDS = {
  chicken: '1LrzcU8AAW99UhVyVqcWksKTZtlO3IwxNWKEUmzuffJI',
  cheesecake: '1fQr68HQt7Tbd8nmXx4zl_GHjdRnzbtlRIQlOhanZo5c'
};
const CH = ['chicken', 'cheesecake'];
const MH = ['Menu', 'Type', 'InStore', 'Delivery', 'Image', 'Food', 'Pack', 'Steps', 'Shopee'];
const IH = ['Date', 'Item', 'Amount'];
const SH = ['Date', 'Order', 'Brand', 'Item', 'Sauces', 'Qty', 'Channel', 'UnitPrice', 'Free', 'Gross', 'Discount', 'Extra', 'GP', 'NetRevenue', 'Cost', 'Profit'];
const STKH = ['Ingredient', 'StockQty', 'Unit', 'PackSize', 'AvgUnitCost', 'LastUpdated', 'Adjustment'];
const PURH = ['Date', 'Ingredient', 'Packs', 'QtyAdded', 'Unit', 'TotalPaid', 'UnitCostAfter', 'Note'];
const CH_CANCEL = ['CancelledAt', 'Reason'].concat(SH);
const DEF = {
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

const _ssCache = {};
function ss_(b) {
  if (!_ssCache[b]) {
    _ssCache[b] = SpreadsheetApp.openById(IDS[b]);
  }
  return _ssCache[b];
}

const dt_ = (v, b) => v instanceof Date ? Utilities.formatDate(v, ss_(b).getSpreadsheetTimeZone(), 'yyyy-MM-dd HH:mm:ss') : v;

function clearCache_() {
  try {
    CacheService.getScriptCache().remove('pos_state');
  } catch (e) {}
}

// ---------- Input validation helpers ----------
function requireBrand_(b) {
  if (CH.indexOf(b) === -1) throw new Error('Invalid brand: ' + b);
}
function requireString_(v, label) {
  if (typeof v !== 'string' || !v.trim()) throw new Error(label + ' must be a non-empty string');
}
function requireNumber_(v, label) {
  if (typeof v !== 'number' || isNaN(v)) throw new Error(label + ' must be a valid number');
}
function requirePositiveInt_(v, label) {
  if (typeof v !== 'number' || isNaN(v) || v < 1 || v !== Math.floor(v)) throw new Error(label + ' must be a positive integer');
}
function requireArray_(v, label) {
  if (!Array.isArray(v) || v.length === 0) throw new Error(label + ' must be a non-empty array');
}

function tab_(b, n, h) {
  const s = ss_(b);
  let t = s.getSheetByName(n);
  if (!t) {
    t = s.insertSheet(n);
    t.appendRow(h);
  }
  return t;
}

function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'state') {
    return ContentService.createTextOutput(JSON.stringify(getState()))
      .setMimeType(ContentService.MimeType.JSON);
  }
  try {
    return HtmlService.createTemplateFromFile('index')
      .evaluate()
      .setTitle('Guck mal! & Kuu Kuu POS')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width,initial-scale=1');
  } catch (err) {
    return HtmlService.createHtmlOutputFromFile('index')
      .setTitle('Guck mal! & Kuu Kuu POS')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width,initial-scale=1');
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// Whitelist of functions the frontend is allowed to call via doPost.
const ALLOWED_FN = [
  'getState', 'saveOrder', 'deleteOrder', 'cancelOrder', 'replaceOrder',
  'restoreOrder', 'saveIng', 'addIng', 'logPurchase', 'bulkLogPurchases',
  'seedChickenPurchases', 'deletePurchase',
  'adjustStock', 'setStockAdjustment', 'bulkAdjustStock',
  'saveSet', 'addMenu', 'updateMenu', 'addInvest', 'delInvest', 'savePrice'
];

function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  const fn = body.fn;
  const args = body.args || [];
  if (ALLOWED_FN.indexOf(fn) === -1) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: 'Unknown function: ' + fn }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  try {
    const result = this[fn](...args);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, data: result }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function menuSeed_() {
  const P = 'ถุงพลาสติก:1;กล่อง:1;ถ้วยน้ำจิ้ม:1;กระดาษไขรองกล่อง:0.5;ตะเกียบ:1;ค่าไฟ:1;ค่าน้ำมัน:10';
  const T = 'เนื้อสะโพกไก่กรอบ:92', B = 'ชังกี้ไบท์:107.3', F = 'Wegde Fries Mccain:100',
        O = 'ไก่ป๊อบ:96.9', N = 'นักเก็ต:124.2', K = 'Chicky Stick:103';
  const j = (...a) => a.join(';'), G = 'Guck mal! ';
  return {
    chicken: [
      [G + 'Crispy Thigh', 'single', 59, 79, '', T, P, 'Thigh@16'],
      [G + 'Boneless Bites', 'single', 49, 59, '', B, P, 'Bites@8'],
      [G + 'Wedge Fries', 'single', 79, 109, '', F, P, 'Fries@12'],
      [G + 'Chicken Pop', 'single', 49, 59, '', O, P, 'Pop@6'],
      [G + 'Chicken Nuggets', 'single', 79, 89, '', N, P, 'Nuggets@12'],
      [G + 'Crispy Sticks', 'single', 79, 89, '', K, P, 'Sticks@6'],
      [G + 'Thighny Sticks', 'set', 99, 129, '', j(T, K), P, 'Sticks@6;Thigh@16'],
      [G + 'Thighny Bites', 'set', 89, 119, '', j(T, B), P, 'Bites@8;Thigh@16'],
      [G + 'Duo Snacks', 'set', 99, 129, '', j(O, N), P, 'Pop@6;Nuggets@7'],
      [G + 'Happy Trio', 'set', 139, 179, '', j(T, B, N), P, 'Bites@8;Nuggets@12;Thigh@16'],
      [G + 'Party Trio', 'set', 129, 169, '', j(B, O, K), P, 'Pop@6;Bites@6;Sticks@6'],
      ['Rice', 'addon', 10, 15, '', 'ข้าวสวย:150', 'กล่อง:1;กระดาษไขรองกล่อง:0.5', '']
    ],
    cheesecake: [
      ['Cheesecake 10 cm', 'single', 150, 189, '', 'ครีมชีส:100;ไข่ไก่เบอร์ 1:0.75;น้ำตาล:25;เกลือ:0.25;เลม่อน:1.75;วิปครีม:50;กลิ่นวนิลา:1.25;แป้งข้าวโพด:2.5', 'ถุงกระดาษ:1;กล่องกลม:1;ช้อน:2;กระดาษไขรองอบ:1;ค่าไฟ:1', ''],
      ['Biscoff topping', 'addon', 20, 20, '', 'Biscoff แท่ง:23.4', 'กระปุกบิสคอฟ:1', '']
    ]
  };
}

function ensure_() {
  const seed = menuSeed_();
  CH.forEach(b => {
    const t = tab_(b, 'POS_Menu', MH);
    if (t.getRange(1, 9).getValue() !== 'Shopee') t.getRange(1, 9).setValue('Shopee');
    if (t.getLastRow() < 2) {
      t.getRange(2, 1, seed[b].length, MH.length).setValues(seed[b].map(r => r.concat([''])));
    }
    tab_(b, 'POS_Sales', SH);
    tab_(b, 'POS_Investments', IH);
    tab_(b, 'POS_Cancelled', CH_CANCEL);
    cleanSales_(b);
  });
  const s = tab_('chicken', 'POS_Settings', ['Key', 'Value']);
  if (s.getLastRow() < 2) {
    const r = Object.entries(DEF);
    s.getRange(2, 1, r.length, 2).setValues(r);
  } else {
    // Auto-sync any missing keys from DEF into POS_Settings
    const d = s.getDataRange().getValues();
    const existing = {};
    for (let i = 1; i < d.length; i++) {
      if (d[i][0]) existing[d[i][0]] = true;
    }
    const toAppend = [];
    Object.keys(DEF).forEach(k => {
      if (!existing[k]) toAppend.push([k, DEF[k]]);
    });
    if (toAppend.length) {
      s.getRange(s.getLastRow() + 1, 1, toAppend.length, 2).setValues(toAppend);
    }
  }
}

// ---------- Cleanup of hand-entered / imported POS_Sales rows ----------
const CHANNEL_STD = {
  'in store': 'In-store', 'instore': 'In-store', 'in-store': 'In-store', 'walk in': 'In-store', 'walk-in': 'In-store',
  'dine in': 'In-store', 'dine-in': 'In-store', 'take away': 'In-store', 'takeaway': 'In-store',
  'grab': 'Grab', 'grabfood': 'Grab', 'grab food': 'Grab',
  'lineman': 'Lineman', 'line man': 'Lineman',
  'shopee': 'Shopee', 'shopeefood': 'Shopee', 'shopee food': 'Shopee'
};

// Returns {y, mo, d, h, mi, s} or null. Reads Date objects, "yyyy-MM-dd HH:mm[:ss]" and "dd/MM[/yyyy] HH:mm".
function dtParts_(v, tz) {
  if (v instanceof Date) {
    const f = Utilities.formatDate(v, tz, 'yyyy-M-d-H-m-s').split('-').map(Number);
    return { y: f[0], mo: f[1], d: f[2], h: f[3], mi: f[4], s: f[5] };
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return { y: +m[1], mo: +m[2], d: +m[3], h: +(m[4] || 0), mi: +(m[5] || 0), s: +(m[6] || 0) };
  m = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?:\s+(\d{1,2})[:.](\d{2}))?/);
  if (m) {
    let y = m[3] ? +m[3] : new Date().getFullYear();
    if (y < 100) y += 2000;
    if (y > 2400) y -= 543;            // Buddhist-era year
    return { y: y, mo: +m[2], d: +m[1], h: +(m[4] || 0), mi: +(m[5] || 0), s: 0 };
  }
  return null;
}

function cleanSales_(b) {
  const t = ss_(b).getSheetByName('POS_Sales');
  if (!t || t.getLastRow() < 2) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) {
    Logger.log('cleanSales_: could not acquire lock for brand ' + b + ', skipping cleanup');
    return;
  }
  try {
    const tz = t.getParent().getSpreadsheetTimeZone();
    const rng = t.getRange(2, 1, t.getLastRow() - 1, SH.length);
    const d = rng.getValues();
    const p2 = n => ('0' + n).slice(-2);
    let changed = false;

    d.forEach(r => {
      if (r.every(v => v === '' || v === null)) return;

      // Date -> same text format the app writes (yyyy-MM-dd HH:mm:ss)
      const p = r[0] !== '' ? dtParts_(r[0], tz) : null;
      if (p) {
        const txt = p.y + '-' + p2(p.mo) + '-' + p2(p.d) + ' ' + p2(p.h) + ':' + p2(p.mi) + ':' + p2(p.s);
        if (r[0] !== txt) { r[0] = txt; changed = true; }
      }

      // Order ID: same date+time = same order, e.g. IMP-2611081300
      if (!String(r[1]).trim() && p) {
        r[1] = 'IMP-' + String(p.y).slice(-2) + p2(p.mo) + p2(p.d) + p2(p.h) + p2(p.mi);
        changed = true;
      }

      // Brand: lowercase (blank -> this sheet's brand)
      let br = String(r[2]).trim().toLowerCase();
      if (!br) br = b;
      else if (/cheese|kuu/.test(br)) br = 'cheesecake';
      else if (/guck|chick/.test(br)) br = 'chicken';
      if (r[2] !== br) { r[2] = br; changed = true; }

      // Channel: standardise
      if (r[6] !== '') {
        const raw = String(r[6]).trim();
        const std = CHANNEL_STD[raw.toLowerCase()] || raw;
        if (r[6] !== std) { r[6] = std; changed = true; }
      }

      // Free: TRUE -> "FREE", FALSE -> blank
      const f = String(r[8]).trim().toUpperCase();
      const free = (r[8] === true || f === 'TRUE' || f === 'FREE') ? 'FREE' : '';
      if (r[8] !== free) { r[8] = free; changed = true; }
    });

    if (changed) {
      t.getRange(2, 1, d.length, 2).setNumberFormat('@');   // keep Date and Order as text
      rng.setValues(d);
    }
  } finally {
    lock.releaseLock();
  }
}

function getState() {
  const cache = CacheService.getScriptCache();
  try {
    const cached = cache.get('pos_state');
    if (cached) return JSON.parse(cached);
  } catch (e) {}

  const o = { menu: [], ing: {}, sales: [], set: {}, inv: [], cancelled: [], stock: {}, purchases: [] };
  CH.forEach(b => {
    const s = ss_(b);

    const mSheet = s.getSheetByName('POS_Menu');
    if (mSheet) {
      mSheet.getDataRange().getValues().slice(1).forEach((r, i) => {
        if (r[0]) {
          o.menu.push({
            brand: b,
            row: i + 2,
            name: r[0],
            type: r[1],
            inn: +r[2],
            dl: +r[3],
            img: r[4],
            food: r[5],
            pack: r[6],
            steps: r[7],
            sp: +r[8] || 0
          });
        }
      });
    }

    const costSheet = s.getSheetByName('Cost');
    if (costSheet) {
      costSheet.getDataRange().getValues().slice(1).forEach((r, i) => {
        if (r[0]) {
          o.ing[r[0]] = {
            brand: b,
            row: i + 2,
            price: +r[1],
            batch: +r[2] || 1,
            unit: r[3] || 'unit',
            cost: +r[4] || (+r[1] / (+r[2] || 1))
          };
        }
      });
    }

    const salesSheet = s.getSheetByName('POS_Sales');
    if (salesSheet) {
      salesSheet.getDataRange().getValues().slice(1).forEach(r => {
        if (r[1]) {
          r[0] = dt_(r[0], b);
          o.sales.push(r);
        }
      });
    }

    const invSheet = s.getSheetByName('POS_Investments');
    if (invSheet) {
      invSheet.getDataRange().getValues().slice(1).forEach((r, i) => {
        if (r[2] !== '') o.inv.push([dt_(r[0], b), r[1], +r[2], b, i + 2]);
      });
    }

    const cSheet = s.getSheetByName('POS_Cancelled');
    if (cSheet) {
      cSheet.getDataRange().getValues().slice(1).forEach(r => {
        if (r[3]) {
          r[0] = dt_(r[0], b);
          r[2] = dt_(r[2], b);
          o.cancelled.push(r);
        }
      });
    }

    const stkSheet = s.getSheetByName('POS_Stock');
    if (stkSheet) {
      stkSheet.getDataRange().getValues().slice(1).forEach((r, i) => {
        if (r[0]) {
          o.stock[r[0]] = {
            brand: b,
            row: i + 2,
            qty: +r[1] || 0,
            unit: r[2] || 'g',
            packSize: +r[3] || 1000,
            avgCost: +r[4] || (o.ing[r[0]] ? o.ing[r[0]].cost : 0),
            updated: dt_(r[5], b) || '',
            adj: +r[6] || 0
          };
        }
      });
    }

    const purSheet = s.getSheetByName('POS_Purchases');
    if (purSheet) {
      purSheet.getDataRange().getValues().slice(1).forEach((r, i) => {
        if (r[1]) {
          o.purchases.push([dt_(r[0], b), r[1], +r[2] || 0, +r[3] || 0, r[4] || 'g', +r[5] || 0, +r[6] || 0, r[7] || '', b, i + 2]);
        }
      });
    }
  });

  const setSheet = ss_('chicken').getSheetByName('POS_Settings');
  if (setSheet) {
    setSheet.getDataRange().getValues().slice(1).forEach(r => {
      if (r[0]) o.set[r[0]] = +r[1];
    });
  }

  try {
    const jsonStr = JSON.stringify(o);
    if (jsonStr.length < 95000) {
      cache.put('pos_state', jsonStr, 300); // Cache for 5 min (invalidated on write)
    }
  } catch (e) {}

  return o;
}

function applyStockDeltas_(brand, deltas, sign) {
  if (!deltas || typeof deltas !== 'object') return;
  const entries = Object.entries(deltas).filter(([, v]) => +v !== 0);
  if (!entries.length) return;

  const s = ss_(brand);
  const stkSheet = tab_(brand, 'POS_Stock', STKH);
  const costSheet = s.getSheetByName('Cost');
  const costMap = {};
  if (costSheet) {
    costSheet.getDataRange().getValues().slice(1).forEach(r => {
      if (r[0]) costMap[r[0]] = { batch: +r[2] || 1, unit: r[3] || 'unit', cost: +r[4] || (+r[1] / (+r[2] || 1)) };
    });
  }

  const vals = stkSheet.getDataRange().getValues();
  const rowMap = {};
  for (let i = 1; i < vals.length; i++) {
    if (vals[i][0]) rowMap[vals[i][0]] = { row: i + 1, qty: +vals[i][1] || 0 };
  }
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');

  entries.forEach(([name, rawQty]) => {
    const delta = (+rawQty || 0) * sign;
    if (!delta) return;
    const info = costMap[name] || { batch: 1000, unit: 'g', cost: 0 };
    if (rowMap[name]) {
      const nextQty = Math.round((rowMap[name].qty + delta) * 100) / 100;
      stkSheet.getRange(rowMap[name].row, 2).setValue(nextQty);
      stkSheet.getRange(rowMap[name].row, 6).setValue(nowStr);
      rowMap[name].qty = nextQty;
    } else if (costMap[name]) {
      const nextQty = Math.round(delta * 100) / 100;
      stkSheet.appendRow([name, nextQty, info.unit, info.batch, info.cost, nowStr]);
    }
  });
}

function saveOrder(rows, stockDeltas) {
  requireArray_(rows, 'rows');
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const orderId = rows[0] && rows[0][1];
    if (orderId) {
      for (let bi = 0; bi < CH.length; bi++) {
        const t = ss_(CH[bi]).getSheetByName('POS_Sales');
        if (!t) continue;
        const existing = t.getDataRange().getValues();
        for (let i = 1; i < existing.length; i++) {
          if (existing[i][1] === orderId) return true; // Idempotent guard against double-clicks
        }
      }
    }
    CH.forEach(b => {
      const mine = rows.filter(r => r[2] === b);
      if (mine.length) {
        const t = tab_(b, 'POS_Sales', SH);
        const n = t.getLastRow() + 1;
        t.getRange(n, 1, mine.length, 1).setNumberFormat('@');
        t.getRange(n, 1, mine.length, SH.length).setValues(mine);
        if (stockDeltas) applyStockDeltas_(b, stockDeltas, -1);
      }
    });
    clearCache_();
    return true;
  } finally {
    lock.releaseLock();
  }
}

function deleteOrder(id) {
  requireString_(String(id), 'Order ID');
  CH.forEach(b => {
    const t = ss_(b).getSheetByName('POS_Sales');
    if (!t) return;
    const d = t.getDataRange().getValues();
    for (let i = d.length - 1; i > 0; i--) {
      if (d[i][1] === id) t.deleteRow(i + 1);
    }
  });
  clearCache_();
  return true;
}

// Check if order edit/cancel is within allowed time window
function checkOrderEditAllowed_(id) {
  let maxHours = 24;
  try {
    const s = ss_('chicken').getSheetByName('POS_Settings');
    if (s) {
      const vals = s.getDataRange().getValues();
      for (let i = 1; i < vals.length; i++) {
        if (vals[i][0] === 'order_edit_hours') {
          const v = Number(vals[i][1]);
          if (!isNaN(v)) maxHours = v;
          break;
        }
      }
    }
  } catch (e) {}
  if (maxHours <= 0) return;

  for (let bi = 0; bi < CH.length; bi++) {
    const b = CH[bi];
    const t = ss_(b).getSheetByName('POS_Sales');
    if (!t) continue;
    const d = t.getDataRange().getValues();
    const tz = t.getParent().getSpreadsheetTimeZone();
    for (let i = 1; i < d.length; i++) {
      if (d[i][1] === id) {
        const p = dtParts_(d[i][0], tz);
        if (p) {
          const orderDate = new Date(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
          const diffHours = (Date.now() - orderDate.getTime()) / 3600000;
          if (diffHours > maxHours) {
            throw new Error('Order #' + id + ' is locked. Modifications are not allowed after ' + maxHours + ' hours (' + Math.floor(diffHours) + 'h elapsed).');
          }
        }
        return;
      }
    }
  }
}

function cancelOrder(id, reason, stockDeltas) {
  requireString_(String(id), 'Order ID');
  checkOrderEditAllowed_(id);
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  CH.forEach(b => {
    const t = ss_(b).getSheetByName('POS_Sales');
    if (!t) return;
    const cTab = tab_(b, 'POS_Cancelled', CH_CANCEL);
    const d = t.getDataRange().getValues();
    const toArchive = [];
    for (let i = d.length - 1; i > 0; i--) {
      if (d[i][1] === id) {
        const rowCopy = d[i].slice();
        rowCopy[0] = dt_(rowCopy[0], b);
        toArchive.unshift([nowStr, reason || 'Cancelled by user'].concat(rowCopy));
        t.deleteRow(i + 1);
      }
    }
    if (toArchive.length) {
      const n = cTab.getLastRow() + 1;
      cTab.getRange(n, 1, toArchive.length, 1).setNumberFormat('@');
      cTab.getRange(n, 3, toArchive.length, 1).setNumberFormat('@');
      cTab.getRange(n, 1, toArchive.length, CH_CANCEL.length).setValues(toArchive);
      if (stockDeltas) applyStockDeltas_(b, stockDeltas, +1);
    }
  });
  clearCache_();
  return true;
}

function restoreOrder(id, stockDeltas) {
  requireString_(String(id), 'Order ID');
  CH.forEach(b => {
    const cTab = ss_(b).getSheetByName('POS_Cancelled');
    if (!cTab) return;
    const sTab = tab_(b, 'POS_Sales', SH);
    const d = cTab.getDataRange().getValues();
    const toRestore = [];
    for (let i = d.length - 1; i > 0; i--) {
      if (d[i][3] === id) {
        toRestore.unshift(d[i].slice(2));
        cTab.deleteRow(i + 1);
      }
    }
    if (toRestore.length) {
      const n = sTab.getLastRow() + 1;
      sTab.getRange(n, 1, toRestore.length, 1).setNumberFormat('@');
      sTab.getRange(n, 1, toRestore.length, SH.length).setValues(toRestore);
      if (stockDeltas) applyStockDeltas_(b, stockDeltas, -1);
    }
  });
  clearCache_();
  return true;
}

function replaceOrder(id, rows, stockDeltas) {
  requireString_(String(id), 'Order ID');
  requireArray_(rows, 'rows');
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    checkOrderEditAllowed_(id);
    deleteOrder(id);
    CH.forEach(b => {
      const mine = rows.filter(r => r[2] === b);
      if (mine.length) {
        const t = tab_(b, 'POS_Sales', SH);
        const n = t.getLastRow() + 1;
        t.getRange(n, 1, mine.length, 1).setNumberFormat('@');
        t.getRange(n, 1, mine.length, SH.length).setValues(mine);
        if (stockDeltas) applyStockDeltas_(b, stockDeltas, -1);
      }
    });
    clearCache_();
    return true;
  } finally {
    lock.releaseLock();
  }
}

function logPurchase(brand, name, packs, totalPaid, note) {
  requireBrand_(brand);
  requireString_(name, 'Ingredient name');
  requireNumber_(+packs, 'Packs');
  requireNumber_(+totalPaid, 'Total paid');
  if (+packs <= 0) throw new Error('Packs must be greater than 0');

  const s = ss_(brand);
  const costSheet = s.getSheetByName('Cost');
  let batch = 1000, unit = 'g', oldCost = 0, costRow = -1;
  if (costSheet) {
    const cVals = costSheet.getDataRange().getValues();
    for (let i = 1; i < cVals.length; i++) {
      if (cVals[i][0] === name) {
        costRow = i + 1;
        batch = +cVals[i][2] || 1000;
        unit = cVals[i][3] || 'g';
        oldCost = +cVals[i][4] || (+cVals[i][1] / batch);
        break;
      }
    }
  }

  const stkSheet = tab_(brand, 'POS_Stock', STKH);
  const sVals = stkSheet.getDataRange().getValues();
  let stkRow = -1, oldQty = 0, packSize = batch;
  for (let i = 1; i < sVals.length; i++) {
    if (sVals[i][0] === name) {
      stkRow = i + 1;
      oldQty = +sVals[i][1] || 0;
      packSize = +sVals[i][3] || batch;
      if (+sVals[i][4] > 0) oldCost = +sVals[i][4];
      break;
    }
  }

  const qtyAdded = (+packs) * packSize;
  const effectiveOldQty = Math.max(0, oldQty);
  const newTotalQty = oldQty + qtyAdded;
  const denom = effectiveOldQty + qtyAdded;
  const newAvgCost = denom > 0 ? ((effectiveOldQty * oldCost) + (+totalPaid)) / denom : ((+totalPaid) / qtyAdded);
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');

  if (stkRow > 0) {
    stkSheet.getRange(stkRow, 2).setValue(Math.round(newTotalQty * 100) / 100);
    stkSheet.getRange(stkRow, 5).setValue(newAvgCost);
    stkSheet.getRange(stkRow, 6).setValue(nowStr);
  } else {
    stkSheet.appendRow([name, Math.round(newTotalQty * 100) / 100, unit, packSize, newAvgCost, nowStr]);
  }

  if (costRow > 0 && costSheet) {
    costSheet.getRange(costRow, 2).setValue(Math.round(newAvgCost * batch * 100) / 100);
    const cCell = costSheet.getRange(costRow, 5);
    if (!cCell.getFormula()) cCell.setValue(newAvgCost);
  }

  const purSheet = tab_(brand, 'POS_Purchases', PURH);
  purSheet.appendRow([nowStr, name, +packs, qtyAdded, unit, +totalPaid, newAvgCost, note || '']);
  clearCache_();
  return { qty: Math.round(newTotalQty * 100) / 100, avgCost: newAvgCost, price: Math.round(newAvgCost * batch * 100) / 100 };
}

function setStockAdjustment(brand, name, adjQty) {
  requireBrand_(brand);
  requireString_(name, 'Ingredient name');
  requireNumber_(+adjQty, 'Adjustment quantity');
  const s = ss_(brand);
  const costSheet = s.getSheetByName('Cost');
  let batch = 1000, unit = 'g', cost = 0;
  if (costSheet) {
    const cVals = costSheet.getDataRange().getValues();
    for (let i = 1; i < cVals.length; i++) {
      if (cVals[i][0] === name) {
        batch = +cVals[i][2] || 1000;
        unit = cVals[i][3] || 'g';
        cost = +cVals[i][4] || (+cVals[i][1] / batch);
        break;
      }
    }
  }
  const stkSheet = tab_(brand, 'POS_Stock', STKH);
  if (stkSheet.getRange(1, 7).getValue() !== 'Adjustment') {
    stkSheet.getRange(1, 7).setValue('Adjustment');
  }
  const sVals = stkSheet.getDataRange().getValues();
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  const rounded = Math.round((+adjQty) * 100) / 100;
  for (let i = 1; i < sVals.length; i++) {
    if (sVals[i][0] === name) {
      stkSheet.getRange(i + 1, 6).setValue(nowStr);
      stkSheet.getRange(i + 1, 7).setValue(rounded);
      clearCache_();
      return true;
    }
  }
  stkSheet.appendRow([name, 0, unit, batch, cost, nowStr, rounded]);
  clearCache_();
  return true;
}

function bulkLogPurchases(entries) {
  requireArray_(entries, 'entries');
  const byBrand = {};
  entries.forEach(e => {
    requireBrand_(e.brand);
    if (!byBrand[e.brand]) byBrand[e.brand] = [];
    byBrand[e.brand].push(e);
  });
  const nowFallback = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  const created = [];

  Object.entries(byBrand).forEach(([b, list]) => {
    const purSheet = tab_(b, 'POS_Purchases', PURH);
    const startRow = purSheet.getLastRow() + 1;
    const rows = list.map((e, idx) => {
      const d = e.date ? String(e.date) : nowFallback;
      const packs = +e.packs || 0;
      const qtyAdded = Math.round((+e.qtyAdded || 0) * 100) / 100;
      const totalPaid = +e.totalPaid || 0;
      const unitCost = qtyAdded > 0 ? totalPaid / qtyAdded : 0;
      const rec = [d, e.name, packs, qtyAdded, e.unit || 'g', totalPaid, unitCost, e.note || 'From Investment'];
      created.push(rec.concat([b, startRow + idx]));
      return rec;
    });
    if (rows.length) {
      purSheet.getRange(startRow, 1, rows.length, 1).setNumberFormat('@');
      purSheet.getRange(startRow, 1, rows.length, PURH.length).setValues(rows);
    }
  });
  clearCache_();
  return created;
}

// Initial chicken purchase ledger (full price -> POS_Purchases/Stock/WAC, discounted price -> POS_Investments)
const INITIAL_CHICKEN_PURCHASES_ = [
  { id: 'Init#01', date: '2026-10-23', raw: 'กล่องเบอร์เกอร์คราฟท์ Burger Box B (50 ใบ)', name: 'กล่อง', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', totalFull: 110, totalNet: 87 },
  { id: 'Init#02', date: '2026-10-23', raw: 'ตะเกียบซองกระดาษ ismore สีดำ (100 คู่)', name: 'ตะเกียบ', packs: 1, packSize: 100, qtyAdded: 100, unit: 'pair', totalFull: 51, totalNet: 50 },
  { id: 'Init#03', date: '2026-10-23', raw: 'ถ้วยน้ำจิ้มฝาติด ตราแมว 2oz (50 ชิ้น)', name: 'ถ้วยน้ำจิ้ม', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', totalFull: 23, totalNet: 17 },
  { id: 'Init#04', date: '2026-10-23', raw: 'ถุงหูหิ้วใสไฮโซ LL 6x14 นิ้ว (50 ใบ)', name: 'ถุงพลาสติก', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', totalFull: 39, totalNet: 39 },
  { id: 'Init#05', date: '2026-11-01', raw: 'แมคเคน มันฝรั่งเวดจ์ผับสไตล์ 750 ก.', name: 'Wegde Fries Mccain', packs: 1, packSize: 750, qtyAdded: 750, unit: 'g', totalFull: 211, totalNet: 180 },
  { id: 'Init#06', date: '2026-11-02', raw: 'ซันแวลเล่ย์ นักเก็ตไก่', name: 'นักเก็ต', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 209, totalNet: 209 },
  { id: 'Init#07', date: '2026-11-02', raw: 'ซันแวลเล่ย์ ชิกเก้นสติ๊ก 1 กก.', name: 'Chicky Stick', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 209, totalNet: 209 },
  { id: 'Init#08', date: '2026-11-02', raw: 'ซันแวลเล่ย์ ชังค์กี้ไบท์ (1 แถม 1 ราคา 229 บาท หาร 2)', name: 'ชังกี้ไบท์', packs: 2, packSize: 1000, qtyAdded: 2000, unit: 'g', totalFull: 229, totalNet: 229 },
  { id: 'Init#09', date: '2026-11-02', raw: 'ซันแวลเล่ย์ เนื้อสะโพกไก่กรอบ 1 กก.', name: 'เนื้อสะโพกไก่กรอบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 189, totalNet: 184 },
  { id: 'Init#10', date: '2026-11-02', raw: 'ซันแวลเล่ย์ ไก่ป๊อป รสดั้งเดิม 1 กก.', name: 'ไก่ป๊อบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 169, totalNet: 169 },
  { id: 'Init#11', date: '2026-11-14', raw: 'ซันแวลเล่ย์ ไก่ป๊อปดั้งเดิม 1 กก.', name: 'ไก่ป๊อบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 169, totalNet: 164 },
  { id: 'Init#12', date: '2026-11-14', raw: 'ซันแวลเล่ย์ ไก่ทอดแช่แข็ง 1 กก. สะโพกไก่กรอบ', name: 'เนื้อสะโพกไก่กรอบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 199, totalNet: 182 },
  { id: 'Init#13', date: '2026-11-14', raw: 'ซันแวลเล่ย์ นักเก็ตไก่ 1 กก.', name: 'นักเก็ต', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 195, totalNet: 178 },
  { id: 'Init#14', date: '2026-11-14', raw: 'ถ้วยน้ำจิ้มฝาติด ตราแมว 2oz (50 ชิ้น)', name: 'ถ้วยน้ำจิ้ม', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', totalFull: 23, totalNet: 17 },
  { id: 'Init#15', date: '2026-11-18', raw: 'ซันแวลเล่ย์ ชิกเก้นสติ๊ก 1 กก.', name: 'Chicky Stick', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 229, totalNet: 194 },
  { id: 'Init#16', date: '2026-11-25', raw: 'กล่องเบอร์เกอร์คราฟท์ Burger Box B (50 ใบ)', name: 'กล่อง', packs: 1, packSize: 50, qtyAdded: 50, unit: 'pc', totalFull: 110, totalNet: 77 },
  { id: 'Init#17', date: '2026-11-28', raw: 'ซันแวลเล่ย์ ชังค์กี้ไบท์ 1000 ก.', name: 'ชังกี้ไบท์', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 229, totalNet: 204 },
  { id: 'Init#18', date: '2026-12-04', raw: 'ซันแวลเล่ย์ เนื้อสะโพกไก่กรอบแช่แข็ง 1 กก.', name: 'เนื้อสะโพกไก่กรอบ', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 189, totalNet: 188.5 },
  { id: 'Init#19', date: '2026-12-04', raw: 'ซันแวลเล่ย์ นักเก็ตไก่แช่แข็ง 1 กก.', name: 'นักเก็ต', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 169, totalNet: 168.5 },
  { id: 'Init#20', date: '2026-12-16', raw: 'ซันแวลเล่ย์ ชิกเก้นสติ๊กแช่แข็ง 1000 ก.', name: 'Chicky Stick', packs: 1, packSize: 1000, qtyAdded: 1000, unit: 'g', totalFull: 179, totalNet: 173 }
];

function seedChickenPurchases() {
  const b = 'chicken';
  const s = ss_(b);
  const purSheet = tab_(b, 'POS_Purchases', PURH);
  const invSheet = tab_(b, 'POS_Investments', IH);
  const costSheet = s.getSheetByName('Cost');

  const existingPurNotes = {};
  purSheet.getDataRange().getValues().slice(1).forEach(r => {
    const note = String(r[7] || '');
    const m = note.match(/Init#\d+/);
    if (m) existingPurNotes[m[0]] = true;
  });

  const existingInvTags = {};
  invSheet.getDataRange().getValues().slice(1).forEach(r => {
    const item = String(r[1] || '');
    const m = item.match(/Init#\d+/);
    if (m) existingInvTags[m[0]] = true;
  });

  const purToAdd = [];
  const invToAdd = [];
  INITIAL_CHICKEN_PURCHASES_.forEach(e => {
    const unitCost = e.qtyAdded > 0 ? e.totalFull / e.qtyAdded : 0;
    if (!existingPurNotes[e.id]) {
      purToAdd.push([e.date, e.name, e.packs, e.qtyAdded, e.unit, e.totalFull, unitCost, e.id + ' · ' + e.raw + ' (ลดเหลือ ฿' + e.totalNet + ')']);
    }
    if (!existingInvTags[e.id]) {
      invToAdd.push([e.date, e.name + ' (' + e.packs + ' pk) [' + e.id + ']', e.totalNet]);
    }
  });

  if (purToAdd.length) {
    const startPur = purSheet.getLastRow() + 1;
    purSheet.getRange(startPur, 1, purToAdd.length, 1).setNumberFormat('@');
    purSheet.getRange(startPur, 1, purToAdd.length, PURH.length).setValues(purToAdd);
  }
  if (invToAdd.length) {
    const startInv = invSheet.getLastRow() + 1;
    invSheet.getRange(startInv, 1, invToAdd.length, 1).setNumberFormat('@');
    invSheet.getRange(startInv, 1, invToAdd.length, IH.length).setValues(invToAdd);
  }

  // Update Cost sheet with Weighted Average Cost computed from FULL price
  if (costSheet) {
    const allPur = purSheet.getDataRange().getValues().slice(1);
    const agg = {};
    allPur.forEach(r => {
      if (!r[1]) return;
      if (!agg[r[1]]) agg[r[1]] = { qty: 0, paid: 0 };
      agg[r[1]].qty += (+r[3] || 0);
      agg[r[1]].paid += (+r[5] || 0);
    });
    const cVals = costSheet.getDataRange().getValues();
    for (let i = 1; i < cVals.length; i++) {
      const name = cVals[i][0];
      if (agg[name] && agg[name].qty > 0) {
        const wac = agg[name].paid / agg[name].qty;
        const batch = +cVals[i][2] || 1;
        costSheet.getRange(i + 1, 2).setValue(Math.round(wac * batch * 100) / 100);
        const cCell = costSheet.getRange(i + 1, 5);
        if (!cCell.getFormula()) cCell.setValue(wac);
      }
    }
  }

  clearCache_();
  return { addedPurchases: purToAdd.length, addedInvestments: invToAdd.length };
}

function deletePurchase(brand, rowIdx) {
  requireBrand_(brand);
  requirePositiveInt_(+rowIdx, 'Purchase row');
  const purSheet = ss_(brand).getSheetByName('POS_Purchases');
  if (!purSheet || +rowIdx < 2 || +rowIdx > purSheet.getLastRow()) return false;
  purSheet.deleteRow(+rowIdx);
  clearCache_();
  return true;
}

function adjustStock(brand, name, newQty) {
  requireBrand_(brand);
  requireString_(name, 'Ingredient name');
  requireNumber_(+newQty, 'Stock quantity');
  const s = ss_(brand);
  const costSheet = s.getSheetByName('Cost');
  let batch = 1000, unit = 'g', cost = 0;
  if (costSheet) {
    const cVals = costSheet.getDataRange().getValues();
    for (let i = 1; i < cVals.length; i++) {
      if (cVals[i][0] === name) {
        batch = +cVals[i][2] || 1000;
        unit = cVals[i][3] || 'g';
        cost = +cVals[i][4] || (+cVals[i][1] / batch);
        break;
      }
    }
  }
  const stkSheet = tab_(brand, 'POS_Stock', STKH);
  const sVals = stkSheet.getDataRange().getValues();
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  for (let i = 1; i < sVals.length; i++) {
    if (sVals[i][0] === name) {
      stkSheet.getRange(i + 1, 2).setValue(+newQty);
      stkSheet.getRange(i + 1, 6).setValue(nowStr);
      clearCache_();
      return true;
    }
  }
  stkSheet.appendRow([name, +newQty, unit, batch, cost, nowStr]);
  clearCache_();
  return true;
}

function bulkAdjustStock(brand, stockMap) {
  requireBrand_(brand);
  if (!stockMap || typeof stockMap !== 'object') throw new Error('Invalid stockMap');
  const s = ss_(brand);
  const costSheet = s.getSheetByName('Cost');
  const costInfo = {};
  if (costSheet) {
    costSheet.getDataRange().getValues().slice(1).forEach(r => {
      if (r[0]) {
        const b = +r[2] || 1000;
        costInfo[r[0]] = { batch: b, unit: r[3] || 'g', cost: +r[4] || (+r[1] / b) };
      }
    });
  }
  const stkSheet = tab_(brand, 'POS_Stock', STKH);
  const sVals = stkSheet.getDataRange().getValues();
  const rowMap = {};
  for (let i = 1; i < sVals.length; i++) {
    if (sVals[i][0]) rowMap[sVals[i][0]] = i + 1;
  }
  const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
  const toAppend = [];

  Object.entries(stockMap).forEach(([name, rawQty]) => {
    const qty = Math.round((+rawQty || 0) * 100) / 100;
    const info = costInfo[name] || { batch: 1000, unit: 'g', cost: 0 };
    if (rowMap[name]) {
      stkSheet.getRange(rowMap[name], 2).setValue(qty);
      stkSheet.getRange(rowMap[name], 6).setValue(nowStr);
    } else {
      toAppend.push([name, qty, info.unit, info.batch, info.cost, nowStr]);
    }
  });
  if (toAppend.length) {
    const n = stkSheet.getLastRow() + 1;
    stkSheet.getRange(n, 1, toAppend.length, STKH.length).setValues(toAppend);
  }
  clearCache_();
  return true;
}

function saveIng(brand, name, price) {
  requireBrand_(brand);
  requireString_(name, 'Ingredient name');
  requireNumber_(+price, 'Price');
  const t = ss_(brand).getSheetByName('Cost');
  if (!t) return false;
  const r = t.getDataRange().getValues().findIndex((x, i) => i > 0 && x[0] === name) + 1;
  if (r > 0) {
    t.getRange(r, 2).setValue(+price);
    const c = t.getRange(r, 5);
    if (!c.getFormula()) c.setValue((+price) / (t.getRange(r, 3).getValue() || 1));
  }
  clearCache_();
  return true;
}

function addIng(brand, name, price, batch, unit) {
  requireBrand_(brand);
  requireString_(name, 'Ingredient name');
  requireNumber_(+price, 'Price');
  const t = ss_(brand).getSheetByName('Cost');
  if (!t) return false;
  const bQty = +batch || 1;
  t.appendRow([name, +price, bQty, unit || 'unit', (+price) / bQty]);
  clearCache_();
  return true;
}

function saveSet(key, val) {
  requireString_(key, 'Setting key');
  const t = tab_('chicken', 'POS_Settings');
  const d = t.getDataRange().getValues();
  const i = d.findIndex(x => x[0] === key);
  if (i < 0) t.appendRow([key, val]);
  else t.getRange(i + 1, 2).setValue(val);
  clearCache_();
  return true;
}

function uploadImg_(img, fallbackName) {
  if (!img || !img.data) return '';
  const f = DriveApp.createFile(Utilities.newBlob(Utilities.base64Decode(img.data), img.mime || 'image/jpeg', img.name || fallbackName || 'menu.jpg'));
  f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w400';
}

function addMenu(brand, row, img) {
  requireBrand_(brand);
  requireArray_(row, 'Menu row');
  if (img && img.data) {
    row[4] = uploadImg_(img, row[0] + '.jpg');
  }
  while (row.length < MH.length) row.push('');
  tab_(brand, 'POS_Menu', MH).appendRow(row.slice(0, MH.length));
  clearCache_();
  return true;
}

function updateMenu(brand, rowIdx, row, img) {
  requireBrand_(brand);
  requirePositiveInt_(+rowIdx, 'Row index');
  requireArray_(row, 'Menu row');
  const t = tab_(brand, 'POS_Menu', MH);
  if (img && img.data) {
    row[4] = uploadImg_(img, row[0] + '.jpg');
  }
  while (row.length < MH.length) row.push('');
  t.getRange(+rowIdx, 1, 1, MH.length).setValues([row.slice(0, MH.length)]);
  clearCache_();
  return true;
}

function addInvest(brand, date, item, amount) {
  requireBrand_(brand);
  requireString_(item, 'Investment item');
  requireNumber_(+amount, 'Amount');
  const t = tab_(brand, 'POS_Investments', IH);
  const n = t.getLastRow() + 1;
  t.getRange(n, 1).setNumberFormat('@');
  t.getRange(n, 1, 1, 3).setValues([[date, item, +amount]]);
  clearCache_();
  return true;
}

function delInvest(brand, row) {
  requireBrand_(brand);
  requirePositiveInt_(+row, 'Row index');
  ss_(brand).getSheetByName('POS_Investments').deleteRow(+row);
  clearCache_();
  return true;
}

function savePrice(brand, row, col, val) {
  requireBrand_(brand);
  requirePositiveInt_(+row, 'Row index');
  requirePositiveInt_(+col, 'Column index');
  requireNumber_(+val, 'Price value');
  ss_(brand).getSheetByName('POS_Menu').getRange(+row, +col).setValue(+val);
  clearCache_();
  return true;
}
