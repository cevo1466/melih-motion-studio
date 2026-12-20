# Editorial image reveal

## Amaç

Otel, restoran, mimarlık ve yayın sitelerinde gerçek mekân/ürün fotoğraflarını sakin ve ölçülü bir ölçek/kırpma geçişiyle sahneye almak (`Motion Tier: editorial-reveal`).

## Ne zaman

Görsel odaklı butik otel, restoran, editoryal hikâye ve B2B ürün ekranı bölümlerinde (katmanlı scroll-scrub gerektirmeyen yerlerde).

## Ne zaman değil

İlk ekrandaki LCP hero görseli (gecikme yaratmamalı) veya `Motion Tier: none` projeler.

## Önerilen teknoloji

IntersectionObserver + CSS Transitions veya Web Animations API (GSAP şart değildir).

## Uygulama iskeleti

```js
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const frames = document.querySelectorAll('[data-editorial-reveal]');
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    e.target.dataset.revealed = 'true';
    io.unobserve(e.target);
  }
}, { rootMargin: '0px 0px -10% 0px' });

for (const el of frames) {
  if (reduce) el.dataset.revealed = 'true';
  else io.observe(el);
}
```

## Mobil

Yalnızca hafif `opacity` (0.85 → 1) ve en çok `scale(1.03 → 1)` uygulanır; sabit `aspect-ratio` ile sıfır CLS korunur.

## Azaltılmış hareket

Tüm görseller yükleme anında doğrudan `data-revealed="true"` son halinde görünür.

## Performans

Her görselde `width`/`height` veya `aspect-ratio` tanımlıdır; yalnızca compositor özellikleri (`transform`, `opacity`) kullanılır ve tek seferlik gözlem sonrası `unobserve` çağrılır.

## Temizlik

Bileşen kaldırıldığında `io.disconnect()` çağrılır.

## Erişilebilirlik

JS yüklenmese bile varsayılan CSS görseli gizlemez (yalnızca `.js-ready` sınıfı varsa başlangıç ölçeği uygulanır); her `<img>` anlamlı `alt` taşır.
