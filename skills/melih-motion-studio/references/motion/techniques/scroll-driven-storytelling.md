# Scroll-driven storytelling

## Amaç

Ürün hikâyesini kullanıcının kaydırma hızına bağlı, sahne sahne anlatmak.

## Ne zaman

Ürün birden fazla adımda değer üretiyorsa (girdi → işlem → sonuç).

## Ne zaman değil

Tek mesajlı sayfalar; kullanıcı hızlıca bilgi arıyorsa; içerik kaydırmadan anlaşılmıyorsa.

## Önerilen teknoloji

GSAP + ScrollTrigger (scrub). Basit görünürlükte CSS `animation-timeline: view()`.

## Uygulama iskeleti

```js
gsap.registerPlugin(ScrollTrigger);
const tl = gsap.timeline({ scrollTrigger: { trigger: '.story', start: 'top top', end: '+=200%', scrub: 0.5, pin: true } });
tl.from('.step-1', { autoAlpha: 0, y: 40 })
  .to('.step-1', { autoAlpha: 0 }, '+=0.5')
  .from('.step-2', { autoAlpha: 0, y: 40 });
window.__mmsSeek = (p) => tl.progress(p);
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Pin süresini kısalt (`+=120%`), adımları alt alta düz akışa çevir ya da pin'i tamamen kaldır.

## Azaltılmış hareket

Tüm adımlar statik olarak alt alta görünür; scrub yok.

## Performans

Yalnız `transform` ve `opacity` canlandır; `scrub` değeri 0.3–1 arası; ağır görselleri adım görünür olunca yükle.

## Temizlik

`ctx.revert()` / `useGSAP` ile ScrollTrigger ve timeline kill.

## Erişilebilirlik

Her adımın metni DOM'da gerçek metin; scroll kilidi yok; klavye ile bölümler arası geçiş mümkün.
