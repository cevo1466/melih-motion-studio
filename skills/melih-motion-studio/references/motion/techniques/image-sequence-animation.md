# Image sequence animation

## Amaç

Ürünü döndürmek ya da açmak için kare dizisini kaydırmaya bağlamak.

## Ne zaman

Fiziksel ürün, 3B render mevcut ama gerçek zamanlı 3B gereksiz.

## Ne zaman değil

Mobil veri kısıtı olan kitle; 100+ ağır kare.

## Önerilen teknoloji

Canvas + GSAP ScrollTrigger; kareler AVIF/WebP.

## Uygulama iskeleti

```js
const frames = { i: 0 }; const imgs = urls.map((u) => Object.assign(new Image(), { src: u }));
gsap.to(frames, { i: urls.length - 1, snap: 'i', ease: 'none',
  scrollTrigger: { trigger: '.seq', start: 'top top', end: '+=150%', pin: true, scrub: 0.5 },
  onUpdate: () => ctx.drawImage(imgs[frames.i], 0, 0, w, h) });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Kare sayısını yarıya indir, çözünürlüğü düşür veya tek video/poster kullan.

## Azaltılmış hareket

İlk veya son kare statik görsel.

## Performans

Kareleri tembel ve öncelikli yükle; canvas DPR sınırı; toplam boyutu bütçele.

## Temizlik

ScrollTrigger kill; görsel referanslarını bırak.

## Erişilebilirlik

Canvas'a `role="img"` ve açıklayıcı `aria-label`.
