---
name: melih-motion-studio
description: >-
  Web sitesi ve arayüz tasarımı, redesign ve animasyon için iki ajanlı (design-director +
  motion-director) çalışma akışı. Skill adı geçmese de kullan: "site tasarla", "ana sayfamı
  yenile", "yeniden tasarla", "landing page", "hero", "animasyon ekle", "etkileşim",
  "görsel denetim", "tasarımı değerlendir", "arayüzü güzelleştir", "mobil menüyü düzelt".
  English triggers: redesign, landing page, homepage, hero section, UI/UX audit, design
  review, motion design, scroll animation, interaction, make it look better. Salt backend,
  sunucu, DNS, SMTP, veritabanı, dokümantasyon ve tasarımla ilgisiz bakım işlerinde kullanma.
---

# Melih Motion Studio

Ana ajan için iş akışı. Alt ajansan (design-director veya motion-director) bu skill'i uygulama. Yalnızca kendi rol talimatını izle.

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
  TK --> KE[Kodlama ve entegrasyon]
  SB --> KE
  KE --> GT[Gerçek tarayıcı testleri]
  GT --> QC{Kalite kontrolü}
  QC -->|Başarılı| T[Teslim ve hafıza güncelleme]
  QC -->|Sorun bulundu| D[Düzeltme]
  D --> GT
```

## Tekil çalışma kuralı

- Kural birden fazla talimat dosyasında görünse bile (örneğin CLAUDE.md ve AGENTS.md) bir kullanıcı isteğinde **yalnızca bir** ajan çifti başlat.
- Kullanıcının o görev için verdiği açık kapsam ve istisnalar bu dosyadaki her şeyden önce gelir. Örnekler: "animasyon ekleme", "tek ajanla çalış", "sadece incele".

## Adımlar

### 1. Kapsamı sınıflandır

[references/scope-rules.md](references/scope-rules.md) dosyasını oku ve isteği şu türlerden birine yerleştir:

- `audit`: dosya değiştirilmez.
- `build`: yeni site.
- `redesign`: kapsamlı yenileme.
- `narrow`: dar kapsamlı düzeltme. Hero yazılmaz, tam redesign yapılmaz.
- `non-trigger`: bu akış başlatılmaz.

### 2. Proje tasarım hafızası

Ayrıntılar [references/project-memory.md](references/project-memory.md) dosyasında.

- `.melih-motion-studio/` dizini varsa önce oku. Önceki kararlara ve reddedilen yaklaşımlara uy.
- İlk `build`, `redesign` veya `narrow` uygulamasında, kod yazmadan önce **altı dosyanın tamamını** oluştur: `node <bu-skill-dizini>/scripts/memory.mjs init --project <proje-kökü>`. Komut çalıştırılamıyorsa `templates/memory/` altındaki altı şablonu aynı adlarla `.melih-motion-studio/` dizinine kopyala. Yalnızca bir dosya yazmak yetmez.
- `audit` isteğinde hafıza dahil hiçbir dosya yazma.

### 3. İncele ve brif yaz

İnceleme adımları [references/workflow.md](references/workflow.md) dosyasında. Şunları incele: amaç, hedef kitle, ana eylem, marka dili, teknoloji yığını, mevcut bileşenler ve varlıklar.

- Mevcut sitede başlangıç ekran görüntülerini al.
- Sıfırdan projede gerçek içerikten bir taslak çıkar.

Ardından [references/brief-template.md](references/brief-template.md) ile tek bir kısa brif yaz. Brifte çözümlenmiş skill yolları bulunur. Yolları [references/installed-paths.md](references/installed-paths.md) dosyasından al.

### 4. Yaratıcı yön (yalnızca `build` ve `redesign`)

[references/creative-direction.md](references/creative-direction.md) dosyasını izle. Kodlamadan önce üç farklı konsept tezi (A, B, C) belirle. Ajanlar bu tezleri doldurur. Sen birleştirip puanlarsın, birini gerekçesiyle seçersin.

### 5. İki ajanı aynı turda başlat

Kullanıcı aksini istemedikçe tam iki gerçek alt ajanı **aynı mesajda** başlat. Birinin bitmesini bekleyip diğerini başlatma.

- **Claude Code:** Agent/Task aracını iki kez aynı yanıtta çağır. `subagent_type` değerleri `design-director` ve `motion-director` olur.
- **Codex:** `design-director` ve `motion-director` adlı özel ajanları açıkça başlat. Bu kural, Codex'in alt ajan başlatması için gereken açık istektir.
- Her ajana aynı brifi ve rolüne ait skill yollarını ver. Skill'lerin alt ajana otomatik geçtiğini varsayma.
- Alt ajanlar dosya değiştirmez ve başka ajan açmaz.
- Araç alt ajan desteklemiyorsa bunu açıkça söyle ve iki incelemeyi sırayla kendin yap. Bunu paralel çalıştırma diye raporlama.
- İş akışını using-superpowers ile düzenle. find-skills'i yalnızca gerçek bir yetenek eksikse kullan. İstenmeyen kurulum yapma.

### 6. Birleştir ve uygula

[references/merge-and-delivery.md](references/merge-and-delivery.md) dosyasını izle.

- İki sonucu bekle. Çelişkide kullanıcının hedefi, erişilebilirlik, okunabilirlik ve performans önce gelir. Seçimini kısaca gerekçelendir.
- Dosya değişikliklerini yalnızca sen yaparsın.
- Hareket uygulamasında [references/motion-engineering.md](references/motion-engineering.md) dosyasına ve [references/motion/tech-selection.md](references/motion/tech-selection.md) dosyasına uy.
- Bağımlılığı yalnızca bu görev gerektiriyorsa ve en az sayıda ekle.

### 7. Gerçek tarayıcı testleri ve kalite kontrolü

[references/visual-qc.md](references/visual-qc.md) dosyasını izle.

- `scripts/capture.mjs` ile 360, 390, 768, 1024, 1440 ve 1920 px genişlikte çekim yap. Animasyonu %0, %25, %50, %75 ve %100 fazlarında çek.
- İkinci değerlendirmeyi aynı iki alt ajandan iste. Üçüncü bir ajan açma.
- Kritik ve önemli sorunları düzelt, sonra yeniden çek. En fazla 3 döngü yap.
- Performansı [references/performance-budget.md](references/performance-budget.md) dosyasına göre ölç (`scripts/perf.mjs`). Laboratuvar ve saha verisini ayır.
- Varsa lint, tip kontrolü, testler ve üretim derlemesini çalıştır.

### 8. Teslim ve hafıza güncellemesi

- Neyin değiştiğini, hangi testlerin çalıştığını ve hangilerinin çalışmadığını yaz.
- Ölçülmeyen bir değeri başarılı gösterme.
- Hafızayı güncelle (`audit` hariç):
  - `design-decisions.md`: seçilen konsept, gerekçe, elenen konseptler, beğenilen ve reddedilen yaklaşımlar.
  - `design-system.md`: renk, tipografi, grid, spacing, radius, component token'ları.
  - `motion-system.md`: süreler, easing, hareket ilkeleri.
  - `brand-context.md`: marka karakteri, hedef kitle, ana mesaj.
  - `references.md`: incelenen referanslar ve konsept kartları.
  - `audit-report.md`: QC bulguları ve performans değerleri.
