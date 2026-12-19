# Proje tasarım hafızası

Her projenin kökünde, o projeye özel kalıcı bir tasarım hafızası tutulur:

```
.melih-motion-studio/
  brand-context.md      marka karakteri, hedef kitle, ses tonu
  design-system.md      renk, tipografi, grid, spacing, radius, component standartları
  motion-system.md      süreler, easing token'ları, hareket ilkeleri
  design-decisions.md   tarihli kararlar, gerekçeler, beğenilen ve reddedilen yaklaşımlar
  references.md         görsel referanslar ve kullanılan konseptler
  audit-report.md       son denetim ve QC raporu
  concepts.json         Creative Concept Engine turları (analiz, konseptler, puanlar, seçim, storyboard, QC kapısı)
  feedback.json         kabul / ret / revize kayıtları (makine okunur)
```

Altı Markdown dosyası zorunludur. `concepts.json` ve `feedback.json` betikler tarafından yazılır.

## Ne zaman

- **Oku:** Akış her tetiklendiğinde, briften önce. Dizin varsa kararlar bağlayıcıdır. Kullanıcı açıkça değiştirmedikçe reddedilen yaklaşımlara geri dönme.
- **Oluştur:** İlk `build`, `redesign` veya `narrow` uygulamasında: `node <skill-dizini>/scripts/memory.mjs init --project <proje-kökü>`. Komut var olan hiçbir dosyayı ezmez.
- **Güncelle:** Teslimden sonra, kalıcı olan her kararı ilgili dosyaya ekle.
- **Doğrula:** `node <skill-dizini>/scripts/memory.mjs check --project <kök>` altı dosyanın dolu olduğunu ve `brand-context.md` içindeki marka değerlendirmesinin (hedef kitle, ürün vaadi, somut kanıt, ana dönüşüm hedefi) doldurulduğunu denetler. Hero ve konsept çalışmasından önce çalıştır.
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
- `memory.mjs read` kabul/ret/revize sayılarını ve son reddi özetler; brif yazmadan önce oku.
- Ölçüm yoksa uydurma; alanı boş bırak.

## Saklanan bilgiler

Marka karakteri, hedef kitle, renk paleti, tipografi, grid sistemi, spacing sistemi, border radius kuralları, component standartları, animasyon süreleri, easing değerleri, görsel referanslar, alınan tasarım kararları, kullanıcının beğendiği ve reddettiği yaklaşımlar.

## Gizlilik ve yalıtım

- Hafıza yalnızca **bu projenin kökünde** tutulur. Global dizinlere (`~/.claude`, `~/.codex`) yazılmaz.
- Tek istisna, projeler arası tekrarı önleyen konsept defteridir (`~/.local/state/melih-motion-studio/concept-ledger.json`). Deftere yalnızca proje yolunun kısa özeti, tarih, iş türü ve soyut parmak izi (hero düzeni, kompozisyon, teknik, palet) yazılır; marka adı ve içerik yazılmaz. "hafıza tutma" denirse ya da `MMS_NO_LEDGER=1` ise deftere de yazılmaz.
- Başka bir projenin hafızasını okuma ve bilgisini bu projeye taşıma. Konsept tekrarını önlemek için yalnızca bu projenin `references.md` dosyasına bak.
- Gizli veri yazma: anahtar, müşteri verisi, iç URL.
- Dosyalar düz Markdown'dır ve kullanıcı isterse repoya commit edilebilir.

## Okuma kısayolu

`node <skill-dizini>/scripts/memory.mjs read --project <kök>` altı dosyanın birleşik özetini yazdırır.
