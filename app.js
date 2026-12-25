/**
 * Guck mal! & Kuu Kuu POS — Core Application Controller & Views
 */

// ==================== APPLICATION STATE ====================
let S = null;
let tab = 'order';
let brand = 'chicken';
let menuCatFilter = 'all';
let menuSearch = '';
let cart = [];
let ch = null;
let disc = 0;
let extra = 0;
let cust = null;
let editId = null;
let editDate = null;
let lastSubmittedOrder = null;

// Orders tab filters
let ordSubTab = 'active';
let ordBrandFilter = 'all';
let ordChFilter = 'all';
let ordQuery = '';

// Dashboard filters
let dashBrand = 'all';
let dashPeriod = 'all';
let charts = {};

// Reports filters
let rp = { by: 'day', b: 'all', c: 'all' };

// Menu builder & settings UI state
let builderState = null;
let ingSearch = '';
let invViewMode = 'grouped'; // 'grouped' | 'flat'

// Stock tab filters
let stockBrand = 'chicken';
let stockCatFilter = 'all';
let stockStatusFilter = 'all';
let stockSearch = '';

let sauceModalState = {
  menuIdx: null,
  qty: 1,
  sauces: [],
  isCustom: false,
  customData: null
};

// ==================== SHARED UTILITIES & CALCULATORS ====================
const $ = id => document.getElementById(id);
const f2 = n => (+n || 0).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const f0 = n => (+n || 0).toLocaleString('en', { maximumFractionDigits: 0 });
const r2 = n => Math.round((+n || 0) * 100) / 100;
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function toast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => { t.style.display = 'none'; }, 2800);
}

/** Fetches fresh state from backend, hydrates thumbnails, updates cache, and redraws. */
async function refreshAndRender(renderFn = draw) {
  S = hydrateState(await call('getState'));
  saveCachedLiveState(S);
  lastSyncAt = Date.now();
  renderFn();
}

const parsePairs = s => s ? String(s).split(';').filter(Boolean).map(x => {
  const i = x.lastIndexOf(':');
  return i > 0 ? [x.slice(0, i).trim(), +x.slice(i + 1) || 0] : null;
}).filter(Boolean) : [];

const getMenuImg = m => (m && m.img) ? m.img : ((typeof DEFAULT_IMAGES !== 'undefined' && DEFAULT_IMAGES[m?.name]) || '');
const ic = n => (S && S.ing[n]) ? S.ing[n].cost : 0;

const normCh = s => String(s ?? '').toLowerCase().replace(/[\s\-_]/g, '');
const matchCh = (c1, c2) => c1 === c2 || (!!c1 && !!c2 && normCh(c1) === normCh(c2));

const isInStore = (channel = ch) => {
  if (!channel) return true;
  const n = normCh(channel);
  return n === 'instore' || n === 'walkin' || n === 'dinein' || n === 'takeaway';
};
const isDel = (channel = ch) => channel ? !isInStore(channel) : false;

const pf = m => (!ch || isInStore(ch)) ? m.inn : (matchCh(ch, 'Shopee') && m.sp ? m.sp : m.dl);

const roundTo9 = v => (!v || v <= 0) ? 0 : Math.max(9, Math.round((v - 9) / 10) * 10 + 9);

const tf = l => l.sauces.includes('ทาร์ทาร์ซอส') ? (isDel() ? S.set.tartar_dl : S.set.tartar_in) : 0;
const unitP = l => (l.ov != null && l.ov !== '') ? +l.ov : pf(l) + tf(l);

const PIECE_TO_GRAMS = {
  'เนื้อสะโพกไก่กรอบ': { 1: 92, 2: 186.9 },
  'ไก่ป๊อบ': { 1: 12, 7: 83.9, 8: 96.9 },
  'นักเก็ต': { 1: 21.7, 5: 103.3, 6: 124.2, 8: 167.1 },
  'ชังกี้ไบท์': { 1: 15, 5: 77.2, 7: 107.3, 8: 123 },
  'Chicky Stick': { 1: 15, 5: 75.8, 6: 89.2, 7: 103, 8: 117 }
};

function calcStockUsageForLine(l, map) {
  const qty = +l.qty || 1;
  [...parsePairs(l.food), ...parsePairs(l.pack)].forEach(([n, q]) => {
    map[n] = (map[n] || 0) + q * qty;
  });
  if (l.sauces && l.sauces.length) {
    const perSauce = 50 / l.sauces.length;
    l.sauces.forEach(s => { map[s] = (map[s] || 0) + perSauce * qty; });
  }
}

function calcCartStockUsage() {
  const map = {};
  cart.forEach(l => calcStockUsageForLine(l, map));
  return map;
}

function calcOrderRowsUsage(orderRows) {
  const map = {};
  orderRows.forEach(r => {
    const m = S.menu.find(y => y.name === r[3] && y.brand === r[2]);
    if (!m) return;
    const sauces = r[4] ? String(r[4]).split('+').filter(Boolean) : [];
    calcStockUsageForLine({ ...m, qty: +r[5] || 1, sauces }, map);
  });
  return map;
}

function diffStockUsage(newMap, oldMap) {
  const out = {};
  const keys = new Set([...Object.keys(newMap), ...Object.keys(oldMap)]);
  keys.forEach(k => {
    const d = Math.round(((newMap[k] || 0) - (oldMap[k] || 0)) * 100) / 100;
    if (d !== 0) out[k] = d;
  });
  return out;
}

function applyOptimisticStock(deltas, sign) {
  if (!S.stock) S.stock = {};
  const nowStr = new Date().toLocaleString('sv', { timeZone: 'Asia/Bangkok' });
  Object.entries(deltas || {}).forEach(([name, rawQty]) => {
    const d = (+rawQty || 0) * sign;
    if (!d) return;
    const ingEntry = S.ing[name];
    if (!S.stock[name] && ingEntry) {
      S.stock[name] = { brand: ingEntry.brand, qty: 0, unit: ingEntry.unit || 'g', packSize: ingEntry.batch || 1000, avgCost: ingEntry.cost || 0, updated: nowStr };
    }
    if (S.stock[name]) {
      S.stock[name].qty = Math.round((S.stock[name].qty + d) * 100) / 100;
      S.stock[name].updated = nowStr;
    }
  });
}

function unitC(l) {
  if (l.fc != null) return l.fc;
  const baseCost = [...parsePairs(l.food), ...parsePairs(l.pack)].reduce((a, [n, q]) => a + q * ic(n), 0);
  const sauceCost = l.sauces.length ? l.sauces.reduce((a, s) => a + (50 / l.sauces.length) * ic(s), 0) : 0;
  return baseCost + sauceCost;
}

function calcCart() {
  const L = cart.map(l => ({ l, g: l.free ? 0 : unitP(l) * l.qty, c: unitC(l) * l.qty }));
  const G = L.reduce((a, x) => a + x.g, 0);
  const d = Math.min(disc, G);
  const ex = isDel() ? extra : 0;
  L.forEach(x => {
    const sh = G ? x.g / G : 0;
    x.d = d * sh;
    x.e = ex * sh;
    x.gp = isDel() ? (x.g - x.d) * (S.set.gp || 0) : 0;
    x.net = x.g - x.d - x.gp - x.e;
    x.p = x.net - x.c;
  });
  const sum = k => L.reduce((a, x) => a + x[k], 0);
  return { L, G, d, ex, gp: sum('gp'), net: sum('net'), c: sum('c'), p: sum('p') };
}

function getStepsInfo(l) {
  const ev = String(l.steps || '').split(';').filter(Boolean).map(x => x.split('@')).sort((a, b) => (+a[1]) - (+b[1]));
  if (!ev.length) return null;
  return {
    tot: Math.max(...ev.map(e => +e[1] || 0)),
    txt: 'All in at 0:00 → ' + ev.map(e => `pull <b>${esc(e[0])}</b> at <b>${e[1]}:00</b>`).join(', ')
  };
}

function parseOrderDateTime(v) {
  if (!v) return null;
  const s = String(v).trim();
  let d = new Date(s);
  if (isNaN(d.getTime())) d = new Date(s.replace(' ', 'T'));
  if (isNaN(d.getTime())) {
    const parts = s.split(/[\sT]+/);
    const dp = (parts[0] || '').split(/[-/]/);
    const tp = (parts[1] || '00:00:00').split(':');
    if (dp.length === 3) {
      if (dp[0].length === 4) d = new Date(+dp[0], +dp[1] - 1, +dp[2], +tp[0] || 0, +tp[1] || 0, +tp[2] || 0);
      else if (dp[2].length === 4) d = new Date(+dp[2], +dp[1] - 1, +dp[0], +tp[0] || 0, +tp[1] || 0, +tp[2] || 0);
    }
  }
  return isNaN(d.getTime()) ? null : { dayOfWeek: d.getDay(), hour: d.getHours(), date: d };
}

/** Evaluates whether an order has passed the configured edit/cancel time limit. */
function getOrderLockStatus(dateValue) {
  const orderTime = new Date(String(dateValue).replace(' ', 'T')).getTime();
  const hoursElapsed = !isNaN(orderTime) ? (Date.now() - orderTime) / 3600000 : 0;
  const maxHours = (S.set && S.set.order_edit_hours != null) ? +S.set.order_edit_hours : 24;
  return {
    isLocked: maxHours > 0 && hoursElapsed > maxHours,
    maxHours,
    hoursElapsed
  };
}

// ==================== THEME & NAVIGATION ====================
function applyTheme() {
  const meta = BRAND_META[brand] || BRAND_META.chicken;
  const s = document.documentElement.style;
  s.setProperty('--primary', meta.primary);
  s.setProperty('--primary-soft', meta.primarySoft);
  s.setProperty('--accent', meta.accent);
  s.setProperty('--accent-soft', meta.accentSoft);
  s.setProperty('--bg', meta.bg);
  $('brandLogo').textContent = meta.icon;
  $('brandTitle').textContent = brand === 'chicken' ? 'Guck mal! POS' : 'Kuu Kuu Cheesecake POS';
  $('modeDot').className = 'mode-dot ' + (IS_LIVE ? '' : 'local');
  $('modeText').textContent = IS_LIVE ? 'Google Sheets Sync Active' : 'Standalone HTML Mode (Saved Locally)';
}

function renderNav() {
  const activeOrdersCount = S ? new Set(S.sales.map(x => x[1])).size : 0;
  const stockAlerts = S ? computeStockLedger('all').filter(it => it.status === 'out' || it.status === 'low').length : 0;
  const stockBadge = stockAlerts > 0 ? ` <span style="background:var(--red);color:#fff;font-size:10.5px;font-weight:700;padding:1px 6px;border-radius:99px;margin-left:3px">${stockAlerts}</span>` : '';
  const tabs = [
    ['order', '🧾 Order'],
    ['orders', `📋 Orders (${activeOrdersCount})`],
    ['stock', `📦 Stock${stockBadge}`],
    ['dash', '📊 Dashboard'],
    ['rep', '📈 Reports'],
    ['menu', '🍱 Menu & Costs'],
    ['set', '⚙️ Settings']
  ];
  $('nav').innerHTML = tabs.map(([k, label]) =>
    `<button class="tab ${tab === k ? 'on' : ''}" onclick="switchTab('${k}')">${label}</button>`
  ).join('');
}

function switchTab(k) {
  tab = k;
  if (k === 'menu' && (!builderState || builderState.brand !== brand)) resetBuilder(brand);
  draw();
}

function setBrand(b) {
  brand = b;
  menuCatFilter = 'all';
  if (tab === 'menu') resetBuilder(b);
  draw();
}

function brandSwitcherHtml(activeBrand, onClickFn = 'setBrand') {
  return `<div class="brand-switch">
    <button class="brand-pill ${activeBrand === 'chicken' ? 'on' : ''}" onclick="${onClickFn}('chicken')">🍗 Guck mal! Chicken</button>
    <button class="brand-pill ${activeBrand === 'cheesecake' ? 'on' : ''}" onclick="${onClickFn}('cheesecake')">🧀 Kuu Kuu Cheesecake</button>
  </div>`;
}

function draw() {
  if (!S) return;
  applyTheme();
  renderNav();
  ({ order: vOrder, orders: vOrders, stock: vStock, dash: vDash, rep: vRep, menu: vMenu, set: vSet })[tab]();
}

