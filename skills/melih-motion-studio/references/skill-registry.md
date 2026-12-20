# Merkezi Skill Kaydı, Öncelik Hiyerarşisi ve Çatışma Matrisi

Melih Motion Studio, 21 zorunlu (+1 isteğe bağlı `gsap-react`) üçüncü parti tasarım ve animasyon skill'ini **özel `vendor/` uzmanlık kütüphanesinde** izole tutar. Bu skill'ler hiçbir platformun üst-seviye `skills/` dizinine kopyalanmaz; böylece kendiliğinden tetiklenme çakışması, bağlam şişmesi ve gizli kanca (hook) çalışması oluşmaz.

## Lazy-loading bütçesi (≤ 3 skill / direktör)

- Her direktör (`design-director`, `motion-director`) bir görevde **yalnızca brifte açıkça seçilen en çok 3 (`≤ 3`) vendor skill'ini** okur.
- Hangi skill'lerin seçileceğini `scripts/strategy.mjs` sektör arketipi, `motionTier`, kapsam ve teknoloji yığınına göre deterministik biçimde belirler ([sector-archetypes.md](sector-archetypes.md)).
- Listede olmayan vendor skill'leri **okunmaz** ve bağlama yüklenmez; böylece prompt/token yükü %60+ azalır.
- Rol dosyalarındaki referans dizini yalnızca kurulum doğrulaması içindir; okuma emri briften gelir.

## Öncelik hiyerarşisi

Çelişen herhangi bir kuralda üst seviye her zaman alt seviyeyi ezer:

1. **Görevdeki açık kullanıcı talimatı ve istisnaları** (ör. "animasyon ekleme", "mevcut marka paletini koru", "tek ajanla çalış", kullanıcı tarafından adıyla istenen skill).
2. **Onaylı müşteri brifi ve proje hafızası** (`.melih-motion-studio/brand-context.md`, `design-system.md`, `design-decisions.md`, `feedback.json`).
3. **Melih Motion Studio sektör stratejisi** (`scripts/strategy.mjs`, [sector-archetypes.md](sector-archetypes.md), [creative-concept-engine.md](creative-concept-engine.md)).
4. **Vendor uzmanlık kütüphanesi** (özel `vendor/` deposundaki brifte seçilen `≤ 3` referans skill).

## Vendor uzmanlık kütüphanesi envanteri (21 + 1)

