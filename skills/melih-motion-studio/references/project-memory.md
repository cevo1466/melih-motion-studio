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
```

## Ne zaman

- **Oku:** Akış her tetiklendiğinde, briften önce. Dizin varsa kararlar bağlayıcıdır. Kullanıcı açıkça değiştirmedikçe reddedilen yaklaşımlara geri dönme.
- **Oluştur:** İlk `build`, `redesign` veya `narrow` uygulamasında: `node <skill-dizini>/scripts/memory.mjs init --project <proje-kökü>`. Komut var olan hiçbir dosyayı ezmez.
- **Güncelle:** Teslimden sonra, kalıcı olan her kararı ilgili dosyaya ekle.
- **Audit-only:** `audit` isteğinde hafıza dahil **hiçbir dosya yazılmaz**. Raporu sohbette ver ve "Raporu `.melih-motion-studio/audit-report.md` dosyasına kaydedeyim mi?" diye sor.
- Kullanıcı "hafıza tutma" derse yazma.

## Saklanan bilgiler

Marka karakteri, hedef kitle, renk paleti, tipografi, grid sistemi, spacing sistemi, border radius kuralları, component standartları, animasyon süreleri, easing değerleri, görsel referanslar, alınan tasarım kararları, kullanıcının beğendiği ve reddettiği yaklaşımlar.

## Gizlilik ve yalıtım

- Hafıza yalnızca **bu projenin kökünde** tutulur. Global dizinlere (`~/.claude`, `~/.codex`) yazılmaz.
- Başka bir projenin hafızasını okuma ve bilgisini bu projeye taşıma. Konsept tekrarını önlemek için yalnızca bu projenin `references.md` dosyasına bak.
- Gizli veri yazma: anahtar, müşteri verisi, iç URL.
- Dosyalar düz Markdown'dır ve kullanıcı isterse repoya commit edilebilir.

## Okuma kısayolu

`node <skill-dizini>/scripts/memory.mjs read --project <kök>` altı dosyanın birleşik özetini yazdırır.
