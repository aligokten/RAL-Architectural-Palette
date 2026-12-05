# RAL Stüdyo — 3D Mimari Renk Paleti

RAL kodlarıyla mimari renk paletleri oluşturan, paleti 3D bir iç mekanda canlı önizleyen ve fotoğraftan RAL kodu bulan tek sayfalık web arayüzü.

## Çalıştırma

`index.html` dosyasını tarayıcıda açmanız yeterli. Kurulum, derleme ya da internet bağlantısı gerekmez; tüm veriler ve kütüphaneler depoda yer alır. Fotoğraflar yalnızca tarayıcıda işlenir, hiçbir yere yüklenmez.

## Özellikler

- **3D Palet Stüdyosu** — Ana RAL rengi + 7 uyum algoritması (60-30-10 iç mekan, monokromatik, analog, tamamlayıcı, bölünmüş zıt, üçlü, mimari nötr). Palet; duvar, koltuk, vurgu, doğrama ve zemin yüzeylerine uygulanmış WebGL mekanda gösterilir. Sürükleyerek döndürme, yakınlaştırma, 3 ışık senaryosu (gün ışığı / akşam / nötr D65), 4 kamera açısı, yüzeye tıklayarak RAL detayı, renk kilitleme, yakın ton değiştirme, PNG kartela / CSS / metin dışa aktarma.
- **Fotoğraftan RAL** — CIE Lab uzayında K-Means++ ile baskın renkler, CIEDE2000 ile en yakın RAL kodu, tıklayarak nokta ölçümü, sürükle-bırak ve panodan yapıştırma. Çıkan palet tek tıkla 3D mekana uygulanır.
- **Katalog** — 2.531 renk (Classic 216, Design System plus 1.825, Effect 490); kod, isim, HEX/RGB ile arama, en yakın renk eşleştirme ve tüm renklerin CIE Lab uzayında gezilebilir 3D nokta bulutu.
- **Kayıtlılar** — Paletler tarayıcıda (localStorage) saklanır, JSON olarak indirilebilir, 3D mekanda yeniden açılabilir.

## Yapı

| Dosya | İçerik |
| --- | --- |
| `index.html`, `css/style.css` | Arayüz ve animasyonlar |
| `js/color.js` | Renk bilimi (Lab, CIEDE2000, WCAG) ve RAL veri modeli |
| `js/scene3d.js` | 3D mekan ve Lab renk uzayı (three.js) |
| `js/app.js` | Uygulama mantığı |
| `js/ral-data.js` | RAL renk verisi |
| `vendor/` | three.js r149 ve lisanslar |

## Notlar

Ekrandaki renkler sRGB yaklaşımıdır; kesin boya ve üretim kararları için fiziksel RAL kartelasıyla doğrulayın. Design+ ve Effect renklerinin Türkçe adları ton ailesine göre üretilmiş tanımlayıcılardır, resmi RAL adları değildir.

RAL renk değerleri [ral-colors](https://github.com/ieskudero/ral-colors) (MIT) paketinden, 3D çizim [three.js](https://threejs.org) (MIT) ile yapılmıştır. RAL, RAL gGmbH'nin tescilli markasıdır.
