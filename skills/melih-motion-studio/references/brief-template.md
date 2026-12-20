# Brif şablonu

İki ajana aynı metni gönder. Kısa ve yoğun tut (yaklaşık 45–55 satır). Her direktör brifte kendi rolü için seçilen **en çok 3 (`≤ 3`) vendor skill'ini** okur.

```markdown
## Brif — <proje adı> — <tarih>
Mod: A (ilk değerlendirme) | B (konsept) | C (ikinci değerlendirme)
Tür: audit | build | redesign | narrow    Kullanıcı istisnaları: <yok | animasyon ekleme | …>
Sektör / Arketip: <law-finance | hospitality-place | ecommerce-product | b2b-saas | corporate-service | portfolio-creative | editorial-content | custom>
Motion Tier: <none | subtle-ui | editorial-reveal | showcase-choreographed>

Amaç: <kullanıcının cümlesi, aynen>
Ana mesaj: <ilk ekranda anlaşılması gereken tek cümle>
Ana eylem: <CTA>
Hedef kitle: <…>
Ürün vaadi / somut kanıt / dönüşüm hedefi: <brand-context.md "Marka değerlendirmesi"ndan>
Rakipler: <en az 2; kalıpları ve farkımız>
Marka dili & palet kısıtı: <3 sıfat + kaçınılacaklar; sabit marka paleti varsa belirt>
Teknoloji: <framework, stil, mevcut animasyon kütüphaneleri>
Kapsam: <tam site | yalnızca şu bileşen/dosyalar>
Sitemap / Rotalar: <information-architecture.md temel sayfaları ve dönüşüm hunisi>
Varlık durumu: <asset-inventory.md özeti: mevcut logo/fotoğraf/font + eksik/doğrulanmalı varlıklar>
Kısıtlar: <performans, erişilebilirlik, KVKK/yasal, içerik>

Ön-Analiz Özeti (analyze-tools.mjs):
<framework, sayfalar, CSS token sayısı, eksik yasal sayfalar, varsa ui-ux-pro-max özeti>

Proje hafızası: .melih-motion-studio/ (var | yok | audit: yazılmayacak)
Başlangıç görüntüleri: <dizin ve manifest.json yolu>
Konsept tezleri (yalnızca B, en az 3): A: <tez + metafor>  B: <…>  C: <…>
  Her konsepti bağımsız puanla: özgünlük, marka uyumu, görsel kalite, hikâye anlatımı, kullanılabilirlik, performans (1–5)
Önceki konseptler ve geri bildirim: <concepts.json özetinden elenen/reddedilenler>
QC (yalnızca C): manifest yolu (tüm rotalar) + seçilen konsept; sektör ağırlıklı puanları (design, usability, conversion, content, creativity 1–10) ve fidelity/templateLook ver

Seçilen skill'ler (yalnızca bunları oku, ≤ 3 / direktör — strategy.mjs çıktısı):
- design-director: <en çok 3 skill + vendor yolları (installed-paths.md'den)>
- motion-director: <en çok 3 skill + vendor yolları (none + noMotion ise boş)>

Kurallar: Dosya değiştirme. CLI/Bash çalıştırma. Başka ajan başlatma. Görmediğini görmüş gibi yazma. Seçilmeyen vendor skill'lerini okuma.
```
