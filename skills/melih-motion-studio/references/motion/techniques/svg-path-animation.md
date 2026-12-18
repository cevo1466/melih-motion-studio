# SVG path animation

## Amaç

Çizgi, diyagram veya ikonun çizilerek oluşmasıyla bir süreci anlatmak.

## Ne zaman

Akış/süreç anlatımı, imza çizgisi, harita rotası.

## Ne zaman değil

Anlam taşımayan dekoratif çizgiler.

## Önerilen teknoloji

CSS `stroke-dashoffset` veya GSAP DrawSVG.

## Uygulama iskeleti

```js
const path = document.querySelector('.route');
const len = path.getTotalLength();
path.style.strokeDasharray = len;
gsap.fromTo(path, { strokeDashoffset: len }, { strokeDashoffset: 0, ease: 'none',
  scrollTrigger: { trigger: '.route-wrap', start: 'top 70%', end: 'bottom 60%', scrub: true } });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Daha kısa path, daha az nokta; scrub yerine tek seferlik.

## Azaltılmış hareket

Path tam çizili hali ile.

## Performans

Çok noktalı path'leri sadeleştir; aynı anda az sayıda path.

## Temizlik

Tween kill; inline stilleri sıfırla.

## Erişilebilirlik

Diyagramın anlamı metinle de verilir (`<title>`, açıklama).
