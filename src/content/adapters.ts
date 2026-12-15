import type { PageCaptureResult, StockEvidence, StockStatus } from '../shared/bom';
import { STORES, type StoreId } from '../shared/stores.ts';
import { inferStockFromText, parseTurkishPrice, readJsonLdProduct } from './parser.ts';

export interface StoreDomAdapter {
  storeId: StoreId;
  titleSelectors: string[];
  priceSelectors: string[];
  stockSelectors: string[];
  skuSelectors: string[];
}

// Each store adapter isolates its CSS selectors; missing matches yield partial flags, never guesses.
const STORE_ADAPTERS: Record<StoreId, StoreDomAdapter> = {
  robotistan: {
    storeId: 'robotistan',
    titleSelectors: ['h1#product-title', 'h1.product-name', 'h1'],
    priceSelectors: ['.product-price', '.product-current-price', '[itemprop="price"]'],
    stockSelectors: ['#addToCartBtn', '.add-to-cart-button', '.out-of-stock', '.stock-status'],
    skuSelectors: ['.product-code', '[itemprop="sku"]'],
  },
  robolink: {
    storeId: 'robolink',
    titleSelectors: ['h1.product-title', 'h1#productName', 'h1'],
    priceSelectors: ['.product-price', '.product-price-not-discounted', '[itemprop="price"]'],
    stockSelectors: ['#addCartBtn', '.add-to-cart', '.out-of-stock-text'],
    skuSelectors: ['.product-sku', '[itemprop="sku"]'],
  },
  robo90: {
    storeId: 'robo90',
    titleSelectors: ['h1.product-name', 'h1.product-title', 'h1'],
    priceSelectors: ['.product-price', '.current-price', '[itemprop="price"]'],
    stockSelectors: ['.add-to-cart', '#addCartBtn', '.stock-warning'],
    skuSelectors: ['.product-code', '[itemprop="sku"]'],
  },
  direncnet: {
    storeId: 'direncnet',
    titleSelectors: ['h1#productName', 'h1.product-name', 'h1'],
    priceSelectors: ['.product-price', '.product-price-kdvsiz', '[itemprop="price"]'],
    stockSelectors: ['#addCartBtn', '.add-to-cart', '.out-of-stock'],
    skuSelectors: ['.product-code', '#productCode', '[itemprop="sku"]'],
  },
  motorobit: {
    storeId: 'motorobit',
    titleSelectors: ['h1.product-title', 'h1.product-name', 'h1'],
    priceSelectors: ['.product-price', '.price-sales', '[itemprop="price"]'],
    stockSelectors: ['#addToCartBtn', '.add-to-cart', '.stock-out'],
    skuSelectors: ['.product-code', '[itemprop="sku"]'],
  },
  robotsepeti: {
    storeId: 'robotsepeti',
    titleSelectors: ['h1.product-title', 'h1#productName', 'h1'],
    priceSelectors: ['.product-price', '.indirimli-fiyat', '[itemprop="price"]'],
    stockSelectors: ['#addCartBtn', '.sepete-ekle', '.tukendi'],
    skuSelectors: ['.product-code', '[itemprop="sku"]'],
  },
};

function firstSelectorText(doc: Document, selectors: string[]): string | null {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    if (!el) continue;
    const contentAttr = el.getAttribute('content');
    const text = (contentAttr ?? el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text) return text;
  }
  return null;
}

function isElementDisabled(el: Element): boolean {
  if (el.getAttribute('disabled') !== null) return true;
  if (el.getAttribute('aria-disabled')?.toLowerCase() === 'true') return true;
  const cls = el.getAttribute('class') ?? '';
  return /\b(?:disabled|is-disabled|btn-disabled)\b/i.test(cls);
}

