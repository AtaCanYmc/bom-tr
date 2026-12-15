import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import {
  computeCartScenarios,
  extractSearchProductList,
  fetchJsonWithRetry,
  mapProductToCandidate,
  parseRetryAfterMs,
} from '../src/background/roboApi.ts';
import { extractStoreProduct } from '../src/content/adapters.ts';
import { inferStockFromText, parseTurkishPrice, readJsonLdProduct } from '../src/content/parser.ts';
import {
  DEFAULT_SETTINGS,
  SUPPORTED_LOCALES,
  createSampleBomItems,
  type CandidateEvidence,
  type WorkspaceBomItem,
} from '../src/shared/bom.ts';
import {
  bomItemToSharedComponent,
  candidateToPriceObservation,
  candidateToSharedOffer,
  captureToCandidate,
  captureToSharedOffer,
  normalizeSharedStoreId,
} from '../src/shared/contract.ts';
import {
  CURRENT_WORKSPACE_SCHEMA_VERSION,
  createPersistenceQueue,
  migrateWorkspace,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from '../src/shared/workspaceStorage.ts';
import {
  exportBomAsCsv,
  exportBomAsEasyedaCsv,
  exportBomAsJson,
  exportBomAsKicadCsv,
  exportBomAsMarkdown,
  parseBomCsv,
} from '../src/shared/exporters.ts';
import { t, type I18nKey } from '../src/shared/i18n.ts';
import { STORES, sanitizeHttpUrl, type StoreId } from '../src/shared/stores.ts';
import { parseAndValidateBomJson } from '../src/shared/validator.ts';
import { createDocumentFromHtml } from './domFixture.ts';

test('validates 10-field bom-sourcing schema and rejects extra or invalid fields', () => {
  const sample = createSampleBomItems();
  const valid = parseAndValidateBomJson(JSON.stringify(sample));
  assert.equal(valid.ok, true);
  assert.equal(valid.items.length, sample.length);

  const withExtra = [{ ...sample[0], extra_field: true }];
  const extraRes = parseAndValidateBomJson(JSON.stringify(withExtra));
  assert.equal(extraRes.ok, false);
  assert.ok(extraRes.errors.some((e) => e.field === 'extra_field'));

  const badQty = [{ ...sample[0], quantity: 0 }];
  const qtyRes = parseAndValidateBomJson(JSON.stringify(badQty));
  assert.equal(qtyRes.ok, false);
  assert.ok(qtyRes.errors.some((e) => e.field === 'quantity'));
});

test('exporters emit pure 10-field JSON without workspace candidate pollution', () => {
  const sample = createSampleBomItems();
  const wrapped: WorkspaceBomItem[] = [
    {
      id: 'w1',
      bom: sample[0]!,
      candidates: [
        {
          id: 'c1',
          store: 'robotistan',
          title: 'ESP32 Dev',
          unitPrice: 150,
          currency: 'TRY',
          url: 'https://www.robotistan.com/esp32',
          stockStatus: 'in_stock',
          observedAt: '2026-11-23T07:00:00.000Z',
          source: 'robo-api',
          verifiedByUser: true,
        },
      ],
      selectedCandidateId: 'c1',
      selectionLocked: true,
    },
  ];

  const json = exportBomAsJson(wrapped);
  const revalidated = parseAndValidateBomJson(json);
  assert.equal(revalidated.ok, true);
  assert.equal(Object.keys(JSON.parse(json)[0]).length, 10);

  const md = exportBomAsMarkdown('Test Proje', wrapped);
  assert.match(md, /ESP32-WROOM-32/);
  assert.match(md, /robotistan/);

  const csv = exportBomAsCsv(wrapped);
  assert.ok(csv.startsWith('raw_name,canonical_name,quantity,status,source_files'));
});

test('parses Turkish price formats and stock signals safely', () => {
  assert.equal(parseTurkishPrice('145,50 TL'), 145.5);
  assert.equal(parseTurkishPrice('1.250,00 ₺'), 1250);
  assert.equal(parseTurkishPrice('299.90'), 299.9);
  assert.equal(parseTurkishPrice('stok yok'), null);

  assert.equal(inferStockFromText('https://schema.org/InStock'), 'in_stock');
  assert.equal(inferStockFromText('Tükendi'), 'out_of_stock');
  assert.equal(inferStockFromText(''), 'unknown');
});

test('computes single-store vs split-store totals with shipping rules', () => {
  const now = '2026-11-23T07:00:00.000Z';
  const candidates: Record<string, CandidateEvidence[]> = {
    ESP32: [
      {
        id: 'r1',
        store: 'robotistan',
        title: 'ESP32',
        unitPrice: 200,
        currency: 'TRY',
        url: 'https://www.robotistan.com/esp32',
        stockStatus: 'in_stock',
        observedAt: now,
        source: 'robo-api',
        verifiedByUser: false,
      },
      {
        id: 'd1',
        store: 'direncnet',
        title: 'ESP32',
        unitPrice: 180,
        currency: 'TRY',
        url: 'https://www.direnc.net/esp32',
        stockStatus: 'in_stock',
        observedAt: now,
        source: 'robo-api',
        verifiedByUser: false,
      },
    ],
    BME280: [
      {
        id: 'r2',
        store: 'robotistan',
        title: 'BME280',
        unitPrice: 100,
        currency: 'TRY',
        url: 'https://www.robotistan.com/bme280',
        stockStatus: 'in_stock',
        observedAt: now,
        source: 'robo-api',
        verifiedByUser: false,
      },
      {
        id: 'd2',
        store: 'direncnet',
        title: 'BME280',
        unitPrice: 130,
        currency: 'TRY',
        url: 'https://www.direnc.net/bme280',
        stockStatus: 'in_stock',
        observedAt: now,
        source: 'robo-api',
        verifiedByUser: false,
      },
    ],
  };

  const { singleStore, splitStore } = computeCartScenarios(
    [
      { query: 'ESP32', quantity: 1 },
      { query: 'BME280', quantity: 1 },
    ],
    candidates,
  );

  assert.ok(singleStore);
  assert.ok(splitStore);
  assert.equal(singleStore.coverageCount, 2);
  assert.equal(splitStore.coverageCount, 2);
  // Single store (robotistan: 300 + 34.90 = 334.90) beats split (180 + 29.90 + 100 + 34.90 = 344.80).
  assert.ok(singleStore.grandTotal < splitStore.grandTotal);
});

test('extracts product data from saved HTML fixtures across all 6 Turkish stores', () => {
  const cases: Array<{
    storeId: StoreId;
    titleContains: string;
    price: number;
    stockStatus: string;
    sku: string;
  }> = [
    { storeId: 'robotistan', titleContains: 'ESP32-WROOM-32', price: 249.9, stockStatus: 'in_stock', sku: 'RBT-ESP32-30P' },
    { storeId: 'robolink', titleContains: 'BME280', price: 145.5, stockStatus: 'in_stock', sku: 'RLM-BME280' },
    { storeId: 'robo90', titleContains: 'SG90', price: 89.75, stockStatus: 'low_stock', sku: 'R90-SG90' },
    { storeId: 'direncnet', titleContains: 'AMS1117', price: 12.4, stockStatus: 'in_stock', sku: 'DRN-AMS1117-33' },
    { storeId: 'motorobit', titleContains: 'L298N', price: 118, stockStatus: 'out_of_stock', sku: 'MTB-L298N' },
    { storeId: 'robotsepeti', titleContains: 'Jumper Kablo', price: 64.5, stockStatus: 'out_of_stock', sku: 'RS-JMP-20' },
  ];

  for (const c of cases) {
    const html = readFileSync(join(process.cwd(), 'tests', 'fixtures', `${c.storeId}.html`), 'utf-8');
    const doc = createDocumentFromHtml(html);
    const result = extractStoreProduct(doc, `${STORES[c.storeId].baseUrl}/test-product`, c.storeId);
    assert.equal(result.supported, true, c.storeId);
    assert.equal(result.storeId, c.storeId);
    assert.ok(result.title?.includes(c.titleContains), `${c.storeId} title`);
    assert.equal(result.price, c.price, `${c.storeId} price`);
    assert.equal(result.stockStatus, c.stockStatus, `${c.storeId} stock`);
    assert.equal(result.sku, c.sku, `${c.storeId} sku`);
    assert.equal(result.partial, false, `${c.storeId} partial`);
  }

  // Graceful degradation when page has no matching product selectors.
  const emptyDoc = createDocumentFromHtml('<html lang="tr"><body><p>Kategori</p></body></html>');
  const degraded = extractStoreProduct(emptyDoc, 'https://www.robotistan.com/kategori', 'robotistan');
  assert.equal(degraded.partial, true);
  assert.deepEqual(degraded.missingFields, ['title', 'price', 'stockStatus']);
});

test('imports and exports KiCad and EasyEDA CSV BOM tables into the 10-field contract', () => {
  const kicadCsv = [
    'Reference,Value,Footprint,Qty,Datasheet,Description',
    '"R1, R2",10k,Resistor_SMD:R_0603_1608Metric,2,~,"Pull-up resistor"',
    'U1,ESP32-WROOM-32,RF_Module:ESP32-WROOM-32,1,https://espressif.com/esp32.pdf,"WiFi MCU"',
  ].join('\n');

  const kicadParsed = parseBomCsv(kicadCsv);
  assert.equal(kicadParsed.ok, true);
  assert.equal(kicadParsed.format, 'kicad');
  assert.equal(kicadParsed.items.length, 2);
  assert.equal(kicadParsed.items[0]!.quantity, 2);
  assert.equal(kicadParsed.items[0]!.constraints.footprint, 'Resistor_SMD:R_0603_1608Metric');
  assert.equal(parseAndValidateBomJson(JSON.stringify(kicadParsed.items)).ok, true);

  const easyedaCsv = [
    'ID,Name,Designator,Footprint,Quantity,Manufacturer Part,Manufacturer,Supplier,Supplier Part',
    '1,AMS1117-3.3,U2,SOT-223,3,AMS1117-3.3,AMS,LCSC,C6186',
  ].join('\n');

  const easyParsed = parseBomCsv(easyedaCsv);
  assert.equal(easyParsed.ok, true);
  assert.equal(easyParsed.format, 'easyeda');
  assert.equal(easyParsed.items.length, 1);
  assert.equal(easyParsed.items[0]!.canonical_name, 'AMS1117-3.3');
  assert.equal(easyParsed.items[0]!.constraints.supplier_part, 'C6186');
  assert.equal(parseAndValidateBomJson(JSON.stringify(easyParsed.items)).ok, true);

  const wrapped: WorkspaceBomItem[] = easyParsed.items.map((bom, i) => ({
    id: `w-${i}`,
    bom,
    candidates: [],
    selectedCandidateId: null,
    selectionLocked: false,
  }));
  assert.ok(exportBomAsKicadCsv(wrapped).startsWith('Reference,Value,Footprint,Qty,Datasheet,Description'));
  assert.ok(exportBomAsEasyedaCsv(wrapped).startsWith('ID,Name,Designator,Footprint,Quantity,Manufacturer Part,Supplier Part'));
});

test('applies per-project currency and shipping threshold overrides in cart scenarios', () => {
  const now = '2026-11-23T07:00:00.000Z';
  const candidates: Record<string, CandidateEvidence[]> = {
    ESP32: [
      {
        id: 'r1',
        store: 'robotistan',
        title: 'ESP32',
        unitPrice: 250,
        currency: 'USD',
        url: 'https://www.robotistan.com/esp32',
        stockStatus: 'in_stock',
        observedAt: now,
        source: 'robo-api',
        verifiedByUser: false,
      },
    ],
  };

  const { singleStore } = computeCartScenarios([{ query: 'ESP32', quantity: 2 }], candidates, {
    currency: 'USD',
    freeShippingThreshold: 400,
  });

  assert.ok(singleStore);
  assert.equal(singleStore.currency, 'USD');
  assert.equal(singleStore.shippingTotal, 0);
  assert.equal(singleStore.grandTotal, 500);
});

test('resolves non-empty i18n strings across tr, en, fr, de, es locales', () => {
  const sampleKeys: I18nKey[] = ['tabBom', 'tabCart', 'optimizeCart', 'importTitle', 'languageLabel'];
  assert.deepEqual([...SUPPORTED_LOCALES], ['tr', 'en', 'fr', 'de', 'es']);
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of sampleKeys) {
      const value = t(locale, key);
      assert.ok(value.length > 0, `Missing ${locale}.${key}`);
    }
  }
});