// ==================== GLOBAL MODALS (PREP GUIDE) ====================
function openPrepGuideModal() {
  const chickenItems = Object.entries(MENU_PREP_SPECS).filter(([, v]) => v.brand === 'chicken');
  const cheesecakeItems = Object.entries(MENU_PREP_SPECS).filter(([, v]) => v.brand === 'cheesecake');

  $('modalRoot').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this)$('modalRoot').innerHTML=''">
      <div class="modal-card" style="max-width:680px;max-height:88vh;overflow-y:auto">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:14px;border-bottom:1.5px solid var(--border);padding-bottom:10px">
          <div>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="font-size:22px">🍗</span>
              <h3 style="margin:0;font-size:18px">Kitchen Preparation & Air Fryer Guide</h3>
            </div>
            <small style="color:var(--ink-muted)">Exact piece portions and air fryer cooking parameters (200°C Standard)</small>
          </div>
          <button class="chip" onclick="$('modalRoot').innerHTML=''" style="font-size:16px;padding:4px 10px">✕</button>
        </div>

        <div style="margin-bottom:18px">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px">
            <h4 style="margin:0;color:var(--primary);font-size:14.5px">🍗 Guck mal! Fried Chicken & Sides (${chickenItems.length} Items)</h4>
            <span class="badge badge-amber" style="font-size:11px">Air Fryer @ 200°C</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${chickenItems.map(([name, spec]) => `
              <div style="background:var(--bg);border:1px solid var(--border);border-left:4px solid var(--accent);border-radius:10px;padding:10px 14px">
                <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px">
                  <b style="font-size:14px;color:var(--ink)">${esc(name.replace('Guck mal! ', ''))}</b>
                  <div style="display:flex;gap:6px;align-items:center">
                    <span class="badge badge-neutral" style="font-size:11px">⏱️ ${esc(spec.time)}</span>
                    <span class="badge badge-amber" style="font-size:11px">🔥 ${esc(spec.temp)}</span>
                  </div>
                </div>
                <div style="margin-top:5px;font-size:13px">
                  <span style="color:var(--ink-muted)">Portion / Pieces:</span>
                  <b style="color:var(--ink)">${esc(spec.pieces)}</b>
                </div>
                <div style="margin-top:3px;font-size:12px;color:var(--ink-muted);background:rgba(255,255,255,0.7);padding:4px 8px;border-radius:6px">
                  💡 <b>วิธีทำ:</b> ${esc(spec.instruction)}
                </div>
              </div>
            `).join('')}
          </div>
        </div>

        ${cheesecakeItems.length ? `
        <div>
          <h4 style="margin:0 0 10px;color:var(--primary);font-size:14.5px">🧀 Kuu Kuu Cheesecake & Toppings</h4>
          <div style="display:flex;flex-direction:column;gap:8px">
            ${cheesecakeItems.map(([name, spec]) => `
              <div style="background:var(--bg);border:1px solid var(--border);border-left:4px solid var(--green);border-radius:10px;padding:10px 14px">
                <div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:6px">
                  <b style="font-size:14px;color:var(--ink)">${esc(name)}</b>
                  <span class="badge badge-green" style="font-size:11px">${esc(spec.temp)}</span>
                </div>
                <div style="margin-top:5px;font-size:13px">
                  <span style="color:var(--ink-muted)">Portion:</span>
                  <b style="color:var(--ink)">${esc(spec.pieces)}</b>
                </div>
                <div style="margin-top:3px;font-size:12px;color:var(--ink-muted)">💡 <b>การเตรียม:</b> ${esc(spec.instruction)}</div>
              </div>
            `).join('')}
          </div>
        </div>` : ''}

        <div style="margin-top:16px;text-align:right">
          <button class="btn btn-outline" onclick="$('modalRoot').innerHTML=''">Close Guide</button>
        </div>
      </div>
    </div>`;
}

// ==================== 1. POS ORDER VIEW (3-STEP WORKFLOW) ====================
function vOrder() {
  let items = S.menu.filter(m => m.brand === brand);
  if (menuCatFilter !== 'all') items = items.filter(m => m.type === menuCatFilter);
  if (menuSearch.trim()) {
    const q = menuSearch.toLowerCase();
    items = items.filter(m => m.name.toLowerCase().includes(q));
  }

  const t = calcCart();
  const card = m => {
    const idx = S.menu.indexOf(m);
    const imgUrl = getMenuImg(m);
    const prep = MENU_PREP_SPECS[m.name];
    return `<div class="m-card" onclick="selectMenuItem(${idx})">
      <div class="m-img-wrap">
        ${imgUrl ? `<img src="${imgUrl}" alt="${esc(m.name)}" loading="lazy">` : `<div class="m-ph">${m.brand === 'chicken' ? '🍗' : '🧀'}</div>`}
        <span class="m-type-tag">${esc(m.type)}</span>
      </div>
      <div>
        <div class="m-title">${esc(m.name.replace('Guck mal! ', ''))}</div>
        ${prep ? `<div class="m-prep-sub">🍗 ${esc(prep.shortPortion)} · ⏱️ ${esc(prep.time)}</div>` : ''}
        <div class="m-price-row">
          <span class="m-price">฿${pf(m)}</span>
          <span class="m-add-icon">+</span>
        </div>
      </div>
    </div>`;
  };

  const lastBanner = lastSubmittedOrder ? `
    <div class="panel" style="border-color:var(--green);background:var(--green-soft);padding:12px 14px">
      <div class="row">
        <div>
          <div style="font-weight:700;color:var(--green);font-size:13.5px">✅ Submitted Order #${esc(lastSubmittedOrder.id)}</div>
          <div style="font-size:12px;color:var(--ink)">${esc(lastSubmittedOrder.channel)} · Net <b>฿${f2(lastSubmittedOrder.net)}</b> · Profit <b>฿${f2(lastSubmittedOrder.profit)}</b></div>
        </div>
        <div style="display:flex;gap:6px">
          <button class="btn btn-outline btn-sm" onclick="editOrder('${esc(lastSubmittedOrder.id)}')">✏️ Edit</button>
          <button class="btn btn-danger-outline btn-sm" onclick="promptCancelOrder('${esc(lastSubmittedOrder.id)}')">❌ Cancel</button>
        </div>
      </div>
    </div>` : '';

  $('app').innerHTML = `
    <!-- STEP 1: SALES CHANNEL SELECTION -->
    <div class="panel" style="margin-bottom:14px;padding:12px 16px;border:1.5px solid var(--border);border-left:4px solid ${ch ? 'var(--green)' : 'var(--primary)'}">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <div style="display:flex;align-items:center;gap:10px">
          <span style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#fff;background:${ch ? 'var(--green)' : 'var(--primary)'};padding:4px 9px;border-radius:6px">STEP 1</span>
          <div>
            <b style="font-size:14px">Select Sales Channel First</b>
            <div style="font-size:12px;color:var(--ink-muted)">${ch ? `Active channel: <b>${esc(ch)}</b> (Pricing & GP auto-configured)` : '⚠️ Tap a channel below to begin ordering'}</div>
          </div>
        </div>
        <div class="channel-btn-group" id="channelSelector" style="display:flex;gap:8px;flex-wrap:wrap">
          ${CHN.map(c => {
            const isSel = matchCh(c, ch);
            const icon = c === 'In-store' ? '🏪' : c === 'Grab' ? '🟢' : c === 'Lineman' ? '🛵' : '🟠';
            return `<button type="button" class="btn ${isSel ? 'btn-primary' : 'btn-outline'}"
              style="padding:6px 12px;font-size:13px;border-radius:10px;${isSel ? 'box-shadow:0 3px 10px rgba(230,46,45,0.22);' : ''}"
              onclick="setSalesChannel('${c}')">
              <span>${icon}</span><span>${c}</span>
              ${isSel ? '<span style="font-size:11px;background:rgba(255,255,255,0.25);padding:1px 5px;border-radius:4px">✓ Active</span>' : ''}
            </button>`;
          }).join('')}
        </div>
      </div>
    </div>

    <div class="pos-grid">
      <div>
        <div class="row" style="margin-bottom:12px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#fff;background:${ch ? 'var(--accent)' : 'var(--ink-muted)'};padding:3px 8px;border-radius:6px">STEP 2</span>
            ${brandSwitcherHtml(brand)}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            ${[['all', 'All'], ['single', 'Singles'], ['set', 'Sets'], ['addon', 'Add-ons']].map(([k, lbl]) =>
              `<button class="chip ${menuCatFilter === k ? 'primary-on' : ''}" onclick="menuCatFilter='${k}';vOrder()">${lbl}</button>`
            ).join('')}
            ${brand === 'chicken' ? `
              <button class="btn btn-accent btn-sm" onclick="openCustomSet()">✨ + Custom Set</button>
              <button class="btn btn-outline btn-sm" onclick="openPrepGuideModal()">📋 Prep Guide</button>
            ` : ''}
          </div>
        </div>

        ${!ch ? `
          <div style="background:var(--accent-soft);border:1.5px dashed var(--accent);border-radius:12px;padding:12px 16px;margin-bottom:14px;display:flex;align-items:center;gap:10px">
            <span style="font-size:20px">👆</span>
            <div>
              <b>Please select a sales channel in Step 1 above</b>
              <div style="font-size:12px;color:var(--ink-muted)">Choose In-store, Grab, Lineman, or Shopee to activate menu selection and channel pricing.</div>
            </div>
          </div>` : ''}

        <div style="margin-bottom:12px">
          <input type="search" placeholder="Search ${brand === 'chicken' ? 'chicken' : 'cheesecake'} menu…" value="${esc(menuSearch)}" oninput="menuSearch=this.value;vOrder()" style="width:100%;max-width:340px">
        </div>

        <div class="menu-grid">${items.length ? items.map(card).join('') : '<div class="panel">No menu items match this filter.</div>'}</div>
        <div id="custBox" style="margin-top:14px"></div>
      </div>

      <div id="posCartPanel">
        ${lastBanner}
        <div class="panel" style="${editId ? 'border:2px solid var(--accent);' : ''}">
          <div class="panel-header">
            <div>
              <h3 style="margin:0">${editId ? '✏️ Editing Order #' + esc(editId) : '🧾 Current Order'}</h3>
              ${editId ? `<small style="color:var(--ink-muted)">Original date: ${esc(String(editDate).slice(0, 16))}</small>` : ''}
            </div>
            <div style="display:flex;gap:6px;align-items:center">
              ${editId ? `<button class="btn btn-outline btn-sm" onclick="discardEdit()">Discard</button>` : ''}
              <span class="badge ${ch ? (isInStore() ? 'badge-amber' : 'badge-green') : 'badge-red'}" style="font-size:12px;padding:4px 8px">
                ${ch ? esc(ch) : 'Select Channel Above'}
              </span>
            </div>
          </div>

          ${cart.length ? t.L.map((x, i) => renderCartLine(x, i)).join('') : '<div style="text-align:center;padding:26px 10px;color:var(--ink-muted)">Select a channel (Step 1), tap a menu (Step 2), and pick sauces (Step 3).</div>'}

          <div style="border-top:1px solid var(--border);margin-top:10px;padding-top:10px;display:flex;flex-direction:column;gap:8px">
            <div class="row">
              <span style="font-size:13px;font-weight:500">Order Discount (฿)</span>
              <input type="number" min="0" step="any" value="${disc}" onchange="disc=Math.max(0,+this.value||0);vOrder()">
            </div>
            ${isDel() ? `
              <div class="row">
                <span style="font-size:13px;font-weight:500">Campaign / Ads Fee (฿)</span>
                <input type="number" min="0" step="any" value="${extra}" onchange="extra=Math.max(0,+this.value||0);vOrder()">
              </div>` : ''}
          </div>

          <table class="tot-table">
            <tr><td>Gross Sales</td><td>฿${f2(t.G)}</td></tr>
            ${t.d > 0 ? `<tr><td>− Discount</td><td class="neg">−฿${f2(t.d)}</td></tr>` : ''}
            ${isDel() ? `
              <tr><td>− App GP (${r2((S.set.gp || 0) * 100)}%)</td><td class="neg">−฿${f2(t.gp)}</td></tr>
              ${t.ex > 0 ? `<tr><td>− Campaign Charge</td><td class="neg">−฿${f2(t.ex)}</td></tr>` : ''}
            ` : ''}
            <tr class="tot-divider"><td><b>Net You Receive</b></td><td class="big-num">฿${f2(t.net)}</td></tr>
            <tr><td style="color:var(--ink-muted)">Ingredients & Packaging Cost</td><td style="color:var(--ink-muted)">฿${f2(t.c)}</td></tr>
            <tr><td><b>Estimated Net Profit</b></td><td class="big-num ${t.p < 0 ? 'neg' : 'pos'}">฿${f2(t.p)}</td></tr>
          </table>

          <button id="checkoutSubmitBtn" class="btn btn-primary" style="width:100%;margin-top:14px;padding:12px;font-size:15px" onclick="checkout()" ${cart.length ? '' : 'disabled'}>
            ${editId ? '💾 Update Submitted Order' : '✅ Submit & Save Order'}
          </button>
        </div>

        ${renderTimeline()}
      </div>
    </div>

    <!-- Phone Sticky Bottom Order Bar -->
    <div id="mobileOrderBar" class="mobile-order-bar">
      <div style="min-width:0">
        <div style="font-size:12.5px;font-weight:700;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
          ${editId ? `✏️ Editing #${esc(editId)}` : `🛒 ${cart.reduce((a, x) => a + (+x.qty || 1), 0)} item(s)`} · <b>฿${f2(t.net)}</b>
        </div>
        <div style="font-size:11px;color:var(--ink-muted)">
          ${ch ? `${esc(ch)} · Profit ฿${f2(t.p)}` : 'Select channel in Step 1'}
        </div>
      </div>
      <div style="display:flex;gap:6px;flex-shrink:0">
        <button type="button" class="btn btn-outline btn-sm" onclick="scrollToCartPanel()">Review ▲</button>
        <button type="button" class="btn btn-primary btn-sm" onclick="checkout()" ${(cart.length && ch) ? '' : 'disabled'}>${editId ? 'Update ✓' : 'Submit ✓'}</button>
      </div>
    </div>`;
}

function scrollToCartPanel() {
  const el = $('posCartPanel');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function renderCartLine(x, i) {
  const l = x.l;
  const hasSauces = l.type !== 'addon' && l.brand === 'chicken';
  return `<div class="cart-line">
    <div class="row">
      <b style="font-size:14px">${esc(l.name.replace('Guck mal! ', ''))}</b>
      <span style="font-weight:700">${l.free ? `<s style="color:var(--ink-muted)">฿${f2(unitP(l) * l.qty)}</s> <span class="badge badge-amber">FREE</span>` : `฿${f2(x.g)}`}</span>
    </div>
    <div class="row" style="margin-top:6px;flex-wrap:wrap">
      <div class="qty-box">
        <button onclick="updateQty(${i}, -1)">−</button>
        <span>${l.qty}</span>
        <button onclick="updateQty(${i}, 1)">+</button>
      </div>
      <div style="display:flex;align-items:center;gap:6px">
        <span style="font-size:12px;color:var(--ink-muted)">฿</span>
        <input type="number" style="width:68px;padding:4px 7px" value="${unitP(l)}" onchange="cart[${i}].ov=this.value;vOrder()">
        <label style="font-size:12px;display:inline-flex;align-items:center;gap:3px;cursor:pointer">
          <input type="checkbox" ${l.free ? 'checked' : ''} onchange="cart[${i}].free=this.checked;vOrder()"> Free
        </label>
        <button class="chip" onclick="cart.splice(${i},1);vOrder()" title="Remove">✕</button>
      </div>
    </div>
    ${hasSauces ? `<div style="margin-top:6px">${SAUCES.map(s =>
      `<button class="chip ${l.sauces.includes(s) ? 'on' : ''}" onclick="toggleSauce(${i}, '${s}')">${s}${s === 'ทาร์ทาร์ซอส' ? ' (+฿' + (isDel() ? S.set.tartar_dl : S.set.tartar_in) + ')' : ''}</button>`
    ).join('')}</div>` : ''}
    <div style="margin-top:4px;font-size:11.5px;color:var(--ink-muted)">
      Unit cost: ฿${f2(unitC(l))} · Unit profit: <span class="${x.p < 0 ? 'neg' : 'pos'}">฿${f2(x.p / l.qty)}</span>
    </div>
  </div>`;
}

function setSalesChannel(channel) {
  ch = channel;
  vOrder();
}

function selectMenuItem(idx) {
  if (!ch) {
    toast('⚠️ Please select a sales channel in Step 1 first');
    const el = $('channelSelector');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  const m = S.menu[idx];
  if (m.brand === 'chicken' && m.type !== 'addon') {
    sauceModalState = { menuIdx: idx, qty: 1, sauces: [], isCustom: false, customData: null };
    renderSauceModal();
  } else {
    addCartItemDirect(m, 1, []);
  }
}

function renderSauceModal() {
  const sState = sauceModalState;
  const isCustom = sState.isCustom;
  const m = isCustom ? sState.customData : S.menu[sState.menuIdx];
  if (!m) return;

  const prep = !isCustom ? MENU_PREP_SPECS[m.name] : null;
  const basePrice = isCustom ? (isInStore() ? m.inn : (matchCh(ch, 'Shopee') ? m.sp : m.dl)) : pf(m);
  const tartarPrice = isDel() ? (+S.set.tartar_dl || 15) : (+S.set.tartar_in || 10);
  const itemPrice = basePrice + (sState.sauces.includes('ทาร์ทาร์ซอส') ? tartarPrice : 0);
  const totalPrice = itemPrice * sState.qty;

  $('modalRoot').innerHTML = `
    <div class="modal-backdrop" onclick="if(event.target===this)closeSauceModal()">
      <div class="modal-card" style="max-width:440px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
          <div>
            <span style="font-size:11px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;color:#fff;background:var(--accent);padding:3px 8px;border-radius:6px">STEP 3 · CHOOSE SAUCE</span>
            <h3 style="margin:6px 0 2px;font-size:18px">${esc(m.name.replace('Guck mal! ', ''))}</h3>
            <div style="font-size:12.5px;color:var(--ink-muted)">Channel: <b>${esc(ch || 'In-store')}</b> · Base: <b>฿${f2(basePrice)}</b></div>
          </div>
          <button class="chip" onclick="closeSauceModal()" style="font-size:16px;padding:4px 9px">✕</button>
        </div>

        ${prep ? `
        <div class="prep-banner">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:3px">
            <b>🍗 Kitchen Prep Spec:</b>
            <span class="badge badge-amber" style="font-size:11px">⏱️ ${esc(prep.temp)} · ${esc(prep.time)}</span>
          </div>
          <div style="font-weight:600">${esc(prep.pieces)}</div>
          <div style="color:var(--ink-muted);font-size:11.5px;margin-top:2px">💡 ${esc(prep.instruction)}</div>
        </div>` : ''}

        <div style="background:var(--bg);padding:12px;border-radius:12px;margin-bottom:14px">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
            <b style="font-size:13px">Select Sauces (Max 2):</b>
            <span style="font-size:12px;color:var(--ink-muted)">${sState.sauces.length}/2 selected</span>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${SAUCES.map(s => {
              const isChecked = sState.sauces.includes(s);
              return `<button type="button" class="btn ${isChecked ? 'btn-primary' : 'btn-outline'}"
                style="padding:10px;text-align:left;justify-content:space-between;font-size:12.5px;border-radius:10px"
                onclick="toggleModalSauce('${s}')">
                <span>${SAUCE_ICONS[s] || '🥫'} ${s}</span>
                <span style="font-size:11px;opacity:0.9">${s === 'ทาร์ทาร์ซอส' ? `+฿${tartarPrice}` : 'Free'}</span>
              </button>`;
            }).join('')}
          </div>
          <div style="margin-top:8px;text-align:right">
            <button type="button" class="chip ${sState.sauces.length === 0 ? 'on' : ''}" style="font-size:11.5px" onclick="sauceModalState.sauces=[];renderSauceModal()">
              ❌ ไม่รับซอส (No Sauce)
            </button>
          </div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;padding:0 4px">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="font-size:13px;font-weight:600">Quantity:</span>
            <div class="qty-box" style="background:#fff">
              <button onclick="sauceModalState.qty=Math.max(1,sauceModalState.qty-1);renderSauceModal()">−</button>
              <span style="min-width:24px;text-align:center">${sState.qty}</span>
              <button onclick="sauceModalState.qty+=1;renderSauceModal()">+</button>
            </div>
          </div>
          <div style="text-align:right">
            <div style="font-size:12px;color:var(--ink-muted)">Item Total</div>
            <div style="font-size:20px;font-weight:700;color:var(--primary)">฿${f2(totalPrice)}</div>
          </div>
        </div>

        <div style="display:flex;gap:8px">
          <button class="btn btn-outline" style="flex:1" onclick="closeSauceModal()">Cancel</button>
          <button class="btn btn-primary" style="flex:2;padding:12px;font-size:14.5px" onclick="confirmAddSauceModal()">
            Add to Order · ฿${f2(totalPrice)}
          </button>
        </div>
      </div>
    </div>`;
}

function toggleModalSauce(s) {
  const arr = sauceModalState.sauces;
  const idx = arr.indexOf(s);
  if (idx >= 0) arr.splice(idx, 1);
  else if (arr.length < 2) arr.push(s);
  else return toast('Maximum 2 sauces per item');
  renderSauceModal();
}

function closeSauceModal() {
  $('modalRoot').innerHTML = '';
}

function confirmAddSauceModal() {
  const sState = sauceModalState;
  if (sState.isCustom) {
    const c = sState.customData;
    const template = S.menu.find(x => x.brand === 'chicken' && x.type === 'single');
    cart.push({
      brand: 'chicken', name: 'Custom Set (' + c.names.join(', ') + ')', type: 'custom',
      inn: c.inn, dl: c.dl, sp: c.sp, food: c.food, pack: template ? template.pack : '',
      steps: c.steps, qty: sState.qty, sauces: [...sState.sauces], free: false, ov: null
    });
    cust = null;
    toast(`Added Custom Set (${sState.sauces.length ? sState.sauces.join(', ') : 'No Sauce'})`);
  } else {
    const m = S.menu[sState.menuIdx];
    const saucesKey = [...sState.sauces].sort().join('+');
    const existing = cart.find(l => l.name === m.name && l.brand === m.brand && [...l.sauces].sort().join('+') === saucesKey && !l.free && l.ov == null);
    if (existing) existing.qty += sState.qty;
    else cart.push({ ...m, qty: sState.qty, sauces: [...sState.sauces], free: false, ov: null });
    toast(`Added ${m.name.replace('Guck mal! ', '')} (${sState.sauces.length ? sState.sauces.join(', ') : 'No Sauce'})`);
  }
  closeSauceModal();
  vOrder();
}

function addCartItemDirect(m, qty = 1, sauces = []) {
  const existing = cart.find(l => l.name === m.name && l.brand === m.brand && !l.sauces.length && !l.free && l.ov == null);
  if (existing) existing.qty += qty;
  else cart.push({ ...m, qty, sauces, free: false, ov: null });
  toast(`Added ${m.name.replace('Guck mal! ', '')} to order`);
  vOrder();
}

function updateQty(i, delta) {
  cart[i].qty += delta;
  if (cart[i].qty < 1) cart.splice(i, 1);
  vOrder();
}

function toggleSauce(i, s) {
  const arr = cart[i].sauces;
  const k = arr.indexOf(s);
  if (k >= 0) arr.splice(k, 1);
  else if (arr.length < 2) arr.push(s);
  else toast('Maximum 2 sauces per item');
  cart[i].ov = null;
  vOrder();
}

function renderTimeline() {
  const L = cart.filter(l => l.brand === 'chicken').map(l => ({ l, s: getStepsInfo(l), prep: MENU_PREP_SPECS[l.name] })).filter(x => x.s || x.prep);
  if (!L.length) return '';
  const tot = L.reduce((a, x) => a + (x.s ? x.s.tot : 8) * x.l.qty, 0) + (+S.set.preheat || 3);
  return `<div class="panel">
    <div class="row">
      <b>🔥 Kitchen Air Fryer Schedule · 200°C</b>
      <div style="display:flex;gap:6px;align-items:center">
        <span class="badge badge-amber">≈ ${tot} min total</span>
        <button class="btn btn-outline btn-sm" onclick="openPrepGuideModal()" style="font-size:11px;padding:2px 8px">📋 Full Guide</button>
      </div>
    </div>
    <div class="tl-step">Preheat air fryer: <b>${S.set.preheat || 3} min</b> @ 200°C</div>
    ${L.map(x => {
      const p = x.prep;
      const timeStr = p ? p.time : (x.s ? x.s.tot + ' min' : '');
      const instruction = p ? p.instruction : (x.s ? x.s.txt : '');
      return `<div class="tl-step" style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;align-items:baseline">
          <b>${esc(x.l.name.replace('Guck mal! ', ''))} ×${x.l.qty}</b>
          <span style="font-size:11.5px;color:var(--accent);font-weight:600">⏱️ ${esc(timeStr)}</span>
        </div>
        ${p ? `<div style="font-size:12px;font-weight:500;margin-top:2px">🍗 วัตถุดิบ: <b>${esc(p.pieces)}</b> ${x.l.qty > 1 ? `(สำหรับ ${x.l.qty} ที่: ${x.l.qty} × ${esc(p.pieces)})` : ''}</div>` : ''}
        ${instruction ? `<div style="font-size:11.5px;color:var(--ink-muted);margin-top:2px">💡 ${esc(instruction)}</div>` : ''}
      </div>`;
    }).join('')}
  </div>`;
}

function discardEdit() {
  editId = null; editDate = null; cart = []; disc = 0; extra = 0;
  vOrder();
}

const SYNC_QUEUE_KEY = 'guckmal_pos_sync_queue_v1';
let isSubmittingOrder = false;
let isFlushingQueue = false;

function loadSyncQueue() {
  try { return JSON.parse(localStorage.getItem(SYNC_QUEUE_KEY) || '[]'); } catch { return []; }
}
function saveSyncQueue(q) {
  try { localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(q)); } catch {}
  updateSyncPillStatus();
}
function updateSyncPillStatus() {
  const q = loadSyncQueue();
  const syncText = $('syncText');
  const syncBtn = $('syncBtn');
  if (!syncText) return;
  if (isFlushingQueue || q.length > 0) {
    if (syncBtn) syncBtn.classList.add('spinning');
    syncText.textContent = q.length ? `Syncing (${q.length})…` : 'Syncing…';
  } else {
    if (syncBtn) syncBtn.classList.remove('spinning');
    syncText.textContent = 'Sync';
  }
}

async function flushSyncQueue() {
  if (isFlushingQueue) return;
  let q = loadSyncQueue();
  if (!q.length) return;
  isFlushingQueue = true;
  updateSyncPillStatus();
  try {
    while (q.length > 0) {
      const job = q[0];
      if (job.type === 'replaceOrder') {
        await call('replaceOrder', job.id, job.rows, job.stockDeltas);
      } else if (job.type === 'cancelOrder') {
        await call('cancelOrder', job.id, job.reason, job.stockDeltas);
      } else if (job.type === 'restoreOrder') {
        await call('restoreOrder', job.id, job.stockDeltas);
      } else {
        await call('saveOrder', job.rows, job.stockDeltas);
      }
      q = loadSyncQueue().slice(1);
      saveSyncQueue(q);
      lastSyncAt = Date.now();
    }
  } catch (e) {
    console.warn('Background sync paused, will retry:', e);
    if (typeof toast === 'function') toast('Saved locally — will sync to Sheet when online');
  } finally {
    isFlushingQueue = false;
    updateSyncPillStatus();
  }
}

async function checkout() {
  if (isSubmittingOrder) return;
  if (!ch) return toast('⚠️ Please select a sales channel (Step 1) before saving the order');
  if (!cart.length) return;

  isSubmittingOrder = true;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

  const t = calcCart();
  const wasEditing = !!editId;
  const id = editId || 'O' + Date.now().toString(36).toUpperCase();
  const d = editDate || new Date().toLocaleString('sv', { timeZone: 'Asia/Bangkok' });
  const rows = t.L.map(x => [
    d, id, x.l.brand, x.l.name, x.l.sauces.join('+'), x.l.qty, ch,
    unitP(x.l), x.l.free ? 'FREE' : '', r2(x.g), r2(x.d), r2(x.e), r2(x.gp), r2(x.net), r2(x.c), r2(x.p)
  ]);

  const newUsage = calcCartStockUsage();
  const oldUsage = wasEditing ? calcOrderRowsUsage(S.sales.filter(x => x[1] === id)) : {};
  const stockDeltas = wasEditing ? diffStockUsage(newUsage, oldUsage) : newUsage;

  try {
    // 1. Instant local state & cache update (< 50ms)
    if (wasEditing) {
      S.sales = S.sales.filter(x => x[1] !== id);
    }
    S.sales.push(...rows);
    applyOptimisticStock(stockDeltas, -1);
    saveCachedLiveState(S);

    // 2. Enqueue for immediate background sync to Google Sheets
    const q = loadSyncQueue();
    q.push({ type: wasEditing ? 'replaceOrder' : 'saveOrder', id, rows, stockDeltas });
    saveSyncQueue(q);

    lastSubmittedOrder = { id, channel: ch, net: t.net, profit: t.p };
    cart = []; disc = 0; extra = 0; editId = null; editDate = null; ch = null;
    toast(wasEditing ? `✅ Order #${id} updated!` : `✅ Order #${id} saved!`);
    draw();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // 3. Flush to Google Sheets in the background without blocking UI
    flushSyncQueue();
  } finally {
    isSubmittingOrder = false;
  }
}

