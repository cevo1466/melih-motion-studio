# Page transitions

## Amaç

Rotalar arasında bağlamı koruyan geçiş yapmak.

## Ne zaman

Çok sayfalı site, portföy → detay.

## Ne zaman değil

Hızlı görev akışları; uzun geçişler.

## Önerilen teknoloji

View Transitions API (MPA: `@view-transition`; SPA: `document.startViewTransition`); framework router entegrasyonu.

## Uygulama iskeleti

```css
@view-transition { navigation: auto; }
.card-img { view-transition-name: var(--vt-name); }
::view-transition-old(root), ::view-transition-new(root) { animation-duration: .3s; }
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Daha kısa (≤ 250 ms) ve basit çapraz geçiş.

## Azaltılmış hareket

Geçiş yok.

## Performans

Geçiş süresince ana iş parçacığını bloklama; büyük görsellerde isim eşleşmesini sınırla.

## Temizlik

Rota değişiminde önceki sayfanın timeline/ScrollTrigger'larını kill et.

## Erişilebilirlik

Odak yeni sayfanın başlığına taşınır; başlık duyurulur.
