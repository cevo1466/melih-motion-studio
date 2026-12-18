# WebGL distortion

## Amaç

Görsel üzerinde shader tabanlı dalga, kayma veya noise efektiyle dokunsallık katmak.

## Ne zaman

Görsel odaklı marka, galeri hover.

## Ne zaman değil

Metin üzerinde; okunabilirliği bozan şiddet.

## Önerilen teknoloji

GLSL shader (Three.js `ShaderMaterial` veya hafif WebGL katmanı).

## Uygulama iskeleti

```glsl
uniform sampler2D uTex; uniform float uTime; uniform float uStrength; varying vec2 vUv;
void main(){ vec2 uv = vUv; uv.x += sin(uv.y * 10.0 + uTime) * 0.01 * uStrength;
  gl_FragColor = texture2D(uTex, uv); }
```

Bu bir iskelettir; projenin framework'üne (React'te `useGSAP`) uyarla ve [tech-selection.md](../tech-selection.md) ile seçimi doğrula.

## Mobil

Kapalı; düz görsel.

## Azaltılmış hareket

Kapalı; düz görsel.

## Performans

Tek canvas; görünmezken render durur; doku boyutu sınırlı.

## Temizlik

Program, doku, bağlam dispose; `WEBGL_lose_context`.

## Erişilebilirlik

Asıl `<img>` alt metniyle DOM'da kalır; canvas `aria-hidden`.
