# Particle effects

## Amaç

Parçacıklarla enerji, veri akışı veya dönüşüm hissi vermek.

## Ne zaman

Veri/AI ürünü, dönüşüm anlatısı (dağınık → düzenli).

## Ne zaman değil

Arka plan süsü olarak sürekli çalışan parçacıklar.

## Önerilen teknoloji

PixiJS, Three.js `Points` veya canvas 2D (az sayıda).

## Uygulama iskeleti

```js
const count = matchMedia('(max-width: 768px)').matches ? 300 : 1500;
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
const points = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.02 }));
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Parçacık sayısını 1/5'e düşür veya statik görsel.

## Azaltılmış hareket

Statik son hal görseli.

## Performans

Parçacık sayısını cihaz gücüne göre ölçekle; görünmezken dur; FPS ölç.

## Temizlik

Geometri/materyal dispose; rAF iptal.

## Erişilebilirlik

Dekoratifse `aria-hidden`; yanıp sönme (3 Hz üstü) yok.
