'use strict';

const translations = {
  skip: 'Skip to main content',
  navPanel: 'Side panel', navData: 'Your data', navInstall: 'Install',
  heroTitle: 'Which cart is cheaper for your parts list?',
  heroDesc: 'bomTR keeps your electronics parts list in the Chrome side panel. Using prices you collect from six Turkish stores, it compares a single-store cart with a split cart, shipping included.',
  installChrome: 'Add to Chrome', watch: 'Watch the demo video',
  compareTitle: 'Try it: how many boards are you building?', boardsLabel: 'Number of boards',
  tableCaption: 'Sample unit prices for five parts at six stores, in TRY',
  part: 'Part', partOled: 'OLED 0.96″', partWire: 'Jumper wire kit',
  singleStore: 'Single store', splitCart: 'Split cart',
  samplePrices: 'Prices are samples, not current store prices. Shipping fees and the 1,500 TRY free shipping threshold are the extension’s default estimates.',
  panelTitle: 'Stays open beside the store you are browsing',
  bomTitle: 'Edit the list', bomDesc: 'Keep a separate list for each project. Partial and ambiguous matches wait for review until you approve them.',
  cartTitle: 'Compare carts', cartDesc: 'Shipping, the free shipping threshold and missing parts appear next to the total. Open the product pages in one click.',
  bridgeTitle: 'Bring your file', bridgeDesc: 'Import a KiCad or EasyEDA CSV, or bom-sourcing JSON. Export to JSON, Markdown and CSV.',
  dataTitle: 'Your list stays in your browser',
  dataDesc: 'bomTR has no accounts, cookies or analytics. To search prices, connect your own robo-api server. Without one, the rest of the extension keeps working.',
  privacyLink: 'Read the privacy policy',
  colAction: 'Action', colSent: 'Sent to your server',
  rowEdit: 'Edit, import and export lists', rowCapture: 'Read the open product page', rowTabs: 'Open search tabs at six stores',
  rowSearch: 'Search prices', rowCart: 'Compare carts', rowHistory: 'Record price history',
  needed: 'Required', notNeeded: 'Not needed', optional: 'Optional', nothing: 'Nothing',
  tabsSent: 'Nothing. The search term goes to the store.', searchSent: 'Search term',
  cartSent: 'Search terms and quantities', historySent: 'Product details, price, stock and a watchlist key',
  installTitle: 'Install bomTR', installDesc: 'Once added, select the bomTR toolbar icon or use the shortcut.', or: 'or',
  manualTitle: 'Install from a ZIP', stepDownload: 'Download the latest ZIP', stepUnzip: 'and extract it.',
  stepDeveloper: 'is the page to open next. Enable Developer mode there.', stepLoad: 'Select Load unpacked and choose the extracted folder.',
  license: 'Open source under the MIT license', docs: 'Documentation', releases: 'Releases', issues: 'Report an issue',
  navLabel: 'Page links', totalsLabel: 'Cart options', footerLabel: 'Project links',
  altBom: 'Parts list with quantities, match status and an approved store offer',
  altCart: 'Cart comparison with the single-store total, shipping and a recommendation',
  altBridge: 'Bridge tab with JSON, KiCad and EasyEDA import and export',
};
const titles = { tr: document.title, en: 'bomTR | Compare carts for your electronics parts list' };

// Shipping defaults mirror src/shared/stores.ts, in table column order.
const SHIPPING = [34.9, 39.9, 39.9, 29.9, 39.9, 39.9];
const FREE_SHIPPING_FROM = 1500;

const $ = (selector) => document.querySelector(selector);
const matrix = $('#matrix');
const rows = [...matrix.querySelectorAll('tbody tr')].map((row) => [...row.querySelectorAll('td')]);
const unitPrices = rows.map((cells) => cells.map((cell) => Number(cell.firstElementChild.dataset.unit)));
const stores = [...matrix.querySelectorAll('thead a')].map((link) => link.textContent);
const boards = $('#boards');
const tracePath = $('#trace path');
const buttons = { single: $('#total-single'), split: $('#total-split') };
const language = $('#language');

const originals = [
  ...[...document.querySelectorAll('[data-copy]')].map((el) => [el.dataset.copy, el.textContent, (text) => { el.textContent = text; }]),
  ...[...document.querySelectorAll('[data-label]')].map((el) => [el.dataset.label, el.getAttribute('aria-label'), (text) => el.setAttribute('aria-label', text)]),
  ...[...document.querySelectorAll('[data-alt]')].map((el) => [el.dataset.alt, el.alt, (text) => { el.alt = text; }]),
];
let locale = 'tr';
let shown = 'split';

function priceCart(picks, quantity) {
  const subtotals = new Map();
  picks.forEach((store, part) => {
    subtotals.set(store, (subtotals.get(store) ?? 0) + unitPrices[part][store] * quantity);
  });
  let items = 0;
  let shipping = 0;
  for (const [store, subtotal] of subtotals) {
    items += subtotal;
    if (subtotal < FREE_SHIPPING_FROM) shipping += SHIPPING[store];
  }
  return { picks, shipping, total: items + shipping, stores: [...subtotals.keys()] };
}

