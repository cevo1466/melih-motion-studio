import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { makeFixtureSources, tmp } from './helpers/fixtures.js';
import { runInstall } from '../src/install.js';
import { runDoctor } from '../src/doctor.js';
import { runUninstall } from '../src/uninstall.js';
import { loadManifest } from '../src/manifest.js';
import { selectStrategy } from '../skills/melih-motion-studio/scripts/strategy.mjs';
import { scanProjectInventory, runPreflight } from '../skills/melih-motion-studio/scripts/analyze-tools.mjs';
import { initMemory, checkMemory, readMemory } from '../skills/melih-motion-studio/scripts/memory.mjs';
import { initDraft, checkRun, approveDraft, commitDraft, qcGate, paletteDistance } from '../skills/melih-motion-studio/scripts/concepts.mjs';
import { buildPlan, capture, resolvePlaywright } from '../skills/melih-motion-studio/scripts/capture.mjs';
import { validRun, concept, scores } from './helpers/concept-fixture.js';

function makeClientRepo(name, extraFiles = {}) {
  const dir = path.join(tmp('mms-agency-'), name);
  mkdirSync(path.join(dir, '.git'), { recursive: true });
  for (const [rel, content] of Object.entries(extraFiles)) {
    const abs = path.join(dir, rel);
    mkdirSync(path.dirname(abs), { recursive: true });
    writeFileSync(abs, content);
  }
  return dir;
}

function fillBrandContext(repo, { audience, promise, proof, goal, competitors }) {
  writeFileSync(
    path.join(repo, '.melih-motion-studio', 'brand-context.md'),
    `# Marka bağlamı\n\n## Marka değerlendirmesi\n- Hedef kitle: ${audience}\n- Ürün vaadi: ${promise}\n- Somut kanıt: ${proof}\n- Ana dönüşüm hedefi: ${goal}\n- Rakipler ve farkımız: ${competitors}\n`,
  );
}

function serveHtml(routes) {
  return new Promise((resolve) => {
    const srv = createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      const body = routes[urlPath];
      if (!body) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(body);
    });
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      resolve({ baseUrl: `http://127.0.0.1:${port}`, close: () => new Promise((r) => srv.close(r)) });
    });
  });
}

