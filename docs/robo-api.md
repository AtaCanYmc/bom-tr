[← Dokümantasyon](README.md)

# robo-api ve Offline Fallback

`bomTR`, yerel veya LAN üzerindeki bir `robo-api` örneğiyle HTTP üzerinden konuşur. API kapalıyken yerel BOM düzenleme ve mağaza arama sekmeleri kesintisiz çalışır.

## Desteklenen Uç Noktalar

| İşlem | Birincil Uç Nokta | Uyumluluk Fallback |
| :--- | :--- | :--- |
| Sağlık kontrolü | `GET /api/v1/health` | `GET /health` |
| Tekli parça arama | `POST /api/v1/search` | `GET /api/v1/search?q=...&limit=...` |
| Toplu parça arama | `POST /api/v1/search/batch` | Yerel aday kanıtları |
| Sepet optimizasyonu | `POST /api/v1/cart/optimize` | `POST /api/v1/optimize` + istemci senaryo hesabı |

## Desteklenen 6 Mağaza ve Offline Arama URL'leri

| Mağaza Kimliği | Alan Adı | Offline Arama Şablonu | Varsayılan Kargo | Ücretsiz Kargo Eşiği |
| :--- | :--- | :--- | :---: | :---: |
| `robotistan` | `www.robotistan.com` | `https://www.robotistan.com/arama?q={query}` | 34.90 TL | 1500 TL |
| `robolink` | `www.robolinkmarket.com` | `https://www.robolinkmarket.com/arama?q={query}` | 39.90 TL | 1500 TL |
| `robo90` | `www.robo90.com` | `https://www.robo90.com/arama?q={query}` | 39.90 TL | 1500 TL |
| `direncnet` | `www.direnc.net` | `https://www.direnc.net/arama?q={query}` | 29.90 TL | 1500 TL |
| `motorobit` | `www.motorobit.com` | `https://www.motorobit.com/arama?q={query}` | 39.90 TL | 1500 TL |
| `robotsepeti` | `www.robotsepeti.com` | `https://www.robotsepeti.com/arama?q={query}` | 39.90 TL | 1500 TL |

Kargo ücretleri ve ücretsiz kargo eşikleri varsayılan tahminlerdir. Sipariş öncesinde mağaza sepet ekranında doğrulanmalıdır.

## Özel Tailscale / LAN API Adresi

Varsayılan adres `http://127.0.0.1:8000` değeridir. **Ayar** sekmesinde farklı bir LAN veya Tailscale adresi girilip **Kaydet & Test** düğmesine tıklandığında, `chrome.permissions.request` yalnızca o origin için (`optional_host_permissions`) kullanıcı onayı ister.

## Yanıt Doğrulama ve Zaman Damgaları

`src/background/roboApi.ts`, API yanıtlarını çalışma zamanında doğrular:

- JSON olmayan (ör. HTML hata sayfası) veya beklenen `products` / `results` dizisini içermeyen yanıtlar sessizce boş sonuç kabul edilmez, açık hata üretir.
- Negatif, sıfır veya makul üst sınırın dışındaki fiyatlar reddedilir (`unitPrice: null`).
- Sunucu yanıtında `observed_at` (veya `observedAt` / `scraped_at` / `updated_at`) varsa adayın `observedAt` alanı olarak korunur; istemcinin yanıtı aldığı zaman `fetchedAt` alanında ayrı saklanır.
- Stok durumu `stockEvidence` (`source: "robo-api"`, `confidence: "verified" | "unknown"`) ile ilişkilendirilir.


## Aday Fiyat Geçmişi

BOM satırının **Detay** bölümünde, adayın **Fiyat geçmişi** düğmesi sunucudaki son 100 gözlemi yükler. **Gözlemi kaydet**, karttaki zaman damgasıyla mevcut kanıtı gönderir ve geçmişi yeniler. Sunucu her izleme listesinde en fazla 50 teklif tutar. `robotsepeti` DOM yakalamalarında kullanılabilir. Upstream izleme listesi `ozdisan` dahil kendi kayıtlı mağazalarını kabul eder.

| İşlem | Uç nokta |
| --- | --- |
| Mağaza ve ürün URL’sinden izlenen teklifi bul | `GET /api/v1/watchlist/canonical-offers` |
| Teklifi oluştur veya mevcut kimliğini al | `POST /api/v1/watchlist/offers` |
| Adayın gözlemlerini oku veya ekle | `GET/POST /api/v1/watchlist/offers/{id}/observations` |

İstekler API adresine özel, tarayıcı profilinde saklanan rastgele bir `X-Watch-Key` kullanır. Fiyat geçmişi sunucuda kalır. **Ayar → Yedeği indir**, yerel projeleri ve son aday kanıtını içerir. Anahtar ve uzaktaki geçmiş yedeğe dahil edilmez.

Eklenti mağaza kimliklerini ve ürün adreslerini kanonikleştirir. Yerel SKU, `external_product_id` olarak ele alınır. Parça sorgusu varsa açıkça girilmiş MPN’yi kullanır. `PriceObservation` kaydı `offer_id` üzerinden mağazaya bağlanır ve Unix saniyesi, fiyat, para birimi, stok, `source: "bom_tr"`, `match_type` ve varsa `confidence` taşır. Kullanıcı onayı için güven değeri `1` olur. Kaynağın sözleşmesi ve referans uygulaması upstream depodadır. [OpenAPI şeması](https://github.com/AtaCanYmc/robo-market-search/blob/1a579e59c6990f009d5f60e4a229eec98d2f30a4/sdks/typescript/openapi.json)

## Zaman Aşımı ve Yeniden Deneme

Okuma, arama, sepet hesabı ve idempotent teklif kaydı bağlantı hataları, zaman aşımı, HTTP 429 ve 5xx için en fazla iki kez yeniden denenir. İstemci üstel bekleme kullanır, beş saniyeye kadar olan `Retry-After` değerine uyar ve daha uzun süre isterse HTTP hatasını döndürür. Her API işleminin 25 saniyelik ağ süresi sınırı vardır. Mesaj kanalı kesilirse yan panel sağlık, arama, sepet ve geçmiş okuma isteklerini bir kez yeniden gönderir.

Gözlem ekleme çağrısı sunucuda yeni satır oluşturur. Kesinti sonrası **Gözlemi kaydet** düğmesine tekrar basıldığında eklenti önce sunucudaki son kayıtları kontrol eder ve aynı gözlemi bulursa geçmişi gösterir. Sunucu geçmişi son 100 kayıtla sınırladığından bu kontrol de aynı kapsama sahiptir.
