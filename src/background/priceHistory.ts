import {
  normalizeOfferUrl,
  type Offer,
  type PriceObservation,
  type RecordObservationRequest,
  type WatchOfferRequest,
} from '../shared/contract.ts';
import { fetchJsonWithRetry, fetchJsonWithTimeout, normalizeBaseUrl } from './roboApi.ts';

const WATCHLIST = '/api/v1/watchlist';
const TIMEOUT_MS = 5_000;

function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function parseObservation(value: unknown, offerId: number): PriceObservation | null {
  const row = object(value);
  const { price, currency, stock_status, in_stock, observed_at, source, match_type, confidence } = row;
  if (
    row.offer_id !== offerId ||
    (price !== null && (typeof price !== 'number' || !Number.isFinite(price) || price <= 0)) ||
    typeof currency !== 'string' || !/^[A-Z]{2,6}$/.test(currency) ||
    (stock_status !== 'in_stock' && stock_status !== 'out_of_stock' && stock_status !== 'preorder' && stock_status !== 'unknown') ||
    (in_stock !== null && typeof in_stock !== 'boolean') ||
    typeof observed_at !== 'number' || !Number.isSafeInteger(observed_at) || observed_at <= 0 ||
    observed_at > 8.64e12 ||
    (source !== 'bom_tr' && source !== 'server_poll' && source !== 'sdk' && source !== 'cli' && source !== 'manual') ||
    (match_type !== null && match_type !== 'exact' && match_type !== 'probable' && match_type !== 'ambiguous' && match_type !== 'different') ||
    (confidence !== null && (typeof confidence !== 'number' || !Number.isFinite(confidence) || confidence < 0 || confidence > 1))
  ) return null;
  return { offer_id: offerId, price, currency, stock_status, in_stock, observed_at, source, match_type, confidence };
}

export async function loadCandidateHistory(
  apiBaseUrl: string,
  watchKey: string,
  offer: Offer,
  record?: { query: string; observation: RecordObservationRequest },
): Promise<PriceObservation[]> {
  const base = normalizeBaseUrl(apiBaseUrl) + WATCHLIST;
  const signal = AbortSignal.timeout(25_000);
  const headers = { 'X-Watch-Key': watchKey };
  const url = normalizeOfferUrl(offer.store_id, offer.product_url);
  if (!url || offer.store_id === 'robotsepeti') throw new Error('Bu mağaza fiyat geçmişi API’sinde desteklenmiyor.');

  async function request(path: string, body?: object, retry = true): Promise<unknown> {
    const init = body
      ? { method: 'POST', headers, signal, body: JSON.stringify(body) }
      : { method: 'GET', headers, signal };
    const res = await (retry ? fetchJsonWithRetry : fetchJsonWithTimeout)(base + path, init, TIMEOUT_MS);
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`Fiyat geçmişi API hatası (HTTP ${res.status}).`);
    }
    if (!res.jsonValid) throw new Error('Fiyat geçmişi API’si geçersiz JSON döndürdü.');
    return res.data;
  }

  let id: unknown;
  if (record) {
    // Upstream saves by watch key + store + normalized URL and returns the existing ID.
    const payload: WatchOfferRequest = {
      store: offer.store_id,
      url,
      title: offer.title.slice(0, 300),
      query: (record.query.trim() || offer.title).slice(0, 300),
    };
    id = object(await request('/offers', payload)).id;
  } else {
    const offers = await request('/canonical-offers');
    if (!Array.isArray(offers)) throw new Error('Fiyat geçmişi API’si geçersiz teklif listesi döndürdü.');
    const existing = offers.map(object).find((row) => row.store_id === offer.store_id &&
      typeof row.product_url === 'string' && normalizeOfferUrl(offer.store_id, row.product_url) === url);
    if (!existing) return [];
    id = existing.id;
  }
  if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0) {
    throw new Error('Fiyat geçmişi API’si geçersiz teklif kimliği döndürdü.');
  }

  const path = `/offers/${id}/observations`;
  const rows = await request(path);
  if (!Array.isArray(rows)) throw new Error('Fiyat geçmişi API’si geçersiz gözlem listesi döndürdü.');
  const history = rows
    .map((row) => parseObservation(row, id))
    .filter((row): row is PriceObservation => row !== null);
  if (record) {
    const observation = record.observation;
    const exists = history.some((row) => row.source === observation.source &&
      row.observed_at === observation.observed_at && row.price === observation.price &&
      row.currency === observation.currency && row.stock_status === observation.stock_status &&
      row.in_stock === observation.in_stock && row.match_type === observation.match_type &&
      row.confidence === observation.confidence);
    if (!exists) {
      // This endpoint inserts on every POST. A manual retry checks history again first.
      const saved = parseObservation(await request(path, observation, false), id);
      if (!saved) throw new Error('Fiyat geçmişi API’si geçersiz gözlem döndürdü.');
      history.unshift(saved);
    }
  }
  return history.slice(0, 100).sort((a, b) => b.observed_at - a.observed_at);
}