test('sanitizes untrusted URLs and neutralizes CSV formula injection', () => {
  assert.equal(sanitizeHttpUrl('https://www.robotistan.com/esp32'), 'https://www.robotistan.com/esp32');
  assert.equal(sanitizeHttpUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeHttpUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeHttpUrl('file:///etc/passwd'), null);

  const sample = createSampleBomItems();
  const formulaItem: WorkspaceBomItem = {
    id: 'sec-1',
    bom: { ...sample[0]!, raw_name: '=HYPERLINK("http://evil","x")', notes: 'a\\|b' },
    candidates: [],
    selectedCandidateId: null,
    selectionLocked: false,
  };
  const csv = exportBomAsCsv([formulaItem]);
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil"",""x"")"`));

  const md = exportBomAsMarkdown('Test', [formulaItem]);
  assert.ok(md.includes('a\\\\\\|b'));
});

test('BOM-001: parses Turkish thousands/decimal prices and rejects ambiguous formats', () => {
  assert.equal(parseTurkishPrice('1.250 TL'), 1250);
  assert.equal(parseTurkishPrice('1.250'), 1250);
  assert.equal(parseTurkishPrice('1,250'), 1250);
  assert.equal(parseTurkishPrice('1.250,00'), 1250);
  assert.equal(parseTurkishPrice('1,250.00'), 1250);
  assert.equal(parseTurkishPrice('₺1.250,00'), 1250);
  assert.equal(parseTurkishPrice('1.250.000 TL'), 1250000);
  assert.equal(parseTurkishPrice('0.125'), 0.125);
  assert.equal(parseTurkishPrice('0,125'), 0.125);
  assert.equal(parseTurkishPrice('1.250', { locale: 'iso' }), 1.25);

  assert.equal(parseTurkishPrice('-145,50 TL'), null);
  assert.equal(parseTurkishPrice('100 TL - 200 TL'), null);
  assert.equal(parseTurkishPrice('1.2.3'), null);
  assert.equal(parseTurkishPrice('12,34,56'), null);
  assert.equal(parseTurkishPrice('1.2345 TL'), null);
});

