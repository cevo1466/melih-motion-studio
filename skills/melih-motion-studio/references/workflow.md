# Ana ajanın çalışma düzeni

## İnceleme

1. **Amaç ve ana eylem.** Kullanıcı ilk ekranda ne yapmalı? (kayıt, demo, satın alma, iletişim)
2. **Hedef kitle ve marka dili.** README, mevcut metinler, logo, renkler, `.melih-motion-studio/brand-context.md`.
2a. **Marka değerlendirmesi.** Hedef kitle, ürün vaadi, somut kanıt (kaynağıyla) ve ana dönüşüm hedefi (ölçütüyle). En az iki rakibin sitesine bak: hangi kalıbı kullanıyorlar, bizi ne ayırır? Bilinmeyeni "doğrulanmalı" diye işaretle. Sonucu `brand-context.md` dosyasına yaz.
3. **Teknoloji yığını.** `package.json`, framework (Next.js, Astro, Vite, statik HTML), stil sistemi (Tailwind, CSS Modules), mevcut animasyon kütüphaneleri.
4. **Bileşenler ve varlıklar.** Mevcut tasarım token'ları, ikonlar, görseller, fontlar.
5. **Mevcut durum.** Siteyi çalıştır. Başlangıç görüntülerini `scripts/capture.mjs` ile al (`--out .melih-motion-studio/screens/baseline` ya da audit modunda geçici bir dizin).
6. **Sıfırdan projede** gerçek içerikten bir taslak çıkar: başlık, alt başlık, 3 fayda, ana eylem. Lorem ipsum ya da uydurma istatistik kullanma.

## Ajan başlatma

- İki ajanı aynı mesajda başlat ve aynı brifi ver ([brief-template.md](brief-template.md)).
- Her ajana kendi rolüne ait çözümlenmiş skill yollarını yaz ([installed-paths.md](installed-paths.md)).
- Ajanlar bağımsız çalışır. Birinin çıktısını diğerine ilk turda verme.
- Ajanlar dosya yazmaz. Uygulama senin işin. Böylece aynı bileşen üzerinde çakışma olmaz.

## Araç farkları

| Araç | Paralel başlatma | İkinci değerlendirme (aynı ajan) |
| --- | --- | --- |
| Claude Code | Tek yanıtta iki Agent/Task çağrısı, `subagent_type: design-director` / `motion-director` | Ajan kimliğiyle SendMessage ya da resume |
| Codex | Adlandırılmış iki özel ajanı aynı turda başlat | Aynı ajan thread'ine yeni mesaj |

Destek yoksa durumu açıkça bildir ve incelemeleri sırayla yap. Bunu "paralel" diye raporlama.
