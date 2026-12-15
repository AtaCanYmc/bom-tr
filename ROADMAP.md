# Roadmap

Milestones are grouped by release target. Scope is constrained to verifiable engineering deliverables.

## v0.1.0 (Current)

- Manifest V3 Chrome Side Panel workspace built with React 19, TypeScript, Tailwind CSS, and Zustand.
- Strict 10-field `bom-sourcing` JSON validator and pure JSON, Markdown, and CSV exporters.
- Isolated DOM capture adapters for 6 Turkish electronics stores (`robotistan`, `robolink`, `robo90`, `direncnet`, `motorobit`, `robotsepeti`).
- Local and LAN `robo-api` integration with single-store vs split-store cart calculation and offline `?q=` search fallback.
- Automated `release-please` versioning with Chrome ZIP packaging and `SHA256SUMS.txt` uploads.

## v0.2.0 (Completed on `main`)

- [x] DOM adapter fixture tests for all 6 supported stores using saved HTML snapshots (`tests/fixtures/*.html`).
- [x] Export and import support for KiCad and EasyEDA CSV BOM tables mapped into the 10-field contract.
- [x] Per-project currency and shipping threshold overrides persisted in `chrome.storage.local`.
- [x] Multi-language UI localization (`tr`, `en`, `fr`, `de`, `es`) and light/dark OKLCH theme toggle.
- [x] Chrome Web Store listing (`CHROMEWEBSTORE.md`) and privacy policy (`docs/privacy.md`).

## v0.3.0 — Reliability, Schema Versioning & Shared API Contract (P0)

- [ ] Historical price observation log per candidate wired to the shared `robo-market-search` `PriceObservation` API (recording store, timestamp, and match confidence instead of maintaining a duplicate price database).
- [ ] Keyboard navigation shortcuts inside the Side Panel BOM table and quick-add modal.
- [ ] Chrome Web Store publishing pipeline with automated privacy policy and permission checks.
- [x] **[BT-01] Workspace schema versioning & migration**: Added `schemaVersion: 2` (`src/shared/workspaceStorage.ts`), lossless v1→v2 migration, and corrupt/future-version guards on load.
- [x] **[BT-02] Automated JSON backup, write queue & restore**: Serialized persistence queue (`createPersistenceQueue`), rolling backup key with automatic corruption recovery (`src/sidepanel/store.ts`), and JSON workspace backup/restore in **Settings**.
- [ ] **[BT-03] API retry, timeout & MV3 lifecycle resilience**: Runtime API response/price/timestamp validation is implemented in `src/background/roboApi.ts`; structured 429/5xx retry/backoff and idempotent MV3 Service Worker recovery remain pending.
- [x] **Price, JSON-LD & stock evidence validation**: Fixed Turkish thousands/decimal price parsing, expanded JSON-LD (`https://schema.org/Product`, `AggregateOffer`, multi-offer selection), added `StockEvidence` (`json-ld` / `dom-control` / `dom-text`), and JSON-LD vs DOM price conflict detection (`src/content/parser.ts`, `src/content/adapters.ts`).
- [ ] **Shared `Component` / `Offer` / `PriceObservation` contract**: Normalize browser DOM captures to the shared OpenAPI contract and centralized store IDs used with `robo-market-search`.

## v0.4.0 — BOM Intelligence, Sync & Comparison (P1)

- [ ] **[BT-04] Price history charts**: Candidate-level price and stock trend views backed by the `robo-market-search` `PriceObservation` API.
- [ ] **[BT-05] Component equivalence view**: Display `exact`, `probable`, and `ambiguous` matches and verified alternatives from the shared matching engine.
- [ ] **[BT-06] Offline change queue**: Queue local BOM edits while offline and synchronize cleanly when `robo-api` reconnects.
- [ ] **[BT-07] Conflict resolution**: Detect and resolve concurrent BOM edits across devices without silent overwrites.
- [ ] **BOM revision comparison**: Row-level diff between two BOM revisions (added, removed, changed quantity/MPN/supplier).
- [ ] **Import validation report**: Structured report of missing or invalid fields on JSON/CSV import, plus round-trip import/export tests (`src/shared/exporters.ts`).

## v0.5.0+ — Collaboration & Ecosystem (P2)

- [ ] **[BT-08] Cloud workspace**: Optional remote workspace sync with explicit authority rules alongside `chrome.storage.local`.
- [ ] **[BT-09] BOM collaboration**: Shared team BOM projects and review workflows.
- [ ] **[BT-10] Procurement report export**: Consolidated purchasing reports (store split, shipping, stock gaps).
- [ ] **CSV column mapping UI**: Interactive column mapper for custom supplier and EDA CSV exports.
- [ ] **Keyboard accessibility audit**: End-to-end keyboard navigation and focus audit across Side Panel views.

## Ecosystem alignment (`bomTR` ↔ `robo-market-search`)

`bomTR` (browser DOM capture and local-first BOM workspace) and `robo-market-search` (server-side search, component matching, cart solver, and price history) remain separate repositories united by a shared OpenAPI contract and canonical `Component` / `Offer` / `PriceObservation` models. Store IDs are standardized centrally (`robotsepeti` is captured in `bomTR`; `ozdisan` is served by `robo-market-search`; shared stores use identical IDs), and price history is stored once on the `robo-market-search` server rather than duplicated in the extension.
