# Performans bütçesi

Uygun projelerde (pazarlama sitesi, landing page, ürün sayfası) şu hedefleri kullan. Uygulama içi panolarda ve yoğun 3B işlerde hedefleri gerekçeyle uyarlayıp raporla.

| Ölçüt | Hedef | Kaynak |
| --- | --- | --- |
| Lighthouse Performance | ≥ 90 | Lab |
| Lighthouse Accessibility | ≥ 95 | Lab |
| Lighthouse Best Practices | ≥ 95 | Lab |
| Lighthouse SEO | ≥ 95 | Lab |
| LCP | ≤ 2.5 s | Lab ve saha |
| CLS | ≤ 0.1 | Lab ve saha |
| INP | ≤ 200 ms | **Yalnızca saha** (CrUX/RUM) |
| Kare hızı | Uygun cihazlarda 60 FPS hedefi | `capture.mjs --perf` (lab) |

### Kaydırma sırasında kare ve uzun görev bütçesi (`capture.mjs --perf`, lab)

| Profil | Koşul | Ortalama FPS | p5 FPS | Düşen kare | En uzun görev | Engelleme (>50 ms kısımlar) |
| --- | --- | --- | --- | --- | --- | --- |
| desktop | 1440 px, kısıtsız | ≥ 55 | ≥ 45 | ≤ %5 | ≤ 100 ms | ≤ 100 ms |
| mobile | 390 px, dokunmatik, DPR 2, CPU 4× | ≥ 50 | ≥ 30 | ≤ %10 | ≤ 200 ms | ≤ 200 ms |
| low-end (`--low-end`) | 360 px, DPR 2, CPU 6× | ≥ 40 | ≥ 24 | ≤ %20 | ≤ 300 ms | ≤ 400 ms |

Yalnızca 1440 px ölçümü yeterli değildir; mobil profil her zaman raporlanır. CPU kısıtlaması uygulanamazsa manifest bunu `throttled: false` ile belirtir ve sonuç kısıtlı ölçüm sayılmaz. Bu değerler laboratuvar tahminidir; gerçek cihaz ve saha verisinin yerine geçmez.

## Ölçüm

```bash
node <skill-dizini>/scripts/perf.mjs --url http://localhost:3000            # Lighthouse'u npx ile çalıştırır
node <skill-dizini>/scripts/perf.mjs --lhr rapor.json                        # var olan raporu değerlendirir
node <skill-dizini>/scripts/perf.mjs --lhr rapor.json --field crux.json      # saha verisini ayrıca ekler
```

- **Lab ve saha verisini ayrı raporla.** Lab: Lighthouse, Playwright. Saha: CrUX, RUM.
- INP laboratuvarda ölçülemez. TBT yalnızca bir vekil olarak gösterilir, INP yerine geçmez. Saha verisi yoksa INP **ölçülmedi** olarak yazılır.
- Lighthouse veya Chrome yoksa sonuç "ölçülmedi" olur. Asla "geçti" yazılmaz.
- Geliştirme sunucusu değil, üretim derlemesi ölçülür (`build` + `preview`/`start`). Ölçülemediyse bunu belirt.

## Kontrol listesi

- **Gereksiz JavaScript:** Kullanılmayan kütüphane ya da eklenti var mı? GSAP eklentileri yalnızca kullanılanlar mı kayıtlı? Ağır bileşenler `import()` ile tembel yükleniyor mu?
- **Sürekli çalışan animasyonlar:** Görünmeyen öğelerde döngü duruyor mu (IntersectionObserver, `document.hidden`)? rAF döngüsü kontrol altında mı?
- **Memory leak:** Rota değişiminde timeline, ScrollTrigger, listener ve WebGL bağlamı temizleniyor mu? Heap snapshot'ı iki gezinmeden sonra büyüyor mu?
- **Layout thrashing:** Okuma (`getBoundingClientRect`) ve yazma aynı karede iç içe mi? `transform` ve `opacity` dışındaki özellikler mi canlandırılıyor?
- **Gereksiz WebGL:** Aynı etki CSS veya SVG ile yapılabilir mi? Mobilde DPR sınırı (`min(devicePixelRatio, 2)`) var mı? Görünmezken render duruyor mu?
- **Görseller ve fontlar:** Doğru boyut, `srcset`, AVIF/WebP, `font-display: swap`, LCP görseline `fetchpriority="high"`.