function readDomStockSignal(
  doc: Document,
  selectors: string[],
): { text: string | null; disabled: boolean; selector: string | null } {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    if (!el) continue;
    const disabled = isElementDisabled(el);
    const contentAttr = el.getAttribute('content');
    const text = (contentAttr ?? el.textContent ?? '').replace(/\s+/g, ' ').trim() || null;
    if (disabled || text) {
      return { text, disabled, selector };
    }
  }
  return { text: null, disabled: false, selector: null };
}

export function extractStoreProduct(
  doc: Document,
  url: string,
  storeId: StoreId,
): PageCaptureResult {
  const adapter = STORE_ADAPTERS[storeId];
  const store = STORES[storeId];
  const observedAt = new Date().toISOString();
  const ld = readJsonLdProduct(doc);

  const title =
    ld?.title ??
    firstSelectorText(doc, adapter.titleSelectors) ??
    doc.querySelector('meta[property="og:title"]')?.getAttribute('content')?.trim() ??
    null;

  const rawPriceText =
    firstSelectorText(doc, adapter.priceSelectors) ??
    doc.querySelector('meta[property="product:price:amount"]')?.getAttribute('content')?.trim() ??
    null;

  const domPrice = parseTurkishPrice(rawPriceText);
  const price = ld?.price ?? domPrice;
  const priceConflict =
    ld?.price !== null &&
    ld?.price !== undefined &&
    domPrice !== null &&
    Math.abs(ld.price - domPrice) / Math.max(ld.price, domPrice) > 0.01
      ? `JSON-LD (${ld.price.toFixed(2)}) ≠ DOM (${domPrice.toFixed(2)})`
      : undefined;

  const currency =
    ld?.currency ??
    doc.querySelector('meta[property="product:price:currency"]')?.getAttribute('content')?.trim() ??
    'TRY';

  const domStock = readDomStockSignal(doc, adapter.stockSelectors);
  let stockEvidence: StockEvidence;
  if (ld?.stockStatus && ld.stockStatus !== 'unknown') {
    stockEvidence = {
      status: ld.stockStatus,
      source: 'json-ld',
      confidence: 'verified',
      signal: ld.availabilitySignal ?? undefined,
      observedAt,
    };
  } else if (domStock.disabled) {
    stockEvidence = {
      status: 'out_of_stock',
      source: 'dom-control',
      confidence: 'verified',
      signal: `${domStock.selector ?? 'control'}[disabled]`,
      observedAt,
    };
  } else {
    const inferred: StockStatus = inferStockFromText(domStock.text);
    stockEvidence = {
      status: inferred,
      source: inferred === 'unknown' ? 'unknown' : 'dom-text',
      confidence: inferred === 'unknown' ? 'unknown' : 'inferred',
      signal: domStock.text ?? undefined,
      observedAt,
    };
  }
  const stockStatus: StockStatus = stockEvidence.status;

  const sku = ld?.sku ?? firstSelectorText(doc, adapter.skuSelectors);

  const missingFields: string[] = [];
  if (!title) missingFields.push('title');
  if (price === null) missingFields.push('price');
  if (stockStatus === 'unknown') missingFields.push('stockStatus');

  const warnings: string[] = [];
  if (missingFields.length > 0) {
    warnings.push(`Eksik alanlar (${missingFields.join(', ')}); ürün sayfasında olduğundan emin olun.`);
  }
  if (priceConflict) {
    warnings.push(`Fiyat çelişkisi algılandı: ${priceConflict}.`);
  }

  return {
    supported: true,
    storeId,
    storeName: store.name,
    url,
    title,
    price,
    currency,
    formattedPrice: price !== null ? `${price.toFixed(2)} ${currency}` : rawPriceText,
    stockStatus,
    stockEvidence,
    priceConflict,
    sku,
    mpn: ld?.mpn ?? undefined,
    manufacturer: ld?.manufacturer ?? undefined,
    observedAt,
    partial: missingFields.length > 0,
    missingFields,
    warning: warnings.length > 0 ? warnings.join(' ') : undefined,
  };
}
