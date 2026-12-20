#!/usr/bin/env node
// Melih Motion Studio — deterministik sektör stratejisi, Motion Tier ve lazy skill seçici. Bağımlılıksız.
//
//   node strategy.mjs --sector "hukuk bürosu" --scope build [--archetype <id>] [--stack nextjs,tailwind] [--no-motion] [--motion-tier <tier>] [--json]
import { pathToFileURL } from 'node:url';

export const ARCHETYPES = [
  'law-finance',
  'hospitality-place',
  'ecommerce-product',
  'b2b-saas',
  'corporate-service',
  'portfolio-creative',
  'editorial-content',
  'custom',
];

export const MOTION_TIERS = [
  'none',
  'subtle-ui',
  'editorial-reveal',
  'showcase-choreographed',
];

const TOTAL_VENDOR_SKILLS = 21;

const PROFILES = {
  'law-finance': {
    label: 'Hukuk, Finans & Uyum',
    motionTier: 'none',
    creativeWeights: { design: 0.25, usability: 0.35, conversion: 0.20, content: 0.15, creativity: 0.05 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 7, conversion: 6, content: 6, creativity: 4 },
    designSkills: ['impeccable', 'unslop', 'ui-ux-pro-max'],
    requiredPages: ['/', '/calisma-alanlari', '/ekip', '/iletisim', '/kvkk-ve-aydinlatma'],
    conversionChecklist: [
      'İlk ekranda uzmanlık alanı, baro/yetki kanıtı ve tek net danışmanlık/iletişim eylemi görünür olmalı',
      'KVKK aydınlatma metni, çerez politikası ve Türkiye Barolar Birliği reklam yasağına uyumlu ölçülü dil',
      'Telefon, adres ve çalışma saatleri gerçek müşteri verisiyle (doğrulanmamışsa "doğrulanmalı") sunulmalı',
      'Yüksek kontrast (≥ 7:1 gövde hedefi), okunaklı serif/sans hiyerarşisi ve sıfır dikkat dağıtıcı hareket',
    ],
    antiPatterns: [
      'Karanlık neon/gradient "AI ajansı" estetiği ve abartılı scroll animasyonu',
      'Abartılı başarı vaadi, doğrulanmamış dava/kazanç oranı veya sahte müşteri rozetleri',
      'LCP başlığını gizleyen yükleme ekranı veya fade-up gecikmesi',
    ],
    recommendedTechniques: ['static', 'subtle-ui-polish'],
    rationale: 'Hukuk ve finans ziyaretçisi güven, okunabilirlik ve hızlı erişim arar; hareket varsayılan olarak kapalıdır (none) ve kullanılabilirlik + dönüşüm toplam ağırlığı %55 tutulur.',
  },
  'hospitality-place': {
    label: 'Butik Otel, Restoran & Mekân',
    motionTier: 'editorial-reveal',
    creativeWeights: { design: 0.30, usability: 0.20, conversion: 0.25, content: 0.15, creativity: 0.10 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 6, conversion: 6, content: 6, creativity: 5 },
    designSkills: ['hallmark', 'impeccable', 'unslop'],
    requiredPages: ['/', '/odalar-veya-menu', '/galeri', '/rezervasyon', '/konum-ve-iletisim'],
    conversionChecklist: [
      'Gerçek mekân/yemek/oda fotoğrafçılığı; görsel yoksa stok yalanı yerine net varlık talebi ("doğrulanmalı")',
      'Rezervasyon / masa ayırtma / menü erişimi mobilde tek dokunuşta sabit ve görünür olmalı',
      'Çalışma saatleri, adres, harita bağlantısı ve telefon bilgisi üst/alt alanlarda eksiksiz bulunmalı',
      'Yüksek çözünürlüklü görsellerde WebP/AVIF, sabit aspect-ratio (CLS = 0) ve hızlı mobil LCP',
    ],
    antiPatterns: [
      'Menüyü yalnızca okunmaz PDF indirmeye hapsetmek',
      'Otomatik sesli video veya ağır tam ekran WebGL yüzünden mobil rezervasyonun kilitlenmesi',
      'Fotoğrafın atmosferini öldüren yoğun metin kutuları ve sert SaaS kart ızgaraları',
    ],
    recommendedTechniques: ['editorial-image-reveal', 'parallax-depth', 'subtle-ui-polish'],
    rationale: 'Mekân ve ağırlama projelerinde fotoğraf atmosferi ile tek dokunuşta rezervasyon/menü erişimi birlikte taşınır; sakin editoryal görsel açılımlar (editorial-reveal) uygundur.',
  },
  'ecommerce-product': {
    label: 'E-Ticaret & Ürün Mağazası',
    motionTier: 'subtle-ui',
    creativeWeights: { design: 0.20, usability: 0.25, conversion: 0.35, content: 0.10, creativity: 0.10 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 6, conversion: 7, content: 6, creativity: 5 },
    designSkills: ['impeccable', 'emil-design-eng', 'unslop'],
    requiredPages: ['/', '/urunler', '/urun/[slug]', '/sepet', '/kargo-ve-iade', '/kvkk-mesafeli-satis'],
    conversionChecklist: [
      'PDP (ürün detay) üzerinde fiyat, varyant, stok durumu, kargo/iade özeti ve tek baskın Sepete Ekle eylemi',
      'Kategori filtreleme, sepet çekmecesi (drawer) ve miktar güncellemede anlık kesintiye uğrayabilir geri bildirim',
      'Product + Offer JSON-LD yapısal verisi, mobil LCP ≤ 2.5 s ve sıfır düzen kayması (CLS ≤ 0.05)',
      'Mesafeli satış sözleşmesi, iade koşulları ve güvenli ödeme kanıtları görünür olmalı',
    ],
    antiPatterns: [
      'Scroll-jacking veya ağır hero animasyonuyla ürün listesini ve sepeti geciktirmek',
      'Düşük kontrastlı fiyat/indirim metinleri veya mobilde kaybolan Sepete Ekle düğmesi',
      'Yavaş/kesilemeyen filtre ve çekmece geçişleri',
    ],
    recommendedTechniques: ['subtle-ui-polish', 'modal-drawer-sheet', 'interactive-filter-transition'],
    rationale: 'E-ticarette dönüşüm (%35) ve mobil hız birincildir; ağır kaydırma sahneleri yerine hızlı, kesilebilir mikro-etkileşimler (subtle-ui) tercih edilir.',
  },
  'b2b-saas': {
    label: 'B2B SaaS & Yazılım Ürünü',
    motionTier: 'editorial-reveal',
    creativeWeights: { design: 0.25, usability: 0.25, conversion: 0.25, content: 0.15, creativity: 0.10 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 6, conversion: 6, content: 6, creativity: 5 },
    designSkills: ['design-taste-frontend', 'impeccable', 'unslop'],
    requiredPages: ['/', '/ozellikler', '/fiyatlandirma', '/guvenlik', '/demo-veya-kayit'],
    conversionChecklist: [
      'İlk 5 saniyede ürünün ne çözdüğü, gerçek ürün arayüzü (product UI) ve tek ana CTA (demo/deneme)',
      'Şeffaf fiyatlandırma karşılaştırması, güvenlik/uyum kanıtları (SOC2/KVKK/GDPR — doğrulanmışsa) ve SSS',
      'Özellik bölümlerinde soyut stok görseller yerine somut iş akışı ekranları ve ölçülebilir sonuçlar',
      'Kayıt/demo formunda en az alan, net hata durumu ve klavye erişilebilirliği',
    ],
    antiPatterns: [
      'Üçlü jenerik ikon kartı + "Yapay Zekâ ile Geleceği Keşfedin" klişe metinleri',
      'Ürünün kendisini göstermeyen soyut 3B küre veya rastgele parıltı blobları',
      'Doğrulanmamış sahte müşteri logoları veya uydurma %99.9 metrikleri',
    ],
    recommendedTechniques: ['editorial-image-reveal', 'interactive-filter-transition', 'subtle-ui-polish', 'scroll-driven-storytelling'],
    rationale: 'B2B SaaS sitelerinde değer önerisi netliği, gerçek ürün ekranları ve fiyat/güvenlik şeffaflığı dengelenir; kontrollü ürün hikâyesi (editorial-reveal) uygundur.',
  },
  'corporate-service': {
    label: 'Kurumsal Hizmet, Klinik & Danışmanlık',
    motionTier: 'subtle-ui',
    creativeWeights: { design: 0.25, usability: 0.30, conversion: 0.25, content: 0.15, creativity: 0.05 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 6, conversion: 6, content: 6, creativity: 4 },
    designSkills: ['impeccable', 'unslop', 'ui-ux-pro-max'],
    requiredPages: ['/', '/hizmetler', '/hakkimizda', '/referanslar', '/iletisim', '/kvkk'],
    conversionChecklist: [
      'Hizmet kapsamı, yetkinlik belgeleri/ekip profilleri ve net teklif/randevu çağrısı ilk ekranda görünür',
      'Müşteri vaka çalışmaları veya doğrulanabilir referanslar; olmayan veri "doğrulanmalı" işaretlenir',
      'İletişim formu, telefon, adres ve KVKK aydınlatma onayı eksiksiz',
      'Temiz ızgara, yüksek okunabilirlik ve sakin bileşen geri bildirimi',
    ],
    antiPatterns: [
      'Kurumsal kimlikle alakasız koyu-mod oyun/kripto estetiği',
      'Her paragrafa aynı scroll fade-up verip sayfa okumasını yavaşlatmak',
      'İletişim bilgilerini yalnızca en alt köşeye gizlemek',
    ],
    recommendedTechniques: ['subtle-ui-polish', 'editorial-image-reveal', 'modal-drawer-sheet'],
    rationale: 'Kurumsal hizmet siteleri güvenilirlik, erişilebilirlik ve hızlı teklif/randevu dönüşümü ister; sakin UI cilası (subtle-ui) ve %55 kullanılabilirlik+dönüşüm ağırlığı kullanılır.',
  },
  'portfolio-creative': {
    label: 'Portföy, Yaratıcı Stüdyo & Lansman',
    motionTier: 'showcase-choreographed',
    creativeWeights: { design: 0.35, usability: 0.15, conversion: 0.10, content: 0.15, creativity: 0.25 },
    creativeFloor: 7.5,
    criterionFloors: { design: 7, usability: 6, conversion: 5, content: 6, creativity: 7 },
    designSkills: ['hallmark', 'design-taste-frontend', 'emil-design-eng'],
    requiredPages: ['/', '/projeler', '/projeler/[slug]', '/hakkinda', '/iletisim'],
    conversionChecklist: [
      'Özgün sanat yönü, güçlü tipografi ve ilk karede imza bir koreografi (Awwwards/Supahero çıtası)',
      'Seçili vaka çalışmalarında problem → süreç → sonuç anlatımı ve hızlı geçiş',
      'İletişim/işbirliği çağrısı kaybolmadan erişilebilir ve klavye/reduced-motion uyumlu olmalı',
      'Yaratıcı harekete rağmen 60 FPS masaüstü ve 390px 4× CPU kısıtlı mobil bütçe korunmalı',
    ],
    antiPatterns: [
      'Tasarım şovunu erişilebilirlik, okunabilirlik veya mobil hızın önüne geçirmek',
      'Başka projelerden kopyalanmış standart şablon veya klişe mor/neon gradyanlar',
      'Yarıda kesilince başa zıplayan ya da reduced-motion altında boş kalan sahneler',
    ],
    recommendedTechniques: ['cinematic-hero-sequences', 'scroll-driven-storytelling', 'clip-path-transitions', 'text-reveal'],
    rationale: 'Yaratıcı portföy ve marka lansmanlarında özgünlük (%25) ve tasarım (%35) öndedir; koreografili sahne (showcase-choreographed) ve 5 faz piksel doğrulaması etkinleştirilir.',
  },
  'editorial-content': {
    label: 'Editoryal Yayın, Dergi, Blog & Dokümantasyon',
    motionTier: 'subtle-ui',
    creativeWeights: { design: 0.25, usability: 0.30, conversion: 0.10, content: 0.30, creativity: 0.05 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 7, conversion: 5, content: 7, creativity: 4 },
    designSkills: ['hallmark', 'unslop', 'impeccable'],
    requiredPages: ['/', '/kategoriler', '/yazi/[slug]', '/yazarlar', '/hakkinda'],
    conversionChecklist: [
      '45–75 karakter satır uzunluğu, dengeli tipografi ritmi ve dikkat dağıtmayan okuma alanı',
      'Hızlı arama/filtreleme, açık tarih/yazar/okuma süresi ve sonraki içeriğe akıcı geçiş',
      'Bülten aboneliği veya paylaşım eylemi okumayı kesmeden (pop-up saldırısı olmadan) sunulmalı',
      'Anlamsal HTML (article, time, nav, main), güçlü SEO ve hızlı sayfa yüklemesi',
    ],
    antiPatterns: [
      'Okuma deneyimini bölen kaydırma kilitleri, agresif modal pencereler veya her paragrafta animasyon',
      'Düşük kontrastlı gövde metni veya aşırı geniş tek sütun paragraflar',
    ],
    recommendedTechniques: ['subtle-ui-polish', 'interactive-filter-transition', 'editorial-image-reveal'],
    rationale: 'Editoryal yayınlarda içerik (%30) ve okuma kullanılabilirliği (%30) birincildir; hareket yalnızca sakin UI ve filtre geçişleriyle sınırlanır (subtle-ui).',
  },
  custom: {
    label: 'Özel / Karma Proje',
    motionTier: 'subtle-ui',
    creativeWeights: { design: 0.30, usability: 0.25, conversion: 0.20, content: 0.15, creativity: 0.10 },
    creativeFloor: 7,
    criterionFloors: { design: 6, usability: 6, conversion: 6, content: 6, creativity: 5 },
    designSkills: ['impeccable', 'unslop', 'emil-design-eng'],
    requiredPages: ['/', '/hakkinda', '/iletisim'],
    conversionChecklist: [
      'İlk ekranda net değer önerisi, somut kanıt ve tek birincil eylem çağrısı',
      'Erişilebilirlik (WCAG AA), duyarlı tasarım (360–1920 px) ve ölçülü performans bütçesi',
    ],
    antiPatterns: [
      'Projenin ihtiyacından kopuk şablon estetiği veya gereksiz ağır animasyon kütüphanesi',
    ],
    recommendedTechniques: ['subtle-ui-polish', 'editorial-image-reveal'],
    rationale: 'Özel/karma projede dengeli tasarım, kullanılabilirlik ve dönüşüm ağırlıkları ile sakin etkileşim cilası (subtle-ui) varsayılan başlangıçtır.',
  },
};

