import type { BomItem, CandidateEvidence, MatchConfidence, PageCaptureResult, StockStatus } from './bom.ts';
import { normalizeStoreId, sanitizeHttpUrl, STORES, type StoreId } from './stores.ts';

export type SharedStoreId = StoreId | 'ozdisan';
export type WatchStoreId = Exclude<SharedStoreId, 'robotsepeti'>;
type SharedStockStatus = 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown';
type MatchType = 'exact' | 'probable' | 'ambiguous' | 'different';
type ObservationSource = 'server_poll' | 'bom_tr' | 'sdk' | 'cli' | 'manual';

// Wire fields from robo-market-search's CanonicalOffer, before a server ID is assigned.
export interface Offer {
  store_id: SharedStoreId;
  product_url: string;
  title: string;
  external_product_id?: string;
  price: number | null;
  currency: string;
  stock_status: SharedStockStatus;
  in_stock: boolean | null;
  observed_at: number;
}

export interface RecordObservationRequest {
  price: number | null;
  currency: string;
  stock_status: SharedStockStatus;
  in_stock: boolean | null;
  observed_at: number;
  source: ObservationSource;
  match_type: MatchType | null;
  confidence: number | null;
}

export interface PriceObservation extends RecordObservationRequest {
  offer_id: number;
}

export interface WatchOfferRequest {
  store: WatchStoreId;
  url: string;
  title: string;
  query: string;
}

// A draft identity uses canonical fields. The matching engine assigns its identifier.
export interface Component {
  mpn?: string;
  manufacturer?: string;
  package?: string;
  footprint?: string;
  specifications: Record<string, number>;
}

export function bomItemToSharedComponent(item: BomItem): Component {
  const readText = (key: string) => {
    const value = item.constraints[key];
    return typeof value === 'string' ? value.trim() || undefined : undefined;
  };
  const specifications: Component['specifications'] = {};
  for (const key of ['resistance_ohm', 'capacitance_f', 'voltage_v', 'current_a', 'tolerance_percent']) {
    const value = item.constraints[key];
    if (typeof value === 'number' && Number.isFinite(value)) specifications[key] = value;
  }
  return {
    mpn: readText('mpn')?.toUpperCase(),
    manufacturer: readText('manufacturer'),
    package: readText('package'),
    footprint: readText('footprint'),
    specifications,
  };
}

export function normalizeSharedStoreId(raw: string): SharedStoreId | null {
  const key = raw.trim().toLowerCase();
  if (['ozdisan', 'özdisan', 'ozdisan.com', 'www.ozdisan.com'].includes(key)) return 'ozdisan';
  return normalizeStoreId(key);
}

export function normalizeOfferUrl(store: SharedStoreId, value: string): string | null {
  const safeUrl = sanitizeHttpUrl(value);
  if (!safeUrl || safeUrl.length > 2048) return null;
  const url = new URL(safeUrl);
  const host = store === 'ozdisan' ? 'www.ozdisan.com' : STORES[store].host;
  const path = url.pathname.replace(/\/+$/, '');
  if (
    (url.hostname !== host && url.hostname !== host.replace(/^www\./, '')) ||
    url.username || url.password || url.port || !path
  ) return null;
  return `https://${host}${path}${url.search}`;
}

function sharedStock(status: StockStatus): SharedStockStatus {
  return status === 'low_stock' ? 'in_stock' : status;
}

export function candidateToSharedOffer(candidate: CandidateEvidence): Offer | null {
  const store = normalizeSharedStoreId(candidate.store);
  const url = store && normalizeOfferUrl(store, candidate.url);
  const seconds = Math.floor(Date.parse(candidate.observedAt) / 1000);
  const title = candidate.title.trim();
  if (!store || !url || !Number.isSafeInteger(seconds) || seconds <= 0 || !title) return null;
  const currency = candidate.currency.trim().toUpperCase().replace(/^TL$/, 'TRY');
  const price = candidate.unitPrice;
  const stock = sharedStock(candidate.stockStatus);
  return {
    store_id: store,
    product_url: url,
    title,
    external_product_id: candidate.sku,
    price: price !== null && Number.isFinite(price) && price > 0 && price <= 1e9 ? price : null,
    currency: /^[A-Z]{2,6}$/.test(currency) ? currency : 'TRY',
    stock_status: stock,
    in_stock: stock === 'unknown' ? null : stock === 'in_stock',
    observed_at: seconds,
  };
}

export function captureToSharedOffer(capture: PageCaptureResult): Offer | null {
  if (!capture.supported || !capture.storeId || !capture.title) return null;
  return candidateToSharedOffer({
    id: '',
    store: capture.storeId,
    title: capture.title,
    url: capture.url,
    unitPrice: capture.price,
    currency: capture.currency,
    sku: capture.sku ?? undefined,
    stockStatus: capture.stockStatus,
    observedAt: capture.observedAt,
    source: 'dom-capture',
    verifiedByUser: false,
  });
}

export function captureToCandidate(capture: PageCaptureResult): CandidateEvidence | null {
  if (!capture.supported || !capture.storeId) return null;
  const offer = captureToSharedOffer(capture);
  const url = offer?.product_url ?? sanitizeHttpUrl(capture.url);
  if (!url) return null;
  return {
    id: `${capture.storeId}:${url}`,
    store: capture.storeId,
    title: offer?.title ?? (capture.title?.trim() || `${capture.storeName ?? 'Mağaza'} Ürünü`),
    url,
    unitPrice: offer ? offer.price : capture.price,
    currency: offer?.currency ?? capture.currency,
    formattedPrice: capture.formattedPrice ?? undefined,
    sku: capture.sku ?? undefined,
    stockStatus: capture.stockStatus,
    stockEvidence: capture.stockEvidence,
    observedAt: capture.observedAt,
    source: 'dom-capture',
    verifiedByUser: false,
  };
}

export function candidateToPriceObservation(
  offer: Offer,
  match: MatchConfidence,
  verified: boolean,
): RecordObservationRequest {
  return {
    price: offer.price === null ? null : Math.round(offer.price * 100) / 100 || null,
    currency: offer.currency,
    stock_status: offer.stock_status,
    in_stock: offer.in_stock,
    observed_at: offer.observed_at,
    source: 'bom_tr',
    match_type: verified ? 'exact' : match === 'ambiguous' ? 'ambiguous' : match === 'partial' ? 'probable' : null,
    confidence: verified ? 1 : null,
  };
}
