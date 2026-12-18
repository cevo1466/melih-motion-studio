# Image masking

## Amaç

Görseli bir şekil, metin veya kayan maske içinden açığa çıkarmak.

## Ne zaman

Ürün görselini odak noktası yapmak; marka şekli varsa.

## Ne zaman değil

Görselin kendisi zaten karmaşıksa; düşük kontrastlı maskeler.

## Önerilen teknoloji

CSS `mask-image` / `clip-path` + GSAP veya WAAPI.

## Uygulama iskeleti

```js
gsap.fromTo('.masked', { clipPath: 'circle(10% at 50% 50%)' },
  { clipPath: 'circle(75% at 50% 50%)', ease: 'none',
    scrollTrigger: { trigger: '.masked', start: 'top 70%', end: 'center center', scrub: true } });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Maskeyi basitleştir (daire/dikdörtgen); scrub yerine tek seferlik geçiş.

## Azaltılmış hareket

Görsel maskesiz tam hali ile.

## Performans

`clip-path` animasyonu repaint üretir; büyük görsellerde alanı sınırla, `will-change` kısa süreli.

## Temizlik

Tween/ScrollTrigger kill.

## Erişilebilirlik

Görselin anlamı alt metinle verilir; maske içeriği gizlemez.
