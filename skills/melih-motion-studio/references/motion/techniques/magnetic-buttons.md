# Magnetic buttons

## Amaç

CTA'yı imlece hafifçe çekerek dikkati ana eyleme yönlendirmek.

## Ne zaman

Tek, önemli CTA (yaratıcı portföy veya ürün vitrini).

## Ne zaman değil

Sayfadaki her buton; hukuk/finans/e-ticaret formları; dokunmatik cihazlar (`pointer: coarse`).

## Önerilen teknoloji

GSAP `quickTo` veya saf CSS transform + JS.

## Uygulama iskeleti

```js
const xTo = gsap.quickTo(btn, 'x', { duration: 0.3, ease: 'power3.out' });
const yTo = gsap.quickTo(btn, 'y', { duration: 0.3, ease: 'power3.out' });
let rect = null;

const onEnter = () => { rect = btn.getBoundingClientRect(); };
const onMove = (e) => {
  if (!rect) return;
  xTo((e.clientX - rect.left - rect.width / 2) * 0.28);
  yTo((e.clientY - rect.top - rect.height / 2) * 0.28);
};
const onLeave = () => {
  rect = null;
  xTo(0);
  yTo(0);
};

btn.addEventListener('pointerenter', onEnter);
btn.addEventListener('pointermove', onMove);
btn.addEventListener('pointerleave', onLeave);
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Kapalı (`(hover: hover) and (pointer: fine)` koşuluyla).

## Azaltılmış hareket

Kapalı; yalnız renk/odak geri bildirimi.

## Performans

`getBoundingClientRect` yalnızca `pointerenter` (ve gerekirse `resize`) anında bir kez okunur; `pointermove` içinde asla layout okunmaz ve her kare yeni tween oluşturmak yerine `gsap.quickTo` kullanılır.

## Temizlik

Tüm `pointerenter`, `pointermove`, `pointerleave` dinleyicileri ve GSAP context/tween kaldırılır.

## Erişilebilirlik

Tıklama alanı kaymaz; `:focus-visible` halkası her zaman nettir.
