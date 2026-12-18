# Interactive 3D objects

## Amaç

Ürünü 3B olarak döndürülebilir/incelenebilir sunmak.

## Ne zaman

Ürünün biçimi satın alma kararını etkiliyorsa.

## Ne zaman değil

Dekoratif 3B; düşük güçlü cihaz ağırlıklı kitle.

## Önerilen teknoloji

Three.js veya React Three Fiber; model glTF/Draco.

## Uygulama iskeleti

```js
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const controls = new OrbitControls(camera, renderer.domElement); controls.enableZoom = false;
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Statik render veya kısa video; dokunmayla döndürme, zoom kapalı.

## Azaltılmış hareket

Statik poster görseli.

## Performans

Draco/meshopt sıkıştırma; görünmezken `setAnimationLoop(null)`; DPR ≤ 2.

## Temizlik

`renderer.dispose()`, geometri/materyal/doku dispose, event listener kaldır.

## Erişilebilirlik

Yanında metin açıklama; kontrol talimatı; klavye ile döndürme ya da alternatif görseller.
