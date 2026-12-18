# Hareket mühendisliği kuralları

- **Teknoloji:** Basit etkileşimlerde CSS veya Web Animations API. Zaman çizelgesi ve kaydırmada GSAP ve ScrollTrigger. React arayüz geçişlerinde gerekirse Motion. Gerçek 3B ihtiyacında Three.js veya React Three Fiber. Ayrıntı ve diğer seçenekler: [motion/tech-selection.md](motion/tech-selection.md). En az bağımlılıkla çöz. İki motor aynı özelliği (aynı öğenin transform'u, aynı scroll) yönetmesin.
- **Tek ana hareket:** Bir güçlü fikir seç. Bütün sayfayı aynı fade-up efektiyle doldurma. Her hareketin bir amacı olmalı: odak yönlendirme, ilişki gösterme, durum bildirme veya hikâye.
- **Yasaklar:** Zorunlu intro, scroll kilidi (scroll-jacking), yalnızca hover ile erişilen içerik. Kullanıcı kaydırmadan da mesajı ve ana eylemi görebilmeli.
- **Mobil:** Sahneyi yeniden düzenle (daha kısa pin, daha az katman, dokunma karşılıkları). Hover efektlerinin dokunmatik karşılığını tanımla.
- **Azaltılmış hareket:** `prefers-reduced-motion: reduce` açıkken sonucun anlaşılır durağan hali gösterilir. Opaklık geçişi kabul edilebilir, büyük yer değiştirme ve parallax kabul edilmez. `gsap.matchMedia()` veya CSS media query kullan.
- **Dayanıklılık:** JS veya WebGL yüklenmese bile içerik görünür ve erişilebilir kalmalı. Başlangıç gizlemesini JS ile yap (`html.js .reveal { opacity: 0 }`).
- **Yerleşim:** Görsel ve canvas alanını `aspect-ratio` veya sabit boyutla önceden ayır. Ağır varlıkları (video, 3B model, görüntü dizisi) görünür olunca yükle.
- **Temizlik:** Bileşen kaldırıldığında timeline, ScrollTrigger, IntersectionObserver, ResizeObserver, event listener, rAF döngüsü ve WebGL bağlamını temizle. React'te `useGSAP()` veya `gsap.context()` + `revert()`.
- **React/SSR:** `window` erişimini efekt içinde yap. Hydration uyumsuzluğundan kaçın. Strict Mode çift mount'unda çift timeline oluşmamalı.
- **Teknik kartlar:** [motion/techniques/](motion/techniques/) altındaki ilgili kartı oku. Hero storyboard'u için [motion/storyboard-template.md](motion/storyboard-template.md) kullan.
