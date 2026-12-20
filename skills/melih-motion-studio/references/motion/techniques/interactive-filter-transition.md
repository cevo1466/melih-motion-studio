# Interactive filter transition

## Amaç

E-ticaret ürün ızgarası, vaka çalışması listesi, blog kategorisi veya fiyatlandırma periyodu (aylık/yıllık) değişiminde kesintiye uğrayabilir, net durum geçişi sunmak (`Motion Tier: subtle-ui`).

## Ne zaman

Kategori filtresi, sıralama, sekme (tabs) ve aylık/yıllık fiyat anahtarı.

## Ne zaman değil

Yüzlerce öğenin aynı anda ağır DOM yeniden konumlandırması (liste sanallaştırma önceliklidir) veya `Motion Tier: none`.

## Önerilen teknoloji

CSS Transitions + View Transitions API (destekleyen tarayıcılarda aşamalı iyileştirme) veya küçük listelerde GSAP Flip.

## Uygulama iskeleti

```js
function applyFilter(category, updateDom) {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce && typeof document.startViewTransition === 'function') {
    document.startViewTransition(() => updateDom(category));
  } else {
    updateDom(category);
  }
}
```

## Mobil

Süre 160–200 ms altında tutulur; sekme çubuğu yatay kaydırılabilir ve aktif sekme görünür alanda kalır.

## Azaltılmış hareket

`document.startViewTransition` atlanır; liste anında ve kesintisiz güncellenir.

## Performans

Yalnızca görünür ızgara güncellenir; hızlı ardışık tıklamalarda önceki geçiş hemen iptal edilir, kuyruk birikmez.

## Temizlik

Event listener ve varsa Flip/observer örnekleri bileşen kaldırıldığında temizlenir.

## Erişilebilirlik

Filtre butonlarında `aria-pressed` (veya sekmelerde `role="tablist"` / `aria-selected`), sonuç sayısı değiştiğinde `aria-live="polite"` duyurusu bulunur.
