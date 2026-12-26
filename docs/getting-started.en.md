[← Documentation](README.md) | [Türkçe](getting-started.md)

# User Guide

This guide shows how to import a parts list, add store offers and compare carts. Only **Find prices** in step 4 needs `robo-api`.

## 1. Open the panel

Add bomTR from the [Chrome Web Store](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep). Select the toolbar icon or press `Ctrl+Shift+B`. On macOS, press `Cmd+Shift+B`.

The panel starts in Turkish with a sample ESP32 project. To switch to English, open the fifth tab, **Ayar** (Settings), and select **EN**. The `+` button creates a project.

## 2. Add your list

Drop a `.json` or `.csv` file into the **Bridge** tab, choose an import mode and select **Validate & Import**.

| Source | Example header |
| :--- | :--- |
| KiCad CSV | `Reference,Value,Footprint,Qty,Datasheet,Description` |
| EasyEDA CSV | `ID,Name,Designator,Footprint,Quantity,Manufacturer Part,Supplier Part` |
| `bom-sourcing` JSON | [10-field contract](bom-contract.md) (Turkish) |

> [!WARNING]
> **Replace active BOM** overwrites the current list. To keep it, use **Append to active BOM** or **Open in new project tab**.

To add a single part, use **Quick add** in the **BOM** tab.

## 3. Read a store page

1. Open a product page at one of the six supported stores.
2. Select **Read Page** in the **Capture** tab.
3. Compare the title, price and stock with the page.
4. Select **Add to BOM**.

A missing field warning means the value could not be read from the page. bomTR does not guess it.

## 4. Find and approve offers

- **Find prices** fetches candidates through robo-api.
- **Search stores** opens the search page of all six stores in tabs.
- **Details** shows the candidates for a part. Check the specifications, then select **Approve**.

The **Review** filter lists rows that need a decision.

## 5. Compare carts

Select **Optimize Cart** in the **Cart** tab. bomTR calculates two scenarios:

- **Single store:** The store that covers the most parts. The lower total breaks a tie.
- **Split cart:** The offer with the lowest unit price for each part. Shipping is added for each store.

A split cart can cost more than a single store because of the extra shipping. Shipping fees are [default estimates](robo-api.md#desteklenen-6-mağaza-ve-offline-arama-urlleri). Check the store's cart page before you order. bomTR never places orders.

## Keyboard shortcuts

| Key | Action |
| :--- | :--- |
| `Ctrl+Shift+B` / `Cmd+Shift+B` | Opens the panel |
| `Alt+N` | Opens quick add in the **BOM** tab |
| `↑` / `↓` | Moves between rows when a row title has focus |
| `Home` / `End` | Moves to the first or last row |
| `Enter` / `Space` | Expands or collapses row details |
| `Esc` | Closes the dialog |

## Backup

Projects are stored only in this Chrome profile. Removing the extension deletes them. In **Settings**, **Download Backup (.json)** saves all projects and settings, and **Restore Backup** brings them back. Restoring replaces the current workspace.

## Troubleshooting

| Symptom | Fix |
| :--- | :--- |
| The header shows "Offline" | robo-api is not connected. Lists, page capture and store tabs still work. If you run a server, check its address in **Settings** and select **Save & Test**. |
| The page cannot be read | Confirm that the address belongs to a supported store. If the tab was open when you installed the extension, reload the product page. |
| Price or stock is missing | The store may have changed its page structure. [Report an issue](https://github.com/AtaCanYmc/bom-tr/issues) with the product address. |
| The CSV header is not detected | Compare the first line with the examples above. |
| The cart stays empty | The list needs at least one candidate with a price that is not out of stock. Read a product page or connect robo-api. |
