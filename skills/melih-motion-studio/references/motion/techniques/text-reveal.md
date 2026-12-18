# Text reveal

## Amaç

Başlık veya önemli cümleyi kelime/satır bazında okuma ritmine uygun açmak.

## Ne zaman

Kısa, vurgulu başlıklar; bölüm girişleri.

## Ne zaman değil

Uzun gövde metni; ana başlığın ilk karede okunmasını engelliyorsa.

## Önerilen teknoloji

SplitText (GSAP) veya CSS `clip-path` + span sarmalama.

## Uygulama iskeleti

```js
const split = SplitText.create('.reveal', { type: 'lines,words', mask: 'lines', aria: 'auto' });
gsap.from(split.words, { yPercent: 110, stagger: 0.03, duration: 0.6, ease: 'power2.out',
  scrollTrigger: { trigger: '.reveal', start: 'top 80%' } });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Satır bazına geç (daha az öğe), stagger'ı azalt.

## Azaltılmış hareket

Metin anında görünür; yalnız opaklık geçişi.

## Performans

Font yüklendikten sonra böl (`document.fonts.ready`); çok fazla span üretme.

## Temizlik

`split.revert()` + tween kill.

## Erişilebilirlik

Ekran okuyucu tam cümleyi tek parça okumalı (`aria-label` / SplitText aria).
