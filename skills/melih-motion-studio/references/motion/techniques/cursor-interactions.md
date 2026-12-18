# Cursor interactions

## Amaç

İmleci bağlama göre değiştirerek etkileşimi yönlendirmek.

## Ne zaman

Portföy, galeri, oyun hissi isteyen markalar.

## Ne zaman değil

Formlar ve metin seçimi alanları; dokunmatik cihazlar.

## Önerilen teknoloji

Vanilla JS + `gsap.quickTo` veya WAAPI.

## Uygulama iskeleti

```js
const xTo = gsap.quickTo('.cursor', 'x', { duration: 0.25, ease: 'power3' });
const yTo = gsap.quickTo('.cursor', 'y', { duration: 0.25, ease: 'power3' });
addEventListener('pointermove', (e) => { xTo(e.clientX); yTo(e.clientY); }, { passive: true });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

`(hover: none)` cihazlarda tamamen kapat.

## Azaltılmış hareket

Özel imleç kapalı, sistem imleci.

## Performans

`quickTo` ile tek tween; pointermove'da layout okuma yok.

## Temizlik

Listener kaldır; öğeyi DOM'dan çıkar.

## Erişilebilirlik

Sistem imlecini gizleme (veya erişilebilir alternatif); odak halkası korunur.
