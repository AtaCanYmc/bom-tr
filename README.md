[![bomTR yan paneli: solda malzeme listesi, sağda kargo dahil sepet kıyaslama. Fiyatlar örnektir.](docs/assets/readme-hero-tr.webp)](https://atacanymc.github.io/bom-tr/)

# bomTR

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/mllknkaempcjocdjibelcjohjadnffep?label=Chrome%20Web%20Store&color=0b5236)](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep)
[![CI](https://github.com/AtaCanYmc/bom-tr/actions/workflows/ci.yml/badge.svg)](https://github.com/AtaCanYmc/bom-tr/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/AtaCanYmc/bom-tr?color=0b5236)](LICENSE)

**Türkçe** | [English](README.en.md)

bomTR, elektronik malzeme listenizi (BOM) Chrome yan panelinde yönetir. Robotistan, Robolink Market, Robo90, Direnç.net, Motorobit ve Robot Sepeti sayfalarından fiyat ve stok bilgisi okur, tek mağaza ile bölünmüş sepeti kargo dahil karşılaştırır.

**[Chrome'a ekle](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep)** | [Web sitesi](https://atacanymc.github.io/bom-tr/) | [Tanıtım videosu](https://www.youtube.com/watch?v=l9TjYiBdo7w) | [Kullanım kılavuzu](docs/getting-started.md)

## Özellikler

- **Proje listeleri.** Her proje için ayrı BOM tutun. Kısmi ve belirsiz eşleşmeler siz onaylayana kadar kilitlenmez.
- **Sayfadan okuma.** Açık ürün sayfasındaki başlık, fiyat, stok ve ürün kodunu alın. Okunamayan alan tahmin edilmez, eksik olarak işaretlenir.
- **Sepet kıyaslama.** Kargo ücreti, ücretsiz kargo eşiği ve bulunamayan parçalarla birlikte iki senaryoyu görün.
- **CAD ve JSON desteği.** KiCad CSV, EasyEDA CSV ve `bom-sourcing` JSON içe ve dışa aktarılır. Markdown ve CSV çıktısı da vardır.
- **Yerel depolama.** Projeler `chrome.storage.local` içinde kalır. Hesap, çerez ve analitik yoktur.
- **Beş dil.** Arayüz Türkçe, İngilizce, Fransızca, Almanca ve İspanyolca kullanılabilir.

## Hızlı başlangıç

1. bomTR'yi [Chrome Web Store](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep) üzerinden ekleyin.
2. Araç çubuğundaki bomTR simgesine tıklayın veya `Ctrl+Shift+B` kullanın. macOS kısayolu `Cmd+Shift+B`.
3. **Köprü** sekmesinden dosyanızı içe aktarın ya da **Hızlı ekle** ile ilk parçayı girin.

Adım adım anlatım, klavye kısayolları ve sorun giderme [kullanım kılavuzunda](docs/getting-started.md).

### Kaynaktan derleme

Node.js 22 veya 24 gerekir.

```bash
git clone https://github.com/AtaCanYmc/bom-tr.git
cd bom-tr
make install
make build
```

`chrome://extensions` sayfasında **Geliştirici modu**nu açın, **Paketlenmemiş öğe yükle** ile `dist/` klasörünü seçin.

## robo-api ne zaman gerekir?

[`robo-api`](https://github.com/AtaCanYmc/robo-market-search), kendi bilgisayarınızda veya ağınızda çalıştırdığınız isteğe bağlı arama sunucusudur.

| İşlem | robo-api | Sunucuya giden veri |
| :--- | :--- | :--- |
| Liste düzenleme, içe ve dışa aktarma | Gerekmez | Yok |
| Açık ürün sayfasını okuma | Gerekmez | Yok |
| Altı mağazada arama sekmesi açma | Gerekmez | Yok. Arama terimi mağazaya gider. |
| Fiyat arama | Gerekir | Arama terimi |
| Sepet kıyaslama | İsteğe bağlı | Arama terimleri ve adetler |
| Fiyat geçmişi | Gerekir | İzleme anahtarı. Gözlem kaydında ürün, fiyat, stok, zaman ve eşleşme bilgisi. |

Sunucuya ulaşılamazsa sepet, listenizdeki kayıtlı adaylarla hesaplanır. Kurulum ve LAN bağlantısı için [robo-api rehberine](docs/robo-api.md) bakın.

## Nasıl çalışır?

```mermaid
flowchart LR
    SP["Yan panel<br/>React + Zustand"] <-->|mesajlar| SW["Service worker"]
    SP <-->|projeler ve ayarlar| ST[("chrome.storage.local")]
    SW <-->|sayfa okuma| CS["Content script<br/>6 mağaza adaptörü"]
    SW -->|isteğe bağlı| API["robo-api"]
    SW -->|kademeli açma| TABS["Mağaza sekmeleri"]
```

Fiyat ve stok kanıtı, 10 alanlı BOM kaydından ayrı tutulur. Bu sayede JSON çıktısı `bom-sourcing` şemasına uyar. Ayrıntılar [mimari belgesinde](docs/architecture.md).

## İzinler

| İzin | Kullanım |
| :--- | :--- |
| `sidePanel` | Yan paneli açar. |
| `storage` | Projeleri ve ayarları tarayıcıda saklar. |
| `contextMenus` | Sağ tık menüsüne "bomTR: BOM'a Ekle" seçeneğini koyar. |
| `activeTab` | Sağ tık anında aktif sekmeye geçici erişim verir. |
| 6 mağaza alan adı | Ürün sayfasındaki bilgileri okur. |
| `127.0.0.1`, `localhost` | Yerel robo-api sunucusuna bağlanır. |
| Diğer adresler | Yalnızca **Ayar** sekmesine yazdığınız sunucu adresi için Chrome onayı istenir. |

Tüm veri akışı [gizlilik politikasında](docs/privacy.md) açıklanır.

## Belgeler

| Belge | İçerik |
| :--- | :--- |
| [Kullanım kılavuzu](docs/getting-started.md) | İlk listeden sepete, kısayollar ve sorun giderme |
| [Mimari](docs/architecture.md) | Katmanlar, mesaj akışı, depolama ve kaynak haritası |
| [BOM sözleşmesi](docs/bom-contract.md) | 10 alanlı şema ve dışa aktarım biçimleri |
| [robo-api](docs/robo-api.md) | Uç noktalar, kargo varsayılanları ve fiyat geçmişi |
| [Yol haritası](ROADMAP.md) | Planlanan sürümler |

## Katkı

Değişiklik göndermeden önce `make verify` çalıştırın. Sürüm, tip, test, derleme ve Chrome Web Store denetimlerini birlikte yapar. Kurallar [CONTRIBUTING.md](CONTRIBUTING.md) dosyasında, güvenlik bildirimi adımları [SECURITY.md](SECURITY.md) dosyasındadır.

[MIT](LICENSE) lisansıyla yayımlanır.