setTimeout(() => { if (loadSyncQueue().length) flushSyncQueue(); }, 1200);

// Custom Set Builder (-17% for 2 items, -15% for 3+ items, ending in 9)
function openCustomSet() {
  if (!ch) return toast('⚠️ Please select a sales channel in Step 1 first');
  cust = {};
  const singles = S.menu.filter(m => m.brand === 'chicken' && m.type === 'single');
  const d2 = r2(((S.set && S.set.bundle_2 != null) ? S.set.bundle_2 : 0.17) * 100);
  const d3 = r2(((S.set && S.set.bundle_3 != null) ? S.set.bundle_3 : 0.15) * 100);
  $('custBox').innerHTML = `<div class="panel" style="border-color:var(--accent)">
    <div class="panel-header">
      <div>
        <h3 style="margin:0">✨ Build Custom Chicken Set</h3>
        <small style="color:var(--ink-muted)">${d2}% off for 2 menus · ${d3}% off for 3+ menus · Ending in ฿9</small>
      </div>
      <button class="chip" onclick="$('custBox').innerHTML=''">✕ Close</button>
    </div>
    ${singles.map(m => `<div class="row" style="padding:6px 0;border-bottom:1px solid var(--border)">
      <span>${esc(m.name.replace('Guck mal! ', ''))} <small style="color:var(--ink-muted)">(฿${m.inn} in-store / ฿${m.dl} delivery)</small></span>
      <input type="number" min="0" value="0" onchange="cust[${S.menu.indexOf(m)}]=Math.max(0,+this.value||0);updateCustSummary()">
    </div>`).join('')}
    <div id="custSummary" style="margin:10px 0;font-size:13.5px;color:var(--ink-muted)">Select at least 2 items to apply bundle discount.</div>
    <button class="btn btn-primary" onclick="addCustomSet()">Next: Select Sauce & Add to Order →</button>
  </div>`;
}

function calcCustomSet() {
  const ids = Object.keys(cust || {}).filter(k => cust[k] > 0);
  const totalQty = ids.reduce((acc, k) => acc + (cust[k] || 0), 0);
  const b = totalQty === 2
    ? ((S.set && S.set.bundle_2 != null) ? +S.set.bundle_2 : 0.17)
    : (totalQty >= 3 ? ((S.set && S.set.bundle_3 != null) ? +S.set.bundle_3 : 0.15) : 0);

  let innSum = 0, dlSum = 0, spSum = 0;
  const food = [], names = [], stepList = [];
  ids.forEach(k => {
    const m = S.menu[k], q = cust[k];
    innSum += m.inn * q; dlSum += m.dl * q; spSum += (m.sp || m.dl) * q;
    parsePairs(m.food).forEach(([fn, fq]) => food.push(`${fn}:${r2(fq * q)}`));
    if (m.steps) stepList.push(m.steps);
    names.push(`${q}× ${m.name.replace('Guck mal! ', '')}`);
  });

  return {
    ids, totalQty, innSum, b,
    inn: totalQty >= 2 ? roundTo9(innSum * (1 - b)) : innSum,
    dl: totalQty >= 2 ? roundTo9(dlSum * (1 - b)) : dlSum,
    sp: totalQty >= 2 ? roundTo9(spSum * (1 - b)) : spSum,
    food: food.join(';'), steps: stepList.join(';'), names
  };
}

function updateCustSummary() {
  const c = calcCustomSet();
  if (!c.ids.length) return $('custSummary').innerHTML = 'Select at least 2 items to apply bundle discount.';
  if (c.totalQty < 2) return $('custSummary').innerHTML = `1 item selected (฿${c.innSum}). <span style="color:var(--accent);font-weight:600">Add 1 more item for 17% bundle discount!</span>`;
  const tierText = c.totalQty === 2 ? `2 items bundle (-${r2(c.b * 100)}%)` : `${c.totalQty} items bundle (-${r2(c.b * 100)}%)`;
  $('custSummary').innerHTML = `Singles total ฿${c.innSum} − ${tierText} = <b style="color:var(--primary)">฿${c.inn}</b> In-store · <b style="color:var(--primary)">฿${c.dl}</b> Delivery <span class="badge badge-green">Ends in 9</span>`;
}

function addCustomSet() {
  if (!ch) return toast('⚠️ Please select a sales channel in Step 1 first');
  const c = calcCustomSet();
  if (c.totalQty < 2) return toast('Select at least 2 items to build a custom bundle set');
  sauceModalState = { menuIdx: null, qty: 1, sauces: [], isCustom: true, customData: { ...c, name: 'Custom Set (' + c.names.join(', ') + ')' } };
  $('custBox').innerHTML = '';
  renderSauceModal();
}

// ==================== 2. ORDERS HISTORY & CANCELLATION ====================
function vOrders() {
  const groupOrders = (rows, isCancelled) => {
    const map = {};
    rows.forEach(r => {
      const id = isCancelled ? r[3] : r[1];
      (map[id] = map[id] || []).push(r);
    });
    return Object.entries(map).sort((a, b) => String(isCancelled ? b[1][0][2] : b[1][0][0]).localeCompare(String(isCancelled ? a[1][0][2] : a[1][0][0])));
  };

  const activeList = groupOrders(S.sales, false);
  const cancelList = groupOrders(S.cancelled || [], true);

  const filterList = (list, isCanc) => list.filter(([id, rows]) => {
    const sample = isCanc ? rows[0].slice(2) : rows[0];
    if (ordBrandFilter !== 'all' && sample[2] !== ordBrandFilter) return false;
    if (ordChFilter !== 'all' && !matchCh(sample[6], ordChFilter)) return false;
    if (ordQuery.trim()) {
      const q = ordQuery.toLowerCase();
      if (!id.toLowerCase().includes(q) && !rows.some(r => String(isCanc ? r[5] : r[3]).toLowerCase().includes(q))) return false;
    }
    return true;
  });

  const shown = ordSubTab === 'active' ? filterList(activeList, false) : filterList(cancelList, true);

  $('app').innerHTML = `
    <div class="row" style="margin-bottom:14px;flex-wrap:wrap">
      <div>
        <h2 style="margin:0">Order History & Management</h2>
        <small style="color:var(--ink-muted)">Edit items, adjust discounts, or cancel orders within the allowed time window.</small>
      </div>
      <div class="brand-switch">
        <button class="brand-pill ${ordSubTab === 'active' ? 'on' : ''}" onclick="ordSubTab='active';vOrders()">✅ Active Orders (${activeList.length})</button>
        <button class="brand-pill ${ordSubTab === 'cancelled' ? 'on' : ''}" onclick="ordSubTab='cancelled';vOrders()">🚫 Cancelled (${cancelList.length})</button>
      </div>
    </div>

    <div class="panel" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
      <input type="search" placeholder="Search Order ID or menu item…" value="${esc(ordQuery)}" oninput="ordQuery=this.value;vOrders()" style="min-width:220px;flex:1">
      <select onchange="ordBrandFilter=this.value;vOrders()">
        <option value="all" ${ordBrandFilter === 'all' ? 'selected' : ''}>All Brands</option>
        <option value="chicken" ${ordBrandFilter === 'chicken' ? 'selected' : ''}>🍗 Guck mal! Chicken</option>
        <option value="cheesecake" ${ordBrandFilter === 'cheesecake' ? 'selected' : ''}>🧀 Kuu Kuu Cheesecake</option>
      </select>
      <select onchange="ordChFilter=this.value;vOrders()">
        <option value="all" ${ordChFilter === 'all' ? 'selected' : ''}>All Channels</option>
        ${CHN.map(c => `<option value="${c}" ${matchCh(ordChFilter, c) ? 'selected' : ''}>${c}</option>`).join('')}
      </select>
    </div>

    ${shown.length ? shown.map(([id, rawRows]) => {
      const isCanc = ordSubTab === 'cancelled';
      const rows = isCanc ? rawRows.map(r => r.slice(2)) : rawRows;
      const first = rows[0];
      const net = rows.reduce((a, x) => a + (+x[13] || 0), 0);
      const cost = rows.reduce((a, x) => a + (+x[14] || 0), 0);
      const profit = rows.reduce((a, x) => a + (+x[15] || 0), 0);
      const lock = getOrderLockStatus(first[0]);

      return `<div class="panel">
        <div class="row" style="flex-wrap:wrap;margin-bottom:8px">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="badge badge-neutral" style="font-weight:700">#${esc(id)}</span>
            <b>${esc(String(first[0]).slice(0, 16))}</b>
            <span class="badge badge-amber">${first[2] === 'chicken' ? '🍗 Guck mal!' : '🧀 Kuu Kuu'}</span>
            <span class="badge badge-neutral">${esc(first[6])}</span>
            ${isCanc ? `<span class="badge badge-red">Cancelled (${esc(rawRows[0][1] || 'No reason')})</span>` : ''}
            ${(!isCanc && lock.isLocked) ? `<span class="badge badge-neutral" style="opacity:0.8">🔒 Locked (${Math.floor(lock.hoursElapsed)}h ago)</span>` : ''}
          </div>
          <div style="text-align:right">
            <span style="font-size:16px;font-weight:700">Net ฿${f2(net)}</span>
            <span class="badge ${profit < 0 ? 'badge-red' : 'badge-green'}" style="margin-left:6px">Profit ฿${f2(profit)}</span>
          </div>
        </div>

        <div style="background:var(--bg);border-radius:10px;padding:8px 12px;font-size:13px;margin-bottom:10px">
          ${rows.map(x => `<div class="row" style="padding:2px 0">
            <span><b>${x[5]}×</b> ${esc(String(x[3]).replace('Guck mal! ', ''))} ${x[4] ? `<small style="color:var(--ink-muted)">[${esc(x[4])}]</small>` : ''} ${x[8] === 'FREE' ? '<span class="badge badge-amber">FREE</span>' : ''}</span>
            <span>฿${f2(x[9])}</span>
          </div>`).join('')}
        </div>

        <div class="row" style="flex-wrap:wrap">
          <small style="color:var(--ink-muted)">COGS: ฿${f2(cost)} · Gross: ฿${f2(rows.reduce((a, x) => a + (+x[9] || 0), 0))}</small>
          <div style="display:flex;gap:8px;align-items:center">
            ${!isCanc ? `
              <button class="btn btn-outline btn-sm" ${lock.isLocked ? 'disabled style="opacity:0.5"' : `onclick="editOrder('${esc(id)}')"`}>✏️ Edit${lock.isLocked ? '' : ' Order'}</button>
              <button class="btn btn-danger-outline btn-sm" ${lock.isLocked ? 'disabled style="opacity:0.5"' : `onclick="promptCancelOrder('${esc(id)}')"`}>❌ Cancel${lock.isLocked ? '' : ' Order'}</button>
            ` : (!IS_GAS ? `<button class="btn btn-outline btn-sm" onclick="restoreCancelled('${esc(id)}')">↩️ Restore Order</button>` : '')}
          </div>
        </div>
      </div>`;
    }).join('') : `<div class="panel" style="text-align:center;padding:30px;color:var(--ink-muted)">No ${ordSubTab} orders found.</div>`}`;
}

function editOrder(id) {
  const rows = S.sales.filter(x => x[1] === id);
  if (!rows.length) return toast('Order not found');
  const lock = getOrderLockStatus(rows[0][0]);
  if (lock.isLocked) return toast(`Order #${id} is locked (past ${lock.maxHours}h edit limit)`);

  editId = id; editDate = rows[0][0]; ch = rows[0][6]; brand = rows[0][2];
  disc = r2(rows.reduce((a, x) => a + (+x[10] || 0), 0));
  extra = r2(rows.reduce((a, x) => a + (+x[11] || 0), 0));
  cart = rows.map(x => {
    const m = S.menu.find(y => y.name === x[3] && y.brand === x[2]);
    const q = +x[5] || 1;
    return {
      ...(m || { brand: x[2], name: x[3], type: 'custom', inn: 0, dl: 0, food: '', pack: '', steps: '' }),
      fc: (+x[14] || 0) / q,
      qty: q, sauces: x[4] ? String(x[4]).split('+').filter(Boolean) : [], free: x[8] === 'FREE', ov: x[7]
    };
  });
  tab = 'order';
  draw();
  toast(`Loaded Order #${id} into POS for editing`);
}

function promptCancelOrder(id) {
  const rows = S.sales.filter(x => x[1] === id);
  if (rows.length) {
    const lock = getOrderLockStatus(rows[0][0]);
    if (lock.isLocked) return toast(`Order #${id} is locked (past ${lock.maxHours}h edit limit)`);
  }
  $('modalRoot').innerHTML = `<div class="modal-backdrop" onclick="if(event.target===this)$('modalRoot').innerHTML=''">
    <div class="modal-card">
      <h3 style="margin-top:0;color:var(--red)">❌ Cancel Order #${esc(id)}?</h3>
      <p style="font-size:13.5px;color:var(--ink-muted)">This removes the order from active revenue, profit, and payback totals and logs it under Cancelled Orders.</p>
      <div style="margin:12px 0">
        <label style="font-size:12.5px;font-weight:600;display:block;margin-bottom:4px">Cancellation Reason (optional)</label>
        <input id="cancelReasonInput" type="text" placeholder="e.g., Customer cancelled, duplicate entry…" style="width:100%">
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">
        <button class="btn btn-outline" onclick="$('modalRoot').innerHTML=''">Keep Order</button>
        <button class="btn btn-primary" style="background:var(--red)" onclick="confirmCancelOrder('${esc(id)}')">Confirm Cancel</button>
      </div>
    </div>
  </div>`;
}

function confirmCancelOrder(id) {
  const reason = $('cancelReasonInput') ? $('cancelReasonInput').value.trim() : '';
  const targetRows = S.sales.filter(x => x[1] === id);
  const stockDeltas = calcOrderRowsUsage(targetRows);
  const nowStr = new Date().toLocaleString('sv', { timeZone: 'Asia/Bangkok' });

  // Instant local cancel + stock restore
  $('modalRoot').innerHTML = '';
  targetRows.forEach(r => S.cancelled.push([nowStr, reason || 'Cancelled by user', ...r]));
  S.sales = S.sales.filter(x => x[1] !== id);
  applyOptimisticStock(stockDeltas, +1);
  saveCachedLiveState(S);

  const q = loadSyncQueue();
  q.push({ type: 'cancelOrder', id, reason, stockDeltas });
  saveSyncQueue(q);

  if (lastSubmittedOrder && lastSubmittedOrder.id === id) lastSubmittedOrder = null;
  if (editId === id) discardEdit();
  toast(`✅ Order #${id} cancelled`);
  draw();
  flushSyncQueue();
}

function restoreCancelled(id) {
  const restored = S.cancelled.filter(r => r[3] === id).map(r => r.slice(2));
  const stockDeltas = calcOrderRowsUsage(restored);

  // Instant local restore + stock deduction
  S.sales.push(...restored);
  S.cancelled = S.cancelled.filter(r => r[3] !== id);
  applyOptimisticStock(stockDeltas, -1);
  saveCachedLiveState(S);

  const q = loadSyncQueue();
  q.push({ type: 'restoreOrder', id, stockDeltas });
  saveSyncQueue(q);

  toast(`✅ Order #${id} restored to active sales`);
  draw();
  flushSyncQueue();
}