// Same rules as computeCartScenarios(): cheapest full store, and lowest unit price per part.
function compareCarts(quantity) {
  const single = stores
    .map((_, store) => priceCart(unitPrices.map(() => store), quantity))
    .reduce((best, cart) => (cart.total < best.total ? cart : best));
  const split = priceCart(unitPrices.map((prices) => prices.indexOf(Math.min(...prices))), quantity);
  return { single, split };
}

function drawTrace(picks, animate) {
  const frame = matrix.getBoundingClientRect();
  const points = picks.map((store, part) => {
    const pad = rows[part][store].firstElementChild.getBoundingClientRect();
    return { x: pad.left - frame.left - 1 + pad.width / 2, top: pad.top - frame.top - 1, y: pad.top - frame.top - 1 + pad.height / 2 };
  });
  let path = `M${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const from = points[i - 1];
    const to = points[i];
    const side = Math.sign(to.x - from.x);
    if (side) {
      const lane = to.top - 10;
      const cut = 7;
      path += `V${lane - cut}L${from.x + side * cut} ${lane}H${to.x - side * cut}L${to.x} ${lane + cut}`;
    }
    path += `V${to.y}`;
  }
  tracePath.setAttribute('d', path);
  tracePath.setAttribute('pathLength', '1');
  if (animate) {
    tracePath.classList.remove('drawing');
    tracePath.getBoundingClientRect();
    tracePath.classList.add('drawing');
  }
}

function render({ choose, animate } = {}) {
  const quantity = Number(boards.value);
  const carts = compareCarts(quantity);
  const cheaper = carts.single.total <= carts.split.total ? 'single' : 'split';
  const next = choose ?? cheaper;
  const picks = carts[next].picks;
  const changed = next !== shown;
  shown = next;

  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: 'TRY', currencyDisplay: 'narrowSymbol' });
  const plain = new Intl.NumberFormat(locale, { minimumFractionDigits: 2 });
  rows.forEach((cells, part) => cells.forEach((cell, store) => {
    cell.classList.toggle('picked', picks[part] === store);
    cell.firstElementChild.textContent = plain.format(unitPrices[part][store]);
  }));
  for (const [kind, button] of Object.entries(buttons)) {
    const cart = carts[kind];
    button.setAttribute('aria-pressed', String(kind === shown));
    button.querySelector('strong').textContent = money.format(cart.total);
    button.querySelector('.total-stores').textContent = cart.stores.map((store) => stores[store]).join(', ');
    button.querySelector('.total-shipping').textContent = cart.shipping === 0
      ? (locale === 'tr' ? 'Kargo ücretsiz' : 'Free shipping')
      : locale === 'tr' ? `${money.format(cart.shipping)} kargo dahil` : `incl. ${money.format(cart.shipping)} shipping`;
  }
  const saving = money.format(Math.abs(carts.single.total - carts.split.total));
  $('#boards-value').textContent = String(quantity);
  $('#verdict').textContent = locale === 'tr'
    ? `${quantity} kart için ${cheaper === 'single' ? 'tek mağaza' : 'bölünmüş sepet'} ${saving} daha ucuz.`
    : `For ${quantity} ${quantity === 1 ? 'board' : 'boards'}, ${cheaper === 'single' ? 'a single store' : 'the split cart'} is ${saving} cheaper.`;
  drawTrace(picks, animate || changed);
}

function setLanguage(value) {
  locale = value;
  document.documentElement.lang = value;
  document.title = titles[value];
  for (const [key, turkish, apply] of originals) apply(value === 'en' ? translations[key] : turkish);
  document.querySelectorAll('[data-shot]').forEach((img) => { img.src = `assets/panel-${img.dataset.shot}-${value}.webp`; });
  language.textContent = value === 'en' ? 'TR' : 'EN';
  language.lang = value === 'en' ? 'tr' : 'en';
  language.setAttribute('aria-label', value === 'en' ? 'Türkçeye geç' : 'Switch to English');
}

function savedLanguage() {
  const requested = new URLSearchParams(location.search).get('lang');
  if (requested === 'en' || requested === 'tr') return requested;
  try { return localStorage.getItem('bomtr-site-language') === 'en' ? 'en' : 'tr'; } catch { return 'tr'; }
}

language.hidden = false;
language.addEventListener('click', () => {
  setLanguage(locale === 'tr' ? 'en' : 'tr');
  render({ choose: shown });
  try { localStorage.setItem('bomtr-site-language', locale); } catch { /* Storage can be blocked. */ }
});

$('#boards-control').hidden = false;
boards.addEventListener('input', () => render());
for (const [kind, button] of Object.entries(buttons)) {
  button.disabled = false;
  button.addEventListener('click', () => render({ choose: kind }));
}
new ResizeObserver(() => render({ choose: shown })).observe(matrix);

if (savedLanguage() === 'en') setLanguage('en');
render({ animate: true });
