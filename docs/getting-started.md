[← Belgeler](README.md) | [English](getting-started.en.md)

# Kullanım Kılavuzu

Bu kılavuz bir malzeme listesini içe aktarmayı, mağaza teklifi eklemeyi ve sepetleri karşılaştırmayı anlatır. 4. adımdaki **Fiyat ara** dışında `robo-api` gerekmez.

## 1. Paneli açın

[Chrome Web Store](https://chromewebstore.google.com/detail/mllknkaempcjocdjibelcjohjadnffep) üzerinden bomTR'yi ekleyin. Araç çubuğundaki simgeye tıklayın veya `Ctrl+Shift+B` kullanın. macOS kısayolu `Cmd+Shift+B`.

İlk açılışta örnek bir ESP32 projesi görünür. `+` düğmesi yeni proje oluşturur.

## 2. Listenizi ekleyin

**Köprü** sekmesine bir `.json` veya `.csv` dosyası bırakın, içe aktarma biçimini seçin ve **Doğrula & İçe Aktar** düğmesine basın.

| Kaynak | Örnek başlık |
| :--- | :--- |
| KiCad CSV | `Reference,Value,Footprint,Qty,Datasheet,Description` |
| EasyEDA CSV | `ID,Name,Designator,Footprint,Quantity,Manufacturer Part,Supplier Part` |
| `bom-sourcing` JSON | [10 alanlı sözleşme](bom-contract.md) |

> [!WARNING]
> **Aktif BOM'un üzerine yaz** seçeneği mevcut listenin yerine geçer. Listeyi korumak için **Aktif BOM'a ekle** veya **Yeni proje sekmesi aç** seçeneğini kullanın.

Tek parça eklemek için **BOM** sekmesindeki **Hızlı ekle** düğmesini kullanın.

## 3. Mağaza sayfasından okuyun

1. Desteklenen altı mağazadan birinde ürün sayfasını açın.
2. **Yakala** sekmesinde **Sayfadan Oku** düğmesine basın.
3. Başlık, fiyat ve stok bilgisini sayfayla karşılaştırın.
4. **BOM'a Ekle** ile listeye alın.

Eksik alan uyarısı, bilginin sayfadan okunamadığını gösterir. bomTR bu alanları tahmin etmez.

## 4. Teklifleri bulun ve onaylayın

- **Fiyat ara**, robo-api üzerinden aday getirir.
- **Mağazalarda ara**, altı mağazanın arama sayfasını sekmelerde açar.
- **Detay**, parçanın adaylarını gösterir. Teknik özellikleri kontrol ettikten sonra **Onayla** düğmesine basın.

**İnceleme** filtresi karar bekleyen satırları listeler.

## 5. Sepetleri karşılaştırın

**Sepet** sekmesinde **Sepeti Optimize Et** düğmesine basın. bomTR iki senaryo hesaplar:

- **Tek mağaza:** En çok parçayı karşılayan mağaza. Eşitlikte toplamı düşük olan seçilir.
- **Bölünmüş sepet:** Her parça için en düşük birim fiyatlı teklif. Her mağazanın kargosu ayrı eklenir.

Bölünmüş sepet, ek kargo nedeniyle tek mağazadan pahalı olabilir. Kargo ücretleri [varsayılan tahminlerdir](robo-api.md#desteklenen-6-mağaza-ve-offline-arama-urlleri). Siparişten önce mağazanın sepet sayfasını kontrol edin. bomTR sipariş vermez.

## Klavye kısayolları

| Tuş | İşlem |
| :--- | :--- |
| `Ctrl+Shift+B` / `Cmd+Shift+B` | Paneli açar |
| `Alt+N` | **BOM** sekmesinde hızlı ekleme penceresini açar |
| `↑` / `↓` | Satır başlığı odaktayken satırlar arasında gezer |
| `Home` / `End` | İlk veya son satıra gider |
| `Enter` / `Space` | Satır ayrıntılarını açar veya kapatır |
| `Esc` | Pencereyi kapatır |

## Yedekleme

Projeler yalnızca bu Chrome profilinde saklanır. Eklentiyi kaldırmak projeleri siler. **Ayar** sekmesindeki **Yedeği İndir (.json)** tüm projeleri ve ayarları kaydeder, **Yedekten Geri Yükle** geri getirir. Geri yükleme mevcut çalışma alanının yerine geçer.

## Sorun giderme

| Belirti | Çözüm |
| :--- | :--- |
| Başlıkta "Offline" yazıyor | robo-api bağlı değil. Liste, sayfa okuma ve mağaza sekmeleri yine çalışır. Sunucunuz varsa **Ayar** sekmesinden adresi kontrol edip **Kaydet & Test** düğmesine basın. |
| Sayfa okunamıyor | Adresin desteklenen mağazalardan birine ait olduğunu doğrulayın. Eklentiyi sekme açıkken kurduysanız ürün sayfasını yenileyin. |
| Fiyat veya stok eksik | Mağaza sayfa yapısını değiştirmiş olabilir. Ürün adresiyle [sorun bildirin](https://github.com/AtaCanYmc/bom-tr/issues). |
| CSV başlığı algılanamıyor | İlk satırı yukarıdaki örneklerle karşılaştırın. |
| Sepet boş kalıyor | Listede stoklu ve fiyatlı en az bir aday olmalı. Bir ürün sayfası okuyun veya robo-api bağlayın. |
