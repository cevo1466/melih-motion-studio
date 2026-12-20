// Creative Concept Engine testleri için geçerli bir konsept turu.
export const concept = (id, over = {}) => ({
  id, name: `Konsept ${id}`, thesis: `Tez ${id}: ürün bir atölye gibi çalışır`, metaphor: 'atölye tezgâhı', visualIdentity: 'kraft kâğıt, mürekkep çizgileri',
  typography: 'Fraunces başlık, Inter gövde', palette: ['#1b1b1b', '#f2c14e', '#f7f3ea'], composition: 'asymmetric', heroLayout: 'editorial-asymmetric',
  storytelling: 'Cümle üç kareye bölünür ve kareler önizlemeye dönüşür.', motion: { approach: 'kaydırmayla kare kare açılım', technique: 'clip-path-transitions' }, ...over,
});
export const scores = (base) => ({ originality: base, brandFit: base, visualQuality: base, storytelling: base, usability: base, performance: base, note: 'gerekçe' });

export function validRun(over = {}) {
  return {
    kind: 'redesign', date: '2026-12-19', archetype: 'portfolio-creative', motionTier: 'showcase-choreographed', motionAllowed: true, fixedBrandPalette: false,
    approval: { status: 'approved', approvedBy: 'müşteri', date: '2026-12-19', note: 'test onayı' },
    analysis: {
      brand: 'Sıcak, el yapımı, güvenilir', audience: 'Haftalık yemek planlayan çalışan ebeveynler',
      competitors: [{ name: 'Rakip 1', pattern: 'ortalanmış başlık + iki buton', differentiation: 'biz süreci gösteriyoruz' },
        { name: 'Rakip 2 (doğrulanmalı)', pattern: 'stok fotoğraf hero', differentiation: 'gerçek ürün ekranı' }],
      valueProposition: 'Haftalık menü ve alışveriş listesi 2 dakikada', proof: '4.8 App Store puanı (kaynak: mağaza sayfası)',
      conversionGoal: 'Ücretsiz deneme başlatma; ölçüt: hero CTA tıklama oranı',
    },
    concepts: [
      concept('A'),
      concept('B', { heroLayout: 'product-stage', composition: 'single-focus', palette: ['#0b3d2e', '#9be564', '#ffffff'], motion: { approach: 'ürün sahnesi', technique: 'interactive-3d-objects' } }),
      concept('C', { heroLayout: 'typographic-poster', composition: 'grid-break', palette: ['#2a0a4a', '#ff5c8a', '#fff1e6'], motion: { approach: 'harf harf', technique: 'text-reveal' } }),
    ],
    evaluations: {
      'design-director': { A: scores(5), B: scores(3), C: scores(4) },
      'motion-director': { A: { ...scores(4), storytelling: 5 }, B: scores(3), C: scores(4) },
    },
    selection: { id: 'A', rationale: 'A, ürünün sürecini ilk karede gösterdiği ve markanın el yapımı tonuna uyduğu için seçildi.' },
    artDirection: {
      summary: 'Editoryal, asimetrik', typeScale: '72/48/20 px', colorTokens: '--ink #1b1b1b, --accent #f2c14e', layout: '12 kolon, sol ağırlıklı', imagery: 'gerçek ürün ekranları',
      references: [{ url: 'https://supahero.io/', principle: 'odak tek ürün görseline daralıyor', live: true }], doNot: ['üçlü kart dizisi'],
    },
    storyboard: ['başlangıç', 'gelişme', 'sonuç'].map((scene, i) => ({
      scene, element: `öğe ${i}`, purpose: 'faydayı göster', from: 'clip 0%', to: 'clip 100%', timing: '0–600 ms', easing: 'cubic-bezier(.2,.8,.2,1)',
      trigger: 'yükleme', mobile: 'dikey yığın', reducedMotion: 'son hal gösterilir',
    })),
    choreography: [{ element: 'başlık', role: 'lead', startMs: 0, durationMs: 600 }, { element: 'önizleme', role: 'follow', startMs: 200, durationMs: 700 }],
    qc: [],
    ...over,
  };
}
