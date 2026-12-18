# Horizontal scrolling sections

## Amaç

Dikey kaydırmayı yatay bir şeride çevirerek sıralı içerik göstermek.

## Ne zaman

Zaman çizelgesi, adımlar, portföy şeridi.

## Ne zaman değil

Önemli içerik; mobilde; çok uzun şeritler.

## Önerilen teknoloji

GSAP ScrollTrigger (pin + xPercent).

## Uygulama iskeleti

```js
const track = document.querySelector('.track');
gsap.to(track, { x: () => -(track.scrollWidth - innerWidth), ease: 'none',
  scrollTrigger: { trigger: '.h-wrap', pin: true, scrub: 1, end: () => '+=' + track.scrollWidth, invalidateOnRefresh: true } });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Mobilde dikey listeye veya native yatay kaydırmaya (scroll-snap) dön.

## Azaltılmış hareket

Dikey liste.

## Performans

`invalidateOnRefresh`; resize'da yeniden hesapla.

## Temizlik

ScrollTrigger kill.

## Erişilebilirlik

Klavye ile tüm öğelere ulaşılabilir; içerik yalnızca yatay kaydırmayla erişilebilir olmamalı.
