---
name: melih-motion-studio
description: >-
  Web sitesi ve arayüz tasarımı, redesign ve animasyon için iki ajanlı (design-director +
  motion-director) merkezi ajans orkestratörü. Skill adı geçmese de kullan: "site tasarla",
  "ana sayfamı yenile", "yeniden tasarla", "landing page", "hero", "animasyon ekle", "etkileşim",
  "görsel denetim", "tasarımı değerlendir", "arayüzü güzelleştir", "mobil menüyü düzelt".
  English triggers: redesign, landing page, homepage, hero section, UI/UX audit, design
  review, motion design, scroll animation, interaction, make it look better. Salt backend,
  sunucu, DNS, SMTP, veritabanı, dokümantasyon, görsel olmayan API/tip/test ve tasarımla ilgisiz bakım işlerinde kullanma.
---

# Melih Motion Studio — Ajans Tasarım İşletim Sistemi

Ana ajan için **13 aşamalı** tek yetkili orkestratör iş akışı. Alt ajansan (`design-director` veya `motion-director`) bu skill'i uygulama; yalnızca kendi rol talimatını izle. 21 (+1) üçüncü parti tasarım/animasyon skill'i özel `vendor/` uzmanlık kütüphanesinde izole durur; ana ajan bu akış dışında başka tasarım/motion/brainstorming skill'lerini kendiliğinden tetiklemez ([references/skill-registry.md](references/skill-registry.md)).

```mermaid
flowchart TD
  U[Kullanıcının isteği] --> K[Kalıcı kurallar]
  K --> M[Melih Motion Studio]
  M --> H[Proje tasarım hafızası]
  H --> A[Ana ajan]
  A --> DD[Design Director]
  A --> MD[Motion Director]
  DD --> TK[Tasarım kararları]
  MD --> SB[Animasyon storyboard]
  TK --> ON{Konsept onayı}
  SB --> ON
  ON -->|Onaylı| KE[Kodlama ve entegrasyon]
  KE --> GT[Gerçek tarayıcı testleri]
  GT --> QC{Kalite kontrolü}
  QC -->|Başarılı| T[Teslim ve hafıza güncelleme]
  QC -->|Sorun bulundu| D[Düzeltme]
  D --> GT
```

## Tekil çalışma ve öncelik kuralı

