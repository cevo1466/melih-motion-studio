# Hareket teknolojisi seçimi

**İlke:** En az bağımlılık. Her projede bütün teknolojileri yükleme. İki motor aynı özelliği (aynı öğenin transform'u, aynı scroll konumu) yönetmesin. Yeni bir paket eklemeden önce aşağıdaki karar ağacını izle ve seçimini gerekçelendir.

## Karar ağacı

1. Hover, odak, basit giriş veya durum geçişi mi? → **CSS transition/keyframes** ya da **Web Animations API**. Paket gerekmez.
2. Aynı belgede ya da rotalar arasında durum geçişi mi? → **View Transitions API**. Desteklenmiyorsa animasyonsuz çalışır.
3. Sıralı, birbirine bağlı birden çok adım mı? → **GSAP** timeline.
4. Kaydırmaya bağlı sahne, pin veya scrub mı? → **GSAP + ScrollTrigger**. Basit görünürlükte CSS `animation-timeline: view()` ve IntersectionObserver yeterli olabilir.
5. Metni harf, kelime veya satıra bölmek mi gerekiyor? → **SplitText** (GSAP eklentisi). Erişilebilirlik için `aria-label` korunur.
6. Yerleşim değişikliğini (grid → liste, kart → modal) canlandırmak mı? → **Flip** (GSAP). React'te Motion `layout` de olur, ikisi birlikte kullanılmaz.
7. React bileşen giriş/çıkış ve jest animasyonu mu? → **Motion** (eski adıyla Framer Motion). GSAP zaten varsa ikincisini ekleme.
8. Pürüzsüz kaydırma gerekiyor mu? → **Lenis**, yalnızca gerçekten gerekiyorsa. Native scroll'u bozmamalı, `prefers-reduced-motion` açıkken kapatılmalı, ScrollTrigger ile senkronize edilmeli.
9. Tasarımcı tarafından hazırlanmış vektör animasyonu mu? → Durum makinesi ve etkileşim gerekiyorsa **Rive**, oynat/durdur yeterliyse **Lottie** (dotLottie).
10. Çok sayıda 2B sprite, parçacık ya da canvas efekti mi? → **PixiJS**.
11. Gerçek 3B nesne, kamera veya ışık mı? → **Three.js**. React projesinde **React Three Fiber** (+ drei yalnızca gerekirse).
12. Görüntü bozulması, noise veya özel shader mı? → **GLSL Shaders** (Three.js `ShaderMaterial` ya da OGL benzeri küçük bir katman). Önce CSS `filter` veya SVG filtreyle yapılıp yapılamayacağına bak.

## Teknoloji tablosu

| Teknoloji | Ne zaman | Ne zaman değil | Yaklaşık maliyet | Temizlik | SSR notu |
| --- | --- | --- | --- | --- | --- |
| GSAP | Timeline, karmaşık sıralama, framework'ten bağımsız | Tek bir hover efekti | ~25 KB gz çekirdek | `ctx.revert()`, `tl.kill()` | Efekt içinde başlat |
| ScrollTrigger | Pin, scrub, kaydırmaya bağlı sahne | Basit görünür olunca belirme | +~12 KB gz | `ScrollTrigger.getAll().forEach(t=>t.kill())` veya context | `refresh()` hydration sonrası |
| SplitText | Kelime/satır bazlı metin gösterimi | Uzun gövde metni | Eklenti | `split.revert()` | Font yüklendikten sonra böl |
| Flip | Yerleşim geçişleri | Basit opaklık | Eklenti | `Flip.killFlipsOf()` | İstemci tarafı |
| Motion | React giriş/çıkış, `layout`, jestler | GSAP zaten aynı işi yapıyorsa | ~30+ KB gz | Bileşenle otomatik | `"use client"` |
| Three.js | Gerçek 3B | 2B efektler | ~150 KB+ gz | `renderer.dispose()`, geometri ve dokular | Dinamik `import()` |
| React Three Fiber | React içinde 3B | React olmayan projeler | Three.js + ~40 KB | Unmount otomatik, dispose kontrolü | `dynamic(..., {ssr:false})` |
| Lenis | Pürüzsüz kaydırma deneyimi şartsa | Erişilebilirlik riski olan projeler | ~4 KB gz | `lenis.destroy()` | İstemci tarafı |
| Rive | Etkileşimli vektör animasyonu, durum makinesi | Tek seferlik basit ikon | Runtime ~80 KB+ (wasm) | `rive.cleanup()` | Canvas, istemci |
| Lottie | After Effects'ten gelen animasyon | Etkileşimli karmaşık durumlar | lottie-web ~60 KB gz | `anim.destroy()` | İstemci |
| PixiJS | Çok sayıda 2B sprite ve parçacık | Birkaç DOM öğesi | ~100 KB+ gz | `app.destroy(true)` | İstemci |
| GLSL Shaders | Distortion, noise, özel geçişler | CSS ile çözülebilen efektler | Kod + WebGL bağlamı | Program, doku ve bağlam silme | İstemci, fallback görsel |
| Web Animations API | Basit, paketsiz programatik animasyon | Karmaşık sıralama | 0 | `anim.cancel()` | Yerleşik |
| View Transitions API | Durum ve rota geçişleri | Eski tarayıcıda zorunlu efekt | 0 | Otomatik | Progressive enhancement |

Boyutlar yaklaşıktır. Gerçek değeri projenin bundle analiziyle doğrula.

## Lisans notu

GSAP ve tüm eklentileri (SplitText, Flip, ScrollTrigger, MorphSVG dahil) 2025'ten beri ücretsizdir (Webflow). Kullanmadan önce güncel lisansı gsap-core skill'inden doğrula.

## Teknik kartları

Her kartta amaç, kullanım koşulları, iskelet kod, mobil ve reduced-motion karşılıkları, performans, temizlik ve erişilebilirlik bölümleri vardır.

- [Cinematic hero sequences](techniques/cinematic-hero-sequences.md)
- [Clip-path transitions](techniques/clip-path-transitions.md)
- [Cursor interactions](techniques/cursor-interactions.md)
- [Horizontal scrolling sections](techniques/horizontal-scrolling-sections.md)
- [Image masking](techniques/image-masking.md)
- [Image sequence animation](techniques/image-sequence-animation.md)
- [Interactive 3D objects](techniques/interactive-3d-objects.md)
- [Magnetic buttons](techniques/magnetic-buttons.md)
- [Morphing transitions](techniques/morphing-transitions.md)
- [Page transitions](techniques/page-transitions.md)
- [Parallax depth](techniques/parallax-depth.md)
- [Particle effects](techniques/particle-effects.md)
- [Scroll-driven storytelling](techniques/scroll-driven-storytelling.md)
- [Sticky storytelling sections](techniques/sticky-storytelling-sections.md)
- [SVG path animation](techniques/svg-path-animation.md)
- [Text reveal](techniques/text-reveal.md)
- [WebGL distortion](techniques/webgl-distortion.md)
