# Subtle UI polish

## Amaç

Buton, kart, sekme ve bağlantı gibi arayüz kontrollerine sakin, hızlı ve dokunsal bir geri bildirim kazandırmak (`Motion Tier: subtle-ui`).

## Ne zaman

E-ticaret, kurumsal hizmet, B2B SaaS ve editoryal sitelerde tüm birincil etkileşimli öğeler.

## Ne zaman değil

`Motion Tier: none` (hareket tamamen kapalı) işlerde veya sayfa kaydırma sahnelerinde.

## Önerilen teknoloji

Saf CSS Transitions (sıfır JS bağımlılığı).

## Uygulama iskeleti

```css
.btn {
  transition: transform 140ms cubic-bezier(0.2, 0.8, 0.2, 1),
              background-color 140ms ease-out,
              box-shadow 140ms ease-out;
}
.btn:active {
  transform: scale(0.98);
}
.btn:focus-visible {
  outline: 2px solid var(--focus-ring, currentColor);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .btn { transition: background-color 120ms ease-out; }
  .btn:active { transform: none; }
}
```

## Mobil

`:hover` efektleri `@media (hover: hover) and (pointer: fine)` içine sarılır; dokunmatikte yalnızca `:active` tepkisi kalır.

## Azaltılmış hareket

`transform` kaldırılır; renk ve odak halkası değişimi korunur.

## Performans

Yalnızca `transform`, `opacity` ve renk geçişleri kullanılır; 120–180 ms arası kısa süreyle ana iş parçacığı yükü sıfırdır.

## Temizlik

Saf CSS olduğu için JS temizliği gerekmez.

## Erişilebilirlik

Klavye `:focus-visible` halkası asla kaldırılmaz; tıklama hedefi ≥ 44×44 px tutulur ve geçiş hiçbir tıklamayı engellemez.