| Skill | Kategori | Sahip rol | Ne zaman yüklenir (lazy-load tetikleyici) | Ne zaman yüklenmez |
| --- | --- | --- | --- | --- |
| `unslop` | Metin & anti-slop | `design-director` | Pazarlama/UI başlık, açıklama ve CTA sadeleştirmesi (`build`, `redesign`, `audit`) | Yasal/KVKK/baro sözleşme metinleri, dar CSS hata düzeltmesi |
| `impeccable` | Tasarım sistemi & UX denetimi | `design-director` | Kurumsal, B2B, e-ticaret, editoryal ve erişilebilirlik/hiyerarşi ağırlıklı işler | Salt hareket/storyboard görevleri |
| `hallmark` | Tipografi & anti-AI çıtası | `design-director` | Yeni sayfa (`build`), yaratıcı portföy, butik marka veya yapay zekâ şablonu kırma | Mevcut yerleşik kurumsal kimlikte küçük bileşen düzeltmesi (`narrow`) |
| `design-taste-frontend` | Görsel çıta (SaaS/ürün) | `design-director` | Yalnızca yüksek görsel çıtalı SaaS, ürün lansmanı veya portföy (`build`/`redesign`) | Hukuk, finans, kamu, yasal metin yoğun veya sakin kurumsal siteler |
| `ui-ux-pro-max` | Tasarım sistemi verisi | `design-director` + `main-agent` | Ana ajan ön-analizde `scripts/analyze-tools.mjs` ile salt-okunur `--design-system` sorgusu çalıştırır; çıktı brife özetlenir | Alt ajanlar `search.py` veya `--persist` çalıştırmaz |
| `emil-design-eng` | Etkileşim & bileşen cilası | `design-director` / `motion-director` | `subtle-ui` ve üzeri tüm bileşen cilası: basılı/hover durumu, popover kökeni, gölge/radius, mikro geçişler | `motionTier: none` ve saf statik içerik denetimi |
| `animate` | Hareket tasarımı temeli | `motion-director` | Sıfırdan bileşen/bölüm geçişi tasarlama (`subtle-ui`, `editorial-reveal`, `showcase-choreographed`) | `motionTier: none` |
| `choreograph` | Çok öğeli koreografi | `motion-director` | Hero girişi, sahneli açılış, kart/liste sıralaması (`editorial-reveal`, `showcase-choreographed`) | `motionTier: none`, tek elemanlı mikro hover |
| `animation-performance` | 60 FPS & compositor | `motion-director` | Kaydırma/sahne animasyonu, düşük güçlü mobil bütçe veya kare düşmesi denetimi | `motionTier: none` |
| `interrupt-ui` | Kesintiye uğrayabilirlik | `motion-director` | Modal, drawer, menü, sekme, filtre ve yarıda kesilen durum geçişleri (`subtle-ui` ve üzeri) | Tamamen statik sayfa |
| `review-animations` | Hareket QC ölçütü | `motion-director` | Mod C görsel kalite kontrolü ve `motionTier: none` işlerde mevcut hareketin erişilebilirlik/performans denetimi | Sıfırdan konsept eskizi (Mod B'de ikinci planda) |
| `gsap-core` | GSAP temel API | `motion-director` | GSAP seçilmiş projelerde `matchMedia`, `quickTo`, tween ve temizlik kuralları | CSS/WAAPI yeterli olan `none` veya `subtle-ui` işleri |
| `gsap-scrolltrigger` | Kaydırma senkronu | `motion-director` | `editorial-reveal` veya `showcase-choreographed` kapsamında kaydırmaya bağlı sahne varsa | Sabit veya `subtle-ui` projeler |
| `gsap-timeline` | Zaman çizelgesi | `motion-director` | Çok adımlı sekans (`editorial-reveal`, `showcase-choreographed`) | Tek adımlı CSS geçişi |
| `gsap-performance` | GSAP performans | `motion-director` | Karmaşık GSAP sahnesinde jank / layout thrashing incelemesi | GSAP kullanmayan projeler |
| `gsap-plugins` | GSAP eklentileri | `motion-director` | Yalnızca Flip, SplitText, Draggable, ScrollTo veya SVG/Observer gerektiğinde | Standart scroll/CSS işleri |
| `gsap-utils` | GSAP yardımcıları | `motion-director` | `clamp`, `mapRange`, `snap`, `wrap`, `toArray` gerektiren özel etkileşimler | Basit geçişler |
| `gsap-frameworks` | Vue / Svelte / Nuxt yaşam döngüsü | `motion-director` | Stack Vue, Nuxt, Svelte veya SvelteKit olduğunda | React/Next.js veya saf HTML projeleri |
| `gsap-framer-scroll-animation` | ScrollTrigger + Motion kalıpları | `motion-director` | React/Next.js + Motion/GSAP hibrit kaydırma sahnelerinde ikincil referans | Stagger ve temel zamanlama kararlarında `choreograph`'u ezemez |
| `gsap-react` *(isteğe bağlı)* | React `useGSAP` / temizlik | `motion-director` | `--with-react` kuruluysa ve stack React / Next.js ise (`useGSAP`, SSR/Strict Mode) | Vue, Svelte, Astro statik veya `motionTier: none` |
| `using-superpowers` | Harici iş akışı | `manual-only` | **Yalnızca kullanıcı açıkça adıyla isterse.** Orkestratör asla otomatik çağırmaz | Tüm standart Melih Motion Studio akışları |
| `find-skills` | Skill keşfi | `manual-only` | **Yalnızca kullanıcı açıkça yeni skill aramak isterse.** Orkestratör otomatik kurulum/arama yapmaz | Tüm standart Melih Motion Studio akışları |

## Çatışma çözüm matrisi

Üçüncü parti skill'lerin kendi içindeki katı veya birbiriyle çelişen kuralları Melih Motion Studio altında aşağıdaki biçimde sınırlandırılır:

| Kaynak & Kural | Çatışma | Melih Motion Studio kararı |
| --- | --- | --- |
| `design-taste-frontend` — **Rule 9** (`.example` e-posta zorunluluğu, gerçek adres/telefon/vergi no yasağı) | Gerçek müşteri sitelerinde iletişim, harita, baro/sicil, KVKK ve ticari bilgilerin girilmesini engeller | **GEÇERSİZ.** Müşterinin doğruladığı gerçek iletişim ve yasal bilgiler korunur; doğrulanmayan alanlar uydurulmaz, `"doğrulanmalı"` işaretlenir. |
| `design-taste-frontend` — **`Stop` hook** (`gate.mjs` / `.taste-skill/build.json`) | Claude Code oturum sonunda gizli komut çalıştırır ve müşteri reposuna artık dosya bırakır | **DEVRE DIŞI.** Top-level kurulmadığı için çalışmaz; ana ajan `gate.mjs` veya `.taste-skill/` üretmez. Kalite kapısı `scripts/concepts.mjs gate` ve `scripts/capture.mjs` üzerinden yürür. |
| `hallmark` — **Floor #9** (eyebrow/etiket yasağı) | Kurumsal, editoryal, e-ticaret kategori veya hukuk çalışma alanı etiketlerini gereksiz yere yasaklar | **KAPSAMLANDIRILDI.** Yalnızca anlamsız dekoratif rozet/hap yığınlarını engeller; bilgi mimarisine hizmet eden kategori/bölüm etiketleri serbesttir. |
| `hallmark` — **Floor #15** (CSS kimlik damgası) | Müşteri kod tabanına üçüncü parti damga/yorum yazılmasını ister | **GEÇERSİZ.** Müşteri reposuna hiçbir üçüncü parti CSS damgası eklenmez. |
| `hallmark` — **"Mevcut tasarımda redesign önerme" kuralı** | `redesign` kapsamındaki müşteri isteğiyle çelişir | **KAPSAMLANDIRILDI.** `hallmark` yalnızca tipografi ve anti-AI kalite ölçütü olarak kullanılır; `scope-rules.md` kapsam kararını ezemez. |
| `unslop` — **Rule 10** (üçlü liste yasağı) & **Rule 32** (metafor yasağı) | Yasal/KVKK/baro zorunlu maddelerini ve Creative Concept Engine iç konsept metaforlarını engeller | **KAPSAMLANDIRILDI.** Yalnızca pazarlama ve UI mikro-metin sadeleştirmesinde geçerlidir; yasal/KVKK/baro/sözleşme metinlerine dokunmaz ve iç tasarım metaforlarını yasaklamaz. |
| `gsap-framer-scroll-animation` — tekdüze stagger kalıpları | `choreograph` ve `motion-engineering.md`'deki öncü (`lead`)/takipçi (`follow`)/sabit (`still`) ayrımıyla çelişir | **EZİLİR.** `choreograph` ve `references/motion-engineering.md` kuralları önceliklidir; tüm öğelere aynı gecikmeyle fade-up uygulanmaz. |
| `ui-ux-pro-max` — `--persist` dosya yazımı | Müşteri reposuna `design-system/MASTER.md` yazarak `.melih-motion-studio/` hafızasıyla çakışır | **YASAK.** `scripts/analyze-tools.mjs` yalnızca salt-okunur `--design-system` sorgusunu çalıştırır; asla `--persist` kullanmaz. |
| Ölü harici referanslar (`premium-frontend-ui`, `brainstorming`, eksik Emil kardeş skill'leri) | Vendor deposunda bulunmayan skill adlarına gönderme yapar | **YOKSAYILIR.** Direktörler yalnızca `installed-paths.md` ve brifte çözümlenmiş mevcut dosyaları okur. |
| `using-superpowers`, `find-skills` | Ana orkestratörün yerine kendi iş akışını dayatma veya istenmeyen kurulum tetikleme riski | **`manual-only`.** Orkestratör bu iki skill'i asla otomatik çağırmaz. |
