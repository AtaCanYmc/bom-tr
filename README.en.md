<p align="left">
  <img src="public/icons/icon-128.png" alt="bomTR logo" width="56" height="56" />
</p>

# bomTR

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-D97706?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep)
[![CI](https://github.com/AtaCanYmc/bom-tr/actions/workflows/ci.yml/badge.svg)](https://github.com/AtaCanYmc/bom-tr/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/AtaCanYmc/bom-tr?include_prereleases&label=release)](https://github.com/AtaCanYmc/bom-tr/releases)
[![License: MIT](https://img.shields.io/github/license/AtaCanYmc/bom-tr)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-0EA5E9)](public/manifest.json)
[![Conventional Commits](https://img.shields.io/badge/Conventional%20Commits-1.0.0-FE5196)](https://www.conventionalcommits.org)

[Türkçe](README.md) | English | [Chrome Web Store](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep) | [Website](https://atacanymc.github.io/bom-tr/)

[![bomTR Launch Demo Video](docs/assets/banner-hero.jpg)](https://www.youtube.com/watch?v=l9TjYiBdo7w)

[Watch Demo Video (YouTube)](https://www.youtube.com/watch?v=l9TjYiBdo7w)

Manifest V3 Chrome Side Panel extension for managing 10-field `bom-sourcing` Bills of Materials and comparing live component prices across six Turkish electronics stores via `robo-api` or offline `?q=...` search fallback.

## Table of Contents

- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Quick Start](#quick-start)
- [Repository Layout](#repository-layout)
- [Permissions and Privacy Boundary](#permissions-and-privacy-boundary)
- [Documentation](#documentation)
- [Verification and Packaging](#verification-and-packaging)
- [Technical FAQ](#technical-faq)
- [Governance and License](#governance-and-license)

**BOM keyboard shortcuts** — With a row title focused, use ↑/↓ to move between visible rows and Home/End to jump to the first or last row. Enter or Space toggles details. Alt+N opens Quick add, Enter saves the item, and Escape closes the dialog. See the [API guide](docs/robo-api.md) for candidate price history and recording observations.

## Screenshots

| Active Store DOM Capture (`Capture`) | JSON / KiCad / EasyEDA (`Bridge`) |
| :---: | :---: |
| ![Live store capture on Direnç.net](docs/assets/screenshot-capture.jpg) | ![KiCad and EasyEDA CSV import and export](docs/assets/screenshot-bridge.jpg) |

| Settings, 5 Languages & Offline Search (`Settings`) | Single vs Split Cart Overview |
| :---: | :---: |
| ![Settings and 6-store offline fallback](docs/assets/screenshot-settings.jpg) | ![bomTR cart comparison overview](docs/assets/banner-compare.jpg) |

## Architecture

The extension isolates the Side Panel UI, the background Service Worker, and 6 store-scoped Content Script DOM adapters. Observed candidate prices and stock evidence are stored outside the strict 10-field `BomItem` contract.

```mermaid
flowchart LR
    SP["Side Panel UI\nReact 19 + Zustand"] <-->|"chrome.runtime.sendMessage"| SW["Service Worker\nsrc/background/"]
    SW <-->|"chrome.storage.local"| ST["Persisted BOM Projects"]
    SW -->|"GET/POST /api/v1/*"| API["robo-api\n127.0.0.1:8000 or LAN"]
    SW <-->|"READ_PRODUCT_PAGE"| CS["Content Script\n6 Store DOM Adapters"]
    SW -->|"chrome.tabs.create\nstaggered"| TABS["Store Tabs / ?q= Fallback"]
```

## Quick Start

### Install from Chrome Web Store (Recommended)

1. Open [bomTR on the Chrome Web Store](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep) and click **Add to Chrome**.
2. Click the **bomTR** toolbar icon or press `Ctrl+Shift+B` (`Cmd+Shift+B`) to open the Side Panel.

### Build from Source

```bash
make install
make verify
```

### Load in Chrome (`Load unpacked`)

1. Run `make build` (or `npm run build`) to generate the `dist/` bundle.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the `dist/` directory.
4. Click the **bomTR** toolbar icon to open the Side Panel.

## Repository Layout

```text
bom-tr/
├── .github/
│   ├── ISSUE_TEMPLATE/       # Bug report, feature request, and config.yaml
│   ├── PULL_REQUEST_TEMPLATE/# PR verification checklist
│   ├── workflows/
│   │   ├── ci.yml            # Version, typecheck, test, build, and doc link checks
│   │   ├── pages.yml         # Deploys site/ to GitHub Pages
│   │   └── release-please.yml# Automated versioning and Chrome ZIP release uploads
│   ├── CODEOWNERS            # Review routing rules
│   └── dependabot.yml        # Weekly npm and GitHub Actions updates
├── docs/
│   ├── assets/               # Screenshots and release banners
│   ├── README.md             # Documentation index
│   ├── architecture.md       # MV3 layers, message flow, and DOM adapter isolation
│   ├── bom-contract.md       # 10-field BOM contract, KiCad/EasyEDA CSV, and export formats
│   ├── privacy.md            # Chrome Web Store privacy policy and local-first data boundary
│   └── robo-api.md           # REST endpoints, shipping defaults, and offline fallback
├── public/
│   ├── icons/                # 16px, 48px, 128px extension icons
│   └── manifest.json         # Manifest V3 config with minimum permissions
├── scripts/
│   └── check-cws.mjs         # Chrome Web Store manifest permission, icon, and privacy policy checker
├── site/
│   ├── .nojekyll             # Disables Jekyll processing on GitHub Pages
│   └── index.html            # GitHub Pages landing and download site
├── src/
│   ├── background/
│   │   ├── index.ts          # Service worker, context menu, badge, staggered tabs
│   │   ├── priceHistory.ts   # robo-market-search watchlist API
│   │   ├── roboApi.ts        # robo-api HTTP client, runtime validation, and single vs split cart calculator
│   │   └── storageKeys.ts    # chrome.storage.local key constants (primary + rolling backup)
│   ├── content/
│   │   ├── adapters.ts       # Isolated DOM adapters for 6 Turkish stores with stock evidence and price conflict checks
│   │   ├── index.ts          # Content script message handler
│   │   └── parser.ts         # JSON-LD reader (URI/AggregateOffer), Turkish price parser, stock classifier
│   ├── shared/
│   │   ├── bom.ts            # 10-field BomItem contract, StockEvidence, candidate evidence, project types
│   │   ├── contract.ts       # Shared robo-market-search Component/Offer/PriceObservation normalizers
│   │   ├── exporters.ts      # Pure 10-field JSON, Markdown, CSV, and KiCad/EasyEDA CSV codecs
│   │   ├── i18n.ts           # TR, EN, FR, DE, ES localization dictionary
│   │   ├── messages.ts       # Typed extension message contracts
│   │   ├── stores.ts         # 6 store definitions, shipping defaults, URL sanitizer, ?q= URLs
│   │   ├── validator.ts      # Runtime 10-field bom-sourcing JSON validator
│   │   └── workspaceStorage.ts # Versioned storage (v2) migrations, serialized write queue, and JSON backup/restore
│   └── sidepanel/
│       ├── components/       # BomTab, CaptureCompareTab, CartTab, BridgeTab, SettingsTab
│       ├── App.tsx           # Side panel shell and multi-project tabs
│       ├── chromeBridge.ts   # Typed chrome.* runtime, storage, and origin permission wrapper
│       ├── index.css         # Tailwind CSS entry
│       ├── main.tsx          # React 19 entry point
│       └── store.ts          # Zustand state with queued persistence and automatic backup recovery
├── tests/
│   ├── fixtures/             # Saved HTML snapshots for all 6 Turkish electronics stores
│   ├── bom.test.ts           # Schema, price/JSON-LD, stock evidence, migration, backup, API, and cart tests
│   └── domFixture.ts         # Zero-dependency HTML DOM query shim for Node tests
├── .editorconfig
├── .gitattributes
├── .markdownlint.json
├── .release-please-manifest.json
├── CHANGELOG.md
├── CHROMEWEBSTORE.md
├── CONTRIBUTING.md
├── LICENSE
├── Makefile
├── README.md
├── ROADMAP.md
├── SECURITY.md
├── release-please-config.json
├── sidepanel.html
├── tsconfig.json
├── vite.config.ts
└── vite.content.config.ts
```

## Permissions and Privacy Boundary

| Permission / Host | Purpose |
| :--- | :--- |
| `sidePanel` | Opens the primary bomTR workspace on toolbar click and context menu action. |
| `storage` | Persists multi-project BOM state and settings in `chrome.storage.local`. |
| `contextMenus` | Provides the "bomTR: BOM'a Ekle" right-click action for selections and product pages. |
| `activeTab` | Grants temporary tab access on explicit context menu actions without broad tab permissions. |
| 6 store hosts | Scoped DOM capture on Robotistan, Robolink Market, Robo90, Direnç.net, Motorobit, and Robot Sepeti. |
| `http://127.0.0.1/*`, `http://localhost/*` | Connects to a local `robo-api` server. Custom Tailscale/LAN URLs request per-origin permission on click via `optional_host_permissions`. |

Search and cart actions send queries and quantities to your configured `robo-api`. Candidate history uses a watchlist key. Recording an observation also sends product details, price, stock, time, and match information.

## Documentation

- [Documentation Index](docs/README.md)
- [Architecture and Message Flow](docs/architecture.md)
- [10-Field BOM Contract](docs/bom-contract.md)
- [robo-api and Offline Fallback](docs/robo-api.md)
- [Privacy Policy](docs/privacy.md)

## Verification and Packaging

```bash
make typecheck     # TypeScript strict check
make test          # Schema validation, exporter, price parser, and cart math checks
make build         # Production MV3 bundle to dist/
make release-dry   # Full verification + Chrome ZIP archive and SHA256SUMS
```

## Technical FAQ

### Does the extension work when `robo-api` is offline?

Yes. Local BOM editing, `bom-sourcing` JSON import and export, active-tab DOM capture on the 6 stores, and staggered `?q=...` search tabs work without an active API server.

### Why are `partial` and `ambiguous` matches never locked automatically?

Catalog search results can share a part family while differing in voltage, package, or pinout. Selections remain unlocked until the user explicitly confirms compatibility.

### How do I connect to a Tailscale or LAN `robo-api` host?

Enter the base URL in the **Settings** tab and click **Kaydet & Test**. Chrome requests scoped host permission for that specific origin via `optional_host_permissions`.

## Governance and License

- Contribution workflow: [CONTRIBUTING.md](CONTRIBUTING.md)
- Release milestones: [ROADMAP.md](ROADMAP.md)
- Security policy: [SECURITY.md](SECURITY.md)
- License: [MIT](LICENSE)