test('6 ajans sektörü birbirinden farklı strateji, motionTier, ağırlık ve ≤3 skill seçer; token tasarrufu ≥%60 kanıtlanır', () => {
  const sectors = [
    { name: 'Hukuk Bürosu', sector: 'hukuk bürosu', stack: { framework: 'astro', styling: 'tailwind' } },
    { name: 'Butik Otel', sector: 'butik otel', stack: { framework: 'nextjs', styling: 'tailwind' } },
    { name: 'E-Ticaret (Özel Kahve)', sector: 'özel kahve e-ticaret', stack: { framework: 'nextjs', styling: 'tailwind' } },
    { name: 'AI B2B SaaS', sector: 'AI B2B SaaS teknoloji girişimi', stack: { framework: 'nextjs', styling: 'tailwind' } },
    { name: 'Restoran', sector: 'fine dining restoran', stack: { framework: 'astro', styling: 'css' } },
    { name: 'Kişisel Portföy', sector: 'kişisel yaratıcı portföy', stack: { framework: 'vite', styling: 'css' } },
  ];

  const plans = sectors.map((s) => ({ ...s, plan: selectStrategy({ sector: s.sector, scope: 'build', stack: s.stack }) }));
  const byName = Object.fromEntries(plans.map((p) => [p.name, p.plan]));

  // Her sektör kendi karakterine uygun karar almalı
  assert.equal(byName['Hukuk Bürosu'].archetype, 'law-finance');
  assert.equal(byName['Hukuk Bürosu'].motionTier, 'none');
  assert.equal(byName['Hukuk Bürosu'].requireHeroPhases, false);
  assert.ok(byName['Hukuk Bürosu'].creativeWeights.usability + byName['Hukuk Bürosu'].creativeWeights.conversion >= 0.5);
  assert.ok(byName['Hukuk Bürosu'].creativeWeights.creativity <= 0.1);

  assert.equal(byName['Butik Otel'].archetype, 'hospitality-place');
  assert.equal(byName['Butik Otel'].motionTier, 'editorial-reveal');

  assert.equal(byName['E-Ticaret (Özel Kahve)'].archetype, 'ecommerce-product');
  assert.equal(byName['E-Ticaret (Özel Kahve)'].motionTier, 'subtle-ui');
  assert.ok(byName['E-Ticaret (Özel Kahve)'].creativeWeights.conversion >= 0.3);

  assert.equal(byName['AI B2B SaaS'].archetype, 'b2b-saas');
  assert.ok(byName['AI B2B SaaS'].directorSkills['motion-director'].includes('gsap-react'), 'Next.js SaaS için gsap-react seçilmeli');

  assert.equal(byName['Kişisel Portföy'].archetype, 'portfolio-creative');
  assert.equal(byName['Kişisel Portföy'].motionTier, 'showcase-choreographed');
  assert.equal(byName['Kişisel Portföy'].requireHeroPhases, true);

  // En az 4 farklı motion tier ve 5 farklı arketip üretildi (tek tip tasarım yok)
  assert.ok(new Set(plans.map((p) => p.plan.motionTier)).size >= 4);
  assert.ok(new Set(plans.map((p) => p.plan.archetype)).size >= 5);

  // Her projede direktör başına ≤ 3 skill + ≥ %60 token/skill yükü azalması (v1: 21 skill → v2: ≤ 6 toplam)
  const totalCatalog = 21;
  for (const { name, plan } of plans) {
    const dd = plan.directorSkills['design-director'].length;
    const md = plan.directorSkills['motion-director'].length;
    assert.ok(dd <= 3, `${name}: design-director ${dd} > 3`);
    assert.ok(md <= 3, `${name}: motion-director ${md} > 3`);
    const reductionPct = Math.round(((totalCatalog - (dd + md)) / totalCatalog) * 100);
    assert.ok(reductionPct >= 60, `${name}: skill azalması ${reductionPct}% < 60%`);
    assert.ok(plan.estimatedPromptSavingsPct >= 60);
  }
});

