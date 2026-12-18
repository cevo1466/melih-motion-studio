# Cinematic hero sequences

## Amaç

İlk saniyelerde ürünün ana faydasını kısa, sinematik bir sekansla göstermek.

## Ne zaman

Yeni ürün lansmanı, güçlü görsel varlık (ürün renderi, karakter) varsa.

## Ne zaman değil

Bilgi yoğun B2B sayfaları; LCP öğesini geciktirecekse.

## Önerilen teknoloji

GSAP timeline; görsel varlık için video/WebP sekansı; 3B gerekiyorsa Three.js.

## Uygulama iskeleti

```js
const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
tl.from('.hero-visual', { scale: 1.08, autoAlpha: 0, duration: 1.2 })
  .from('.hero-title .line', { yPercent: 100, stagger: 0.08, duration: 0.8 }, '<0.2')
  .from('.hero-cta', { autoAlpha: 0, y: 12, duration: 0.4 }, '-=0.3');
// Başlık ve CTA ilk karede okunur kalmalı: başlığı gizleme, yalnız ikincil öğeleri canlandır.
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Sekansı 1 saniyenin altına indir; görsel katman sayısını azalt; video yerine poster görseli.

## Azaltılmış hareket

Son kare doğrudan gösterilir.

## Performans

LCP öğesi (başlık veya ana görsel) gecikmemeli; video `preload="metadata"`, poster zorunlu.

## Temizlik

Timeline kill; video `pause()` ve kaynağı bırak.

## Erişilebilirlik

Sekans atlanabilir ve tekrar oynatılmaz; otomatik video sessiz ve durdurulabilir.
