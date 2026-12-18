# Magnetic buttons

## Amaç

CTA'yı imlece hafifçe çekerek dikkati ana eyleme yönlendirmek.

## Ne zaman

Tek, önemli CTA.

## Ne zaman değil

Sayfadaki her buton; dokunmatik cihazlar.

## Önerilen teknoloji

GSAP `quickTo` veya CSS transform + JS.

## Uygulama iskeleti

```js
btn.addEventListener('pointermove', (e) => { const r = btn.getBoundingClientRect();
  gsap.to(btn, { x: (e.clientX - r.left - r.width / 2) * 0.3, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.3 }); });
btn.addEventListener('pointerleave', () => gsap.to(btn, { x: 0, y: 0, duration: 0.4, ease: 'elastic.out(1,0.4)' }));
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Kapalı.

## Azaltılmış hareket

Kapalı; yalnız renk/odak geri bildirimi.

## Performans

`getBoundingClientRect` pointerenter'da bir kez okunmalı.

## Temizlik

Listener ve tween kill.

## Erişilebilirlik

Tıklama alanı hareket etmez; odak stili net.
