import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../skills/melih-motion-studio/${p}`, import.meta.url), 'utf8');
const FIELDS = ['Art direction', 'Typography direction', 'Color direction', 'Visual hierarchy', 'Hero composition', 'Motion language', 'Storytelling', 'Interaction design'];
const URLS = ['https://supahero.io/', 'https://www.awwwards.com/', 'https://www.siteinspire.com/', 'https://www.landingfolio.com/', 'https://www.godly.website/', 'https://www.hoverstat.es/', 'https://tympanus.net/codrops/'];

test('creative-direction 8 alan, 7 kaynak, üç konsept ve kopyalama yasağı', () => {
  const t = read('references/creative-direction.md');
  for (const f of FIELDS) assert.ok(t.includes(f), f);
  for (const u of URLS) assert.ok(t.includes(u), u);
  assert.ok(t.includes('üç konsept tezi'));
  assert.ok(t.includes('birebir kopyalama'));
});

test('konsept kartı 8 alanı içerir', () => {
  const t = read('templates/concept-card.md');
  for (const f of FIELDS) assert.ok(t.includes(`| ${f} |`), f);
});

const role = (n) => readFileSync(new URL(`../roles/${n}.md`, import.meta.url), 'utf8');

test('Creative Concept Engine: SKILL.md adımı, tetiklenme kapsamı ve narrow istisnası', () => {
  const skill = read('SKILL.md');
  for (const s of ['Creative Concept Engine', 'concepts.mjs init', 'concepts.mjs check', 'concepts.mjs commit', 'concepts.mjs gate', 'en az üç',
    'özgünlük, marka uyumu, görsel kalite, hikâye anlatımı, kullanılabilirlik, performans', 'art direction, storyboard ve animasyon koreografisi',
    'Teknik testlerin geçmesi görsel kalite sayılmaz', 'Marka değerlendirmesi', 'memory.mjs feedback', '`narrow` ve `audit` işlerinde bu adımı atla']) {
    assert.ok(skill.includes(s), s);
  }
  const scope = read('references/scope-rules.md');
  assert.ok(scope.includes('Hero bölümünü yeniden tasarla') && scope.includes('--kind hero'));
  assert.match(scope, /`narrow` \|[^\n]*konsept motoru çalışmaz/);
});

test('Creative Concept Engine belgesi: analiz, sözlükler, altı kriter, tekrar önleme, kalite kapısı ve referans çıtası', () => {
  const t = read('references/creative-concept-engine.md');
  for (const s of ['competitors', 'valueProposition', 'proof', 'conversionGoal', 'en az 3', 'gerçekten farklı değil', 'originality', 'brandFit', 'visualQuality',
    'storytelling', 'usability', 'performance', 'selection.override', 'storyboard', 'choreography', 'Projeler arası', 'concept-ledger.json', 'MMS_NO_LEDGER',
    'teknik geçiş görsel kalite değildir', 'Awwwards', 'Supahero', 'CSS Design Awards', '`narrow`', 'fidelity', 'templateLook']) assert.ok(t.includes(s), s);
  assert.ok(read('references/creative-direction.md').includes('https://www.cssdesignawards.com/'));
});

test('roller: Mod B bağımsız altı kriterli puan JSON\'u, Mod C yaratıcı kalite JSON\'u; yeni ajan yok', () => {
  for (const n of ['design-director', 'motion-director']) {
    const t = role(n);
    assert.ok(t.includes('Creative Concept Engine'), n);
    assert.ok(t.includes('bağımsız'), n);
    for (const k of ['"originality"', '"brandFit"', '"visualQuality"', '"storytelling"', '"usability"', '"performance"', '"creativity"', '"fidelity"', '"templateLook"']) assert.ok(t.includes(k), `${n} ${k}`);
    assert.ok(t.includes('{{MMS_DIR}}/references/creative-concept-engine.md'), n);
  }
  assert.ok(role('motion-director').includes('koreografi') && role('motion-director').includes('`lead`'));
  assert.ok(role('design-director').includes('rakip'));
});

test('QC, hafıza ve performans belgeleri yeni davranışları anlatır', () => {
  const qc = read('references/visual-qc.md');
  for (const s of ['verified: true', '--expect', 'Geri sarma', 'Yarıda kesme', '--perf', 'CPU 4×', 'concepts.mjs gate', 'teknik testlerin başarılı olmasıyla eşdeğer değildir']) assert.ok(qc.includes(s), s);
  const mem = read('references/project-memory.md');
  for (const s of ['concepts.json', 'feedback.json', 'memory.mjs check', 'memory.mjs feedback', '--evidence', '--metric', 'konsept defteri']) assert.ok(mem.includes(s), s);
  const perf = read('references/performance-budget.md');
  for (const s of ['390 px, dokunmatik, DPR 2, CPU 4×', 'low-end', 'Düşen kare', 'Yalnızca 1440 px ölçümü yeterli değildir']) assert.ok(perf.includes(s), s);
  const tpl = read('templates/memory/brand-context.md');
  for (const s of ['## Marka değerlendirmesi', '- Hedef kitle:', '- Ürün vaadi:', '- Somut kanıt', '- Ana dönüşüm hedefi']) assert.ok(tpl.includes(s), s);
  assert.ok(read('templates/memory/design-decisions.md').includes('## Geri bildirim kaydı'));
});

test('brief-template.md Arketip, Motion Tier, Ön-Analiz, Sitemap ve Seçilen skill alanlarını içerir', () => {
  const brief = read('references/brief-template.md');
  for (const s of ['Arketip', 'Motion Tier', 'Ön-Analiz', 'Sitemap', 'Seçilen skill']) {
    assert.ok(brief.includes(s), `brief-template eksik: ${s}`);
  }
});