test('BOM-002: reads URI @type, nested mainEntity, AggregateOffer, and multi-offer JSON-LD', () => {
  const html = `
    <html><head>
      <script type="application/ld+json">
      {
        "@context": "https://schema.org",
        "@type": "WebPage",
        "mainEntity": {
          "@type": ["Thing", "https://schema.org/Product"],
          "name": "STM32F411 BlackPill",
          "sku": "STM32-BP",
          "offers": {
            "@type": "https://schema.org/AggregateOffer",
            "lowPrice": "180.00",
            "priceCurrency": "TRY",
            "offers": [
              { "@type": "Offer", "price": "180.00", "priceCurrency": "TRY", "availability": "https://schema.org/OutOfStock" },
              { "@type": "Offer", "price": "215.50", "priceCurrency": "TRY", "availability": "https://schema.org/InStock" }
            ]
          }
        }
      }
      </script>
    </head><body></body></html>
  `;
  const doc = createDocumentFromHtml(html);
  const ld = readJsonLdProduct(doc);
  assert.ok(ld);
  assert.equal(ld.title, 'STM32F411 BlackPill');
  assert.equal(ld.sku, 'STM32-BP');
  assert.equal(ld.price, 215.5);
  assert.equal(ld.currency, 'TRY');
  assert.equal(ld.stockStatus, 'in_stock');
});