test('Merkezi orkestrasyon izolasyonu: tek top-level skill, 0 tetikleme çakışması, sonsuz döngü yasağı, müşteri reposu temizliği ve sızıntısız defter', async (t) => {
  const work = tmp('mms-agency-iso-');
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const src = await makeFixtureSources(path.join(work, 'src'));
  const home = path.join(work, 'home');
  const cacheDir = path.join(work, 'cache');
  const vendorDir = path.join(work, 'vendor');
  const backupDir = path.join(work, 'backups');
  mkdirSync(home, { recursive: true });
  const env = { HOME: home, MMS_VENDOR_DIR: vendorDir, MMS_BACKUP_DIR: backupDir };

  // 1. Global kurulum: Claude + Codex + Antigravity
  const res = await runInstall({
    scope: 'global',
    agents: ['claude', 'codex', 'antigravity'],
    home,
    cwd: home,
    env,
    manifestPath: src.manifestPath,
    gitBase: src.gitBase,
    cacheDir,
  });
  assert.equal(res.ok, true, JSON.stringify(res.targets));

  // Üst skill dizinlerinde YALNIZCA 1 skill ('melih-motion-studio') olmalı → 21 skill otomatik tetiklenemez
  assert.deepEqual(readdirSync(path.join(home, '.claude', 'skills')), ['melih-motion-studio']);
  assert.deepEqual(readdirSync(path.join(home, '.agents', 'skills')), ['melih-motion-studio']);

  // Kural şablonu ≤ 900 karakter, çözümlenmiş kural dosyası ince (≤ 1050 karakter) ve Supahero önyargısız
  const tmpl = readFileSync(new URL('../templates/default-workflow.md', import.meta.url), 'utf8');
  assert.ok(tmpl.length <= 900, `şablon çok uzun: ${tmpl.length}`);
  for (const rulePath of [
    path.join(home, '.claude', 'CLAUDE.md'),
    path.join(home, '.codex', 'AGENTS.md'),
    path.join(home, '.gemini', 'GEMINI.md'),
  ]) {
    const text = readFileSync(rulePath, 'utf8');
    assert.ok(text.length <= 1050, `${rulePath} çok uzun: ${text.length}`);
    assert.ok(!/supahero/i.test(text), `${rulePath} Supahero önyargısı taşımamalı`);
  }

  // Sonsuz orkestrasyon döngüsü koruması: 3 platformun tüm rol dosyaları salt-okunur ve tekrar tetikleme yasaklı
  const roleFiles = [
    path.join(home, '.claude', 'agents', 'design-director.md'),
    path.join(home, '.claude', 'agents', 'motion-director.md'),
    path.join(home, '.codex', 'agents', 'design-director.toml'),
    path.join(home, '.codex', 'agents', 'motion-director.toml'),
    path.join(home, '.gemini', 'melih-motion-studio', 'roles', 'design-director.md'),
    path.join(home, '.gemini', 'melih-motion-studio', 'roles', 'motion-director.md'),
  ];
  for (const rf of roleFiles) {
    const body = readFileSync(rf, 'utf8');
    assert.ok(/Başka alt ajan başlatma/i.test(body), `${rf} alt ajan yasağı içermeli`);
    assert.ok(/tekrar tetikleme|yeniden tetikleme/i.test(body), `${rf} tekrar tetikleme yasağı içermeli`);
    assert.ok(!/\{\{SKILL|\{\{MMS_DIR/.test(body), `${rf} çözülmemiş yer tutucu içeriyor`);
  }
  assert.match(readFileSync(roleFiles[0], 'utf8'), /tools: Read, Grep, Glob, WebFetch, WebSearch/);
  assert.match(readFileSync(roleFiles[2], 'utf8'), /sandbox_mode = "read-only"/);

  // 2. Müşteri reposuna --project kurulum → temizlik ve 0 kişisel yol sızıntısı
  const clientRepo = makeClientRepo('musteri-hukuk', {
    'CLAUDE.md': '# Mevcut müşteri kuralı\n',
    'package.json': JSON.stringify({ name: 'karahan-hukuk', dependencies: { next: '15.0.0', tailwindcss: '4.0.0' } }),
    'app/kvkk/page.tsx': 'export default function Kvkk() { return <main>KVKK</main>; }',
  });
  t.after(() => rmSync(path.dirname(clientRepo), { recursive: true, force: true }));

  const projInstall = await runInstall({
    scope: 'project',
    agents: ['claude', 'codex', 'antigravity'],
    home,
    cwd: clientRepo,
    env,
    manifestPath: src.manifestPath,
    gitBase: src.gitBase,
    cacheDir,
  });
  assert.equal(projInstall.ok, true);
  // Repo kökünde 0 .bak-* dosyası
  assert.equal(readdirSync(clientRepo).filter((f) => f.includes('.bak-')).length, 0);
  // Repo içinde 0 üçüncü parti skill kopyası (yalnız melih-motion-studio)
  assert.deepEqual(readdirSync(path.join(clientRepo, '.claude', 'skills')), ['melih-motion-studio']);
  assert.deepEqual(readdirSync(path.join(clientRepo, '.agents', 'skills')), ['melih-motion-studio']);
  // Proje state.json içinde sıfır /home/... veya projectRoot mutlak yolu sızıntısı
  for (const sf of [
    path.join(clientRepo, '.claude', 'melih-motion-studio.state.json'),
    path.join(clientRepo, '.codex', 'melih-motion-studio.state.json'),
    path.join(clientRepo, '.gemini', 'melih-motion-studio.state.json'),
  ]) {
    const raw = readFileSync(sf, 'utf8');
    assert.ok(!raw.includes(home), `${sf} HOME sızdırdı`);
    assert.ok(!raw.includes(clientRepo), `${sf} projectRoot sızdırdı`);
  }

  // Ön-analiz salt-okunur tarama (dosya yazmaz)
  const preflight = runPreflight({ projectRoot: clientRepo, vendorDir, archetype: 'law-finance', query: 'law firm trust' });
  assert.equal(preflight.inventory.framework, 'nextjs');
  assert.equal(preflight.inventory.hasLegalPages, true);

  // Doctor + Uninstall sonrası müşteri reposu tertemiz
  const doc = await runDoctor({ scope: 'project', agents: ['claude', 'codex', 'antigravity'], home, cwd: clientRepo, env, manifestPath: src.manifestPath });
  assert.equal(doc.ok, true, JSON.stringify(doc.targets));
  const un = await runUninstall({ scope: 'project', agents: ['claude', 'codex', 'antigravity'], home, cwd: clientRepo, env });
  assert.equal(un.ok, true);
  assert.equal(readFileSync(path.join(clientRepo, 'CLAUDE.md'), 'utf8'), '# Mevcut müşteri kuralı\n');
  assert.equal(readdirSync(clientRepo).filter((f) => f.includes('.bak-')).length, 0);
});

test('Çok müşterili konsept motoru: onay kapısı, kromatik ΔE, 2/4 uyarı vs 3/4 engel ve sıfır PII sızıntısı', (t) => {
  const work = tmp('mms-agency-ledger-');
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const ledgerFile = path.join(work, 'concept-ledger.json');
  const env = { MMS_LEDGER: ledgerFile };

  // 1. Müşteri: Karahan Hukuk Bürosu (statik, beyaz+koyu nötr + lacivert vurgu)
  const lawRepo = makeClientRepo('karahan-hukuk');
  initMemory(lawRepo);
  fillBrandContext(lawRepo, {
    audience: 'Ticari uyuşmazlık yaşayan şirket yöneticileri',
    promise: 'Şeffaf dava takibi ve 24 saatte ilk hukuki değerlendirme',
    proof: '18 yıllık İstanbul Barosu kaydı (kaynak: baro sicil)',
    goal: 'Ön görüşme randevusu; ölçüt: form tamamlama oranı',
    competitors: 'Klasik avukat siteleri / biz uzmanlık ve süreci sadeleştiriyoruz',
  });
  assert.equal(checkMemory(lawRepo).ok, true);
  initDraft(lawRepo, 'build', { archetype: 'law-finance', motionTier: 'none' });
  const lawRun = validRun({
    kind: 'build',
    archetype: 'law-finance',
    motionTier: 'none',
    motionAllowed: false,
    fixedBrandPalette: true,
    approval: { status: 'pending' },
    analysis: {
      brand: 'Karahan Hukuk — vakur, açık, güvenilir',
      audience: 'Şirket ortakları ve genel müdürler',
      competitors: [
        { name: 'Büro X', pattern: 'koyu stok terazi fotoğrafı', differentiation: 'sade editoryal tipografi ve gerçek uzmanlık rehberi' },
        { name: 'Büro Y (doğrulanmalı)', pattern: 'yoğun metin duvarı', differentiation: 'net pratik alanları ve 2 adımlı ön görüşme' },
      ],
      valueProposition: 'Şirketler hukukunda öngörülebilir danışmanlık',
      proof: '18 yıllık baro deneyimi (kaynak: kurumsal sicil)',
      conversionGoal: 'Ön görüşme talebi; ölçüt: form dönüşüm oranı',
    },
    concepts: [
      concept('A', { heroLayout: 'split-media', composition: 'asymmetric', palette: ['#ffffff', '#111111', '#1d4ed8'], motion: { approach: 'statik sayfa', technique: 'static' } }),
      concept('B', { heroLayout: 'editorial-asymmetric', composition: 'modular-grid', palette: ['#ffffff', '#111111', '#1d4ed8'], motion: { approach: 'statik sayfa', technique: 'static' } }),
      concept('C', { heroLayout: 'typographic-poster', composition: 'single-focus', palette: ['#ffffff', '#111111', '#1d4ed8'], motion: { approach: 'statik sayfa', technique: 'static' } }),
    ],
    storyboard: [],
    choreography: [],
  });
  writeFileSync(path.join(lawRepo, '.melih-motion-studio', 'concepts.draft.json'), JSON.stringify(lawRun, null, 2));
  assert.equal(checkRun(lawRun, { ledger: [] }).errors.length, 0);
  // Onay olmadan commit REDDEDİLMELİ
  assert.throws(() => commitDraft(lawRepo, env), /onay/i);
  approveDraft(lawRepo, { by: 'Müşteri (Av. Karahan)', note: 'A konsepti onaylandı' });
  commitDraft(lawRepo, env);

  // 2. Müşteri: Altın Fırın & Restoran (aynı beyaz+siyah nötr ama tamamen farklı kehribar vurgu + aynı split-media & asymmetric = 2/4 örtüşme → UYARI, ENGEL DEĞİL!)
  assert.ok(paletteDistance(['#ffffff', '#111111', '#1d4ed8'], ['#ffffff', '#111111', '#b45309']) > 25);
  const restRepo = makeClientRepo('altin-firin');
  initMemory(restRepo);
  fillBrandContext(restRepo, {
    audience: 'Mahalle sakinleri ve hafta sonu kahvaltı misafirleri',
    promise: 'Ekşi mayalı günlük ekmek ve şeffaf menü',
    proof: '4.9 Google Maps puanı (kaynak: işletme profili)',
    goal: 'Masa rezervasyonu ve yol tarifi tıklaması',
    competitors: 'PDF menülü kafe / biz mobil menü ve anlık masa durumu sunuyoruz',
  });
  initDraft(restRepo, 'build', { archetype: 'hospitality-place', motionTier: 'editorial-reveal' });
  const restRun = validRun({
    kind: 'build',
    archetype: 'hospitality-place',
    motionTier: 'editorial-reveal',
    concepts: [
      concept('A', { heroLayout: 'split-media', composition: 'asymmetric', palette: ['#ffffff', '#111111', '#b45309'], motion: { approach: 'sakin görsel açılım', technique: 'editorial-image-reveal' } }),
      concept('B', { heroLayout: 'full-bleed-media', composition: 'single-focus', palette: ['#faf6f0', '#2b1e16', '#9a3412'], motion: { approach: 'yumuşak geçiş', technique: 'subtle-ui-polish' } }),
      concept('C', { heroLayout: 'grid-mosaic', composition: 'modular-grid', palette: ['#f5f0e6', '#1c1917', '#15803d'], motion: { approach: 'filtre geçişi', technique: 'interactive-filter-transition' } }),
    ],
  });
  writeFileSync(path.join(restRepo, '.melih-motion-studio', 'concepts.draft.json'), JSON.stringify(restRun, null, 2));
  approveDraft(restRepo, { by: 'Müşteri', note: 'Onay' });
  const committedRest = commitDraft(restRepo, env);
  assert.ok(committedRest.warnings.some((w) => w.includes('başka bir projeyle')));

  // 3. Müşteri: 3/4 klon (split-media + asymmetric + editorial-image-reveal) ENGELLENMELİ
  const cloneRepo = makeClientRepo('klon-deneme');
  initMemory(cloneRepo);
  initDraft(cloneRepo, 'build', { archetype: 'hospitality-place', motionTier: 'editorial-reveal' });
  writeFileSync(path.join(cloneRepo, '.melih-motion-studio', 'concepts.draft.json'), JSON.stringify(restRun, null, 2));
  approveDraft(cloneRepo, { by: 'Test' });
  assert.throws(() => commitDraft(cloneRepo, env), /başka bir projede kullanılan/);

  // Global ledger dosyası sıfır müşteri PII / marka adı sızdırmalı
  const ledgerRaw = readFileSync(ledgerFile, 'utf8');
  assert.ok(!ledgerRaw.includes('Karahan'));
  assert.ok(!ledgerRaw.includes('Altın'));
  assert.ok(!ledgerRaw.includes('karahan-hukuk'));

  // E-ticaret yaratıcı kalite kapısı düşük dönüşümü (conversion: 4) reddetmeli, hukuk bürosu düşük yaratıcılığı (creativity: 5) kabul etmeli
  const ecomGate = qcGate(
    { pages: { 390: { overflowX: false, consoleErrors: [] } }, motion: {} },
    {
      'design-director': { design: 9, usability: 9, conversion: 4, content: 8, creativity: 9, fidelity: true, templateLook: false, note: 'dönüşüm zayıf' },
      'motion-director': { design: 8, usability: 8, conversion: 4, content: 8, creativity: 9, fidelity: true, templateLook: false, note: 'dönüşüm zayıf' },
    },
    { archetype: 'ecommerce-product', motionTier: 'subtle-ui' },
  );
  assert.equal(ecomGate.pass, false);

  const lawGate = qcGate(
    { pages: { 390: { overflowX: false, consoleErrors: [] } }, motion: {} },
    {
      'design-director': { design: 8, usability: 9, conversion: 8, content: 9, creativity: 5, fidelity: true, templateLook: false, note: 'sade ve güvenilir' },
      'motion-director': { design: 8, usability: 9, conversion: 8, content: 8, creativity: 5, fidelity: true, templateLook: false, note: 'gereksiz animasyon yok' },
    },
    { archetype: 'law-finance', motionTier: 'none' },
  );
  assert.equal(lawGate.pass, true, JSON.stringify(lawGate));
  assert.ok(readMemory(lawRepo, { summary: true }).length < 4000);
});

const hasPlaywright = Boolean(resolvePlaywright());
test('Gerçek tarayıcı (Chromium): statik çok sayfalı Hukuk Bürosu animasyonsuz QC kapısından geçer', { skip: !hasPlaywright }, async (t) => {
  const srv = await serveHtml({
    '/': '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Karahan Hukuk</title><style>body{margin:0;font:16px/1.6 system-ui;color:#111;background:#fff}header,main,footer{padding:24px}</style></head><body><header><nav aria-label="Ana"><a href="/">Ana Sayfa</a> <a href="/uzmanlik">Uzmanlık</a></nav></header><main><h1>Ticaret ve Şirketler Hukuku</h1><p>Şeffaf süreç, öngörülebilir danışmanlık.</p><a href="/iletisim">Ön Görüşme Talep Et</a></main><footer><p>İstanbul Barosu</p></footer></body></html>',
    '/uzmanlik': '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Uzmanlık</title><style>body{margin:0;font:16px/1.6 system-ui;color:#111;background:#fff}main{padding:24px}</style></head><body><main><h1>Uzmanlık Alanları</h1><p>Şirket birleşmeleri ve sözleşmeler.</p></main></body></html>',
  });
  const out = tmp('mms-law-qc-');
  t.after(async () => {
    await srv.close();
    rmSync(out, { recursive: true, force: true });
  });
  const plan = buildPlan({
    urls: [`${srv.baseUrl}/`, `${srv.baseUrl}/uzmanlik`],
    out,
    widths: [390, 1440],
    phases: [],
    reducedMotion: true,
    a11y: true,
    settleMs: 50,
  });
  const manifest = await capture(plan);
  assert.equal(Object.keys(manifest.routes).length, 2);
  const gate = qcGate(
    manifest,
    {
      'design-director': { design: 8, usability: 9, conversion: 8, content: 9, creativity: 5, fidelity: true, templateLook: false, note: 'net hiyerarşi' },
      'motion-director': { design: 8, usability: 9, conversion: 8, content: 8, creativity: 5, fidelity: true, templateLook: false, note: 'animasyonsuz uygun' },
    },
    { archetype: 'law-finance', motionTier: 'none' },
  );
  assert.equal(gate.pass, true, JSON.stringify(gate));
});