const SECTOR_PATTERNS = [
  ['law-finance', /hukuk|avukat|baro|dava|hukuki|finans|banka|sigorta|mali\s*müşavir|muhasebe|yatırım|fon|law\b|legal|attorney|finance|accounting|compliance|wealth/i],
  ['hospitality-place', /otel|hotel|butik\s*otel|restoran|restaurant|kafe|cafe|bistro|lokanta|fırın|bakery|spa|tatil|resort|hospitality|fine\s*dining|mekân|mekan/i],
  ['ecommerce-product', /e-?ticaret|mağaza|magaza|dükkan|dukkan|kahve|giyim|kozmetik|mobilya|ürün\s*satış|sepet|checkout|shop|store|ecommerce|e-commerce|retail|brand\s*store/i],
  ['b2b-saas', /saas|b2b|yazılım|yazilim|software|platform|yapay\s*zek[aâ]|\bai\b|bulut|cloud|devtools|api\b|crm|erp|otomasyon|automation|analytics/i],
  ['portfolio-creative', /portf[öo]y|portfolio|st[üu]dyo|studio|tasarımcı|tasarimci|designer|creative|yaratıcı|ajans\s*vitrin|showcase|sanatçı|fotoğrafçı|film|prodüksiyon/i],
  ['editorial-content', /blog|dergi|magazine|haber|news|yayın|yayin|editoryal|editorial|dokümantasyon|documentation|\bdocs\b|gazete|bülten|newsletter|medya/i],
  ['corporate-service', /kurumsal|corporate|danışmanlık|danismanlik|consulting|klinik|clinic|sağlık|saglik|health|mimarlık|mimarlik|inşaat|insaat|lojistik|mühendislik|muhendislik|hizmet|service|üretim|sanayi|b2b\s*hizmet/i],
];

