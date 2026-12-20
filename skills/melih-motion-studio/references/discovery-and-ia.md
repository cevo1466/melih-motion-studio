# Müşteri Keşfi, Varlık Envanteri, Bilgi Mimarisi ve Onay Kapısı

Bu rehber yalnızca `build` ve kapsamlı `redesign` projelerinde kullanılır. `narrow` ve `audit` görevlerinde bu seremoniler **atlanır**.

## 1. Ask-Once müşteri keşfi (tek turda en çok 5 soru)

Kod tabanı ön-analizi (`scripts/analyze-tools.mjs`) ve mevcut `.melih-motion-studio/` hafızası okunduktan sonra yalnızca eksik olan kritik sorular **tek mesajda** sorulur (ardışık soru bombardımanı yapılmaz):

1. **Sektör ve ana iş hedefi:** Ziyaretçinin siteden yapmasını istediğiniz tek birincil eylem nedir? (randevu, rezervasyon, sepet, demo, teklif)
2. **Marka varlıkları ve palet kısıtı:** Mevcut logo, kurumsal renk kılavuzu (sabit marka paleti mi?), gerçek fotoğraf/video var mı?
3. **Rakipler ve ayrışma:** Sektörde beğendiğiniz veya ayrışmak istediğiniz 2–3 rakip/referans?
4. **Sayfa kapsamı (Sitemap):** Hangi sayfalar yayına alınacak? (ör. ana sayfa, hizmetler/ürünler, fiyatlandırma, ekip, iletişim, KVKK)
5. **Yasal/sektörel kısıtlar ve hareket tercihi:** KVKK, baro/sağlık/finans kuralları veya "animasyon istemiyorum" gibi kesin sınırlar var mı?

Kullanıcı bazı sorulara yanıt vermediyse bilgi uydurulmaz; ilgili alan `brand-context.md` içinde `"doğrulanmalı"` diye işaretlenir ve ilerlenir.

## 2. Marka kimliği ve görsel varlık envanteri (`asset-inventory.md`)

`memory.mjs init` ile oluşturulan `.melih-motion-studio/asset-inventory.md` dosyası doldurulur:
- Mevcut SVG logo, koyu/açık varyant, favicon ve font lisansları (`.woff2` veya Google Fonts).
- Gerçek mekân, ürün veya ekip fotoğrafları; eksik gerçek görseller için sahte stok/uydurma müşteri görseli yerine açık `"doğrulanmalı"` varlık talebi.
- Yasal belgeler ve gerçek iletişim bilgileri (`design-taste-frontend` Rule 9 yasağı gerçek müşteri projelerinde geçersizdir).

## 3. Çok sayfalı bilgi mimarisi ve sitemap (`information-architecture.md`)

`.melih-motion-studio/information-architecture.md` dosyasında tüm rotalar kodlamadan önce netleştirilir:
- `scripts/strategy.mjs` çıktısındaki `requiredPages` temel alınarak her rotanın amacı, birincil CTA'sı ve öncelikli bölümleri yazılır.
- Üst menü (5–7 öğe + tek birincil CTA), alt bilgi grupları (yasal/KVKK bağlantıları dahil) ve mobil çekmece davranışı belirlenir.
- Çok sayfalı doğrulamada `capture.mjs --urls` bu sitemap'teki temel rotaların tamamını test eder.

## 4. Zorunlu müşteri/kullanıcı konsept onay kapısı

`build` ve `redesign` görevlerinde **kullanıcı/müşteri konsept onayı olmadan kod uygulamasına geçilmez**:

1. Orkestratör 3 farklı konsept özetini (görsel yön, tipografi, palet, `Motion Tier`, sitemap ve direktör puanları) kullanıcıya sunar.
2. Kullanıcı seçimi onayladığında ana ajan onay kaydını yazar:

```bash
node <skill-dizini>/scripts/concepts.mjs approve --project <kök> --by "<kullanıcı/müşteri>" --note "Konsept A seçildi"
node <skill-dizini>/scripts/concepts.mjs commit --project <kök>
```

3. Kullanıcı açıkça *"konsept onayı beklemeden direkt uygula"* dediyse istisna `--waive` ile belgelenir (`concepts.mjs approve --project <kök> --waive --note "…"`). Onay (`approved` veya `auto-waived`) olmadan `concepts.mjs commit` işlemi reddeder.
