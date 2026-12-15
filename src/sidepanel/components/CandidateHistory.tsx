import { useState } from 'react';
import type { BomItem, CandidateEvidence, ExtensionSettings } from '../../shared/bom';
import {
  bomItemToSharedComponent,
  candidateToPriceObservation,
  candidateToSharedOffer,
  type PriceObservation,
} from '../../shared/contract';
import { t } from '../../shared/i18n';
import { sendBackgroundMessage } from '../chromeBridge';

export function CandidateHistory({ candidate, bom, settings }: {
  candidate: CandidateEvidence;
  bom: BomItem;
  settings: ExtensionSettings;
}) {
  const [history, setHistory] = useState<PriceObservation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { locale, apiBaseUrl } = settings;
  const offer = candidateToSharedOffer(candidate);
  if (!offer || offer.store_id === 'robotsepeti') return null;

  async function load(record: boolean) {
    if (!offer) return;
    setBusy(true);
    setError(null);
    const res = await sendBackgroundMessage(record ? {
      type: 'RECORD_PRICE_OBSERVATION',
      apiBaseUrl,
      offer,
      query: bomItemToSharedComponent(bom).mpn || bom.search_queries[0] || bom.canonical_name,
      observation: candidateToPriceObservation(offer, bom.match_confidence, candidate.verifiedByUser),
    } : { type: 'GET_PRICE_HISTORY', apiBaseUrl, offer });
    setBusy(false);
    if (res.ok && 'history' in res) setHistory(res.history);
    else if (!res.ok) setError(res.error);
  }

  return (
    <div className="mt-2 space-y-1">
      <div className="flex flex-wrap gap-1">
        <button type="button" className="wb-btn-secondary px-2 py-0.5" disabled={busy}
          onClick={() => void load(false)}>
          {t(locale, 'priceHistory')}
        </button>
        <button type="button" className="wb-btn-secondary px-2 py-0.5" disabled={busy}
          onClick={() => void load(true)}>
          {t(locale, 'recordObservation')}
        </button>
      </div>
      <div role="status">
        {busy ? t(locale, 'reading') : error ?? (history?.length === 0 ? t(locale, 'emptyHistory') : null)}
      </div>
      {history && history.length > 0 && (
        <ul aria-label={t(locale, 'priceHistory')} className="max-h-40 space-y-1 overflow-y-auto">
          {history.map((row, index) => (
            <li key={index} className="font-mono-tech text-[10px]">
              {offer.store_id} · <time dateTime={new Date(row.observed_at * 1000).toISOString()}>
                {new Date(row.observed_at * 1000).toLocaleString(locale)}
              </time> · {row.price === null ? t(locale, 'noPrice') : `${row.price.toFixed(2)} ${row.currency}`}
              {' · '}{row.stock_status}{row.match_type ? ` · ${row.match_type}` : ''}
              {row.confidence === null ? '' : ` (${row.confidence})`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