/** Serbest metin sektör açıklamasını 7 arketipten birine (veya custom) deterministik eşler. */
export function detectArchetype(sector = '') {
  const s = String(sector || '').trim();
  if (!s) return 'custom';
  if (ARCHETYPES.includes(s)) return s;
  for (const [id, re] of SECTOR_PATTERNS) {
    if (re.test(s)) return id;
  }
  return 'custom';
}

function selectMotionSkills(motionTier, scope, stack, noMotion) {
  if (noMotion) return [];
  if (motionTier === 'none') return ['review-animations'];
  if (scope === 'narrow') return ['interrupt-ui', 'review-animations'];
  const fw = String(stack?.framework || '').toLowerCase();
  const isReact = /react|next/.test(fw);
  const isVueSvelte = /vue|nuxt|svelte/.test(fw);
  if (motionTier === 'subtle-ui') {
    return ['emil-design-eng', 'interrupt-ui', 'animate'];
  }
  if (motionTier === 'editorial-reveal') {
    if (isReact) return ['choreograph', 'gsap-scrolltrigger', 'gsap-react'];
    if (isVueSvelte) return ['choreograph', 'gsap-scrolltrigger', 'gsap-frameworks'];
    return ['choreograph', 'gsap-scrolltrigger', 'animation-performance'];
  }
  // showcase-choreographed
  if (isReact) return ['choreograph', 'gsap-timeline', 'gsap-react'];
  if (isVueSvelte) return ['choreograph', 'gsap-timeline', 'gsap-frameworks'];
  return ['choreograph', 'gsap-timeline', 'gsap-scrolltrigger'];
}

