import assert from 'node:assert/strict';
import test from 'node:test';
import { loadCandidateHistory } from '../src/background/priceHistory.ts';
import { fetchJsonWithRetry } from '../src/background/roboApi.ts';
import { createSampleBomItems, DEFAULT_SETTINGS } from '../src/shared/bom.ts';
import { candidateToPriceObservation, type Offer } from '../src/shared/contract.ts';
import { sendWithWorkerRecovery } from '../src/shared/messageRecovery.ts';
import { migrateWorkspace } from '../src/shared/workspaceStorage.ts';

test('API uses a timeout and respects long Retry-After without retrying prematurely', async () => {
  let attempts = 0;
  const result = await fetchJsonWithRetry('https://example.com', {}, 25, {
    fetchImpl: async (_url, init) => {
      if (++attempts === 1) {
        await new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true });
        });
      }
      return new Response('{}', { status: 429, headers: { 'Retry-After': '60' } });
    },
    sleepImpl: async (ms) => { assert.equal(ms, 250); },
  });
  assert.equal(result.status, 429);
  assert.equal(attempts, 2);
});

test('an interrupted worker response replays reads once and never replays tab opening', async () => {
  let attempts = 0;
  const res = await sendWithWorkerRecovery({
    type: 'SEARCH_COMPONENT', apiBaseUrl: 'http://localhost:8000', query: 'ESP32',
  }, async () => {
    if (++attempts === 1) throw new Error('The message port closed');
    return { ok: true, candidates: [], observedAt: '2026-12-15T00:00:00Z' };
  });
  assert.equal(res.ok, true);
  assert.equal(attempts, 2);
  const rejected = await sendWithWorkerRecovery({ type: 'OPEN_TABS_STAGGERED', urls: [] }, async () => {
    attempts += 1;
    return undefined;
  });
  assert.equal(rejected.ok, false);
  assert.equal(attempts, 3);
});

test('does not partially load a corrupt workspace, and flags newer records for read-only recovery', () => {
  const row = {
    id: 'item',
    bom: createSampleBomItems()[0],
    candidates: [],
    selectedCandidateId: null,
    selectionLocked: false,
  };
  const workspace = {
    projects: [{ id: 'p1', items: [row, { ...row, id: 'item2', candidates: [null] }] }],
    settings: DEFAULT_SETTINGS,
  };
  assert.equal(migrateWorkspace(workspace).ok, false);
  const future = migrateWorkspace({ ...workspace, schemaVersion: 3 });
  assert.equal(future.ok, false);
  if (!future.ok) assert.equal(future.futureVersion, true);
});

test('watchlist uses actual upstream endpoints and recovers a lost write response via read-back', async (t) => {
  const offer: Offer = {
    store_id: 'robotistan',
    product_url: 'https://www.robotistan.com/esp32',
    title: 'ESP32',
    price: 149.9,
    currency: 'TRY',
    stock_status: 'in_stock',
    in_stock: true,
    observed_at: 1788000000,
  };
  const observation = candidateToPriceObservation(offer, 'partial', false);
  const record = { query: 'ESP32', observation };
  const api = 'http://localhost:8000';
  const key = '11111111-1111-4111-8111-111111111111';
  const calls: string[] = [];
  let serverRow: object | undefined;
  t.mock.method(globalThis, 'fetch', async (input: string, options: RequestInit) => {
    assert.equal(new Headers(options.headers).get('X-Watch-Key'), key);
    const path = new URL(input).pathname;
    calls.push(`${options.method} ${path}`);
    switch (path) {
      case '/api/v1/watchlist/offers':
        assert.deepEqual(JSON.parse(String(options.body)), {
          store: 'robotistan', url: offer.product_url, title: 'ESP32', query: 'ESP32',
        });
        return Response.json({ id: 17 }, { status: 201 });
      case '/api/v1/watchlist/canonical-offers':
        return Response.json(serverRow ? [{ id: 17, store_id: 'robotistan', product_url: offer.product_url }] : []);
      case '/api/v1/watchlist/offers/17/observations':
        if (options.method === 'POST') {
          assert.deepEqual(JSON.parse(String(options.body)), observation);
          assert.equal(serverRow, undefined);
          serverRow = { ...observation, offer_id: 17 };
          throw new TypeError('Network interrupted after commit');
        }
        return Response.json(serverRow ? [{ ...serverRow, offer_id: 99 }, serverRow] : []);
      default:
        assert.fail(`Unexpected path: ${path}`);
    }
  });

  assert.deepEqual(await loadCandidateHistory(api, key, offer), []);
  await assert.rejects(loadCandidateHistory(api, key, offer, record), /interrupted/);
  assert.equal(calls.filter((path) => path === 'POST /api/v1/watchlist/offers/17/observations').length, 1);
  assert.deepEqual(await loadCandidateHistory(api, key, offer, record), [serverRow]);
  assert.deepEqual(await loadCandidateHistory(api, key, offer), [serverRow]);
  assert.equal(calls.filter((path) => path === 'POST /api/v1/watchlist/offers/17/observations').length, 1);
  await assert.rejects(loadCandidateHistory(api, key, { ...offer, store_id: 'robotsepeti' }), /desteklenmiyor/);
});
