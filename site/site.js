'use strict';

const translations = {
  skip: 'Skip to main content',
  navDemo: 'Side panel', navStores: 'Stores', navInstall: 'Install',
  platform: 'Chrome side panel', heroTitle: 'From parts to purchase.',
  heroDesc: 'Manage your bill of materials, collect prices and stock from Turkish electronics stores, and compare carts with shipping included.',
  installChrome: 'Add to Chrome', watch: 'Watch the demo', metaLocal: 'Local project storage',
  exampleData: 'Sample data', exampleProject: 'ESP32 sensor project', capture: 'Capture', cart: 'Compare carts',
  bomList: 'Bill of materials', threeItems: '3 items', devBoard: 'Development board',
  sensor: 'Pressure and temperature sensor', wire: 'Female-to-male jumper wire kit',
  capturedProduct: 'Captured product', inStock: 'In stock',
  approved: 'Match approved', approveOffer: 'Approve match',
  captureNote: 'Read the title, price, stock and product code from the product page.',
  cartTotal: 'Total with shipping', oneStore: 'Single store', splitStore: 'Split cart',
  cartNote: 'Calculated with sample prices and shipping rates.',
  storesTitle: 'Supported stores', workflowTitle: 'From your BOM file to a purchase plan.',
  workflowImport: 'Import your list',
  workflowImportDesc: 'Start with bom-sourcing JSON, KiCad CSV or EasyEDA CSV.',
  workflowCapture: 'Verify products',
  workflowCaptureDesc: 'Read price and stock from a store page, then approve the matching offer on the BOM item.',
  workflowCompare: 'Compare carts',
  workflowCompareDesc: 'Use robo-api to search and compare single-store and split carts with shipping included. Open store search links when offline.',
  copy: 'Copy', installTitle: 'Install bomTR',
  installDesc: 'Add it to Chrome, then select the bomTR toolbar icon to open the side panel.',
  manualTitle: 'Install from a ZIP', download: 'Download the latest ZIP', unzip: ' and extract it.',
  openExtensions: 'Open ', developerMode: 'and enable Developer mode.', loadUnpacked: 'Choose Load unpacked and select the extracted folder.',
  docs: 'Documentation', privacy: 'Privacy', issues: 'Report an issue',
};

const language = document.querySelector('#language');
const copyButton = document.querySelector('#copy-json');
const copyStatus = document.querySelector('#copy-status');
const tablist = document.querySelector('.preview-tabs');
const tabs = [...tablist.querySelectorAll('button')];
const copyElements = [...document.querySelectorAll('[data-copy]')].map((element) => [
  element, element.dataset.copy, element.textContent,
]);
let locale = 'tr';

function setLanguage(value) {
  locale = value;
  document.documentElement.lang = value;
  document.title = value === 'en' ? 'bomTR | Electronics sourcing in Chrome' : 'bomTR | Elektronik tedarik için Chrome yan paneli';
  for (const [element, key, turkish] of copyElements) {
    element.textContent = value === 'en' ? translations[key] : turkish;
  }
  language.textContent = value === 'en' ? 'TR' : 'EN';
  language.setAttribute('aria-label', value === 'en' ? 'Türkçeye geç' : 'Switch to English');
  tablist.setAttribute('aria-label', value === 'en' ? 'Side panel preview' : 'Yan panel önizlemesi');
  document.querySelector('.header-nav').setAttribute('aria-label', value === 'en' ? 'Page links' : 'Sayfa bağlantıları');
  document.querySelector('.site-footer nav').setAttribute('aria-label', value === 'en' ? 'Project links' : 'Proje bağlantıları');
  const price = new Intl.NumberFormat(value, { style: 'currency', currency: 'TRY' });
  document.querySelectorAll('[data-price]').forEach((element) => {
    element.textContent = price.format(Number(element.dataset.price));
  });
  copyStatus.textContent = '';
}

function selectTab(selected) {
  tabs.forEach((tab) => {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  });
}

tablist.hidden = false;
tablist.setAttribute('role', 'tablist');
tabs.forEach((tab) => {
  const panel = document.getElementById(tab.getAttribute('aria-controls'));
  tab.setAttribute('role', 'tab');
  panel.setAttribute('role', 'tabpanel');
  panel.setAttribute('aria-labelledby', tab.id);
  panel.tabIndex = 0;
  tab.addEventListener('click', () => selectTab(tab));
});
tablist.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const index = tabs.indexOf(event.target);
  if (index < 0) return;
  const next = {
    ArrowLeft: (index - 1 + tabs.length) % tabs.length,
    ArrowRight: (index + 1) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  }[event.key];
  if (next === undefined) return;
  event.preventDefault();
  selectTab(tabs[next]);
  tabs[next].focus();
});
selectTab(tabs[0]);

const approveOffer = document.querySelector('#approve-offer');
const approval = document.querySelector('#demo-approval');
approveOffer.hidden = false;
approveOffer.addEventListener('click', () => {
  const approved = approveOffer.getAttribute('aria-pressed') !== 'true';
  approveOffer.setAttribute('aria-pressed', String(approved));
  approval.hidden = !approved;
});

language.hidden = false;
language.addEventListener('click', () => {
  setLanguage(locale === 'tr' ? 'en' : 'tr');
  try { localStorage.setItem('bomtr-site-language', locale); } catch { /* Storage can be blocked. */ }
});

if (navigator.clipboard?.writeText) {
  copyButton.hidden = false;
  copyButton.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(document.querySelector('#sample-json').textContent);
      copyStatus.textContent = locale === 'tr' ? 'JSON kopyalandı.' : 'JSON copied.';
    } catch {
      copyStatus.textContent = locale === 'tr' ? 'Kopyalanamadı. JSON’u seçip kopyalayabilirsiniz.' : 'Copy failed. You can select and copy the JSON.';
    }
  });
}
try {
  if (localStorage.getItem('bomtr-site-language') === 'en') setLanguage('en');
} catch { /* Turkish stays available when storage is blocked. */ }
