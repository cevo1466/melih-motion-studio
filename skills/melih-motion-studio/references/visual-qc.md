# Görsel kalite kontrolü

Kodlama bittikten sonra, teslimden önce ana ajan bu döngüyü yürütür.

## 1. Çekim (çoklu rota, HMR-güvenli, a11y ve reduced-motion)

```bash
node <skill-dizini>/scripts/capture.mjs \
  --urls "http://localhost:3000/,http://localhost:3000/fiyatlandirma,http://localhost:3000/iletisim" \
  --out .melih-motion-studio/screens/qc-1 --hero ".hero" \
  --selectors "header,.hero,main section:nth-of-type(2),footer" \
  --reduced-motion --a11y --perf [--phases none | 0,0.25,0.5,0.75,1] [--expect sahne.json] [--low-end]
```

- **Çoklu URL (`--urls`):** Sitemap'teki temel rotaların tamamını `<out>/routes/<slug>/` altında yakalar ve birleşik `manifest.json` üretir (tek `--url` geriye dönük çalışır).
- **HMR güvenli yükleme:** Varsayılan `--wait-until load` + `document.fonts.ready` + `--settle-ms 350` ile Vite/Next.js sürekli açık SSE/HMR bağlantılarında `networkidle` kilidine girmez.
- **Genişlikler:** **360, 390, 768, 1024, 1440, 1920 px**. Her genişlikte tam sayfa, bileşenler, yatay taşma, `console.error` + `pageerror`, HTTP ≥ 400 / `requestfailed` ağ hataları ve kırık görseller (`brokenImages`) toplanır.
- **Erişilebilirlik (`--a11y`) & Azaltılmış hareket (`--reduced-motion`):** Bağımlılıksız DOM a11y denetimi (`html[lang]`, `<main>`, `<h1>`/başlık sırası, `img[alt]`, adsız buton/link/input, WCAG AA kontrast) ve `prefers-reduced-motion: reduce` altında gizli kalan içerik (`opacity: 0`) kontrolü çalışır.
- **Animasyon fazları:** `editorial-reveal` ve `showcase-choreographed` işlerde **%0, %25, %50, %75, %100** fazları çekilir. Script `window.__mmsSeek(p)`, ardından hedefe odaklı ScrollTrigger, GSAP ve Web Animations API dener. `none` ve `subtle-ui` işlerde `--phases none` kullanılır.
- **Faz doğrulaması:** Yöntemin çalışması tek başına kanıt değildir. Bir faz ancak (1) seek yöntemi çalıştıysa, (2) görüntüsü komşu fazlardan en az birinden `--min-change` (varsayılan %0,2 piksel) kadar farklıysa ve (3) `--expect` verildiyse o fazın beklenen sahne kontrolleri geçtiyse `verified: true` olur. Manifest her faz çifti için değişen piksel oranını ve değişen bölgenin sınır kutusunu (`motion.<genişlik>.pairs`) yazar. Hiç değişim yoksa `static: true` olur.
- **Beklenen sahne durumu** (`--expect sahne.json`): fazlara göre seçici stilleri, görünürlük ve `window.__mmsScene()` dönüşü.
- **Geri sarma ve Yarıda kesme:** Sona gidip başa dönme (`motion.<genişlik>.rewind`) ve ara fazda tersine çevirme (`--interrupt-at`, `motion.<genişlik>.interrupt`) başa veya sona zıplamamalıdır.
- **Performans (`--perf`):** Masaüstü (1440 px) ve mobil (390 px, dokunmatik, DPR 2, CPU 4× kısıtlı) profilde FPS, p5 FPS, düşen kare oranı ve uzun görevler ölçülür; `--low-end` 360 px ve 6× kısıtlı üçüncü profili ekler. Bütçeler: [performance-budget.md](performance-budget.md).
- **Eksik `--hero` seçicisi:** Seçici sayfada bulunamazsa sessiz tam-sayfa yerine `missing: true` kaydedilir.
- Playwright yoksa script projeye paket eklemez (`--install-tools` yalnızca araç önbelleğine kurar). `audit` modunda çıktı dizini proje dışında geçici bir dizin olur.

