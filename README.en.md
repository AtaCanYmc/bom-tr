[![bomTR side panel: the parts list on the left, cart comparison with shipping on the right. Prices are samples.](docs/assets/readme-hero-en.webp)](https://atacanymc.github.io/bom-tr/?lang=en)

# bomTR

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/mllknkaempcjocdjibelcjohjadnffep?label=Chrome%20Web%20Store&color=0b5236)](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep)
[![CI](https://github.com/AtaCanYmc/bom-tr/actions/workflows/ci.yml/badge.svg)](https://github.com/AtaCanYmc/bom-tr/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/AtaCanYmc/bom-tr?color=0b5236)](LICENSE)

[Türkçe](README.md) | **English**

bomTR manages your electronics bill of materials (BOM) in the Chrome side panel. It reads price and stock from Robotistan, Robolink Market, Robo90, Direnç.net, Motorobit and Robot Sepeti product pages, then compares a single-store cart with a split cart, shipping included.

**[Add to Chrome](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep)** | [Website](https://atacanymc.github.io/bom-tr/?lang=en) | [Demo video](https://www.youtube.com/watch?v=l9TjYiBdo7w) | [User guide](docs/getting-started.en.md)

## Features

- **Project lists.** Keep a separate BOM for each project. Partial and ambiguous matches stay unlocked until you approve them.
- **Page capture.** Read the title, price, stock and product code from the open product page. Fields that cannot be read are marked missing, never guessed.
- **Cart comparison.** See both scenarios with shipping fees, the free shipping threshold and missing parts.
- **CAD and JSON support.** Import and export KiCad CSV, EasyEDA CSV and `bom-sourcing` JSON. Markdown and plain CSV export are also available.
- **Local storage.** Projects stay in `chrome.storage.local`. There are no accounts, cookies or analytics.
- **Five languages.** The interface is available in Turkish, English, French, German and Spanish.

## Quick start

1. Add bomTR from the [Chrome Web Store](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep).
2. Select the bomTR toolbar icon or press `Ctrl+Shift+B`. On macOS, press `Cmd+Shift+B`.
3. Import your file in the **Bridge** tab, or enter your first part with **Quick add**.

The [user guide](docs/getting-started.en.md) covers each step, keyboard shortcuts and troubleshooting.

### Build from source

Requires Node.js 22 or 24.

```bash
git clone https://github.com/AtaCanYmc/bom-tr.git
cd bom-tr
make install
make build
```

Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked** and choose the `dist/` directory.

## When do you need robo-api?

[`robo-api`](https://github.com/AtaCanYmc/robo-market-search) is an optional search server that you run on your own computer or network.

| Action | robo-api | Data sent to the server |
| :--- | :--- | :--- |
| Edit, import and export lists | Not needed | None |
| Read the open product page | Not needed | None |
| Open search tabs at six stores | Not needed | None. The search term goes to the store. |
| Search prices | Required | Search term |
| Compare carts | Optional | Search terms and quantities |
| Price history | Required | Watchlist key. Recording an observation adds product, price, stock, time and match details. |

If the server is unreachable, the cart is calculated from the candidates saved in your list. See the [robo-api guide](docs/robo-api.md) (Turkish) for setup and LAN access.

## How it works

```mermaid
flowchart LR
    SP["Side panel<br/>React + Zustand"] <-->|messages| SW["Service worker"]
    SP <-->|projects and settings| ST[("chrome.storage.local")]
    SW <-->|page capture| CS["Content script<br/>6 store adapters"]
    SW -->|optional| API["robo-api"]
    SW -->|staggered opening| TABS["Store tabs"]
```

Price and stock evidence is stored apart from the 10-field BOM record, so JSON exports conform to the `bom-sourcing` schema. See [architecture](docs/architecture.md) (Turkish) for details.

## Permissions

| Permission | Use |
| :--- | :--- |
| `sidePanel` | Opens the side panel. |
| `storage` | Saves projects and settings in the browser. |
| `contextMenus` | Adds "bomTR: BOM'a Ekle" (Add to BOM) to the right-click menu. |
| `activeTab` | Grants temporary access to the active tab when you use that menu. |
| 6 store domains | Reads details from product pages. |
| `127.0.0.1`, `localhost` | Connects to a local robo-api server. |
| Other addresses | Chrome asks for approval only for the server address you enter in **Settings**. |

The [privacy policy](docs/privacy.md) describes the full data flow.

## Documentation

| Document | Contents |
| :--- | :--- |
| [User guide](docs/getting-started.en.md) | From first list to cart, shortcuts and troubleshooting |
| [Architecture](docs/architecture.md) (Turkish) | Layers, message flow, storage and source map |
| [BOM contract](docs/bom-contract.md) (Turkish) | The 10-field schema and export formats |
| [robo-api](docs/robo-api.md) (Turkish) | Endpoints, shipping defaults and price history |
| [Roadmap](ROADMAP.md) | Planned releases |

## Contributing

Run `make verify` before you submit a change. It checks versions, types, tests, the build and Chrome Web Store requirements. [CONTRIBUTING.md](CONTRIBUTING.md) has the rules and [SECURITY.md](SECURITY.md) explains how to report a vulnerability.

Released under the [MIT](LICENSE) license.