test('BOM-003: distinguishes verified DOM control / JSON-LD stock from inferred DOM text and flags price conflicts', () => {
  const disabledBtnHtml = `
    <html><body>
      <h1 class="product-name">ESP32-S3 DevKit</h1>
      <span class="product-price">1.250 TL</span>
      <button id="addToCartBtn" disabled>Sepete Ekle</button>
    </body></html>
  `;
  const disabledRes = extractStoreProduct(
    createDocumentFromHtml(disabledBtnHtml),
    'https://www.robotistan.com/esp32-s3',
    'robotistan',
  );
  assert.equal(disabledRes.price, 1250);
  assert.equal(disabledRes.stockStatus, 'out_of_stock');
  assert.equal(disabledRes.stockEvidence?.source, 'dom-control');
  assert.equal(disabledRes.stockEvidence?.confidence, 'verified');

  const conflictHtml = `
    <html><head>
      <script type="application/ld+json">
        {"@type":"Product","name":"ESP32","offers":{"price":"250.00","priceCurrency":"TRY","availability":"https://schema.org/InStock"}}
      </script>
    </head><body>
      <span class="product-price">320,00 TL</span>
    </body></html>
  `;
  const conflictRes = extractStoreProduct(
    createDocumentFromHtml(conflictHtml),
    'https://www.robotistan.com/esp32',
    'robotistan',
  );
  assert.equal(conflictRes.price, 250);
  assert.equal(conflictRes.stockEvidence?.source, 'json-ld');
  assert.equal(conflictRes.stockEvidence?.confidence, 'verified');
  assert.ok(conflictRes.priceConflict);
  assert.ok(conflictRes.warning?.includes('Fiyat çelişkisi'));
});