// ==================== 3. BUSINESS PERFORMANCE DASHBOARD ====================
function analyzeOrderVolume(rows) {
  const orderMap = {};
  rows.forEach(x => {
    const oId = x[1];
    if (!orderMap[oId]) orderMap[oId] = { id: oId, dt: parseOrderDateTime(x[0]), net: 0 };
    orderMap[oId].net += (+x[13] || 0);
  });
  const uniqueOrders = Object.values(orderMap);

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayStats = Array.from({ length: 7 }, (_, i) => ({ day: DAY_NAMES[i], short: DAY_SHORT[i], orders: 0, net: 0 }));
  const hourStats = Array.from({ length: 24 }, (_, i) => ({ hour: i, label: `${String(i).padStart(2, '0')}:00`, orders: 0, net: 0 }));

  const shifts = [
    { key: 'morning', name: '🌅 Morning (08–11)', hours: [8, 9, 10, 11], orders: 0, net: 0 },
    { key: 'lunch', name: '🍱 Lunch Rush (12–14)', hours: [12, 13, 14], orders: 0, net: 0 },
    { key: 'afternoon', name: '☕ Afternoon (15–17)', hours: [15, 16, 17], orders: 0, net: 0 },
    { key: 'evening', name: '🌙 Evening Rush (18–21)', hours: [18, 19, 20, 21], orders: 0, net: 0 },
    { key: 'night', name: '🦉 Late Night (22+)', hours: [22, 23, 0, 1, 2, 3, 4, 5, 6, 7], orders: 0, net: 0 }
  ];

  uniqueOrders.forEach(o => {
    if (!o.dt) return;
    if (o.dt.dayOfWeek != null) { dayStats[o.dt.dayOfWeek].orders++; dayStats[o.dt.dayOfWeek].net += o.net; }
    if (o.dt.hour != null) {
      hourStats[o.dt.hour].orders++; hourStats[o.dt.hour].net += o.net;
      const sh = shifts.find(s => s.hours.includes(o.dt.hour));
      if (sh) { sh.orders++; sh.net += o.net; }
    }
  });

  const findExtremes = list => {
    let max = null, min = null;
    list.forEach(item => {
      if (!max || item.orders > max.orders) max = item;
      if (!min || item.orders < min.orders) min = item;
    });
    return (max && max.orders > 0) ? { peak: max, slow: min } : { peak: null, slow: null };
  };

  const dayExt = findExtremes(dayStats);
  const activeHours = hourStats.filter(h => h.hour >= 9 && h.hour <= 22);
  const hrExt = findExtremes(activeHours);

  return { dayStats, activeHours, shifts, peakDay: dayExt.peak, slowDay: dayExt.slow, peakHr: hrExt.peak, slowHr: hrExt.slow };
}

function vDash() {
  const todayStr = new Date().toLocaleDateString('sv', { timeZone: 'Asia/Bangkok' });
  const nowMs = Date.now();

  const rows = S.sales.filter(x => {
    if (dashBrand !== 'all' && x[2] !== dashBrand) return false;
    const dStr = String(x[0]).slice(0, 10);
    if (dashPeriod === 'today') return dStr === todayStr;
    if (dashPeriod === '7d') { const diff = (nowMs - new Date(dStr + 'T00:00:00').getTime()) / 86400000; return diff >= -1 && diff <= 7; }
    if (dashPeriod === 'month') return dStr.slice(0, 7) === todayStr.slice(0, 7);
    return true;
  });

  const agg = arr => {
    const o = new Set(arr.map(x => x[1])).size;
    const g = arr.reduce((a, x) => a + (+x[9] || 0), 0);
    const n = arr.reduce((a, x) => a + (+x[13] || 0), 0);
    const c = arr.reduce((a, x) => a + (+x[14] || 0), 0);
    const p = arr.reduce((a, x) => a + (+x[15] || 0), 0);
    return { o, g, n, c, p, margin: n > 0 ? (p / n) * 100 : 0, aov: o > 0 ? n / o : 0 };
  };

  const kpi = agg(rows);
  const getBrandInv = b => (S.set['inv_' + b] || 0) + S.inv.filter(x => x[3] === b).reduce((acc, x) => acc + (+x[2] || 0), 0);
  const getBrandCumSales = b => (S.set['open_net_' + b] || 0) + S.sales.filter(x => x[2] === b).reduce((acc, x) => acc + (+x[13] || 0), 0);

  const paybackCard = b => {
    const meta = BRAND_META[b], a = agg(S.sales.filter(x => x[2] === b));
    const invTotal = getBrandInv(b), cumNet = (S.set['open_net_' + b] || 0) + a.n, cumProfit = (S.set['open_profit_' + b] || 0) + a.p;
    const pct = invTotal > 0 ? Math.min(100, (cumNet / invTotal) * 100) : 0, remaining = Math.max(0, invTotal - cumNet), profitOverInv = cumNet - invTotal;
    return `<div class="panel">
      <div class="row">
        <div>
          <span style="font-size:16px;font-weight:700">${meta.icon} ${meta.name}</span>
          <div style="font-size:12px;color:var(--ink-muted)">Total Capital Invested: <b>฿${f2(invTotal)}</b></div>
        </div>
        <span class="badge ${pct >= 100 ? 'badge-green' : 'badge-amber'}" style="font-size:12.5px;padding:4px 10px">${pct >= 100 ? '✅ Paid Back' : `฿${f2(remaining)} left (${r2(pct)}%)`}</span>
      </div>
      <div class="prog-track"><div class="prog-fill" style="width:${pct}%"></div></div>
      <div class="row" style="font-size:12.5px;color:var(--ink-muted);flex-wrap:wrap">
        <span>Cumulative Net Sales: <b style="color:var(--ink)">฿${f2(cumNet)}</b></span>
        <span>Cumulative Net Profit: <b class="${cumProfit < 0 ? 'neg' : 'pos'}">฿${f2(cumProfit)}</b></span>
      </div>
      <div class="row" style="font-size:12.5px;margin-top:6px;padding-top:6px;border-top:1px dashed var(--border);flex-wrap:wrap">
        <span>Profit (Total Sales − Total Investment):</span>
        <b class="${profitOverInv < 0 ? 'neg' : 'pos'}" style="font-size:13px">${profitOverInv < 0 ? '−' : '+'}฿${f2(Math.abs(profitOverInv))}</b>
      </div>
    </div>`;
  };

  const chData = CHN.map(c => ({ ch: c, ...agg(rows.filter(x => matchCh(x[6], c))) }));
  const itemAgg = {};
  rows.forEach(x => {
    const nm = String(x[3]).replace('Guck mal! ', '');
    if (!itemAgg[nm]) itemAgg[nm] = { qty: 0 };
    itemAgg[nm].qty += (+x[5] || 0);
  });
  const topItems = Object.entries(itemAgg).sort((a, b) => b[1].qty - a[1].qty).slice(0, 6);

  const freeRows = rows.filter(x => x[8] === 'FREE');
  const freeQty = freeRows.reduce((a, x) => a + (+x[5] || 0), 0);
  const freeCost = freeRows.reduce((a, x) => a + (+x[14] || 0), 0);

  const totalInv = dashBrand === 'all' ? (getBrandInv('chicken') + getBrandInv('cheesecake')) : getBrandInv(dashBrand);
  const cumSales = dashBrand === 'all' ? (getBrandCumSales('chicken') + getBrandCumSales('cheesecake')) : getBrandCumSales(dashBrand);
  const profitAfterInv = cumSales - totalInv;
  const vol = analyzeOrderVolume(rows);

  $('app').innerHTML = `
    <div class="row" style="margin-bottom:14px;flex-wrap:wrap">
      <div>
        <h2 style="margin:0">Business Performance Dashboard</h2>
        <small style="color:var(--ink-muted)">Real-time revenue, net margin, order timing volume, and payback tracking</small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <div class="brand-switch">
          ${[['all', 'All Brands'], ['chicken', '🍗 Guck mal!'], ['cheesecake', '🧀 Kuu Kuu']].map(([k, lbl]) =>
            `<button class="brand-pill ${dashBrand === k ? 'on' : ''}" onclick="dashBrand='${k}';vDash()">${lbl}</button>`
          ).join('')}
        </div>
        <div class="brand-switch">
          ${[['today', 'Today'], ['7d', '7 Days'], ['month', 'This Month'], ['all', 'All Time']].map(([k, lbl]) =>
            `<button class="brand-pill ${dashPeriod === k ? 'on' : ''}" onclick="dashPeriod='${k}';vDash()">${lbl}</button>`
          ).join('')}
        </div>
      </div>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Total Orders</span><span class="kpi-icon">🧾</span></div>
        <div class="kpi-val">${f0(kpi.o)}</div>
        <div class="kpi-sub">Avg Order Value: <b>฿${f2(kpi.aov)}</b></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Net Revenue</span><span class="kpi-icon">💰</span></div>
        <div class="kpi-val">฿${f2(kpi.n)}</div>
        <div class="kpi-sub">Gross Sales: <b>฿${f2(kpi.g)}</b></div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Total COGS</span><span class="kpi-icon">📦</span></div>
        <div class="kpi-val">฿${f2(kpi.c)}</div>
        <div class="kpi-sub">Cost Ratio: <b>${kpi.n > 0 ? r2((kpi.c / kpi.n) * 100) : 0}%</b> of net</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span class="kpi-label">Operational Net Profit</span><span class="kpi-icon">📈</span></div>
        <div class="kpi-val ${kpi.p < 0 ? 'neg' : 'pos'}">฿${f2(kpi.p)}</div>
        <div class="kpi-sub">Net Margin: <span class="badge ${kpi.p < 0 ? 'badge-red' : 'badge-green'}">${r2(kpi.margin)}%</span></div>
      </div>
      <div class="kpi-card" style="border-left:4px solid var(--accent)">
        <div class="kpi-top"><span class="kpi-label">Profit (Sales − Inv)</span><span class="kpi-icon">⚖️</span></div>
        <div class="kpi-val ${profitAfterInv < 0 ? 'neg' : 'pos'}">${profitAfterInv < 0 ? '−' : '+'}฿${f2(Math.abs(profitAfterInv))}</div>
        <div class="kpi-sub">Total Sales <b>฿${f2(cumSales)}</b> − Inv <b>฿${f2(totalInv)}</b></div>
      </div>
    </div>

    <div class="two-col">${paybackCard('chicken')}${paybackCard('cheesecake')}</div>

    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3 style="margin:0">📊 Daily Net Revenue & Profit Trend</h3><small style="color:var(--ink-muted)">Last 14 active days</small></div>
        <div class="chart-wrap" id="trendChartBox"><canvas id="trendChart"></canvas></div>
      </div>
      <div class="panel">
        <div class="panel-header"><h3 style="margin:0">🛵 Revenue by Sales Channel</h3><small style="color:var(--ink-muted)">Net revenue share</small></div>
        <div style="display:grid;grid-template-columns:180px 1fr;gap:12px;align-items:center">
          <div style="height:180px;position:relative" id="channelChartBox"><canvas id="channelChart"></canvas></div>
          <table class="data-table" style="font-size:12.5px">
            <tr><th>Channel</th><th class="n">Ord</th><th class="n">Net</th><th class="n">Profit</th></tr>
            ${chData.map(c => `<tr><td><b>${c.ch}</b></td><td class="n">${c.o}</td><td class="n">฿${f0(c.n)}</td><td class="n ${c.p < 0 ? 'neg' : 'pos'}">฿${f0(c.p)}</td></tr>`).join('')}
          </table>
        </div>
      </div>
    </div>

    <div class="two-col">
      <div class="panel">
        <div class="panel-header">
          <div><h3 style="margin:0">📅 Order Volume by Day of Week</h3><small style="color:var(--ink-muted)">Peak vs. slowest sales days (Sun–Sat)</small></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${vol.peakDay ? `<span class="badge badge-green" style="font-size:11px">🔥 Peak: <b>${vol.peakDay.short}</b> (${vol.peakDay.orders} ord)</span>` : ''}
            ${vol.slowDay && vol.peakDay && vol.slowDay.day !== vol.peakDay.day ? `<span class="badge badge-neutral" style="font-size:11px">💤 Slowest: <b>${vol.slowDay.short}</b> (${vol.slowDay.orders} ord)</span>` : ''}
          </div>
        </div>
        <div class="chart-wrap" style="height:210px" id="dayChartBox"><canvas id="dayChart"></canvas></div>
        <div style="display:grid;grid-template-columns:repeat(7, 1fr);gap:4px;margin-top:10px;text-align:center;font-size:11px">
          ${vol.dayStats.map(d => {
            const isPeak = vol.peakDay && d.day === vol.peakDay.day;
            return `<div style="padding:6px 2px;border-radius:8px;background:${isPeak ? 'var(--primary-soft)' : 'var(--bg)'};border:1px solid ${isPeak ? 'var(--primary)' : 'var(--border)'}">
              <b style="color:${isPeak ? 'var(--primary)' : 'var(--ink)'}">${d.short}</b>
              <div style="font-size:13px;font-weight:700;margin:2px 0">${d.orders}</div>
              <div style="color:var(--ink-muted);font-size:9.5px">฿${f0(d.net)}</div>
            </div>`;
          }).join('')}
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div><h3 style="margin:0">⏰ Order Volume by Time of Day</h3><small style="color:var(--ink-muted)">Rush hours & shift breakdown (09:00–22:00)</small></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${vol.peakHr ? `<span class="badge badge-green" style="font-size:11px">🔥 Rush: <b>${vol.peakHr.label}</b> (${vol.peakHr.orders} ord)</span>` : ''}
            ${vol.slowHr && vol.peakHr && vol.slowHr.orders < vol.peakHr.orders ? `<span class="badge badge-neutral" style="font-size:11px">☕ Quiet: <b>${vol.slowHr.label}</b> (${vol.slowHr.orders} ord)</span>` : ''}
          </div>
        </div>
        <div class="chart-wrap" style="height:210px" id="hourChartBox"><canvas id="hourChart"></canvas></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(110px, 1fr));gap:6px;margin-top:10px">
          ${vol.shifts.filter(s => s.orders > 0 || s.key !== 'night').map(s => `
            <div style="background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:6px 8px;font-size:11px">
              <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${s.name}</div>
              <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:2px">
                <b style="font-size:13px;color:var(--primary)">${s.orders} <small style="font-size:9.5px;font-weight:400;color:var(--ink-muted)">ord</small></b>
                <span style="color:var(--ink-muted);font-size:10px">฿${f0(s.net)}</span>
              </div>
            </div>`).join('')}
        </div>
      </div>
    </div>

    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3 style="margin:0">🏆 Best-Selling Menu Items</h3><small style="color:var(--ink-muted)">By units sold</small></div>
        ${topItems.length ? `<div class="chart-wrap" style="height:220px" id="topChartBox"><canvas id="topChart"></canvas></div>` : '<div style="padding:20px;color:var(--ink-muted);text-align:center">No sales recorded yet.</div>'}
      </div>
      <div class="panel">
        <div class="panel-header"><h3 style="margin:0">🎁 Giveaways & Promotional Freebies</h3></div>
        <div class="kpi-grid" style="grid-template-columns:1fr 1fr;margin-bottom:10px">
          <div style="background:var(--bg);padding:12px;border-radius:12px"><small style="color:var(--ink-muted)">Free Items Given</small><div style="font-size:22px;font-weight:700">${f0(freeQty)} pcs</div></div>
          <div style="background:var(--bg);padding:12px;border-radius:12px"><small style="color:var(--ink-muted)">Ingredient Cost Impact</small><div style="font-size:22px;font-weight:700;color:var(--red)">฿${f2(freeCost)}</div></div>
        </div>
        <p style="font-size:12.5px;color:var(--ink-muted);margin:0">Free items record ฿0 revenue while deducting exact ingredient & packaging COGS for accurate net profit.</p>
      </div>
    </div>`;

  renderDashboardCharts(rows, chData, topItems, vol);
}