- Kural birden fazla talimat dosyasında görünse bile (örneğin `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) bir kullanıcı isteğinde **yalnızca bir** ajan çifti başlat.
- **4 seviyeli öncelik:** `1. Görevdeki açık kullanıcı talimatı/istisnası > 2. Onaylı müşteri brifi & proje hafızası > 3. Sektör stratejisi (strategy.mjs) > 4. Vendor uzmanlık kütüphanesi` ([references/skill-registry.md](references/skill-registry.md)).
- Kullanıcının "animasyon ekleme", "tek ajanla çalış", "sadece incele" veya "direkt uygula" gibi açık istisnaları her şeyden önce gelir.

## 13 aşamalı ajans iş akışı

### Aşama 1. Kapsam sınıflandırma ve kod tabanı ön-analizi
[references/scope-rules.md](references/scope-rules.md) ile isteği tek bir türe ayır: `audit`, `build`, `redesign`, `narrow` veya `non-trigger`.
- `non-trigger` (backend, sunucu, DNS/SMTP, DB, dokümantasyon, görsel olmayan frontend API/tip/test/build) işlerinde akışı başlatma.
- Mevcut projede salt-okunur ön-analizi çalıştır:
  `node <skill-dizini>/scripts/analyze-tools.mjs --project <kök> [--vendor <vendor-dizini>] [--archetype <id>] --json`
- Mevcut `.melih-motion-studio/` hafızası varsa oku (`memory.mjs read --project <kök> --summary`). `audit` modunda hiçbir dosya yazma; ilk `build`/`redesign`/`narrow` işinde 8 dosyalık hafızayı kur: `node <skill-dizini>/scripts/memory.mjs init --project <kök>` ([references/project-memory.md](references/project-memory.md)).

### Aşama 2. Müşteri keşfi ve brif doğrulaması (`build` / `redesign`)
[references/discovery-and-ia.md](references/discovery-and-ia.md) uyarınca eksik kritik bilgileri tek mesajda (Ask-Once) topla. `narrow` ve `audit` işlerinde bu aşama **atlanır**.

### Aşama 3. Marka kimliği ve görsel varlık envanteri
Logo, kurumsal renk kılavuzu (sabit marka paleti varsa `fixedBrandPalette: true`), font lisansları, gerçek fotoğraf/video varlıkları ve KVKK/yasal metinleri `.melih-motion-studio/asset-inventory.md` dosyasına işle. Olmayan veriyi uydurma; `"doğrulanmalı"` yaz.

### Aşama 4. Hedef kitle, sektör stratejisi ve dönüşüm
Sektör arketipini, `Motion Tier` seviyesini (`none` | `subtle-ui` | `editorial-reveal` | `showcase-choreographed`), sektör-uyumlu ağırlıkları ve direktör başına **en çok 3 (`≤ 3`) vendor skill'ini** belirle ([references/sector-archetypes.md](references/sector-archetypes.md)):
```bash
node <skill-dizini>/scripts/strategy.mjs --sector "<sektör>" --scope <tür> [--stack nextjs,tailwind] [--no-motion] --json
```
`brand-context.md` içindeki **Marka değerlendirmesi** bölümünü doldur (hedef kitle, ürün vaadi, somut kanıt, ana dönüşüm hedefi, rakipler ve farkımız) ve `memory.mjs check --project <kök>` ile doğrula.

### Aşama 5. Bilgi mimarisi, sitemap ve kullanıcı yolculuğu
Çok sayfalı rota haritasını, üst/alt gezinmeyi ve dönüşüm hunisini `.melih-motion-studio/information-architecture.md` dosyasına yaz. [references/workflow.md](references/workflow.md) ve [references/brief-template.md](references/brief-template.md) ile iki direktöre verilecek tek brifi hazırla (çözümlenmiş vendor yolları [references/installed-paths.md](references/installed-paths.md) dosyasından alınır).

### Aşama 6. Creative Concept Engine — Konsept üretimi (`build`, `redesign`, hero)
`narrow` ve `audit` işlerinde bu adımı atla ([references/creative-concept-engine.md](references/creative-concept-engine.md), [references/creative-direction.md](references/creative-direction.md)).
1. `node <skill-dizini>/scripts/concepts.mjs init --project <kök> --kind build|redesign|hero --archetype <arketip> --motion-tier <tier>`
2. Markayı, hedef kitleyi, en az iki rakibi ve değer önerisini analiz et; birbirinden gerçekten farklı **en az üç** konsept tezi yaz.

### Aşama 7. Paralel Design Director + Motion Director (aynı turda)
Kullanıcı aksini istemedikçe tam iki salt-okunur alt ajanı **aynı mesajda** başlat (birinin bitmesini bekleme). Her direktör brifte kendi rolü için seçilen **en çok 3 (`≤ 3`) vendor skill'ini** okur:
- **Claude Code:** Aynı yanıtta iki Agent/Task çağrısı (`subagent_type: design-director` ve `motion-director`).
- **Codex:** `design-director` ve `motion-director` özel ajanlarını aynı turda açıkça başlat.
- **Antigravity / Gemini CLI:** Statik ajan kaydı yoktur; kurulu rol dosyalarını (`~/.gemini/melih-motion-studio/roles/`) okuyup `invoke_subagent` ile iki salt-okunur `research` alt ajanını aynı turda çalıştır (bunu dürüstçe çalışma-zamanı dağıtımı olarak raporla).
- Araç alt ajan desteklemiyorsa bunu açıkça bildir ve iki rolün incelemesini sırayla kendin yap; paralel diye raporlama.

Mod B'de iki direktör bağımsız çalışır ve her konsepti altı kriterde 1–5 puanlar: **özgünlük, marka uyumu, görsel kalite, hikâye anlatımı, kullanılabilirlik, performans**.

### Aşama 8. Orkestratör birleştirme ve çatışma çözümü
İki direktörün çıktılarını [references/skill-registry.md](references/skill-registry.md) çatışma matrisine ve [references/merge-and-delivery.md](references/merge-and-delivery.md) önceliğine göre birleştir. En yüksek puanlı konsepti gerekçesiyle seç; `editorial-reveal` veya `showcase-choreographed` için art direction, storyboard ve animasyon koreografisini tamamla (`none`/`subtle-ui` için storyboard zorunlu değildir). `concepts.mjs check --project <kök>` hatasız geçene kadar düzelt.

### Aşama 9. Kullanıcı/Müşteri Konsept Onayı (Zorunlu Durak)
`build` ve `redesign` işlerinde **kullanıcı onayı olmadan kodlamaya geçme**:
- 3 konsept özetini, seçilen yönü, `Motion Tier` kararını ve sitemap'i kullanıcıya sun.
- Onay sonrası kaydet:
  ```bash
  node <skill-dizini>/scripts/concepts.mjs approve --project <kök> --by "<onaylayan>" --note "…"
  node <skill-dizini>/scripts/concepts.mjs commit --project <kök>
  ```
- Kullanıcı açıkça "onay beklemeden direkt uygula" dediyse `approve --waive` ile belgele.

### Aşama 10. Kod uygulaması (yalnızca ana ajan)
Dosya değişikliklerini yalnızca ana ajan yapar. Hareket uygulamasında [references/motion-engineering.md](references/motion-engineering.md) ve [references/motion/tech-selection.md](references/motion/tech-selection.md) kurallarına uy; `Motion Tier: none` işlerde sıfır animasyon bağımlılığı ekle.

### Aşama 11. Çok sayfalı gerçek tarayıcı testleri
[references/visual-qc.md](references/visual-qc.md) uyarınca `scripts/capture.mjs` ile 360, 390, 768, 1024, 1440 ve 1920 px genişliklerde, çoklu rotalarda (`--urls`), `--reduced-motion`, DOM erişilebilirlik (`--a11y`), ağ/konsol/kırık görsel ve `--perf` (masaüstü + CPU 4× mobil) çekimi yap. `editorial-reveal` ve `showcase-choreographed` işlerde %0, %25, %50, %75, %100 fazları piksel farkı, geri sarma ve yarıda kesme ile doğrulanır; `none`/`subtle-ui` işlerde `--phases none` kullanılır.

### Aşama 12. Erişilebilirlik, performans ve görsel QC kapısı
- Performansı [references/performance-budget.md](references/performance-budget.md) uyarınca ölç (`scripts/perf.mjs --form-factor mobile|desktop --json`); lab ve saha verisini ayır.
- İkinci değerlendirmeyi **aynı iki alt ajandan** iste ("Mod: C"). Üçüncü bir ajan açma.
- Kapıyı çalıştır:
  - Tam işler: `concepts.mjs gate --project <kök> --manifest … --scores … [--perf-report …] --record`
  - `narrow` işleri: `concepts.mjs gate --project <kök> --manifest … --technical-only [--motion-tier …]`
- **Teknik testlerin geçmesi görsel kalite sayılmaz:** tam işlerde teknik ve sektör-ağırlıklı yaratıcı kalite (dönüşüm dahil) birlikte geçince kapı açılır. Kritik/önemli sorunları düzeltip yeniden çek (**En fazla 3 döngü**).

### Aşama 13. Nihai ajans teslimat raporu ve hafıza güncellemesi
[references/merge-and-delivery.md](references/merge-and-delivery.md) biçiminde teslim et: sektör stratejisi, seçilen `≤ 3` skill'ler, konsept ve onay durumu, çalıştırılan/çalıştırılamayan testler, lab/saha performans ve QC kapısı sonucu. Ölçülmeyen değeri geçti gösterme. Kullanıcı tepkisini `memory.mjs feedback --project <kök> --outcome kabul|ret|revize --subject … --reason …` ile kaydet ve 8 hafıza dosyasını (`audit` hariç) güncelle.
