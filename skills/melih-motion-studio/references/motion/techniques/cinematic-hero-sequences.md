# Cinematic hero sequences

## Amaç

İlk saniyelerde ürünün ana faydasını kısa, sinematik bir sekansla göstermek (`showcase-choreographed` projeler için).

## Ne zaman

Yeni ürün lansmanı, yaratıcı portföy veya güçlü görsel varlık (ürün renderi, karakter, mekân) varsa.

## Ne zaman değil

Hukuk, finans, bilgi yoğun B2B sayfaları veya LCP öğesini geciktirecekse.

## Önerilen teknoloji

GSAP timeline; görsel varlık için optimize WebP/AVIF veya posterli video; 3B gerekiyorsa Three.js.

## Uygulama iskeleti

```js
// LCP kuralı: .hero-title ve .hero-cta ilk karede görünür ve tıklanabilir kalır (opacity: 0 yapılmaz).
// Yalnızca ikincil sahne katmanı ve dekoratif çerçeve hafifçe yerine oturur.
const mm = gsap.matchMedia();
mm.add('(prefers-reduced-motion: no-preference)', () => {
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.from('.hero-visual', { scale: 1.04, duration: 0.9 })
    .from('.hero-caption', { y: 12, duration: 0.45 }, '<0.15')
    .from('.hero-meta-layer', { y: 10, opacity: 0.35, duration: 0.4 }, '<0.1');
  return () => tl.kill();
});
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Sekansı 0.8 saniyenin altına indir; görsel katman sayısını azalt; video yerine poster görseli kullan.

## Azaltılmış hareket

`prefers-reduced-motion: reduce` altında tüm öğeler doğrudan durağan son halinde görünür; hiçbir öğe gizli (`opacity: 0`) kalmaz.

## Performans

LCP öğesi (`.hero-title` veya ana görsel) ilk boyamada tam görünür olmalı; video `preload="metadata"` ve poster zorunlu; yalnızca `transform` ve `opacity` kullanılır.

## Temizlik

`mm.revert()` ve timeline kill; video varsa `pause()` ve kaynak temizliği.

## Erişilebilirlik

Sekans atlanabilir, tekrar oynatılmaz ve `.hero-cta` ilk milisaniyeden itibaren klavye/tıklamaya açıktır; otomatik video sessiz ve durdurulabilir.
