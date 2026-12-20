# Sektör Arketipleri ve Motion Tier Stratejisi

Her web projesi aynı görsel dil ve hareket yoğunluğunu istemez. Bir hukuk bürosuna koreografili scroll-scrub sahne dayatmak, bir portföye sıfır hareket dayatmak kadar yanlıştır. Melih Motion Studio, her projeyi `scripts/strategy.mjs` ile 7 sektör arketipinden birine (veya `custom`) ve 4 Motion Tier seviyesinden birine deterministik olarak eşler.

## 4 Motion Tier seviyesi

| Motion Tier | Hareket kapsamı | Önerilen teknoloji | 5 faz piksel doğrulaması | Tipik kartlar |
| --- | --- | --- | --- | --- |
| `none` | Yeni animasyon eklenmez; yalnızca odak/erişilebilirlik ve varsa mevcut hareketin risk denetimi | Saf CSS (sıfır hareket bağımlılığı) | **Gerekmez** | `static` |
| `subtle-ui` | Basılı/hover geri bildirimi, odak halkası, modal/çekmece, filtre/sekme geçişi; hero kilidi veya scroll-scrub yok | CSS Transitions / WAAPI | **Gerekmez** | [subtle-ui-polish.md](motion/techniques/subtle-ui-polish.md), [modal-drawer-sheet.md](motion/techniques/modal-drawer-sheet.md), [interactive-filter-transition.md](motion/techniques/interactive-filter-transition.md) |
| `editorial-reveal` | Kontrollü görsel açılım, sakin bölüm/ürün hikâyesi; LCP başlık ve CTA ilk karede görünür | CSS / WAAPI veya hafif GSAP ScrollTrigger | **Gerekir** (`--phases 0,0.25,0.5,0.75,1`) | [editorial-image-reveal.md](motion/techniques/editorial-image-reveal.md), [parallax-depth.md](motion/techniques/parallax-depth.md), [scroll-driven-storytelling.md](motion/techniques/scroll-driven-storytelling.md) |
| `showcase-choreographed` | Özgün imza koreografi, çok sahneli storyboard, Awwwards / Supahero çıtası | GSAP Timeline + ScrollTrigger (+ React ise `gsap-react`) | **Gerekir** (`--phases` + rewind + interrupt) | [cinematic-hero-sequences.md](motion/techniques/cinematic-hero-sequences.md), [clip-path-transitions.md](motion/techniques/clip-path-transitions.md), [text-reveal.md](motion/techniques/text-reveal.md) |

> Kullanıcının görevde **"animasyon ekleme"** veya **"hareket istemiyorum"** demesi her arketipte (portföy dahil) `motionTier: none` kilitler.

## 7 Sektör Arketipi (+ `custom`)

| Arketip | Varsayılan Motion Tier | Yaratıcı ağırlıklar (Design / Usability / Conversion / Content / Creativity) | `design-director` (≤ 3) | Öncelikli dönüşüm & uyum odağı |
| --- | --- | --- | --- | --- |
| `law-finance` (Hukuk & Finans) | `none` | %25 / %35 / %20 / %15 / %5 | `impeccable`, `unslop`, `ui-ux-pro-max` | Güven, yüksek kontrast, baro/reklam yasağı uyumu, KVKK, telefon/adres netliği |
| `hospitality-place` (Butik Otel & Restoran) | `editorial-reveal` | %30 / %20 / %25 / %15 / %10 | `hallmark`, `impeccable`, `unslop` | Gerçek mekân/yemek fotoğrafı, tek dokunuşta rezervasyon/menü, çalışma saatleri ve konum |
| `ecommerce-product` (E-Ticaret & Ürün) | `subtle-ui` | %20 / %25 / %35 / %10 / %10 | `impeccable`, `emil-design-eng`, `unslop` | PDP netliği, sepet çekmecesi, kategori filtresi, Product JSON-LD, mobil LCP |
| `b2b-saas` (B2B SaaS & Yazılım) | `editorial-reveal` | %25 / %25 / %25 / %15 / %10 | `design-taste-frontend`, `impeccable`, `unslop` | İlk 5 sn değer önerisi, gerçek ürün arayüzü, fiyatlandırma, güvenlik ve demo CTA |
| `corporate-service` (Kurumsal Hizmet & Klinik) | `subtle-ui` | %25 / %30 / %25 / %15 / %5 | `impeccable`, `unslop`, `ui-ux-pro-max` | Hizmet kapsamı, yetkinlik/ekip kanıtı, teklif/randevu formu ve KVKK |
| `portfolio-creative` (Portföy & Yaratıcı Stüdyo) | `showcase-choreographed` | %35 / %15 / %10 / %15 / %25 | `hallmark`, `design-taste-frontend`, `emil-design-eng` | Özgün sanat yönü, vaka çalışması hikâyesi, 60 FPS koreografi, Awwwards çıtası |
| `editorial-content` (Dergi, Blog & Yayın) | `subtle-ui` | %25 / %30 / %10 / %30 / %5 | `hallmark`, `unslop`, `impeccable` | 45–75 karakter okuma konforu, kategori/arama, anlamsal HTML ve bülten akışı |
| `custom` (Özel / Karma) | `subtle-ui` | %30 / %25 / %20 / %15 / %10 | `impeccable`, `unslop`, `emil-design-eng` | Dengeli görsel kalite, kullanılabilirlik ve dönüşüm |

## Kullanım

```bash
node <skill-dizini>/scripts/strategy.mjs \
  --sector "hukuk bürosu" --scope build --stack nextjs,tailwind --json
```

Ana ajan bu çıktıyı brife ([brief-template.md](brief-template.md)) ve `concepts.mjs init --archetype … --motion-tier …` komutuna doğrudan aktarır.