test('BOM-004 & BOM-005: migrates legacy v1 workspace, rejects corrupt/future schemas, and serializes writes', async () => {
  const sample = createSampleBomItems();
  const legacyV1 = {
    projects: [
      {
        id: 'p1',
        name: 'Eski Proje',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        items: [
          {
            id: 'i1',
            bom: sample[0]!,
            candidates: [],
            selectedCandidateId: null,
            selectionLocked: false,
          },
        ],
      },
    ],
    activeProjectId: 'missing-id',
    settings: { locale: 'en', batchTabDelayMs: 99999 },
  };

  const migrated = migrateWorkspace(legacyV1);
  assert.equal(migrated.ok, true);
  if (migrated.ok) {
    assert.equal(migrated.migratedFrom, 1);
    assert.equal(migrated.workspace.schemaVersion, CURRENT_WORKSPACE_SCHEMA_VERSION);
    assert.equal(migrated.workspace.activeProjectId, 'p1');
    assert.equal(migrated.workspace.settings.locale, 'en');
    assert.equal(migrated.workspace.settings.batchTabDelayMs, 2000);
    assert.equal(migrated.workspace.settings.apiBaseUrl, DEFAULT_SETTINGS.apiBaseUrl);
  }

  assert.equal(migrateWorkspace({ schemaVersion: 99, projects: legacyV1.projects }).ok, false);
  assert.equal(migrateWorkspace('corrupt').ok, false);

  const written: number[] = [];
  const errors: unknown[] = [];
  const queue = createPersistenceQueue<number>(
    async (value) => {
      await new Promise((r) => setTimeout(r, 5));
      if (value === -1) throw new Error('disk full');
      written.push(value);
    },
    (err) => errors.push(err),
  );

  void queue.enqueue(1);
  void queue.enqueue(2);
  void queue.enqueue(3);
  await queue.flush();
  // First write starts immediately (1), intermediate (2) coalesces into latest (3).
  assert.deepEqual(written, [1, 3]);

  await queue.enqueue(-1);
  assert.equal(errors.length, 1);
});

