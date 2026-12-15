import type { StockStatus } from '../shared/bom';

const MAX_REASONABLE_PRICE = 10_000_000;

export interface ParsePriceOptions {
  locale?: 'tr' | 'iso';
}

function hasTurkishCurrencyMarker(raw: string): boolean {
  return /(?:₺|\btl\b|\btry\b)/i.test(raw);
}

export function parseTurkishPrice(
  raw: string | null | undefined,
  options?: ParsePriceOptions,
): number | null {
  if (!raw) return null;
  if (/-\s*\d/.test(raw)) return null;

  const tokens = raw.match(/\d+(?:[.,]\d+)*/g);
  if (!tokens || tokens.length !== 1) return null;
  const cleaned = tokens[0]!;

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  const isIso = options?.locale === 'iso' && !hasTurkishCurrencyMarker(raw);

  let normalized: string | null = cleaned;
  if (hasComma && hasDot) {
    const lastComma = cleaned.lastIndexOf(',');
    const lastDot = cleaned.lastIndexOf('.');
    if (lastComma > lastDot) {
      const intPart = cleaned.slice(0, lastComma);
      const fracPart = cleaned.slice(lastComma + 1);
      normalized =
        /^[1-9]\d{0,2}(?:\.\d{3})+$/.test(intPart) && /^\d{1,2}$/.test(fracPart)
          ? `${intPart.replace(/\./g, '')}.${fracPart}`
          : null;
    } else {
      const intPart = cleaned.slice(0, lastDot);
      const fracPart = cleaned.slice(lastDot + 1);
      normalized =
        /^[1-9]\d{0,2}(?:,\d{3})+$/.test(intPart) && /^\d{1,2}$/.test(fracPart)
          ? `${intPart.replace(/,/g, '')}.${fracPart}`
          : null;
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length === 2) {
      const [intPart, fracPart] = parts as [string, string];
      if (fracPart.length === 1 || fracPart.length === 2) {
        normalized = `${intPart}.${fracPart}`;
      } else if (fracPart.length === 3) {
        if (intPart === '0') {
          normalized = `0.${fracPart}`;
        } else if (/^[1-9]\d{0,2}$/.test(intPart)) {
          normalized = `${intPart}${fracPart}`;
        } else {
          normalized = null;
        }
      } else {
        normalized = null;
      }
    } else {
      normalized = /^[1-9]\d{0,2}(?:,\d{3})+$/.test(cleaned)
        ? cleaned.replace(/,/g, '')
        : null;
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length === 2) {
      const [intPart, fracPart] = parts as [string, string];
      if (fracPart.length === 1 || fracPart.length === 2) {
        normalized = `${intPart}.${fracPart}`;
      } else if (fracPart.length === 3) {
        if (intPart === '0' || isIso) {
          normalized = `${intPart}.${fracPart}`;
        } else if (/^[1-9]\d{0,2}$/.test(intPart)) {
          normalized = `${intPart}${fracPart}`;
        } else {
          normalized = null;
        }
      } else if (isIso) {
        normalized = `${intPart}.${fracPart}`;
      } else {
        normalized = null;
      }
    } else {
      normalized = /^[1-9]\d{0,2}(?:\.\d{3})+$/.test(cleaned)
        ? cleaned.replace(/\./g, '')
        : null;
    }
  }

  if (!normalized) return null;
  const parsed = Number.parseFloat(normalized);
  return Number.isFinite(parsed) && parsed > 0 && parsed < MAX_REASONABLE_PRICE ? parsed : null;
}

export function inferStockFromText(raw: string | null | undefined): StockStatus {
  if (!raw) return 'unknown';
  const text = raw.toLowerCase();
  if (
    text.includes('outofstock') ||
    text.includes('soldout') ||
    text.includes('discontinued') ||
    text.includes('tükendi') ||
    text.includes('stokta yok') ||
    text.includes('stok yok') ||
    text.includes('temin edilemiyor')
  ) {
    return 'out_of_stock';
  }
  if (text.includes('limitedavailability') || text.includes('son ') || text.includes('az kaldı')) {
    return 'low_stock';
  }
  if (
    text.includes('instock') ||
    text.includes('onlineonly') ||
    text.includes('stokta') ||
    text.includes('sepete ekle') ||
    text.includes('hemen al')
  ) {
    return 'in_stock';
  }
  return 'unknown';
}

export interface JsonLdProduct {
  title: string | null;
  price: number | null;
  currency: string | null;
  stockStatus: StockStatus;
  availabilitySignal: string | null;
  sku: string | null;
  mpn: string | null;
  manufacturer: string | null;
}

