# Parallax depth

## Amaç

Katmanlar arası farklı hızla derinlik hissi yaratmak.

## Ne zaman

Atmosferik hero, illüstrasyon katmanları.

## Ne zaman değil

Metin katmanları; vestibüler hassasiyet riski yüksek büyük kaymalar.

## Önerilen teknoloji

GSAP ScrollTrigger (yPercent) veya CSS `animation-timeline: scroll()`.

## Uygulama iskeleti

```js
gsap.utils.toArray('[data-depth]').forEach((el) => gsap.to(el, { yPercent: -20 * el.dataset.depth, ease: 'none',
  scrollTrigger: { trigger: el.closest('section'), scrub: true } }));
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Katman sayısını ve kayma miktarını yarıya indir.

## Azaltılmış hareket

Parallax tamamen kapalı (vestibüler risk).

## Performans

Yalnız `transform`; katman başına bir tween.

## Temizlik

ScrollTrigger kill.

## Erişilebilirlik

Hareket hastalığı riskine karşı reduced-motion'da kesinlikle kapalı.
