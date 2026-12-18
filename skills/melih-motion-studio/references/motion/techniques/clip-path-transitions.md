# Clip-path transitions

## Amaç

Bölüm veya kart geçişlerini geometrik kesimlerle yapmak.

## Ne zaman

Bölüm geçişleri, galeri, kart genişlemesi.

## Ne zaman değil

Metin yoğun alanlar; çok sık tekrar.

## Önerilen teknoloji

CSS transition veya GSAP; rota geçişinde View Transitions API.

## Uygulama iskeleti

```css
.panel { clip-path: inset(0 0 100% 0); transition: clip-path .6s cubic-bezier(.2,.7,.2,1); }
.panel.is-open { clip-path: inset(0 0 0 0); }
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Süreyi kısalt; dokunmayla tetikle.

## Azaltılmış hareket

Anında açık/kapalı.

## Performans

`inset()` ve `polygon()` aynı nokta sayısında tutulmalı; büyük alanda FPS ölç.

## Temizlik

Sınıf temizliği; JS tween kill.

## Erişilebilirlik

Durum değişimi `aria-expanded` ile bildirilir.