function renderDashboardCharts(rows, chData, topItems, vol) {
  Object.values(charts).forEach(c => { try { c.destroy(); } catch (e) {} });
  charts = {};

  const dailyMap = {};
  rows.forEach(x => {
    const d = String(x[0]).slice(0, 10);
    if (!dailyMap[d]) dailyMap[d] = { net: 0, profit: 0 };
    dailyMap[d].net += (+x[13] || 0);
    dailyMap[d].profit += (+x[15] || 0);
  });
  const days = Object.keys(dailyMap).sort().slice(-14);

  if (typeof Chart === 'undefined') {
    $('trendChartBox').innerHTML = days.length ? renderSvgBarFallback(days.map(d => ({ label: d.slice(5), val: dailyMap[d].net }))) : '<div style="padding:30px;text-align:center;color:var(--ink-muted)">No sales data yet</div>';
    $('channelChartBox').innerHTML = '<div style="padding:20px;text-align:center;font-size:12px;color:var(--ink-muted)">Breakdown shown on right</div>';
    if ($('topChartBox')) $('topChartBox').innerHTML = renderSvgBarFallback(topItems.map(([n, v]) => ({ label: n.slice(0, 14), val: v.qty })));
    if ($('dayChartBox')) $('dayChartBox').innerHTML = renderSvgBarFallback(vol.dayStats.map(d => ({ label: d.short, val: d.orders })));
    if ($('hourChartBox')) $('hourChartBox').innerHTML = renderSvgBarFallback(vol.activeHours.map(h => ({ label: h.label, val: h.orders })));
    return;
  }

  if ($('trendChart')) {
    charts.trend = new Chart($('trendChart'), {
      type: 'bar',
      data: {
        labels: days.length ? days.map(d => d.slice(5)) : ['No Data'],
        datasets: [
          { label: 'Net Revenue (฿)', data: days.length ? days.map(d => r2(dailyMap[d].net)) : [0], backgroundColor: 'rgba(230, 46, 45, 0.78)', borderRadius: 6 },
          { label: 'Net Profit (฿)', data: days.length ? days.map(d => r2(dailyMap[d].profit)) : [0], type: 'line', borderColor: '#15803D', backgroundColor: '#15803D', tension: 0.3, borderWidth: 2.5, pointRadius: 4 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
    });
  }

  if ($('channelChart')) {
    const hasSales = chData.some(c => c.n > 0);
    charts.channel = new Chart($('channelChart'), {
      type: 'doughnut',
      data: { labels: hasSales ? chData.map(c => c.ch) : ['No Sales'], datasets: [{ data: hasSales ? chData.map(c => r2(c.n)) : [1], backgroundColor: hasSales ? ['#E62E2D', '#16A34A', '#0284C7', '#F59E0B'] : ['#EAE0D2'], borderWidth: 0 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '64%', plugins: { legend: { display: false } } }
    });
  }

  if ($('topChart') && topItems.length) {
    charts.top = new Chart($('topChart'), {
      type: 'bar',
      data: { labels: topItems.map(([n]) => n), datasets: [{ label: 'Units Sold', data: topItems.map(([, v]) => v.qty), backgroundColor: '#F5A623', borderRadius: 6 }] },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true } } }
    });
  }

  if ($('dayChart')) {
    charts.day = new Chart($('dayChart'), {
      type: 'bar',
      data: {
        labels: vol.dayStats.map(d => d.short),
        datasets: [{ label: 'Orders', data: vol.dayStats.map(d => d.orders), backgroundColor: vol.dayStats.map(d => (vol.peakDay && d.day === vol.peakDay.day && d.orders > 0) ? '#E62E2D' : 'rgba(230, 46, 45, 0.45)'), borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });
  }

  if ($('hourChart')) {
    charts.hour = new Chart($('hourChart'), {
      type: 'bar',
      data: {
        labels: vol.activeHours.map(h => h.label),
        datasets: [{ label: 'Orders', data: vol.activeHours.map(h => h.orders), backgroundColor: vol.activeHours.map(h => (vol.peakHr && h.hour === vol.peakHr.hour && h.orders > 0) ? '#16A34A' : 'rgba(245, 166, 35, 0.75)'), borderRadius: 5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } }
    });
  }
}

function renderSvgBarFallback(items) {
  const max = Math.max(1, ...items.map(i => i.val));
  return `<div style="display:flex;align-items:flex-end;gap:8px;height:200px;padding-top:20px">
    ${items.map(i => `<div style="flex:1;text-align:center">
      <div style="font-size:11px;font-weight:600;margin-bottom:4px">${f0(i.val)}</div>
      <div style="height:${Math.max(6, (i.val / max) * 140)}px;background:var(--primary);border-radius:6px 6px 0 0"></div>
      <div style="font-size:10.5px;color:var(--ink-muted);margin-top:4px">${esc(i.label)}</div>
    </div>`).join('')}
  </div>`;
}

// ==================== 4. FINANCIAL REPORTS ====================
function vRep() {
  const keyFn = x => String(x[0]).slice(0, rp.by === 'day' ? 10 : 7);
  const G = {};
  S.sales.filter(x => (rp.b === 'all' || x[2] === rp.b) && (rp.c === 'all' || matchCh(x[6], rp.c))).forEach(x => {
    const k = keyFn(x), g = G[k] = G[k] || { o: new Set(), g: 0, n: 0, c: 0, p: 0 };
    g.o.add(x[1]); g.g += (+x[9] || 0); g.n += (+x[13] || 0); g.c += (+x[14] || 0); g.p += (+x[15] || 0);
  });

  const ks = Object.keys(G).sort().reverse();
  const mx = Math.max(1, ...ks.map(a => G[a].n));
  const T = { o: 0, g: 0, n: 0, c: 0, p: 0 };
  ks.forEach(a => { T.o += G[a].o.size; ['g', 'n', 'c', 'p'].forEach(f => T[f] += G[a][f]); });

  const chips = (key, L) => L.map(([v, t]) => `<button class="chip ${rp[key] === v ? 'primary-on' : ''}" onclick="rp.${key}='${v}';vRep()">${t}</button>`).join('');

  $('app').innerHTML = `
    <div class="row" style="margin-bottom:14px;flex-wrap:wrap">
      <div><h2 style="margin:0">Financial Sales & Profit Reports</h2><small style="color:var(--ink-muted)">Filter by period, brand, or channel and export CSV</small></div>
      <button class="btn btn-outline btn-sm" onclick="exportSalesCsv()">⬇️ Export Sales CSV</button>
    </div>
    <div class="panel" style="display:flex;gap:12px;flex-wrap:wrap;align-items:center">
      <div>${chips('by', [['day', 'Per Day'], ['month', 'Per Month']])}</div>
      <span style="color:var(--border-strong)">|</span>
      <div>${chips('b', [['all', 'All Brands'], ['chicken', '🍗 Guck mal!'], ['cheesecake', '🧀 Kuu Kuu']])}</div>
      <span style="color:var(--border-strong)">|</span>
      <div>${chips('c', [['all', 'All Channels'], ...CHN.map(c => [c, c])])}</div>
    </div>
    <div class="panel" style="overflow-x:auto">
      <table class="data-table">
        <tr><th>${rp.by === 'day' ? 'Date' : 'Month'}</th><th class="n">Orders</th><th class="n">Gross Sales</th><th class="n">Net Revenue</th><th class="n">COGS</th><th class="n">Net Profit</th><th class="n">Margin</th></tr>
        ${ks.length ? ks.map(a => `<tr>
          <td><b>${a}</b><div class="prog-track" style="height:6px;margin:4px 0 0"><div class="prog-fill" style="width:${(G[a].n / mx) * 100}%"></div></div></td>
          <td class="n">${G[a].o.size}</td><td class="n">฿${f2(G[a].g)}</td><td class="n"><b>฿${f2(G[a].n)}</b></td>
          <td class="n">฿${f2(G[a].c)}</td><td class="n ${G[a].p < 0 ? 'neg' : 'pos'}"><b>฿${f2(G[a].p)}</b></td>
          <td class="n">${r2(G[a].n > 0 ? (G[a].p / G[a].n) * 100 : 0)}%</td>
        </tr>`).join('') : '<tr><td colspan="7" style="text-align:center;padding:24px;color:var(--ink-muted)">No sales recorded.</td></tr>'}
        <tr style="background:var(--bg);font-weight:700">
          <td>Total</td><td class="n">${T.o}</td><td class="n">฿${f2(T.g)}</td><td class="n">฿${f2(T.n)}</td>
          <td class="n">฿${f2(T.c)}</td><td class="n ${T.p < 0 ? 'neg' : 'pos'}">฿${f2(T.p)}</td>
          <td class="n">${T.n > 0 ? r2((T.p / T.n) * 100) : 0}%</td>
        </tr>
      </table>
    </div>`;
}

function exportSalesCsv() {
  const headers = ['Date', 'Order', 'Brand', 'Item', 'Sauces', 'Qty', 'Channel', 'UnitPrice', 'Free', 'Gross', 'Discount', 'Extra', 'GP', 'NetRevenue', 'Cost', 'Profit'];
  const csvRows = [headers.join(',')].concat(S.sales.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' }));
  a.download = `GuckMal_POS_Sales_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
}

// ==================== 5. MENU, RECIPES & INGREDIENT COSTS ====================
function classifyIngCategory(name, entry) {
  if (entry && entry.cat) return entry.cat;
  return ['ถุง', 'กล่อง', 'ถ้วย', 'กระดาษ', 'ตะเกียบ', 'ช้อน', 'ค่าไฟ', 'ค่าน้ำมัน', 'กระปุก'].some(k => name.includes(k)) ? 'pack' : 'ing';
}

function resetBuilder(targetBrand = brand) {
  builderState = {
    editRow: null, brand: targetBrand, type: 'single', name: '', inn: '', dl: '', sp: '',
    existingImg: '', foodMap: {}, packMap: {}, stepsList: [], foodFilter: '', packFilter: ''
  };
}

function loadItemIntoBuilder(menuIdx) {
  const m = S.menu[menuIdx];
  if (!m) return;
  const fMap = {}, pMap = {};
  parsePairs(m.food).forEach(([k, v]) => fMap[k] = v);
  parsePairs(m.pack).forEach(([k, v]) => pMap[k] = v);
  builderState = {
    editRow: m.row, brand: m.brand, type: m.type || 'single', name: m.name, inn: m.inn, dl: m.dl, sp: m.sp || '',
    existingImg: getMenuImg(m), foodMap: fMap, packMap: pMap,
    stepsList: String(m.steps || '').split(';').filter(Boolean).map(x => { const [item, min] = x.split('@'); return { item: item.trim(), min: +min || 6 }; }),
    foodFilter: '', packFilter: ''
  };
  vMenu();
  const el = $('menuBuilderCard');
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function copyRecipeFromItem(menuIdx) {
  if (menuIdx === '') return;
  const m = S.menu[+menuIdx];
  if (!m) return;
  builderState.foodMap = {}; parsePairs(m.food).forEach(([k, v]) => builderState.foodMap[k] = v);
  builderState.packMap = {}; parsePairs(m.pack).forEach(([k, v]) => builderState.packMap[k] = v);
  builderState.stepsList = String(m.steps || '').split(';').filter(Boolean).map(x => { const [item, min] = x.split('@'); return { item: item.trim(), min: +min || 6 }; });
  vMenu();
  toast(`Copied recipe & packaging from ${m.name}`);
}

function getFryableOptions() {
  const baseSet = new Set(['Thigh', 'Bites', 'Fries', 'Pop', 'Nuggets', 'Sticks']);
  S.menu.filter(m => m.brand === 'chicken').forEach(m => {
    String(m.steps || '').split(';').filter(Boolean).forEach(x => { const p = x.split('@')[0].trim(); if (p) baseSet.add(p); });
    if (m.type === 'single') baseSet.add(m.name.replace('Guck mal! ', '').trim());
  });
  return Array.from(baseSet);
}

function vMenu() {
  if (!builderState) resetBuilder(brand);

  const brandMenus = S.menu.filter(m => m.brand === brand);
  const brandIngEntries = Object.entries(S.ing).filter(([, v]) => v.brand === brand);
  const rawIngList = brandIngEntries.filter(([n, v]) => classifyIngCategory(n, v) === 'ing');
  const packList = brandIngEntries.filter(([n, v]) => classifyIngCategory(n, v) === 'pack');

  const filteredIngSection = brandIngEntries.filter(([n]) => !ingSearch.trim() || n.toLowerCase().includes(ingSearch.toLowerCase()));
  const sectionRaw = filteredIngSection.filter(([n, v]) => classifyIngCategory(n, v) === 'ing');
  const sectionPack = filteredIngSection.filter(([n, v]) => classifyIngCategory(n, v) === 'pack');

  const estFoodCost = Object.entries(builderState.foodMap).reduce((a, [n, q]) => a + (+q || 0) * ic(n), 0);
  const estPackCost = Object.entries(builderState.packMap).reduce((a, [n, q]) => a + (+q || 0) * ic(n), 0);
  const estTotalCost = estFoodCost + estPackCost;
  const estInnProfit = (+builderState.inn || 0) - estTotalCost;
  const estDlProfit = ((+builderState.dl || +builderState.inn || 0) * (1 - (S.set.gp || 0))) - estTotalCost;
  const meta = BRAND_META[brand];

  $('app').innerHTML = `
    <div class="row" style="margin-bottom:14px;flex-wrap:wrap">
      <div><h2 style="margin:0">Menu Pricing, Recipes & Unit Costs</h2><small style="color:var(--ink-muted)">Dynamically separated by brand — edit prices or material costs cleanly</small></div>
      ${brandSwitcherHtml(brand)}
    </div>

    <div class="panel" style="overflow-x:auto">
      <div class="panel-header">
        <div>
          <h3 style="margin:0">${meta.icon} ${meta.name} — Menu & Profit Margins (${brandMenus.length} items)</h3>
          <small style="color:var(--ink-muted)">Prices auto-save on change · Leave Shopee blank to inherit Grab/LM price</small>
        </div>
        <button class="btn btn-outline btn-sm" onclick="openPrepGuideModal()">📋 Kitchen Prep Guide</button>
      </div>
      <table class="data-table">
        <tr><th>Menu Item</th><th class="n">Unit Cost</th><th class="n">In-Store ฿</th><th class="n">In-Store Profit</th><th class="n">Grab/LM ฿</th><th class="n">Delivery Profit</th><th class="n">Shopee ฿</th><th class="n">Shopee Profit</th><th style="text-align:right">Actions</th></tr>
        ${brandMenus.map(m => {
          const cost = [...parsePairs(m.food), ...parsePairs(m.pack)].reduce((a, [n, q]) => a + q * ic(n), 0);
          const innP = m.inn - cost, innMargin = m.inn > 0 ? (innP / m.inn) * 100 : 0;
          const dlP = m.dl * (1 - (S.set.gp || 0)) - cost, spP = (m.sp || m.dl) * (1 - (S.set.gp || 0)) - cost;
          const imgUrl = getMenuImg(m), prep = MENU_PREP_SPECS[m.name];
          return `<tr>
            <td>
              <div style="display:flex;align-items:center;gap:10px">
                ${imgUrl ? `<img src="${imgUrl}" style="width:42px;height:42px;border-radius:9px;object-fit:cover;flex-shrink:0">` : `<div style="width:42px;height:42px;border-radius:9px;background:var(--bg);display:flex;align-items:center;justify-content:center;font-size:20px;flex-shrink:0">${meta.icon}</div>`}
                <div>
                  <div style="font-weight:600">${esc(m.name)}</div>
                  <div style="font-size:11.5px;color:var(--ink-muted)"><span class="badge badge-neutral" style="font-size:10px">${esc(m.type)}</span>${m.steps ? ` · 🔥 ${esc(m.steps)}` : ''}</div>
                  ${prep ? `<div style="font-size:11px;color:var(--accent);font-weight:600;margin-top:2px">🍗 ${esc(prep.pieces)} · ⏱️ ${esc(prep.temp)} ${esc(prep.time)}</div>` : ''}
                </div>
              </div>
            </td>
            <td class="n">฿${f2(cost)}</td>
            <td class="n"><input type="number" style="width:68px;padding:5px 7px" value="${m.inn}" onchange="saveMenuPrice('${m.brand}', ${m.row}, 3, this.value)"></td>
            <td class="n ${innP < 0 ? 'neg' : 'pos'}"><b>฿${f2(innP)}</b><br><small style="color:var(--ink-muted)">${r2(innMargin)}%</small></td>
            <td class="n"><input type="number" style="width:68px;padding:5px 7px" value="${m.dl}" onchange="saveMenuPrice('${m.brand}', ${m.row}, 4, this.value)"></td>
            <td class="n ${dlP < 0 ? 'neg' : 'pos'}"><b>฿${f2(dlP)}</b></td>
            <td class="n"><input type="number" style="width:68px;padding:5px 7px" placeholder="${m.dl}" value="${m.sp || ''}" onchange="saveMenuPrice('${m.brand}', ${m.row}, 9, this.value)"></td>
            <td class="n ${spP < 0 ? 'neg' : 'pos'}"><b>฿${f2(spP)}</b></td>
            <td style="text-align:right"><button class="btn btn-outline btn-sm" onclick="loadItemIntoBuilder(${S.menu.indexOf(m)})">✏️ Edit</button></td>
          </tr>`;
        }).join('')}
      </table>
    </div>

    <div class="panel" id="menuBuilderCard" style="${builderState.editRow ? 'border:2px solid var(--accent);' : ''}">
      <div class="panel-header">
        <div>
          <h3 style="margin:0">${builderState.editRow ? `✏️ Edit Menu Item: ${esc(builderState.name)}` : `➕ Add New ${meta.short} Menu Item`}</h3>
          <small style="color:var(--ink-muted)">Structured BOM recipe builder & Air Fryer step selector</small>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <select onchange="copyRecipeFromItem(this.value)" style="font-size:12.5px">
            <option value="">📋 Quick-copy recipe/pack from…</option>
            ${brandMenus.map(m => `<option value="${S.menu.indexOf(m)}">${esc(m.name)}</option>`).join('')}
          </select>
          ${builderState.editRow ? `<button class="btn btn-outline btn-sm" onclick="resetBuilder(brand);vMenu()">Cancel Edit</button>` : ''}
        </div>
      </div>

      <div class="two-col" style="margin-bottom:14px">
        <div style="display:flex;flex-direction:column;gap:10px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
            <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">Brand</label>
              <select onchange="builderState.brand=this.value;setBrand(this.value)" style="width:100%">
                <option value="chicken" ${builderState.brand === 'chicken' ? 'selected' : ''}>🍗 Guck mal! Chicken</option>
                <option value="cheesecake" ${builderState.brand === 'cheesecake' ? 'selected' : ''}>🧀 Kuu Kuu Cheesecake</option>
              </select>
            </div>
            <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">Category Type</label>
              <select onchange="builderState.type=this.value" style="width:100%">
                <option value="single" ${builderState.type === 'single' ? 'selected' : ''}>Single Dish</option>
                <option value="set" ${builderState.type === 'set' ? 'selected' : ''}>Combo / Set</option>
                <option value="addon" ${builderState.type === 'addon' ? 'selected' : ''}>Add-on / Topping</option>
              </select>
            </div>
          </div>
          <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">Menu Item Name *</label>
            <input type="text" placeholder="e.g., Guck mal! Spicy Wings" value="${esc(builderState.name)}" oninput="builderState.name=this.value" style="width:100%">
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px">
            <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">In-Store ฿ *</label><input type="number" min="0" step="any" placeholder="79" value="${builderState.inn}" oninput="builderState.inn=this.value;updateBuilderPreview()" style="width:100%"></div>
            <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">Grab / LM ฿</label><input type="number" min="0" step="any" placeholder="99" value="${builderState.dl}" oninput="builderState.dl=this.value;updateBuilderPreview()" style="width:100%"></div>
            <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">Shopee ฿</label><input type="number" min="0" step="any" placeholder="Optional" value="${builderState.sp}" oninput="builderState.sp=this.value" style="width:100%"></div>
          </div>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px">
          <div><label style="font-size:12px;font-weight:600;display:block;margin-bottom:4px">Menu Photo (Square Thumbnail)</label>
            <div style="display:flex;align-items:center;gap:12px">
              <div id="builderImgPreview" style="width:72px;height:72px;border-radius:12px;border:1.5px dashed var(--border-strong);background:var(--bg);overflow:hidden;display:flex;align-items:center;justify-content:center;font-size:28px;flex-shrink:0">
                ${builderState.existingImg ? `<img src="${builderState.existingImg}" style="width:100%;height:100%;object-fit:cover">` : meta.icon}
              </div>
              <input id="builderPhotoInput" type="file" accept="image/*" onchange="previewBuilderPhoto(this)" style="width:100%">
            </div>
          </div>
          ${builderState.brand === 'chicken' ? `
          <div class="recipe-box" style="background:var(--accent-soft);border-color:var(--accent)">
            <div style="font-size:12.5px;font-weight:700;margin-bottom:6px">🔥 Air Fryer Cooking Steps (Item + Minutes)</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
              <select id="afItemSelect" style="flex:1;min-width:130px">${getFryableOptions().map(opt => `<option value="${esc(opt)}">${esc(opt)}</option>`).join('')}</select>
              <div class="input-unit"><input id="afMinInput" type="number" min="1" max="60" value="8" style="width:65px"><span>min</span></div>
              <button type="button" class="btn btn-accent btn-sm" onclick="addAirFryerStep()">+ Add Step</button>
            </div>
            <div style="display:flex;gap:4px;margin-top:6px;flex-wrap:wrap">${[6, 8, 12, 16].map(m => `<button type="button" class="chip" onclick="$('afMinInput').value=${m}">${m} min</button>`).join('')}</div>
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
              ${builderState.stepsList.length ? builderState.stepsList.map((st, idx) => `<span class="badge badge-neutral" style="background:#fff;padding:4px 9px;font-size:12px">${idx + 1}. <b>${esc(st.item)}</b> · ${st.min} min <button type="button" onclick="builderState.stepsList.splice(${idx},1);vMenu()" style="border:0;background:none;color:var(--red);cursor:pointer;font-weight:700;margin-left:4px">✕</button></span>`).join('') : '<small style="color:var(--ink-muted)">No steps added yet.</small>'}
            </div>
          </div>` : ''}
        </div>
      </div>

      <div class="two-col" style="margin-bottom:14px">
        <div class="recipe-box">
          <div class="row" style="margin-bottom:6px"><b style="font-size:13.5px">🥩 Raw Ingredients (${Object.keys(builderState.foodMap).length})</b><span class="badge badge-neutral">฿${f2(estFoodCost)}</span></div>
          <input type="search" placeholder="Filter ingredients…" value="${esc(builderState.foodFilter)}" oninput="builderState.foodFilter=this.value;vMenu()" style="width:100%;padding:6px 9px;font-size:12.5px">
          <div class="chk-list">${rawIngList.filter(([n]) => !builderState.foodFilter || n.toLowerCase().includes(builderState.foodFilter.toLowerCase())).map(([n, v]) => renderRecipeCheckRow('foodMap', n, v)).join('')}</div>
        </div>
        <div class="recipe-box">
          <div class="row" style="margin-bottom:6px"><b style="font-size:13.5px">📦 Packaging & Utilities (${Object.keys(builderState.packMap).length})</b><span class="badge badge-neutral">฿${f2(estPackCost)}</span></div>
          <input type="search" placeholder="Filter packaging…" value="${esc(builderState.packFilter)}" oninput="builderState.packFilter=this.value;vMenu()" style="width:100%;padding:6px 9px;font-size:12.5px">
          <div class="chk-list">${packList.filter(([n]) => !builderState.packFilter || n.toLowerCase().includes(builderState.packFilter.toLowerCase())).map(([n, v]) => renderRecipeCheckRow('packMap', n, v)).join('')}</div>
        </div>
      </div>

      <div id="builderPreviewBar" style="background:var(--bg);border:1.5px solid var(--border);border-radius:12px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
        <div style="display:flex;gap:18px;flex-wrap:wrap;font-size:13px">
          <div>Total Unit COGS: <b>฿${f2(estTotalCost)}</b></div>
          <div>In-Store Profit: <b class="${estInnProfit < 0 ? 'neg' : 'pos'}">฿${f2(estInnProfit)}</b></div>
          <div>Delivery Profit (after GP): <b class="${estDlProfit < 0 ? 'neg' : 'pos'}">฿${f2(estDlProfit)}</b></div>
        </div>
        <button id="saveMenuBtn" class="btn btn-primary" onclick="saveBuilderMenuItem()">${builderState.editRow ? '💾 Update Menu Item' : '✅ Save New Menu Item'}</button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <div><h3 style="margin:0">${meta.icon} ${meta.name} — Base Ingredient &amp; Packaging Costs</h3><small style="color:var(--ink-muted)">Edit reference pack prices directly — menu COGS and margins update live</small></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <button class="btn btn-outline btn-sm" onclick="stockBrand=brand;switchTab('stock')">📦 Open Stock Management →</button>
          <input type="search" placeholder="Search ${meta.short} materials…" value="${esc(ingSearch)}" oninput="ingSearch=this.value;vMenu()" style="width:220px">
        </div>
      </div>
      <div class="two-col">
        <div><h4 style="margin:0 0 8px;font-size:13.5px;color:var(--ink-muted)">🥩 Raw Ingredients (${sectionRaw.length})</h4>${sectionRaw.length ? sectionRaw.map(([n, v]) => renderIngCostRow(n, v)).join('') : '<div style="color:var(--ink-muted);font-size:13px">No matching items.</div>'}</div>
        <div><h4 style="margin:0 0 8px;font-size:13.5px;color:var(--ink-muted)">📦 Packaging & Utilities (${sectionPack.length})</h4>${sectionPack.length ? sectionPack.map(([n, v]) => renderIngCostRow(n, v)).join('') : '<div style="color:var(--ink-muted);font-size:13px">No matching items.</div>'}</div>
      </div>
      <div style="margin-top:16px;padding-top:14px;border-top:1px dashed var(--border-strong)">
        <div style="font-size:13px;font-weight:700;margin-bottom:8px">➕ Add New ${meta.short} Ingredient or Packaging Material</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input id="newIngName" type="text" placeholder="Material name (e.g. ชีสดิป)" style="flex:1;min-width:170px">
          <select id="newIngCat"><option value="ing">Raw Ingredient</option><option value="pack">Packaging / Utility</option></select>
          <input id="newIngPrice" type="number" step="any" placeholder="Pack Price ฿" style="width:110px">
          <input id="newIngBatch" type="number" step="any" placeholder="Pack Size (e.g. 1000)" style="width:140px">
          <input id="newIngUnit" type="text" placeholder="Unit (g, pc, ml)" style="width:110px">
          <button class="btn btn-outline btn-sm" onclick="createNewIngredient()">+ Add Material</button>
        </div>
      </div>
    </div>`;
}

function renderRecipeCheckRow(mapKey, name, info) {
  const checked = Object.prototype.hasOwnProperty.call(builderState[mapKey], name);
  const qty = checked ? builderState[mapKey][name] : 1;
  return `<div class="chk-item ${checked ? 'checked' : ''}">
    <label class="chk-label">
      <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleRecipeComponent('${mapKey}', '${esc(name)}', this.checked)">
      <span>${esc(name)} <small style="color:var(--ink-muted)">(฿${f2(info.cost)}/${esc(info.unit || 'unit')})</small></span>
    </label>
    ${checked ? `<div style="display:flex;align-items:center;gap:5px">
      <input type="number" step="any" min="0" value="${qty}" style="width:72px;padding:4px 6px;font-size:12.5px" oninput="builderState.${mapKey}['${esc(name)}']=+this.value||0;updateBuilderPreview()">
      <span style="font-size:11.5px;color:var(--ink-muted);min-width:26px">${esc(info.unit || '')}</span>
      <span style="font-size:12px;font-weight:700;min-width:54px;text-align:right">฿${f2((+qty || 0) * info.cost)}</span>
    </div>` : ''}
  </div>`;
}

function toggleRecipeComponent(mapKey, name, isChecked) {
  if (isChecked) builderState[mapKey][name] = 1;
  else delete builderState[mapKey][name];
  vMenu();
}

function addAirFryerStep() {
  const item = $('afItemSelect').value, min = Math.max(1, +$('afMinInput').value || 6);
  if (!item) return;
  builderState.stepsList.push({ item, min });
  vMenu();
}

function updateBuilderPreview() {
  const estTotalCost = Object.entries(builderState.foodMap).reduce((a, [n, q]) => a + (+q || 0) * ic(n), 0)
                     + Object.entries(builderState.packMap).reduce((a, [n, q]) => a + (+q || 0) * ic(n), 0);
  const estInnProfit = (+builderState.inn || 0) - estTotalCost;
  const estDlProfit = ((+builderState.dl || +builderState.inn || 0) * (1 - (S.set.gp || 0))) - estTotalCost;
  const bar = $('builderPreviewBar');
  if (bar) {
    bar.firstElementChild.innerHTML = `
      <div>Total Unit COGS: <b>฿${f2(estTotalCost)}</b></div>
      <div>In-Store Profit: <b class="${estInnProfit < 0 ? 'neg' : 'pos'}">฿${f2(estInnProfit)}</b></div>
      <div>Delivery Profit (after GP): <b class="${estDlProfit < 0 ? 'neg' : 'pos'}">฿${f2(estDlProfit)}</b></div>`;
  }
}

function previewBuilderPhoto(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => { $('builderImgPreview').innerHTML = `<img src="${e.target.result}" style="width:100%;height:100%;object-fit:cover">`; };
  reader.readAsDataURL(file);
}

async function saveBuilderMenuItem() {
  if (!builderState.name.trim() || !builderState.inn) return toast('Enter Menu Name and In-Store Price');
  const joinMap = m => Object.entries(m).filter(([, q]) => +q > 0).map(([n, q]) => `${n}:${q}`).join(';');
  const rowArr = [
    builderState.name.trim(), builderState.type, +builderState.inn, +builderState.dl || +builderState.inn,
    builderState.existingImg || '', joinMap(builderState.foodMap), joinMap(builderState.packMap),
    builderState.stepsList.map(s => `${s.item}@${s.min}`).join(';'), +builderState.sp || 0
  ];

  const fileInput = $('builderPhotoInput'), file = fileInput && fileInput.files && fileInput.files[0];
  const saveBtn = $('saveMenuBtn');
  if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = '⏳ Saving…'; }
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

  const sendPayload = async imgObj => {
    const wasEdit = !!builderState.editRow;
    const targetBrand = builderState.brand;
    const targetRow = builderState.editRow;
    try {
      await (wasEdit ? call('updateMenu', targetBrand, targetRow, rowArr, imgObj) : call('addMenu', targetBrand, rowArr, imgObj));
      const imgUrl = (imgObj && imgObj.data) ? `data:${imgObj.mime || 'image/jpeg'};base64,${imgObj.data}` : rowArr[4];
      if (wasEdit) {
        const idx = S.menu.findIndex(m => m.brand === targetBrand && m.row === targetRow);
        if (idx >= 0) S.menu[idx] = { ...S.menu[idx], name: rowArr[0], type: rowArr[1], inn: rowArr[2], dl: rowArr[3], img: imgUrl, food: rowArr[5], pack: rowArr[6], steps: rowArr[7], sp: rowArr[8] };
      } else {
        S.menu.push({ brand: targetBrand, row: S.menu.filter(m => m.brand === targetBrand).length + 2, name: rowArr[0], type: rowArr[1], inn: rowArr[2], dl: rowArr[3], img: imgUrl, food: rowArr[5], pack: rowArr[6], steps: rowArr[7], sp: rowArr[8] });
      }
      saveCachedLiveState(S);
      toast(wasEdit ? '✅ Menu item updated!' : '✅ New menu item saved!');
      resetBuilder(brand);
      vMenu();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      toast('Error: ' + e.message);
      if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = wasEdit ? '💾 Update Menu Item' : '✅ Save New Menu Item'; }
    }
  };

  if (!file) return sendPayload(null);
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'), size = 280;
    c.width = size; c.height = size;
    const minSide = Math.min(im.width, im.height);
    c.getContext('2d').drawImage(im, (im.width - minSide) / 2, (im.height - minSide) / 2, minSide, minSide, 0, 0, size, size);
    sendPayload({ data: c.toDataURL('image/jpeg', 0.82).split(',')[1], mime: 'image/jpeg', name: builderState.name.trim() + '.jpg' });
  };
  im.src = URL.createObjectURL(file);
}

// ==================== 5B. STOCK MANAGEMENT DASHBOARD ====================
function computeStockLedger(targetBrand = 'all') {
  const usedMap = calcOrderRowsUsage(S ? S.sales : []);
  const boughtMap = {};
  const spentMap = {};
  (S && S.purchases ? S.purchases : []).forEach(p => {
    const pName = p[1], pQty = +p[3] || 0, pPaid = +p[5] || 0, pBrand = p[8];
    const key = `${pBrand}::${pName}`;
    boughtMap[key] = (boughtMap[key] || 0) + pQty;
    spentMap[key] = (spentMap[key] || 0) + pPaid;
  });

  const rows = [];
  Object.entries((S && S.ing) || {}).forEach(([name, v]) => {
    if (targetBrand !== 'all' && v.brand !== targetBrand) return;
    const cat = classifyIngCategory(name, v);
    const key = `${v.brand}::${name}`;
    const totalBought = Math.round((boughtMap[key] || 0) * 100) / 100;
    const totalSpent = Math.round((spentMap[key] || 0) * 100) / 100;
    const used = Math.round((usedMap[name] || 0) * 100) / 100;
    const stk = S.stock && S.stock[name];
    const adj = stk && stk.adj != null ? (+stk.adj || 0) : 0;
    const packSize = (stk && stk.packSize) || v.batch || 1000;
    const remaining = Math.round((totalBought + adj - used) * 100) / 100;
    const avgCost = totalBought > 0 ? (totalSpent / totalBought) : (+v.cost || 0);
    const reorderLevel = cat === 'ing' ? packSize : Math.max(10, Math.round(packSize * 0.25));

    let status = 'unset';
    if (totalBought > 0 || used > 0 || adj !== 0) {
      if (remaining <= 0) status = 'out';
      else if (remaining <= reorderLevel) status = 'low';
      else status = 'ok';
    }

    rows.push({
      name,
      brand: v.brand,
      cat,
      unit: v.unit || 'g',
      packSize,
      totalBought,
      totalSpent,
      used,
      adj,
      remaining,
      packsRemaining: packSize > 0 ? (remaining / packSize) : 0,
      avgCost,
      stockValue: Math.max(0, remaining) * avgCost,
      reorderLevel,
      status
    });
  });

  const order = { out: 0, low: 1, ok: 2, unset: 3 };
  return rows.sort((a, b) => (order[a.status] - order[b.status]) || a.name.localeCompare(b.name));
}

function vStock() {
  const allRows = computeStockLedger(stockBrand);
  const alerts = allRows.filter(r => r.status === 'out' || r.status === 'low');
  const outCount = allRows.filter(r => r.status === 'out').length;
  const lowCount = allRows.filter(r => r.status === 'low').length;
  const totalSpent = allRows.reduce((a, r) => a + r.totalSpent, 0);
  const totalValue = allRows.reduce((a, r) => a + r.stockValue, 0);

  let shown = allRows;
  if (stockCatFilter !== 'all') shown = shown.filter(r => r.cat === stockCatFilter);
  if (stockStatusFilter === 'alert') shown = shown.filter(r => r.status === 'out' || r.status === 'low');
  else if (stockStatusFilter !== 'all') shown = shown.filter(r => r.status === stockStatusFilter);
  if (stockSearch.trim()) {
    const q = stockSearch.toLowerCase();
    shown = shown.filter(r => r.name.toLowerCase().includes(q));
  }

  const purchases = (S.purchases || [])
    .map((p, idx) => ({ row: p[9] || (idx + 2), p }))
    .filter(x => stockBrand === 'all' || x.p[8] === stockBrand)
    .reverse();

  const statusBadge = s => {
    if (s === 'out') return '<span class="badge badge-red">🔴 Restock Now</span>';
    if (s === 'low') return '<span class="badge badge-amber">🟡 Low Stock</span>';
    if (s === 'ok') return '<span class="badge badge-green">🟢 Healthy</span>';
    return '<span class="badge badge-neutral">⚪ Not Bought</span>';
  };

  $('app').innerHTML = `
    <div class="row" style="margin-bottom:14px;flex-wrap:wrap;gap:10px">
      <div>
        <h2 style="margin:0">📦 Stock Management System</h2>
        <small style="color:var(--ink-muted)">Auto-calculated: <b>Remaining = Total Bought + Adjustment − Used in Active Orders</b></small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <div class="brand-switch">
          <button class="brand-pill ${stockBrand === 'all' ? 'on' : ''}" onclick="stockBrand='all';vStock()">All</button>
          <button class="brand-pill ${stockBrand === 'chicken' ? 'on' : ''}" onclick="stockBrand='chicken';vStock()">🍗 Chicken</button>
          <button class="brand-pill ${stockBrand === 'cheesecake' ? 'on' : ''}" onclick="stockBrand='cheesecake';vStock()">🧀 Cheesecake</button>
        </div>
        <button class="btn btn-outline btn-sm" onclick="syncInitialChickenPurchases()" id="seedPurBtn">⚡ Sync 20 Provided Purchases</button>
        <button class="btn btn-outline btn-sm" onclick="openImportFromInvestModal()">🏦 Calculate Initial Bought from Investments</button>
        <button class="btn btn-primary btn-sm" onclick="openBuyStockPicker()">+ Log Stock Purchase</button>
      </div>
    </div>

    ${alerts.length ? `
      <div class="panel" style="border:1.5px solid ${outCount ? 'var(--red)' : 'var(--accent)'};background:${outCount ? 'var(--red-soft)' : 'var(--accent-soft)'}">
        <div style="font-weight:700;font-size:14px;color:${outCount ? 'var(--red)' : '#92400e'};margin-bottom:8px">
          🔔 Restock Alert: ${alerts.length} item(s) need attention ${outCount ? `(${outCount} out/negative` : ''}${outCount && lowCount ? ', ' : ''}${lowCount ? `${outCount ? '' : '('}${lowCount} low)` : (outCount ? ')' : '')}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:8px">
          ${alerts.slice(0, 8).map(r => `
            <div style="background:#fff;border:1px solid var(--border);border-radius:10px;padding:6px 10px;display:flex;align-items:center;gap:8px;font-size:12.5px">
              <span><b>${esc(r.name)}</b>: <span class="${r.remaining <= 0 ? 'neg' : ''}">${r2(r.remaining)} ${esc(r.unit)}</span></span>
              <button class="btn btn-outline btn-sm" style="padding:2px 8px;font-size:11px" onclick="openRestockModal('${esc(r.name)}', '${r.brand}')">+ Restock</button>
            </div>
          `).join('')}
        </div>
      </div>` : `
      <div class="panel" style="border-color:var(--green);background:var(--green-soft);padding:12px 16px;font-size:13.5px;color:var(--green)">
        ✅ All stocked items are healthy! Click <b>+ Log Stock Purchase</b> whenever you buy new packs.
      </div>`}

    <div class="kpi-grid" style="margin-bottom:14px">
      <div class="kpi"><div class="kpi-label">Tracked Items</div><div class="kpi-val">${allRows.length}</div><div class="kpi-sub">${allRows.filter(r => r.totalBought > 0).length} with purchases</div></div>
      <div class="kpi"><div class="kpi-label">Restock Alerts</div><div class="kpi-val ${alerts.length ? 'neg' : 'pos'}">${alerts.length}</div><div class="kpi-sub">${outCount} out · ${lowCount} low</div></div>
      <div class="kpi"><div class="kpi-label">Total Bought</div><div class="kpi-val">฿${f2(totalSpent)}</div><div class="kpi-sub">${purchases.length} purchase log(s)</div></div>
      <div class="kpi"><div class="kpi-label">Est. Stock Value</div><div class="kpi-val">฿${f2(totalValue)}</div><div class="kpi-sub">Remaining × Avg Cost (WAC)</div></div>
    </div>

    ${(stockBrand === 'chicken' || stockBrand === 'all') ? `
      <div style="background:#fff;border:1px solid var(--border);border-radius:12px;padding:10px 14px;margin-bottom:14px;font-size:12px;color:var(--ink-muted)">
        <b>📏 Piece → Gram Guide (1 pack = 1,000g):</b>
        สะโพก: 1pc=92g, 2pc=186.9g · Pop: 1pc=12g, 7pc=83.9g, 8pc=96.9g · Nugget: 1pc=21.7g, 5pc=103.3g, 6pc=124.2g, 8pc=167.1g · ชังกี้: 1pc=15g, 5pc=77.2g, 7pc=107.3g, 8pc=123g · สติ๊ก: 1pc=15g, 5pc=75.8g, 6pc=89.2g, 7pc=103g, 8pc=117g
      </div>` : ''}

    <div class="panel" style="overflow-x:auto">
      <div class="panel-header">
        <div>
          <h3 style="margin:0">📊 Live Stock Ledger (${shown.length})</h3>
          <small style="color:var(--ink-muted)">Low-stock alert triggers at ≤ 1 pack for raw ingredients, ≤ 25% pack for packaging</small>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input type="search" placeholder="Search stock…" value="${esc(stockSearch)}" oninput="stockSearch=this.value;vStock()" style="width:170px">
          <select onchange="stockCatFilter=this.value;vStock()">
            <option value="all" ${stockCatFilter === 'all' ? 'selected' : ''}>All Categories</option>
            <option value="ing" ${stockCatFilter === 'ing' ? 'selected' : ''}>Raw Ingredients</option>
            <option value="pack" ${stockCatFilter === 'pack' ? 'selected' : ''}>Packaging &amp; Utilities</option>
          </select>
          <select onchange="stockStatusFilter=this.value;vStock()">
            <option value="all" ${stockStatusFilter === 'all' ? 'selected' : ''}>All Status</option>
            <option value="alert" ${stockStatusFilter === 'alert' ? 'selected' : ''}>🚨 Needs Restock</option>
            <option value="out" ${stockStatusFilter === 'out' ? 'selected' : ''}>🔴 Out / Negative</option>
            <option value="low" ${stockStatusFilter === 'low' ? 'selected' : ''}>🟡 Low Stock</option>
            <option value="ok" ${stockStatusFilter === 'ok' ? 'selected' : ''}>🟢 Healthy</option>
          </select>
        </div>
      </div>

      <table class="data-table">
        <thead>
          <tr>
            <th>Item</th>
            <th>Status</th>
            <th class="n">Bought</th>
            <th class="n">Used (Orders)</th>
            <th class="n">Adj.</th>
            <th class="n">Remaining</th>
            <th class="n">WAC Cost</th>
            <th class="n">Actions</th>
          </tr>
        </thead>
        <tbody>
          ${shown.length ? shown.map(r => {
            const pct = r.totalBought > 0 ? Math.max(0, Math.min(100, (r.remaining / Math.max(r.totalBought, r.reorderLevel * 2)) * 100)) : 0;
            const barColor = r.status === 'out' ? 'var(--red)' : r.status === 'low' ? 'var(--accent)' : 'var(--green)';
            return `<tr>
              <td>
                <div style="font-weight:600">${esc(r.name)}</div>
                <small style="color:var(--ink-muted)">${r.brand === 'chicken' ? '🍗' : '🧀'} ${r.cat === 'ing' ? 'Raw' : 'Pack'} · 1 pk = ${r.packSize} ${esc(r.unit)}</small>
              </td>
              <td>${statusBadge(r.status)}</td>
              <td class="n">${r2(r.totalBought)} ${esc(r.unit)}<br><small style="color:var(--ink-muted)">${f2(r.totalBought / r.packSize)} pk</small></td>
              <td class="n">${r2(r.used)} ${esc(r.unit)}<br><small style="color:var(--ink-muted)">${f2(r.used / r.packSize)} pk</small></td>
              <td class="n">${r.adj ? `${r.adj > 0 ? '+' : ''}${r2(r.adj)}` : '—'}</td>
              <td class="n">
                <b class="${r.remaining <= 0 && (r.totalBought > 0 || r.used > 0) ? 'neg' : ''}">${r2(r.remaining)} ${esc(r.unit)}</b>
                <div style="font-size:11px;color:var(--ink-muted)">${f2(r.packsRemaining)} pk</div>
                <div style="height:5px;width:90px;margin-left:auto;background:var(--bg);border-radius:99px;overflow:hidden;margin-top:3px">
                  <div style="height:100%;width:${pct}%;background:${barColor}"></div>
                </div>
              </td>
              <td class="n">฿${f2(r.avgCost)}/${esc(r.unit)}<br><small style="color:var(--ink-muted)">฿${f2(r.avgCost * r.packSize)}/pk</small></td>
              <td class="n" style="white-space:nowrap">
                <button class="btn btn-outline btn-sm" style="padding:4px 8px;font-size:11.5px" onclick="openRestockModal('${esc(r.name)}', '${r.brand}')">+ Buy</button>
                <button class="btn btn-outline btn-sm" style="padding:4px 8px;font-size:11.5px" onclick="promptRecountStock('${esc(r.name)}', '${r.brand}')">⚖️ Count</button>
              </td>
            </tr>`;
          }).join('') : '<tr><td colspan="8" style="text-align:center;padding:24px;color:var(--ink-muted)">No stock items match your filter.</td></tr>'}
        </tbody>
      </table>
    </div>

    <div class="panel" style="overflow-x:auto">
      <div class="panel-header">
        <div>
          <h3 style="margin:0">🧾 Stock Purchase History (${purchases.length})</h3>
          <small style="color:var(--ink-muted)">Every purchase here is summed into <b>Bought</b> and updates Weighted Average Cost (WAC)</small>
        </div>
        <button class="btn btn-outline btn-sm" onclick="openImportFromInvestModal()">🏦 Import from Investments</button>
        <button class="btn btn-outline btn-sm" onclick="openBuyStockPicker()">+ Log Purchase</button>
      </div>
      ${purchases.length ? `
        <table class="data-table">
          <thead>
            <tr><th>Date</th><th>Item</th><th class="n">Packs / Qty</th><th class="n">Total Paid</th><th class="n">Avg Cost After</th><th>Note</th><th></th></tr>
          </thead>
          <tbody>
            ${purchases.map(({ row, p }) => `<tr>
              <td>${esc(String(p[0]).slice(0, 16))}</td>
              <td><b>${esc(p[1])}</b> <small style="color:var(--ink-muted)">${p[8] === 'chicken' ? '🍗' : '🧀'}</small></td>
              <td class="n">+${p[2]} pk (${r2(p[3])} ${esc(p[4])})</td>
              <td class="n"><b>฿${f2(p[5])}</b></td>
              <td class="n">฿${f2(p[6])}/${esc(p[4])}</td>
              <td>${p[7] ? `<span class="badge badge-neutral">${esc(p[7])}</span>` : '—'}</td>
              <td class="n"><button class="chip" style="padding:2px 8px;font-size:11px" onclick="deletePurchaseEntry('${p[8]}', ${row}, '${esc(p[1])}')" title="Delete purchase">✕</button></td>
            </tr>`).join('')}
          </tbody>
        </table>` : '<div style="text-align:center;padding:22px;color:var(--ink-muted)">No purchases logged yet. Click <b>🏦 Calculate Initial Bought from Investments</b> to import from your Investments log, or <b>+ Log Stock Purchase</b> to add new packs!</div>'}
    </div>`;
}

const INVEST_ING_ALIASES = [
  ['สะโพก', 'เนื้อสะโพกไก่กรอบ'],
  ['thigh', 'เนื้อสะโพกไก่กรอบ'],
  ['ป๊อบ', 'ไก่ป๊อบ'],
  ['pop', 'ไก่ป๊อบ'],
  ['นักเก็ต', 'นักเก็ต'],
  ['nugget', 'นักเก็ต'],
  ['ชังกี้', 'ชังกี้ไบท์'],
  ['bite', 'ชังกี้ไบท์'],
  ['สติ๊ก', 'Chicky Stick'],
  ['สติก', 'Chicky Stick'],
  ['stick', 'Chicky Stick'],
  ['fries', 'Wegde Fries Mccain'],
  ['เฟรนช์', 'Wegde Fries Mccain'],
  ['ข้าว', 'ข้าวสวย'],
  ['ครีมชีส', 'ครีมชีส'],
  ['cream cheese', 'ครีมชีส'],
  ['biscoff', 'Biscoff แท่ง'],
  ['บิสคอฟ', 'Biscoff แท่ง'],
  ['วิป', 'วิปครีม'],
  ['ไข่', 'ไข่ไก่เบอร์ 1'],
  ['กล่องกลม', 'กล่องกลม'],
  ['กล่อง', 'กล่อง'],
  ['ถุงกระดาษ', 'ถุงกระดาษ'],
  ['ถุง', 'ถุงพลาสติก'],
  ['ถ้วย', 'ถ้วยน้ำจิ้ม'],
  ['ตะเกียบ', 'ตะเกียบ'],
  ['น้ำมัน', 'ค่าน้ำมัน']
];

function guessIngredientForInvest(itemName, targetBrand) {
  const s = String(itemName || '').trim();
  const low = s.toLowerCase();
  const entries = Object.entries((S && S.ing) || {}).filter(([, v]) => v.brand === targetBrand);
  // Exact match
  const exact = entries.find(([n]) => n.toLowerCase() === low);
  if (exact) return exact[0];
  // Substring match
  const sub = entries.find(([n]) => low.includes(n.toLowerCase()) || n.toLowerCase().includes(low));
  if (sub && s.length >= 2) return sub[0];
  // Alias match
  for (const [alias, ingName] of INVEST_ING_ALIASES) {
    if (low.includes(alias) && S.ing[ingName] && S.ing[ingName].brand === targetBrand) {
      return ingName;
    }
  }
  return '';
}

function isNonStockInvestName(itemName) {
  const low = String(itemName || '').toLowerCase();
  return ['air fryer', 'หม้อทอด', 'equipment', 'อุปกรณ์', 'marketing', 'ads', 'โฆษณา', 'ค่าส่ง', 'mould', 'แม่พิมพ์', 'fridge', 'ตู้เย็น', 'scale', 'ตาชั่ง'].some(k => low.includes(k));
}

function openImportFromInvestModal() {
  const importedTags = new Set((S.purchases || []).map(p => String(p[7] || '')));
  const invList = (S.inv || [])
    .filter(x => stockBrand === 'all' || x[3] === stockBrand)
    .filter(x => {
      const label = String(x[1] || '');
      const tag = `Inv:${x[3]}#${x[4]}`;
      // Skip items already logged via "+ Restock" or already imported
      return !label.startsWith('Restock:') && !importedTags.has(tag);
    });

  if (!invList.length) {
    return toast('No unimported investment entries found (check Settings → Capital Investments)');
  }

  window._invImportRows = invList.map((x, idx) => {
    const [date, item, amt, b, rowNum] = x;
    const guessed = isNonStockInvestName(item) ? '' : guessIngredientForInvest(item, b);
    const ingInfo = guessed ? S.ing[guessed] : null;
    const packPrice = ingInfo && ingInfo.price > 0 ? +ingInfo.price : 0;
    const packSize = ingInfo ? (+ingInfo.batch || 1000) : 1000;
    const estPacks = (packPrice > 0 && +amt > 0) ? Math.round(((+amt) / packPrice) * 100) / 100 : 1;
    return {
      idx,
      checked: !!guessed,
      date: String(date || '').slice(0, 10),
      origItem: String(item || ''),
      amount: +amt || 0,
      brand: b,
      rowNum,
      ingName: guessed,
      packs: estPacks,
      packSize
    };
  });

  renderImportFromInvestModal();
}

function renderImportFromInvestModal() {
  const rows = window._invImportRows || [];
  const selectedCount = rows.filter(r => r.checked && r.ingName).length;

  $('modalRoot').innerHTML = `<div class="modal-backdrop" onclick="if(event.target===this)$('modalRoot').innerHTML=''">
    <div class="modal-card" style="max-width:780px;max-height:88vh;overflow-y:auto">
      <div class="row" style="margin-bottom:8px">
        <h3 style="margin:0">🏦 Calculate Initial Stock from Investments</h3>
        <button class="chip" onclick="$('modalRoot').innerHTML=''">✕</button>
      </div>
      <p style="font-size:12.5px;color:var(--ink-muted);margin:0 0 12px">
        Auto-matched your <b>Capital Investments</b> log to ingredients. <b>Packs</b> are estimated from <code>Amount Paid ÷ Pack Price</code> (adjust if you bought at a promo price!). Uncheck non-stock items like equipment or ads.
      </p>
      <div style="overflow-x:auto">
        <table class="data-table" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Use</th>
              <th>Date / Investment Entry</th>
              <th class="n">Paid (฿)</th>
              <th>Map to Ingredient</th>
              <th class="n">Packs</th>
              <th class="n">Qty Added</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r, i) => {
              const opts = Object.entries(S.ing || {}).filter(([, v]) => v.brand === r.brand);
              const qtyAdded = Math.round((+r.packs || 0) * (+r.packSize || 1000) * 100) / 100;
              const unit = (r.ingName && S.ing[r.ingName] && S.ing[r.ingName].unit) || 'g';
              return `<tr>
                <td><input type="checkbox" ${r.checked ? 'checked' : ''} onchange="updateInvImportRow(${i}, 'checked', this.checked)"></td>
                <td>
                  <div style="font-weight:600">${esc(r.origItem)}</div>
                  <small style="color:var(--ink-muted)">${esc(r.date)} · ${r.brand === 'chicken' ? '🍗' : '🧀'}</small>
                </td>
                <td class="n">฿${f2(r.amount)}</td>
                <td>
                  <select style="max-width:190px;padding:4px 6px;font-size:12px" onchange="updateInvImportRow(${i}, 'ingName', this.value)">
                    <option value="">— Skip (Not Stock) —</option>
                    ${opts.map(([n]) => `<option value="${esc(n)}" ${r.ingName === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
                  </select>
                </td>
                <td class="n"><input type="number" step="any" min="0" value="${r.packs}" style="width:68px;padding:4px 6px;font-size:12px" onchange="updateInvImportRow(${i}, 'packs', +this.value||0)"></td>
                <td class="n">${r.ingName ? `<b>${r2(qtyAdded)} ${esc(unit)}</b>` : '—'}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:14px;flex-wrap:wrap">
        <small style="color:var(--ink-muted)">Selected: <b>${selectedCount}</b> item(s) · Won't duplicate in Capital Investments</small>
        <div style="display:flex;gap:8px">
          <button class="btn btn-outline" onclick="$('modalRoot').innerHTML=''">Cancel</button>
          <button id="impInvBtn" class="btn btn-primary" ${selectedCount ? '' : 'disabled'} onclick="submitImportFromInvest()">✅ Import as Initial Stock (${selectedCount})</button>
        </div>
      </div>
    </div>
  </div>`;
}

function updateInvImportRow(i, field, val) {
  const r = window._invImportRows && window._invImportRows[i];
  if (!r) return;
  r[field] = val;
  if (field === 'ingName') {
    r.checked = !!val;
    if (val && S.ing[val]) {
      const info = S.ing[val];
      r.packSize = +info.batch || 1000;
      if (+info.price > 0 && r.amount > 0) {
        r.packs = Math.round((r.amount / +info.price) * 100) / 100;
      }
    }
  }
  renderImportFromInvestModal();
}

async function submitImportFromInvest() {
  const rows = (window._invImportRows || []).filter(r => r.checked && r.ingName && +r.packs > 0);
  if (!rows.length) return toast('Select at least one matched stock item');
  const btn = $('impInvBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Importing…'; }

  const entries = rows.map(r => {
    const info = S.ing[r.ingName] || { unit: 'g', batch: 1000 };
    const packSize = +info.batch || 1000;
    return {
      brand: r.brand,
      date: r.date,
      name: r.ingName,
      packs: +r.packs,
      qtyAdded: Math.round((+r.packs) * packSize * 100) / 100,
      unit: info.unit || 'g',
      totalPaid: +r.amount,
      note: `Inv:${r.brand}#${r.rowNum}`
    };
  });

  try {
    const created = await call('bulkLogPurchases', entries);
    S.purchases = (S.purchases || []).concat(created || []);
    saveCachedLiveState(S);
    $('modalRoot').innerHTML = '';
    toast(`✅ Imported ${entries.length} initial stock purchase(s) from Investments!`);
    draw();
  } catch (e) {
    toast('Import failed: ' + e.message);
    if (btn) { btn.disabled = false; btn.textContent = '✅ Import as Initial Stock'; }
  }
}

function openBuyStockPicker() {
  const targetBrand = stockBrand === 'all' ? brand : stockBrand;
  const items = Object.entries((S && S.ing) || {}).filter(([, v]) => stockBrand === 'all' || v.brand === targetBrand);
  if (!items.length) return toast('Add ingredients in Menu & Costs first');
  $('modalRoot').innerHTML = `<div class="modal-backdrop" onclick="if(event.target===this)$('modalRoot').innerHTML=''">
    <div class="modal-card">
      <h3 style="margin-top:0">🛒 Log Stock Purchase</h3>
      <p style="font-size:12.5px;color:var(--ink-muted)">Choose an ingredient or packaging item you bought to add it to stock and update WAC.</p>
      <select id="buyStockItemSel" style="width:100%;margin:12px 0;padding:8px">
        ${items.map(([n, v]) => `<option value="${esc(n)}::${v.brand}">${v.brand === 'chicken' ? '🍗' : '🧀'} ${esc(n)} (1 pk = ${v.batch || 1000} ${esc(v.unit || 'g')})</option>`).join('')}
      </select>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button class="btn btn-outline" onclick="$('modalRoot').innerHTML=''">Cancel</button>
        <button class="btn btn-primary" onclick="const [n,b]=$('buyStockItemSel').value.split('::');openRestockModal(n,b)">Next →</button>
      </div>
    </div>
  </div>`;
}

async function promptRecountStock(name, b) {
  const row = computeStockLedger(b).find(r => r.name === name);
  if (!row) return;
  const val = prompt(`Physical count for ${name} (${row.unit}).\nCurrent calculated: ${r2(row.remaining)} ${row.unit} (Bought ${r2(row.totalBought)} − Used ${r2(row.used)} + Adj ${r2(row.adj)})\nEnter actual remaining quantity:`, r2(row.remaining));
  if (val === null || val === '' || isNaN(+val)) return;
  const newAdj = Math.round(((+val) - (row.totalBought - row.used)) * 100) / 100;
  try {
    await call('setStockAdjustment', b, name, newAdj);
    if (!S.stock) S.stock = {};
    S.stock[name] = {
      ...(S.stock[name] || { brand: b, unit: row.unit, packSize: row.packSize, avgCost: row.avgCost }),
      adj: newAdj,
      updated: new Date().toLocaleString('sv', { timeZone: 'Asia/Bangkok' })
    };
    saveCachedLiveState(S);
    toast(`✅ ${name} adjusted to ${r2(+val)} ${row.unit} (Adj: ${newAdj >= 0 ? '+' : ''}${r2(newAdj)})`);
    draw();
  } catch (e) { toast(e.message); }
}

async function syncInitialChickenPurchases() {
  const btn = $('seedPurBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Syncing…'; }
  try {
    const res = await call('seedChickenPurchases');
    await refreshAndRender(vStock);
    toast(`✅ Synced! +${res.addedPurchases} stock purchase(s) (ราคาเต็ม) & +${res.addedInvestments} investment(s) (ราคาหลังลด)`);
  } catch (e) {
    toast('Sync failed: ' + e.message);
    if (btn) { btn.disabled = false; btn.textContent = '⚡ Sync 20 Provided Purchases'; }
  }
}

async function deletePurchaseEntry(b, rowIdx, name) {
  if (!confirm(`Delete this purchase entry for ${name}? Remaining stock and avg cost will recalculate automatically.`)) return;
  try {
    await call('deletePurchase', b, rowIdx);
    S.purchases = (S.purchases || []).filter((p, idx) => {
      const r = p[9] || (idx + 2);
      return !(p[8] === b && r === +rowIdx);
    });
    saveCachedLiveState(S);
    toast(`✅ Removed purchase entry for ${name}`);
    draw();
  } catch (e) { toast(e.message); }
}

function renderIngCostRow(name, v) {
  return `<div class="set-row" style="padding:8px 0">
    <div><div style="font-weight:600;font-size:13.5px">${esc(name)}</div><div style="font-size:11.5px;color:var(--ink-muted)">Unit cost: <b>฿${f2(v.cost)}</b> / ${esc(v.unit || 'unit')} · 1 pk = ${v.batch || 1000} ${esc(v.unit || 'unit')}</div></div>
    <div class="input-unit"><span>฿</span><input type="number" step="any" value="${v.price}" style="width:85px" onchange="updateIngPrice('${esc(name)}', '${v.brand}', this.value)"></div>
  </div>`;
}

function renderRecentPurchasesSection(targetBrand) {
  const list = (S.purchases || []).filter(p => p[8] === targetBrand).slice(-10).reverse();
  if (!list.length) return '';
  return `<div style="margin-top:16px;padding-top:14px;border-top:1px dashed var(--border-strong)">
    <div style="font-size:13px;font-weight:700;margin-bottom:8px">🧾 Recent Promo &amp; Restock Purchases</div>
    <div style="display:grid;gap:6px;font-size:12px">
      ${list.map(p => `<div style="display:flex;justify-content:space-between;gap:8px;padding:6px 10px;background:var(--bg);border-radius:8px">
        <span><b>${esc(p[1])}</b> · +${p[2]} pk (${p[3]} ${esc(p[4])}) ${p[7] ? `<span class="badge badge-neutral">${esc(p[7])}</span>` : ''}</span>
        <span>Paid <b>฿${f2(p[5])}</b> → Avg <b>฿${f2(p[6])}/${esc(p[4])}</b> <small style="color:var(--ink-muted)">(${esc(String(p[0]).slice(0, 10))})</small></span>
      </div>`).join('')}
    </div>
  </div>`;
}

function openRestockModal(name, b) {
  const v = S.ing[name] || { batch: 1000, unit: 'g', cost: 0 };
  const ledgerRow = computeStockLedger(b).find(r => r.name === name);
  const oldQty = ledgerRow ? Math.max(0, ledgerRow.remaining) : 0;
  const packSize = (ledgerRow && ledgerRow.packSize) || v.batch || 1000;
  const oldCost = (ledgerRow && ledgerRow.avgCost) || v.cost || 0;

  $('modalRoot').innerHTML = `<div class="modal-backdrop" onclick="if(event.target===this)$('modalRoot').innerHTML=''">
    <div class="modal-card">
      <h3 style="margin-top:0">📦 Log Restock / Promo: ${esc(name)}</h3>
      <p style="font-size:12.5px;color:var(--ink-muted)">Current stock: <b>${r2(oldQty)} ${esc(v.unit)}</b> · Current avg cost: <b>฿${f2(oldCost)}/${esc(v.unit)}</b> (1 pack = ${packSize} ${esc(v.unit)})</p>
      <div style="display:grid;gap:10px;margin:12px 0">
        <div>
          <label style="font-size:12.5px;font-weight:600;display:block;margin-bottom:4px">Packs Bought (1 pack = ${packSize} ${esc(v.unit)})</label>
          <input id="restockPacks" type="number" step="any" min="0.1" value="1" style="width:100%" oninput="previewRestockWac('${esc(name)}', ${oldQty}, ${oldCost}, ${packSize})">
        </div>
        <div>
          <label style="font-size:12.5px;font-weight:600;display:block;margin-bottom:4px">Total Paid (฿) — enter promo price paid</label>
          <input id="restockPaid" type="number" step="any" min="0" value="${v.price || 0}" style="width:100%" oninput="previewRestockWac('${esc(name)}', ${oldQty}, ${oldCost}, ${packSize})">
        </div>
        <div>
          <label style="font-size:12.5px;font-weight:600;display:block;margin-bottom:4px">Promo / Note (optional)</label>
          <input id="restockNote" type="text" placeholder="e.g., Makro Promo, Buy 2 Get 1…" style="width:100%">
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer">
          <input id="restockSyncInvest" type="checkbox" checked>
          <span>Also record total paid in <b>Capital Investments</b> (for Payback tracker)</span>
        </label>
        <div id="restockPreview" style="background:var(--bg);padding:10px 12px;border-radius:10px;font-size:12.5px"></div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px">
        <button class="btn btn-outline" onclick="$('modalRoot').innerHTML=''">Cancel</button>
        <button id="restockSaveBtn" class="btn btn-primary" onclick="submitRestock('${esc(name)}', '${b}')">💾 Save Restock &amp; Update WAC</button>
      </div>
    </div>
  </div>`;
  previewRestockWac(name, oldQty, oldCost, packSize);
}

function previewRestockWac(name, oldQty, oldCost, packSize) {
  const packs = +($('restockPacks') && $('restockPacks').value) || 0;
  const paid = +($('restockPaid') && $('restockPaid').value) || 0;
  const added = packs * packSize;
  const denom = oldQty + added;
  const newAvg = denom > 0 ? ((oldQty * oldCost) + paid) / denom : 0;
  const el = $('restockPreview');
  if (el) {
    el.innerHTML = `New Stock: <b>${r2(oldQty + added)}</b> · New Weighted Avg Cost: <b>฿${f2(newAvg)}</b> / unit (<b>฿${f2(newAvg * packSize)}</b> / pack)`;
  }
}

async function submitRestock(name, b) {
  const packs = +$('restockPacks').value;
  const paid = +$('restockPaid').value;
  const note = $('restockNote').value.trim();
  const syncInvest = !!($('restockSyncInvest') && $('restockSyncInvest').checked);
  if (!packs || packs <= 0 || isNaN(paid)) return toast('Enter valid packs and total paid');
  const btn = $('restockSaveBtn');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Saving…'; }
  try {
    const res = await call('logPurchase', b, name, packs, paid, note);
    if (!S.stock) S.stock = {};
    const v = S.ing[name] || { batch: 1000, unit: 'g' };
    const nowStr = new Date().toLocaleString('sv', { timeZone: 'Asia/Bangkok' });
    S.stock[name] = { brand: b, qty: res.qty, unit: v.unit || 'g', packSize: v.batch || 1000, avgCost: res.avgCost, updated: nowStr };
    if (S.ing[name]) { S.ing[name].cost = res.avgCost; S.ing[name].price = res.price; }
    S.purchases = S.purchases || [];
    S.purchases.push([nowStr, name, packs, packs * (v.batch || 1000), v.unit || 'g', paid, res.avgCost, note, b, res.row || (S.purchases.length + 2)]);

    if (syncInvest && paid > 0) {
      const dateOnly = nowStr.slice(0, 10);
      const invLabel = `Restock: ${name} (${packs} pk${note ? ' · ' + note : ''})`;
      await call('addInvest', b, dateOnly, invLabel, paid);
      S.inv.push([dateOnly, invLabel, paid, b, S.inv.length + 2]);
    }

    saveCachedLiveState(S);
    $('modalRoot').innerHTML = '';
    toast(`✅ Restocked ${name}! Avg cost: ฿${f2(res.avgCost)}/${v.unit || 'g'}${syncInvest ? ' · Added to Investments' : ''}`);
    draw();
  } catch (e) {
    toast('Restock failed: ' + e.message);
    if (btn) { btn.disabled = false; btn.textContent = '💾 Save Restock & Update WAC'; }
  }
}

async function promptAdjustStock(name, b) {
  const stk = S.stock && S.stock[name];
  const cur = stk ? +stk.qty : 0;
  const unit = (S.ing[name] && S.ing[name].unit) || 'g';
  const val = prompt(`Set current stock for ${name} (${unit}):`, cur);
  if (val === null || val === '' || isNaN(+val)) return;
  try {
    await call('adjustStock', b, name, +val);
    if (!S.stock) S.stock = {};
    const v = S.ing[name] || { batch: 1000, unit: 'g', cost: 0 };
    S.stock[name] = { brand: b, qty: +val, unit: v.unit || 'g', packSize: v.batch || 1000, avgCost: v.cost || 0, updated: new Date().toLocaleString('sv', { timeZone: 'Asia/Bangkok' }) };
    saveCachedLiveState(S);
    toast(`Stock for ${name} set to ${val} ${unit}`);
    vMenu();
  } catch (e) { toast(e.message); }
}

async function updateIngPrice(name, b, val) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (S.ing[name]) {
    S.ing[name].price = +val;
    S.ing[name].cost = (+val) / (S.ing[name].batch || 1);
    saveCachedLiveState(S);
    vMenu();
  }
  toast(`✅ Updated price for ${name}`);
  try {
    await call('saveIng', b, name, +val);
  } catch (e) { toast(e.message); }
}

async function createNewIngredient() {
  const name = $('newIngName').value.trim(), cat = $('newIngCat').value, price = +$('newIngPrice').value,
        batch = +$('newIngBatch').value || 1, unit = $('newIngUnit').value.trim() || 'unit';
  if (!name || !price) return toast('Enter material name and pack price');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  try {
    await call('addIng', brand, name, price, batch, unit, cat);
    S.ing[name] = { brand, cat, row: Object.keys(S.ing).length + 2, price, batch, unit, cost: price / batch };
    saveCachedLiveState(S);
    toast(`✅ Added ${name}`);
    vMenu();
  } catch (e) { toast(e.message); }
}

async function saveMenuPrice(b, row, col, val) {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const m = S.menu.find(x => x.brand === b && x.row === row);
  if (m) m[col === 3 ? 'inn' : col === 4 ? 'dl' : 'sp'] = +val;
  saveCachedLiveState(S);
  vMenu();
  toast('✅ Price updated');
  try {
    await call('savePrice', b, row, col, +val);
  } catch (e) { toast(e.message); }
}

// ==================== 6. SETTINGS & SMART CAPITAL INVESTMENT LEDGER ====================
function getInvestmentItemOptions(targetBrand) {
  const presets = DEFAULT_INVEST_ITEMS[targetBrand] || [];
  const existing = S.inv.filter(x => x[3] === targetBrand).map(x => String(x[1]).trim()).filter(Boolean);
  return Array.from(new Set([...existing, ...presets]));
}

function onInvestBrandChange() {
  const b = $('invBrandSel').value;
  const sel = $('invItemSel');
  if (!sel) return;
  const opts = getInvestmentItemOptions(b);
  sel.innerHTML = opts.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('') + '<option value="__other__">✏️ Other (type custom item)…</option>';
  onInvestItemSelectChange();
}

function onInvestItemSelectChange() {
  const sel = $('invItemSel'), customInp = $('invCustomItemInp');
  if (!sel || !customInp) return;
  const isOther = sel.value === '__other__';
  customInp.style.display = isOther ? 'block' : 'none';
  if (isOther) customInp.focus();
}

function renderInvestmentLedger() {
  const invSorted = S.inv.slice().sort((a, b) => String(b[0]).localeCompare(String(a[0])));
  if (!invSorted.length) return '<div style="font-size:13px;color:var(--ink-muted)">No additional dated investments logged yet.</div>';

  if (invViewMode === 'flat') {
    return invSorted.map(x => `
      <div class="set-row" style="padding:8px 0">
        <div>
          <span class="badge badge-amber">${x[3] === 'chicken' ? '🍗 Guck mal!' : '🧀 Kuu Kuu'}</span>
          <b style="margin-left:6px">${esc(x[1])}</b>
          <small style="color:var(--ink-muted);margin-left:6px">${String(x[0]).slice(0, 10)}</small>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <b>฿${f2(x[2])}</b>
          <button class="chip" onclick="deleteInvestmentEntry('${x[3]}', ${x[4]})">✕</button>
        </div>
      </div>`).join('');
  }

  // Grouped View: Sum same item + list purchase dates cleanly underneath
  const groups = {};
  invSorted.forEach(x => {
    const key = `${x[3]}||${String(x[1]).trim().toLowerCase()}`;
    if (!groups[key]) groups[key] = { brand: x[3], name: String(x[1]).trim(), total: 0, entries: [] };
    groups[key].total += (+x[2] || 0);
    groups[key].entries.push({ date: String(x[0]).slice(0, 10), amount: +x[2] || 0, row: x[4] });
  });

  return Object.values(groups).sort((a, b) => b.total - a.total).map(g => `
    <div class="inv-group-card">
      <div class="inv-group-head">
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <span class="badge badge-amber">${g.brand === 'chicken' ? '🍗 Guck mal!' : '🧀 Kuu Kuu'}</span>
          <b style="font-size:14.5px">${esc(g.name)}</b>
          <span class="badge badge-neutral">${g.entries.length} purchase${g.entries.length > 1 ? 's' : ''}</span>
        </div>
        <b style="font-size:16px;color:var(--primary)">Total ฿${f2(g.total)}</b>
      </div>
      <div class="inv-sub-list">
        ${g.entries.map(e => `
          <div class="inv-sub-row">
            <span style="color:var(--ink-muted)">📅 ${esc(e.date)}</span>
            <div style="display:flex;align-items:center;gap:8px">
              <b>฿${f2(e.amount)}</b>
              <button class="chip" style="padding:1px 7px;font-size:11px" onclick="deleteInvestmentEntry('${g.brand}', ${e.row})" title="Delete entry">✕</button>
            </div>
          </div>`).join('')}
      </div>
    </div>`).join('');
}

function vSet() {
  const knownKeys = new Set(SETTING_GROUPS.flatMap(g => g.items.map(i => i.key)));
  const extraKeys = Object.keys(S.set).filter(k => !knownKeys.has(k));

  const renderSettingRow = item => {
    const rawVal = S.set[item.key] ?? 0;
    const displayVal = item.isPct ? r2(rawVal * 100) : rawVal;
    return `<div class="set-row">
      <div class="set-info"><div class="set-title">${esc(item.title)}</div><div class="set-desc">${esc(item.desc)}</div></div>
      <div class="input-unit"><input type="number" step="any" value="${displayVal}" onchange="updateSetting('${item.key}', this.value, ${!!item.isPct})"><span>${item.unit}</span></div>
    </div>`;
  };

  const initialOpts = getInvestmentItemOptions('chicken');

  $('app').innerHTML = `
    <div style="margin-bottom:14px"><h2 style="margin:0">POS Settings & Capital Tracking</h2><small style="color:var(--ink-muted)">All changes save automatically</small></div>

    ${SETTING_GROUPS.map(g => `<div class="panel"><h3 style="margin:0">${g.title}</h3><small style="color:var(--ink-muted);display:block;margin-bottom:8px">${g.desc}</small>${g.items.map(renderSettingRow).join('')}</div>`).join('')}

    ${extraKeys.length ? `<div class="panel"><h3>Additional Parameters</h3>${extraKeys.map(k => renderSettingRow({ key: k, title: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), desc: 'Custom parameter in POS_Settings', unit: 'val' })).join('')}</div>` : ''}

    <div class="panel">
      <div class="panel-header">
        <div>
          <h3 style="margin:0">💸 Capital Investments Log</h3>
          <small style="color:var(--ink-muted)">Select an existing item to auto-sum its purchases, or choose "Other" to type a new item</small>
        </div>
        <div class="brand-switch">
          <button class="brand-pill ${invViewMode === 'grouped' ? 'on' : ''}" onclick="invViewMode='grouped';vSet()">📦 Grouped & Summed</button>
          <button class="brand-pill ${invViewMode === 'flat' ? 'on' : ''}" onclick="invViewMode='flat';vSet()">📅 By Date</button>
        </div>
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px">
        <select id="invBrandSel" onchange="onInvestBrandChange()">
          <option value="chicken">🍗 Guck mal! Chicken</option>
          <option value="cheesecake">🧀 Kuu Kuu Cheesecake</option>
        </select>
        <input id="invDateInp" type="date" value="${new Date().toLocaleDateString('sv', { timeZone: 'Asia/Bangkok' })}">
        <select id="invItemSel" onchange="onInvestItemSelectChange()" style="flex:1;min-width:190px">
          ${initialOpts.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('')}
          <option value="__other__">✏️ Other (type custom item)…</option>
        </select>
        <input id="invCustomItemInp" type="text" placeholder="Enter custom item name…" style="display:none;flex:1;min-width:180px">
        <input id="invAmtInp" type="number" step="any" placeholder="Amount ฿" style="width:120px">
        <button class="btn btn-primary btn-sm" onclick="addInvestmentEntry()">+ Add Investment</button>
      </div>

      ${renderInvestmentLedger()}
    </div>

    <div class="panel">
      <h3 style="margin:0 0 4px">💾 Data Backup & Local File Tools</h3>
      <small style="color:var(--ink-muted);display:block;margin-bottom:12px">Export a full JSON snapshot or restore from a backup file.</small>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn btn-outline btn-sm" onclick="exportFullBackup()">⬇️ Download Full JSON Backup</button>
        ${!IS_GAS ? `<label class="btn btn-outline btn-sm" style="cursor:pointer">⬆️ Import JSON Backup<input type="file" accept=".json" style="display:none" onchange="importFullBackup(this)"></label><button class="btn btn-danger-outline btn-sm" onclick="resetLocalDefaults()">🔄 Reset Local Defaults</button>` : ''}
      </div>
    </div>`;
}

async function updateSetting(key, rawInput, isPct) {
  const num = +rawInput;
  if (Number.isNaN(num)) return;
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const storedVal = isPct ? r2(num / 100) : num;
  S.set[key] = storedVal;
  saveCachedLiveState(S);
  toast('✅ Setting saved');
  try {
    await call('saveSet', key, storedVal);
  } catch (e) { toast(e.message); }
}

async function addInvestmentEntry() {
  const amt = +$('invAmtInp').value;
  const b = $('invBrandSel').value;
  const dateStr = $('invDateInp').value;
  const selVal = $('invItemSel').value;
  const item = selVal === '__other__' ? $('invCustomItemInp').value.trim() : selVal;
  if (!amt || !item) return toast('Select or enter an item description and amount');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  try {
    await call('addInvest', b, dateStr, item, amt);
    S.inv.push([dateStr, item, amt, b, S.inv.length + 2]);
    saveCachedLiveState(S);
    toast(`✅ Recorded ฿${f2(amt)} for "${item}"`);
    vSet();
  } catch (e) { toast(e.message); }
}

async function deleteInvestmentEntry(b, row) {
  if (!confirm('Delete this investment entry?')) return;
  try {
    await call('delInvest', b, row);
    S.inv = S.inv.filter(x => !(x[3] === b && x[4] === row));
    saveCachedLiveState(S);
    toast('✅ Investment entry removed');
    vSet();
  } catch (e) { toast(e.message); }
}

function exportFullBackup() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: 'application/json' }));
  a.download = `GuckMal_POS_Backup_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}

function importFullBackup(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    try {
      const parsed = JSON.parse(e.target.result);
      if (!parsed.menu || !parsed.set) throw new Error('Invalid backup file');
      saveLocalDB(parsed);
      initApp();
      toast('Backup restored!');
    } catch (err) { toast('Failed to import backup: ' + err.message); }
  };
  reader.readAsText(file);
}

function resetLocalDefaults() {
  if (!confirm('Reset local storage back to default menu, photos, and settings?')) return;
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(LIVE_CACHE_KEY);
  initApp();
  toast('Reset to defaults');
}

// ==================== LIFECYCLE & BACKGROUND SYNC ====================
async function initApp() {
  // Stale-while-revalidate: render cached state immediately (< 50ms) if available
  const cached = loadCachedLiveState();
  if (cached) {
    S = cached;
    resetBuilder(brand);
    draw();
  }
  await syncLiveState(false);
  if (!builderState) resetBuilder(brand);
}

// Throttled auto-sync when returning to tab or every 60s
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncLiveState(false);
});
window.addEventListener('focus', () => syncLiveState(false));
setInterval(() => {
  if (document.visibilityState === 'visible') syncLiveState(false);
}, 60000);

initApp();