test('BOM-006: validates robo-api search payloads, rejects bad prices, and preserves server observed_at', () => {
  assert.throws(() => extractSearchProductList({ raw: '<html>502</html>' }));
  assert.throws(() => extractSearchProductList('not-an-object'));
  assert.equal(extractSearchProductList({ products: [{ title: 'A' }] }).length, 1);

  const fetchedAt = '2026-12-15T15:00:00.000Z';
  const serverObserved = '2026-12-15T12:30:00.000Z';

  const valid = mapProductToCandidate(
    {
      title: 'BME280',
      url: 'https://www.robotistan.com/bme280',
      store: 'robotistan',
      price: 145.5,
      currency: 'TRY',
      in_stock: true,
      observed_at: serverObserved,
    },
    fetchedAt,
  );
  assert.ok(valid);
  assert.equal(valid.unitPrice, 145.5);
  assert.equal(valid.observedAt, serverObserved);
  assert.equal(valid.fetchedAt, fetchedAt);
  assert.equal(valid.stockEvidence?.confidence, 'verified');

  const badPrice = mapProductToCandidate(
    {
      title: 'BME280',
      url: 'https://www.robotistan.com/bme280',
      store: 'robotistan',
      price: -50,
    },
    fetchedAt,
  );
  assert.ok(badPrice);
  assert.equal(badPrice.unitPrice, null);
  assert.equal(badPrice.stockStatus, 'unknown');
});

test('BOM-007: serializes and restores workspace JSON backups safely', () => {
  const sample = createSampleBomItems();
  const backupJson = serializeWorkspaceBackup({
    projects: [
      {
        id: 'p-backup',
        name: 'Yedek Proje',
        createdAt: '2026-12-15T00:00:00.000Z',
        updatedAt: '2026-12-15T00:00:00.000Z',
        items: [
          {
            id: 'w-1',
            bom: sample[0]!,
            candidates: [],
            selectedCandidateId: null,
            selectionLocked: false,
          },
        ],
      },
    ],
    activeProjectId: 'p-backup',
    settings: { ...DEFAULT_SETTINGS, locale: 'de' },
  });

  const restored = parseWorkspaceBackup(backupJson);
  assert.equal(restored.ok, true);
  if (restored.ok) {
    assert.equal(restored.workspace.projects[0]!.name, 'Yedek Proje');
    assert.equal(restored.workspace.settings.locale, 'de');
  }

  assert.equal(parseWorkspaceBackup('{bad json').ok, false);
  assert.equal(parseWorkspaceBackup(JSON.stringify({ format: 'other-app', projects: [] })).ok, false);
});

test('v0.3.0: retries 429/5xx with Retry-After and exponential backoff, skips 400', async () => {
  assert.equal(parseRetryAfterMs('2'), 2000);
  assert.equal(parseRetryAfterMs('999'), 999000);
  assert.equal(parseRetryAfterMs('invalid'), null);

  let attempts = 0;
  const delays: number[] = [];
  const mockFetch = (async () => {
    attempts += 1;
    if (attempts === 1) {
      return new Response('rate limited', { status: 429, headers: { 'retry-after': '1' } });
    }
    if (attempts === 2) {
      return new Response('unavailable', { status: 503 });
    }
    return new Response(JSON.stringify({ products: [{ title: 'ESP32' }] }), { status: 200 });
  }) as unknown as typeof fetch;

  const okRes = await fetchJsonWithRetry(
    'http://127.0.0.1:8000/api/v1/search',
    { method: 'GET' },
    5000,
    {
      maxRetries: 2,
      baseDelayMs: 200,
      fetchImpl: mockFetch,
      sleepImpl: async (ms) => {
        delays.push(ms);
      },
    },
  );
  assert.equal(okRes.status, 200);
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [1000, 400]);

  let badReqAttempts = 0;
  const badFetch = (async () => {
    badReqAttempts += 1;
    return new Response('bad request', { status: 400 });
  }) as unknown as typeof fetch;

  const badRes = await fetchJsonWithRetry(
    'http://127.0.0.1:8000/api/v1/search',
    { method: 'GET' },
    5000,
    { maxRetries: 2, fetchImpl: badFetch, sleepImpl: async () => {} },
  );
  assert.equal(badRes.status, 400);
  assert.equal(badReqAttempts, 1);
});