## 2. İkinci değerlendirme (aynı iki ajan)

- İlk aşamadaki **aynı** iki alt ajana devam et:
  - Claude Code: ajan kimliğiyle `SendMessage` ya da `resume`.
  - Codex: aynı ajan thread'ine yeni mesaj.
  - Antigravity / Gemini CLI: `send_message` ile aynı `conversationId`'ye Mod C brifi.
- **Yeni bir üçüncü ajan oluşturma.** Aynı oturuma devam edilemiyorsa aynı iki rolü (`design-director`, `motion-director`) yeniden başlat ve bunu raporla.
- Mesaja `manifest.json` yolunu ve `"Mod: C"` bilgisini ekle.
- Her iki direktör teknik bulguların yanında sektör-uyumlu yaratıcı kaliteyi (tasarım, kullanılabilirlik, dönüşüm `conversion`, içerik, yaratıcılık — 1–10), konsepte sadakati (`fidelity`) ve şablon görünümünü (`templateLook`) puanlar.
- `design-director` 10 başlık değerlendirir: Typography, Composition, Spacing, Visual hierarchy, Color harmony, Brand consistency, Responsive design, Accessibility, Originality, AI-generated design patterns.
- `motion-director` 10 başlık değerlendirir: Animation timing, Easing consistency, Scroll synchronization, Storytelling, Interaction responsiveness, Mobile behavior, Reduced motion, Performance, Layout stability, Animation cleanup.

## 3. Kalite kapısı

- **Tam işler (`build`, `redesign`, `hero`):**
  ```bash
  node <skill-dizini>/scripts/perf.mjs --url http://localhost:3000 --form-factor mobile --json > /tmp/perf.json
  node <skill-dizini>/scripts/concepts.mjs gate --project <kök> \
    --manifest .melih-motion-studio/screens/qc-1/manifest.json \
    --scores puan.json --perf-report /tmp/perf.json --record
  ```
- **Dar kapsamlı işler (`narrow`):**
  ```bash
  node <skill-dizini>/scripts/concepts.mjs gate --project <kök> \
    --manifest .melih-motion-studio/screens/qc-1/manifest.json \
    --technical-only --motion-tier subtle-ui
  ```

**Görsel kalite, teknik testlerin başarılı olmasıyla eşdeğer değildir.** Tam işlerde kapı teknik koşullar ile sektör-ağırlıklı yaratıcı koşullar birlikte sağlanınca geçer. Ayrıntı: [creative-concept-engine.md](creative-concept-engine.md#kalite-kapısı-teknik-geçiş-görsel-kalite-değildir).

## 4. Düzeltme döngüsü

- Önce `kritik`, sonra `önemli` sorunları düzelt. `küçük` olanları rapora yaz.
- Her düzeltmeden sonra **yeniden çek** ve yalnızca değişen görüntüleri tekrar değerlendirt.
- **En fazla 3 döngü** yap. Sorun devam ederse durdur ve açıkça raporla: sorun, denenen çözümler, kanıt görüntüleri.

## 5. Dürüstlük kuralları

- Görmediğin bir ekran görüntüsünü incelemiş gibi davranma. Raporda yalnızca `manifest.json` içinde bulunan ve gerçekten açılan dosyaları an.
- Çekim yapılamadıysa (tarayıcı yok, sunucu açılmadı) bunu "yapılamadı" diye yaz. Görsel QC'yi geçti sayma.
- `verified: false` olan fazları, `ok: null` olan geri sarma ve kesme ölçümlerini "ölçülemedi" diye yaz; geçti sayma.
- QC sonucunu ve kapı kararını `.melih-motion-studio/audit-report.md` dosyasına yaz (`audit` modunda yalnızca izin verilirse).
