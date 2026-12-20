# Modal, drawer and sheet

## Amaç

Sepet çekmecesi, mobil gezinme menüsü, rezervasyon penceresi veya alt sayfa (sheet) bileşenlerini kesintiye uğrayabilir, odak güvenli ve hızlı biçimde açıp kapatmak (`Motion Tier: subtle-ui`).

## Ne zaman

E-ticaret sepet çekmecesi, mobil menü, filtre paneli, randevu/rezervasyon modalı.

## Ne zaman değil

Sayfa içi basit sekme veya doğrudan görünmesi gereken kritik uyarılar.

## Önerilen teknoloji

Yerel `<dialog>` / `popover` + CSS `@starting-style` veya hafif WAAPI.

## Uygulama iskeleti

```css
.drawer {
  transform: translateX(100%);
  opacity: 0;
  transition: transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 180ms ease-out;
}
.drawer[data-open="true"] {
  transform: translateX(0);
  opacity: 1;
}
@media (prefers-reduced-motion: reduce) {
  .drawer { transition: opacity 120ms ease-out; transform: none; }
}
```

## Mobil

Mobilde alt sayfa (`translateY(100%)` → `0`) veya tam yükseklik çekmece kullanılır; `dvh` ile sanal klavye taşması önlenir.

## Azaltılmış hareket

Kayma (`translate`) kaldırılır, yalnızca hızlı şeffaflık geçişi veya anlık açılış uygulanır.

## Performans

Yalnızca `transform` ve `opacity`; `backdrop-filter` düşük güçlü mobilde en çok `8px` ile sınırlandırılır veya düz yarı saydam örtü kullanılır.

## Temizlik

Açıkken eklenen `keydown` (`Escape`) dinleyicisi ve odak tuzağı kapatma anında kaldırılır, odak tetikleyici butona geri döner.

## Erişilebilirlik

`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, `Escape` ile kapanma, odak tuzağı ve açılış ortasında bile tıklamayla hemen kapatılabilme (interrupt-ui).
