[← Dokümantasyon](README.md)

# Mimari ve Mesaj Akışı

`bomTR` üç izole Manifest V3 çalışma ortamından oluşur: Side Panel arayüzü (`src/sidepanel/`), arka plan Service Worker (`src/background/`) ve yalnızca 6 hedef mağazada çalışan Content Script (`src/content/`).

## Katman Etkileşimi

```mermaid
sequenceDiagram
    participant U as Kullanıcı
    participant SP as Side Panel (React + Zustand)
    participant SW as Service Worker
    participant CS as Content Script (6 Mağaza)
    participant API as robo-api

    U->>SP: Sayfadan Oku
    SP->>SW: CAPTURE_ACTIVE_TAB
    SW->>CS: READ_PRODUCT_PAGE
    CS-->>SW: PageCaptureResult (partial / missingFields)
    SW-->>SP: Capture yanıtı

    U->>SP: API Ara / Sepeti Optimize Et
    SP->>SW: SEARCH_COMPONENT / OPTIMIZE_CART
    SW->>API: POST /api/v1/search veya /api/v1/cart/optimize
    API-->>SW: Aday fiyat ve stok kanıtları
    SW-->>SP: Zaman damgalı CandidateEvidence[]
```

## Kalıcı Durum ve Service Worker Yaşam Döngüsü

- Service Worker (`src/background/index.ts`) global bellek değişkenlerinde kalıcı durum tutmaz.
- Tüm çoklu proje BOM verileri ve kullanıcı ayarları `chrome.storage.local` altında `bomtr:workspace:v1` anahtarında sürümlü (`schemaVersion: 2`, `updatedAt`) olarak saklanır.
- `src/shared/workspaceStorage.ts`, eski sürüm (`v1`) kayıtları kayıpsız olarak `v2` yapısına yükseltir; hızlı ardışık güncellemeleri tek bir yazma kuyruğunda (`createPersistenceQueue`) sıralar ve yazma hatalarını kullanıcı bildirimine aktarır.
- Her başarılı kayıtta son sağlam durum `bomtr:workspace:backup:v1` anahtarına kopyalanır; ana kayıt bozulduğunda `hydrate()` yedekten otomatik kurtarma yapar. Kullanıcılar **Ayar** sekmesinden tüm çalışma alanını `.json` olarak indirip geri yükleyebilir.
- Daha yeni bir şema veya kurtarılamayan kayıt algılandığında panel yazmayı durdurur ve durumu bildirir. Adayın son fiyat ve stok kanıtı çalışma alanında, geçmiş gözlemler sunucudaki izleme listesinde saklanır. [robo-api entegrasyonu](robo-api.md)
- Sağ tık menüsünden (`bomtr-add-to-bom`) yakalanan seçili metin veya mağaza ürünü `bomtr:pending-context-item:v1` anahtarına yazılır, ikon rozeti `+1` ile güncellenir ve Side Panel açıldığında tüketilir.

## İzole DOM Adaptörleri ve Hata Toleransı

`src/content/adapters.ts` her mağaza için ayrı CSS seçici kümesi tanımlar ve üç katmanlı okuma uygular:

1. `script[type="application/ld+json"]` içindeki `Product` (tam URI `@type` ve iç içe `mainEntity`/`@graph` dahil), `Offer` ve `AggregateOffer` düğümleri. Çoklu tekliflerde stokta olan ve geçerli fiyatlı teklif önceliklendirilir.
2. Mağazaya özel CSS seçicileri (başlık, fiyat, stok kontrolü/metni, SKU). `parseTurkishPrice()` binlik (`1.250 TL`, `1.250.000 TL`) ve ondalık (`145,50 TL`, `299.90`) ayraçlarını yereline göre ayırır; belirsiz, negatif veya bozuk fiyatlarda `null` döndürür.
3. `og:title` ve `product:price:amount` meta etiketleri.

Stok bilgisi `StockEvidence` (`source`: `json-ld` | `dom-control` | `dom-text` | `unknown`, `confidence`: `verified` | `inferred` | `unknown`) ile kaydedilir; devre dışı (`disabled` / `aria-disabled="true"`) sepete ekle butonları `dom-control` kanıtıyla `out_of_stock` olarak işaretlenir. JSON-LD ile DOM fiyatı %1'den fazla saparsa `priceConflict` uyarısı üretilir.

Seçiciler eşleşmezse uydurma değer üretilmez. Eksik alanlar `null` veya `unknown` olarak döner, `missingFields` dizisine eklenir ve `partial: true` bayrağı işaretlenir.

## Kontrollü Toplu Sekme Açma

`OPEN_TABS_STAGGERED` mesajı yalnızca `http:` ve `https:` şemalarını kabul eder, tek seferde en fazla `12` sekme açar ve sekmeler arasında yapılandırılabilir gecikme (`150 ms` ile `2000 ms` arası, varsayılan `350 ms`) uygular.

## Kaynak Haritası

| Yol | Sorumluluk |
| :--- | :--- |
| `src/sidepanel/` | React arayüzü, beş sekme ve kalıcı Zustand deposu |
| `src/background/index.ts` | Mesaj yönlendirme, sağ tık menüsü, rozet ve kademeli sekme açma |
| `src/background/roboApi.ts` | API istemcisi, yanıt doğrulama ve sepet hesabı (`computeCartScenarios`) |
| `src/background/priceHistory.ts` | İzleme listesi ve fiyat gözlemleri |
| `src/content/adapters.ts` | Altı mağazanın DOM adaptörleri |
| `src/content/parser.ts` | JSON-LD, Türkçe fiyat ve stok ayrıştırma |
| `src/shared/bom.ts` | BOM, aday kanıtı ve proje tipleri |
| `src/shared/stores.ts` | Mağaza tanımları, kargo varsayılanları ve arama adresleri |
| `src/shared/validator.ts` | 10 alanlı JSON doğrulaması |
| `src/shared/exporters.ts` | JSON, Markdown, CSV, KiCad ve EasyEDA dönüşümleri |
| `src/shared/workspaceStorage.ts` | Sürüm geçişi, yazma kuyruğu ve yedekleme |
| `tests/` | Birim testleri ve altı mağazanın HTML örnekleri |
| `site/` | GitHub Pages sitesi. Derleme adımı yoktur. |
| `scripts/` | Chrome Web Store denetimi ve yayını |

`site/site.js` içindeki örnek sepet, kargo varsayılanlarını `src/shared/stores.ts` dosyasından kopyalar. Bu değerler değişirse ikisini birlikte güncelleyin.