function normalizeSchemaType(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed
    .replace(/^https?:\/\/(?:www\.)?schema\.org\//i, '')
    .replace(/^schema:/i, '')
    .toLowerCase();
}

function hasSchemaType(typeField: unknown, expected: string): boolean {
  const target = expected.toLowerCase();
  if (Array.isArray(typeField)) {
    return typeField.some((entry) => normalizeSchemaType(entry) === target);
  }
  return normalizeSchemaType(typeField) === target;
}

function findProductNode(node: unknown, depth = 0): Record<string, unknown> | null {
  if (depth > 12 || node === null || node === undefined) return null;
  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = findProductNode(entry, depth + 1);
      if (found) return found;
    }
    return null;
  }
  if (typeof node !== 'object') return null;

  const obj = node as Record<string, unknown>;
  if (hasSchemaType(obj['@type'], 'Product')) return obj;

  if (Array.isArray(obj['@graph'])) {
    const graphMatch = findProductNode(obj['@graph'], depth + 1);
    if (graphMatch) return graphMatch;
  }

  for (const [key, value] of Object.entries(obj)) {
    if (key === '@graph' || key === '@context' || key === '@type') continue;
    if (value && typeof value === 'object') {
      const nested = findProductNode(value, depth + 1);
      if (nested) return nested;
    }
  }
  return null;
}

interface ParsedOffer {
  price: number | null;
  currency: string | null;
  stockStatus: StockStatus;
  availabilitySignal: string | null;
}

function parseOfferPrice(offer: Record<string, unknown>): number | null {
  const candidates = [offer.price, offer.lowPrice, offer.highPrice];
  for (const rawPrice of candidates) {
    if (typeof rawPrice === 'number') {
      if (Number.isFinite(rawPrice) && rawPrice > 0 && rawPrice < MAX_REASONABLE_PRICE) {
        return rawPrice;
      }
      continue;
    }
    if (typeof rawPrice === 'string') {
      const parsed = parseTurkishPrice(rawPrice, { locale: 'iso' });
      if (parsed !== null) return parsed;
    }
  }
  return null;
}

function collectOffers(rawOffers: unknown, depth = 0): ParsedOffer[] {
  if (depth > 6 || !rawOffers) return [];
  if (Array.isArray(rawOffers)) {
    return rawOffers.flatMap((entry) => collectOffers(entry, depth + 1));
  }
  if (typeof rawOffers !== 'object') return [];

  const obj = rawOffers as Record<string, unknown>;
  const nested = obj.offers ? collectOffers(obj.offers, depth + 1) : [];

  const availabilitySignal =
    typeof obj.availability === 'string' ? obj.availability.trim() : null;
  const selfOffer: ParsedOffer = {
    price: parseOfferPrice(obj),
    currency: typeof obj.priceCurrency === 'string' ? obj.priceCurrency.trim().toUpperCase() : null,
    stockStatus: inferStockFromText(availabilitySignal),
    availabilitySignal,
  };

  if (hasSchemaType(obj['@type'], 'AggregateOffer') && nested.length > 0) {
    // Prefer concrete nested offers when available, keeping AggregateOffer summary as fallback.
    return [...nested, selfOffer];
  }

  return nested.length > 0 ? [selfOffer, ...nested] : [selfOffer];
}

function scoreOffer(offer: ParsedOffer): number {
  let score = 0;
  if (offer.price !== null) score += 100;
  if (offer.stockStatus === 'in_stock') score += 40;
  else if (offer.stockStatus === 'low_stock') score += 30;
  else if (offer.stockStatus === 'unknown') score += 10;
  if (offer.currency === 'TRY' || offer.currency === 'TL') score += 5;
  return score;
}

function selectBestOffer(rawOffers: unknown): ParsedOffer | null {
  const offers = collectOffers(rawOffers);
  if (offers.length === 0) return null;

  return offers.reduce((best, current) => {
    const bestScore = scoreOffer(best);
    const currentScore = scoreOffer(current);
    if (currentScore !== bestScore) {
      return currentScore > bestScore ? current : best;
    }
    if (best.price !== null && current.price !== null && current.price < best.price) {
      return current;
    }
    return best;
  });
}

export function readJsonLdProduct(doc: Document): JsonLdProduct | null {
  const scripts = doc.querySelectorAll('script[type="application/ld+json"]');
  for (const script of scripts) {
    const raw = script.textContent?.trim();
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      const product = findProductNode(parsed);
      if (!product) continue;

      const bestOffer = selectBestOffer(product.offers);
      const manufacturer = typeof product.manufacturer === 'object' && product.manufacturer !== null &&
        'name' in product.manufacturer ? product.manufacturer.name : product.manufacturer;

      return {
        title: typeof product.name === 'string' ? product.name.trim() : null,
        price: bestOffer?.price ?? null,
        currency: bestOffer?.currency ?? null,
        stockStatus: bestOffer?.stockStatus ?? 'unknown',
        availabilitySignal: bestOffer?.availabilitySignal ?? null,
        sku: typeof product.sku === 'string' ? product.sku.trim() || null : null,
        mpn: typeof product.mpn === 'string' ? product.mpn.trim() || null : null,
        manufacturer: typeof manufacturer === 'string' ? manufacturer.trim() || null : null,
      };
    } catch {
      // Ignore malformed JSON-LD blocks on store pages.
    }
  }
  return null;
}
