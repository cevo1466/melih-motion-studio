# Sticky storytelling sections

## Amaç

Bir görsel sabit kalırken yanındaki metin adımlarının görseli değiştirmesi.

## Ne zaman

Özellik anlatımı, adım adım ürün turu.

## Ne zaman değil

Kısa sayfalar; mobilde dar ekran.

## Önerilen teknoloji

CSS `position: sticky` + IntersectionObserver; gerekirse ScrollTrigger.

## Uygulama iskeleti

```css
.sticky-visual { position: sticky; top: 10vh; }
const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setStep(e.target.dataset.step)), { threshold: 0.6 });
document.querySelectorAll('.step').forEach((s) => io.observe(s));
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Görseli her adımın üstüne yerleştir (sticky yok).

## Azaltılmış hareket

Görsel değişimleri anında (crossfade yok).

## Performans

Observer kullan, scroll listener değil.

## Temizlik

`io.disconnect()`.

## Erişilebilirlik

Her adımın görseli alt metinle eşleşir; sıra DOM sırasıyla aynı.
