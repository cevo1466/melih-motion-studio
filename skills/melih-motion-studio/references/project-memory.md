# Proje tasarım hafızası

Her projenin kökünde, o projeye özel kalıcı bir tasarım hafızası tutulur:

```
.melih-motion-studio/
  brand-context.md            sektör/arketip, Motion Tier, marka değerlendirmesi, ses tonu
  design-system.md            renk, tipografi, grid, spacing, radius, component standartları
  motion-system.md            süreler, easing token'ları, hareket ilkeleri
  design-decisions.md         tarihli kararlar, gerekçeler, beğenilen ve reddedilen yaklaşımlar
  references.md               görsel referanslar ve kullanılan konseptler
  audit-report.md             son denetim ve QC raporu
  asset-inventory.md          logo, font, fotoğraf/video ve KVKK/yasal varlık envanteri
  information-architecture.md çok sayfalı sitemap, gezinme ve dönüşüm hunisi
  concepts.json               Creative Concept Engine turları (analiz, konseptler, onay, puanlar, QC kapısı)
  feedback.json               kabul / ret / revize kayıtları (makine okunur)
```

Sekiz Markdown dosyası `memory.mjs init` ile tek seferde oluşturulur. `concepts.json` ve `feedback.json` betikler tarafından yazılır.

## Ne zaman

- **Oku:** Akış her tetiklendiğinde, briften önce. Uzun süreli ajans projelerinde bağlamı şişirmemek için `node <skill-dizini>/scripts/memory.mjs read --project <kök> --summary` kullan (en güncel kararları ve son ret kaydını korur).
- **Oluştur:** İlk `build`, `redesign` veya `narrow` uygulamasında: `node <skill-dizini>/scripts/memory.mjs init --project <proje-kökü>`. Komut var olan hiçbir dosyayı ezmez.
- **Güncelle:** Teslimden sonra, kalıcı olan her kararı ilgili dosyaya ekle.
- **Doğrula:** `node <skill-dizini>/scripts/memory.mjs check --project <kök>` sekiz dosyanın dolu olduğunu ve `brand-context.md` içindeki marka değerlendirmesinin (hedef kitle, ürün vaadi, somut kanıt, ana dönüşüm hedefi, rakipler ve farkımız — TR veya EN) anlamlı değerlerle doldurulduğunu denetler (`-`, `TBD`, `N/A` reddedilir; `"doğrulanmalı"` / `"to-verify"` kabul edilir).
- **Audit-only:** `audit` isteğinde hafıza dahil **hiçbir dosya yazılmaz**. Raporu sohbette ver ve "Raporu `.melih-motion-studio/audit-report.md` dosyasına kaydedeyim mi?" diye sor.
- Kullanıcı "hafıza tutma" derse yazma.

## Ölçülebilir geri bildirim

Kullanıcı bir tasarımı kabul ettiğinde, reddettiğinde veya revize ettirdiğinde kaydet:

```bash
node <skill-dizini>/scripts/memory.mjs feedback --project <kök> --outcome ret \
  --subject "Koyu hero" --reason "marka sıcak görünmeli" \
  --evidence .melih-motion-studio/screens/qc-1/w390-full.png --metric "CTA tıklama %2,1 → %1,4" --concept A
```

- Kayıt `feedback.json` dosyasına ve `design-decisions.md` içindeki **Geri bildirim kaydı** tablosuna yazılır. Kanıt proje içinde var olan bir dosya olmalıdır.
- `--concept` son konsept turundaki konseptin parmak izini kopyalar. `concepts.mjs check` reddedilen bir konsepte benzeyen yeni konsepti engeller.
- `memory.mjs read` (ve `--summary`) kabul/ret/revize sayılarını ve son reddi özetler; brif yazmadan önce oku.

## Saklanan bilgiler

Marka karakteri, hedef kitle, renk paleti, tipografi, grid sistemi, spacing sistemi, border radius kuralları, component standartları, animasyon süreleri, easing değerleri, görsel referanslar, varlık envanteri, sitemap/IA, alınan tasarım kararları, kullanıcının beğendiği ve reddettiği yaklaşımlar.

## Gizlilik ve global/proje yalıtımı

- Hafıza yalnızca **bu projenin kökünde** tutulur. Global kural dosyalarına (`~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`, `~/.gemini/GEMINI.md`) asla müşteri adı, sunucu IP'si, proje kuralları veya marka kararları yazılmaz.
- Tek istisna, projeler arası tekrarı önleyen konsept defteridir (`~/.local/state/melih-motion-studio/concept-ledger.json`). Deftere yalnızca proje yolunun 16 karakterlik SHA-256 özeti, tarih, iş türü, arketip ve soyut parmak izi yazılır; marka adı ve müşteri PII yazılmaz. "hafıza tutma" denirse ya da `MMS_NO_LEDGER=1` ise deftere de yazılmaz.
- Başka bir projenin hafızasını okuma ve bilgisini bu projeye taşıma.
- Gizli veri yazma: API anahtarı, müşteri PII, iç URL.
- Dosyalar düz Markdown'dır ve kullanıcı isterse repoya commit edilebilir.

## Okuma kısayolları

- Tam döküm: `node <skill-dizini>/scripts/memory.mjs read --project <kök>`
- Sınırlı özet (< 4000 karakter): `node <skill-dizini>/scripts/memory.mjs read --project <kök> --summary`
