# Morphing transitions

## Amaç

Bir şekli diğerine dönüştürerek iki durum arasındaki ilişkiyi göstermek.

## Ne zaman

Logo → ikon, problem → çözüm görselleştirmesi.

## Ne zaman değil

Anlamsız dekoratif morph.

## Önerilen teknoloji

GSAP MorphSVG (SVG), Flip (DOM yerleşim), CSS `d:` path geçişi (aynı nokta sayısı).

## Uygulama iskeleti

```js
gsap.registerPlugin(MorphSVGPlugin);
gsap.to('#shape-a', { morphSVG: '#shape-b', duration: 0.8, ease: 'power2.inOut',
  scrollTrigger: { trigger: '.morph', start: 'top 60%' } });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Daha basit şekiller, tek seferlik.

## Azaltılmış hareket

Son şekil doğrudan.

## Performans

Nokta sayısı makul; aynı anda tek morph.

## Temizlik

Tween kill.

## Erişilebilirlik

Şekil değişiminin anlamı metinle de verilir.