function selectDesignSkills(profile, scope) {
  if (scope === 'narrow') return ['impeccable', 'emil-design-eng'];
  return profile.designSkills.slice(0, 3);
}

/**
 * Sektör, kapsam, teknoloji yığını ve kullanıcı istisnalarına göre deterministik strateji planı üretir.
 * Her direktöre en çok 3 vendor skill seçer (lazy-loading bütçesi).
 */
export function selectStrategy({ sector = '', archetype = null, scope = 'build', stack = {}, userOverrides = {} } = {}) {
  const resolvedArchetype = archetype && ARCHETYPES.includes(archetype)
    ? archetype
    : detectArchetype(sector);
  const profile = PROFILES[resolvedArchetype] || PROFILES.custom;

  const noMotion = Boolean(userOverrides?.noMotion);
  let motionTier = profile.motionTier;
  if (noMotion) {
    motionTier = 'none';
  } else if (userOverrides?.motionTier) {
    if (!MOTION_TIERS.includes(userOverrides.motionTier)) {
      throw new Error(`Geçersiz motionTier: ${userOverrides.motionTier}. Beklenen: ${MOTION_TIERS.join(', ')}`);
    }
    motionTier = userOverrides.motionTier;
  } else if (scope === 'narrow' && (motionTier === 'editorial-reveal' || motionTier === 'showcase-choreographed')) {
    motionTier = 'subtle-ui';
  }

  const motionAllowed = motionTier !== 'none';
  const requireHeroPhases = motionTier === 'editorial-reveal' || motionTier === 'showcase-choreographed';
  const ddSkills = selectDesignSkills(profile, scope).slice(0, 3);
  const mdSkills = selectMotionSkills(motionTier, scope, stack, noMotion).slice(0, 3);
  const uniqueSelected = new Set([...ddSkills, ...mdSkills]).size;
  const estimatedPromptSavingsPct = Math.round((1 - uniqueSelected / TOTAL_VENDOR_SKILLS) * 100);

  return {
    archetype: resolvedArchetype,
    label: profile.label,
    scope,
    motionTier,
    motionAllowed,
    requireHeroPhases,
    creativeWeights: { ...profile.creativeWeights },
    creativeFloor: profile.creativeFloor,
    criterionFloors: { ...profile.criterionFloors },
    directorSkills: {
      'design-director': ddSkills,
      'motion-director': mdSkills,
    },
    requiredPages: [...profile.requiredPages],
    conversionChecklist: [...profile.conversionChecklist],
    antiPatterns: [...profile.antiPatterns],
    recommendedTechniques: motionAllowed ? [...profile.recommendedTechniques] : ['static'],
    rationale: noMotion
      ? `Kullanıcı hareket istemediği için motionTier "none" kilitlendi. ${profile.rationale}`
      : profile.rationale,
    estimatedPromptSavingsPct,
  };
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

function parseStack(raw) {
  if (!raw) return {};
  const parts = String(raw).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const fw = parts.find((p) => ['nextjs', 'next', 'react', 'astro', 'nuxt', 'vue', 'svelte', 'sveltekit', 'vite', 'html'].includes(p));
  return { framework: fw || parts[0] || '', tokens: parts };
}

function formatPlan(p) {
  return [
    `# Strateji Planı — ${p.label} (${p.archetype})`,
    `- Kapsam: ${p.scope}`,
    `- Motion Tier: ${p.motionTier} (motionAllowed: ${p.motionAllowed}, hero faz doğrulaması: ${p.requireHeroPhases})`,
    `- Yaratıcı ağırlıklar: ${Object.entries(p.creativeWeights).map(([k, v]) => `${k} %${Math.round(v * 100)}`).join(', ')} (taban: ${p.creativeFloor})`,
    `- design-director skill'leri (≤3): ${p.directorSkills['design-director'].join(', ') || 'yok'}`,
    `- motion-director skill'leri (≤3): ${p.directorSkills['motion-director'].join(', ') || 'yok'}`,
    `- Tahmini prompt/bağlam tasarrufu: %${p.estimatedPromptSavingsPct}`,
    `- Önerilen sayfalar: ${p.requiredPages.join(', ')}`,
    `- Gerekçe: ${p.rationale}`,
  ].join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('Kullanım: strategy.mjs [--sector "…"] [--archetype <id>] [--scope build|redesign|narrow|audit] [--stack nextjs,tailwind] [--no-motion] [--motion-tier <tier>] [--json]');
    process.exit(0);
  }
  const archetype = arg('--archetype', argv);
  const motionTier = arg('--motion-tier', argv);
  if (archetype && !ARCHETYPES.includes(archetype)) {
    console.error(`Geçersiz --archetype: ${archetype}. Seçenekler: ${ARCHETYPES.join(', ')}`);
    process.exit(64);
  }
  if (motionTier && !MOTION_TIERS.includes(motionTier)) {
    console.error(`Geçersiz --motion-tier: ${motionTier}. Seçenekler: ${MOTION_TIERS.join(', ')}`);
    process.exit(64);
  }
  const plan = selectStrategy({
    sector: arg('--sector', argv) || '',
    archetype: archetype || null,
    scope: arg('--scope', argv) || 'build',
    stack: parseStack(arg('--stack', argv)),
    userOverrides: {
      noMotion: argv.includes('--no-motion'),
      motionTier: motionTier || undefined,
    },
  });
  console.log(argv.includes('--json') ? JSON.stringify(plan, null, 2) : formatPlan(plan));
}
