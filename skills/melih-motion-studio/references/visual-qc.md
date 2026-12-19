# Görsel kalite kontrolü

Kodlama bittikten sonra, teslimden önce ana ajan bu döngüyü yürütür.

## 1. Çekim

```bash
node <skill-dizini>/scripts/capture.mjs --url http://localhost:3000 \
  --out .melih-motion-studio/screens/qc-1 --hero ".hero" \
  --selectors "header,.hero,main section:nth-of-type(2),footer" --perf [--expect sahne.json] [--low-end]
```

- Genişlikler: **360, 390, 768, 1024, 1440, 1920 px**. Her genişlikte tam sayfa ve önemli bileşenler çekilir.
- Animasyon fazları: **%0, %25, %50, %75, %100**. Script `window.__mmsSeek(p)`, ardından ScrollTrigger, GSAP ve Web Animations API yöntemini dener.
- **Faz doğrulaması:** Yöntemin çalışması tek başına kanıt değildir. Bir faz ancak (1) seek yöntemi çalıştıysa, (2) görüntüsü komşu fazlardan en az birinden `--min-change` (varsayılan %0,2 piksel) kadar farklıysa ve (3) `--expect` verildiyse o fazın beklenen sahne kontrolleri geçtiyse `verified: true` olur. Manifest her faz çifti için değişen piksel oranını ve değişen bölgenin sınır kutusunu (`motion.<genişlik>.pairs`) yazar. Hiç değişim yoksa `static: true` olur.
- **Beklenen sahne durumu** (`--expect sahne.json`): fazlara göre seçici stilleri, görünürlük ve `window.__mmsScene()` dönüşü.

  ```json
  { "phases": {
    "0":   [{ "selector": ".hero h1", "style": { "opacity": "0" } }, { "scene": "intro" }],
    "0.5": [{ "selector": ".hero h1", "style": { "opacity": { "min": 0.4, "max": 0.8 } } }],
    "1":   [{ "selector": ".hero .cta", "visible": true }, { "scene": "reveal" }]
  } }
  ```

- **Geri sarma:** sona gidip başa dönülünce ilk faz görüntüsü yeniden elde edilmeli (`motion.<genişlik>.rewind`).
- **Yarıda kesme:** ara fazda (`--interrupt-at`, varsayılan 0.5) animasyon tersine çevrilir; başa veya sona zıplarsa `interrupt.ok: false` olur. Yöntem sırası `window.__mmsInterrupt(p, ms)`, ScrollTrigger, GSAP `reverse()`, WAAPI `reverse()`.
- Kendi animasyonunu yazarken geliştirme ortamında `window.__mmsSeek = (p) => tl.progress(p)`, `window.__mmsInterrupt = (p) => { tl.progress(p).reverse(); }` ve `window.__mmsScene = () => sahneAdı` kancalarını eklemek ölçümü güvenilir yapar.
- **Performans** (`--perf`): masaüstü (1440 px) ve mobil (390 px, dokunmatik, DPR 2, CPU 4× kısıtlı) profilde kaydırma sırasında FPS, p5 FPS, düşen kare oranı ve uzun görevler ölçülür; `--low-end` 360 px ve 6× kısıtlı üçüncü profili ekler. Bütçeler: [performance-budget.md](performance-budget.md).
- Playwright yoksa script projeye paket eklemez. Çalıştırılacak `npx --yes -p playwright@… node …` komutunu yazdırır. Tarayıcı indirmesi kullanıcıya bildirilir.
- `audit` modunda çıktı dizini olarak proje dışında geçici bir dizin kullan.

## 2. İkinci değerlendirme (aynı iki ajan)

- İlk aşamadaki **aynı** iki alt ajana devam et:
  - Claude Code'da ajan kimliğiyle SendMessage ya da resume.
  - Codex'te aynı ajan thread'ine yeni mesaj.
- **Yeni bir üçüncü ajan oluşturma.** Aynı oturuma devam edilemiyorsa aynı iki rolü (design-director, motion-director) yeniden başlat ve bunu raporla.
- Mesaja `manifest.json` yolunu ve "Mod: C" bilgisini ekle.
- Her iki direktör teknik bulguların yanında yaratıcı kaliteyi Awwwards ölçütleriyle 1–10 puanlar (tasarım, kullanılabilirlik, yaratıcılık, içerik), uygulamanın seçilen konsepte sadık olup olmadığını ve şablon görünümünü işaretler.
- design-director 10 başlık değerlendirir: Typography, Composition, Spacing, Visual hierarchy, Color harmony, Brand consistency, Responsive design, Accessibility, Originality, AI-generated design patterns.
- motion-director 10 başlık değerlendirir: Animation timing, Easing consistency, Scroll synchronization, Storytelling, Interaction responsiveness, Mobile behavior, Reduced motion, Performance, Layout stability, Animation cleanup.

## 3. Kalite kapısı

Direktörlerin yaratıcı puanlarını `puan.json` dosyasına yaz ve kapıyı çalıştır:

```bash
node <skill-dizini>/scripts/concepts.mjs gate --project <kök> --manifest .melih-motion-studio/screens/qc-1/manifest.json --scores puan.json --record
```

**Görsel kalite, teknik testlerin başarılı olmasıyla eşdeğer değildir.** Kapı teknik koşullar (taşma, sayfa hatası, faz doğrulaması, geri sarma, yarıda kesme, performans bütçesi) ile yaratıcı koşullar (her direktör için ağırlıklı puan ≥ 7, hiçbir ölçüt < 6, konsepte sadakat, şablon görünümü yok) birlikte sağlanınca geçer. Ayrıntı: [creative-concept-engine.md](creative-concept-engine.md#kalite-kapısı-teknik-geçiş-görsel-kalite-değildir). Konsept motoru çalışmayan `narrow` işlerinde kapı yalnızca teknik koşullarla değerlendirilir ve bu raporda belirtilir.

## 4. Düzeltme döngüsü

- Önce `kritik`, sonra `önemli` sorunları düzelt. `küçük` olanları rapora yaz.
- Her düzeltmeden sonra **yeniden çek** ve yalnızca değişen görüntüleri tekrar değerlendirt.
- **En fazla 3 döngü** yap. Sorun devam ederse durdur ve açıkça raporla: sorun, denenen çözümler, kanıt görüntüleri.

## 5. Dürüstlük kuralları

- Görmediğin bir ekran görüntüsünü incelemiş gibi davranma. Raporda yalnızca `manifest.json` içinde bulunan ve gerçekten açılan dosyaları an.
- Çekim yapılamadıysa (tarayıcı yok, sunucu açılmadı) bunu "yapılamadı" diye yaz. Görsel QC'yi geçti sayma.
- `verified: false` olan fazları, `ok: null` olan geri sarma ve kesme ölçümlerini "ölçülemedi" diye yaz; geçti sayma.
- QC sonucunu ve kapı kararını `.melih-motion-studio/audit-report.md` dosyasına yaz (`audit` modunda yalnızca izin verilirse).