test('v0.3.0: normalizes the upstream Component, Offer and PriceObservation fields', () => {
  assert.equal(normalizeSharedStoreId('Özdisan'), 'ozdisan');
  assert.equal(normalizeSharedStoreId('Direnç.net'), 'direncnet');

  const sample = createSampleBomItems()[0]!;
  const component = bomItemToSharedComponent({
    ...sample,
    constraints: { manufacturer: 'Espressif', mpn: 'ESP32-WROOM-32', package: 'Module', voltage_v: 3.3 },
  });
  assert.equal(component.manufacturer, 'Espressif');
  assert.equal(component.mpn, 'ESP32-WROOM-32');
  assert.equal(component.package, 'Module');
  assert.equal(component.specifications.voltage_v, 3.3);

  const html = `
    <html><body>
      <script type="application/ld+json">
        {"@type":"Product","name":"ESP32-WROOM-32","sku":"store-123","mpn":"ESP32-WROOM-32","manufacturer":{"name":"Espressif"}}
      </script>
      <h1 class="product-name">ESP32-WROOM-32</h1>
      <span class="product-price">249,90 TL</span>
      <button id="addToCartBtn">Sepete Ekle</button>
    </body></html>
  `;
  const capture = extractStoreProduct(
    createDocumentFromHtml(html),
    'https://www.robotistan.com/esp32',
    'robotistan',
  );
  assert.equal(capture.mpn, 'ESP32-WROOM-32');
  assert.equal(capture.manufacturer, 'Espressif');
  const offer = captureToSharedOffer(capture);
  assert.ok(offer);
  assert.equal(offer.store_id, 'robotistan');
  assert.equal(offer.price, 249.9);
  assert.equal(offer.external_product_id, 'store-123');
  assert.equal(captureToCandidate({ ...capture, title: null, partial: true })?.unitPrice, 249.9);

  const cand: CandidateEvidence = {
    id: 'ozdisan:https://www.ozdisan.com/esp32',
    store: 'ozdisan',
    title: 'ESP32-WROOM-32',
    unitPrice: 210,
    currency: 'TRY',
    url: 'https://www.ozdisan.com/esp32',
    stockStatus: 'in_stock',
    observedAt: '2026-12-15T10:00:00.000Z',
    source: 'robo-api',
    verifiedByUser: false,
  };
  const shared = candidateToSharedOffer({
    ...cand,
    url: 'http://ozdisan.com/esp32/#stock',
    stockStatus: 'low_stock',
  });
  assert.ok(shared);
  assert.equal(shared.product_url, 'https://www.ozdisan.com/esp32');
  assert.equal(shared.observed_at, Date.parse(cand.observedAt) / 1000);
  const observation = candidateToPriceObservation(shared, 'partial', false);
  assert.equal(observation.source, 'bom_tr');
  assert.equal(observation.match_type, 'probable');
  assert.equal(observation.stock_status, 'in_stock');
  assert.equal(observation.confidence, null);
  assert.equal(candidateToPriceObservation(shared, 'exact', true).confidence, 1);
  assert.equal(candidateToSharedOffer({ ...cand, url: 'https://other.example/esp32' }), null);
});
