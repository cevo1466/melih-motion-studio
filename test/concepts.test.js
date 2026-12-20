import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmp } from './helpers/fixtures.js';
import {
  checkRun, commitDraft, initDraft, approveDraft, qcGate, technicalVerdict, creativeVerdict, paletteDistance, compareFingerprints,
  fingerprintOf, conceptTotals, projectId, TECHNIQUES, readStore, draftTemplate,
} from '../skills/melih-motion-studio/scripts/concepts.mjs';
import { initMemory } from '../skills/melih-motion-studio/scripts/memory.mjs';

const script = fileURLToPath(new URL('../skills/melih-motion-studio/scripts/concepts.mjs', import.meta.url));

import { validRun, concept } from './helpers/concept-fixture.js';

test('geçerli konsept turu hatasız; toplamlar iki direktörün ortalaması', () => {
  const r = checkRun(validRun());
  assert.deepEqual(r.errors, []);
  assert.equal(r.totals.A, (30 + 25) / 2);
  assert.ok(r.totals.A > r.totals.C && r.totals.C > r.totals.B);
});

test('dar kapsam ve audit işlerinde konsept motoru reddedilir', () => {
  assert.match(checkRun(validRun({ kind: 'narrow' })).errors.join(), /narrow işlerinde Creative Concept Engine çalıştırılmaz/);
  assert.match(checkRun(validRun({ kind: 'audit' })).errors.join(), /audit/);
  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  initMemory(root);
  assert.throws(() => initDraft(root, 'narrow'), /narrow ve audit/);
  const cli = spawnSync('node', [script, 'init', '--project', root, '--kind', 'narrow'], { encoding: 'utf8' });
  assert.equal(cli.status, 1);
});

test('analiz: marka, kitle, değer önerisi, kanıt, dönüşüm ve en az iki rakip zorunlu', () => {
  const run = validRun();
  run.analysis.proof = '';
  run.analysis.conversionGoal = '';
  run.analysis.competitors = [run.analysis.competitors[0]];
  const e = checkRun(run).errors.join('\n');
  for (const s of ['analysis.proof boş', 'analysis.conversionGoal boş', 'en az 2 rakip']) assert.ok(e.includes(s), s);
  const w = validRun();
  w.analysis.proof = 'çok sevilen bir uygulama';
  assert.match(checkRun(w).warnings.join(), /kaynak göstermiyor/);
});

test('en az üç konsept; birbirine benzeyen konseptler reddedilir', () => {
  const two = validRun();
  two.concepts = two.concepts.slice(0, 2);
  assert.match(checkRun(two).errors.join(), /en az 3 konsept/);
  const twin = validRun();
  twin.concepts[2] = concept('C', { palette: ['#2a0a4a', '#ff5c8a', '#fff1e6'] }); // A ile aynı düzen, kompozisyon ve teknik
  assert.match(checkRun(twin).errors.join(), /konsept A ve C gerçekten farklı değil \(aynı: hero düzeni, kompozisyon, hareket tekniği\)/);
});

test('her konseptte görsel kimlik, tipografi, palet, kompozisyon, metafor, hikâye ve animasyon yaklaşımı gerekir', () => {
  const run = validRun();
  Object.assign(run.concepts[1], { metaphor: '', typography: '<doldur>', palette: ['#fff'], heroLayout: 'hero-uydurma' });
  run.concepts[1].motion = { approach: '', technique: 'fade-up' };
  const e = checkRun(run).errors.join('\n');
  for (const s of ['konsept B: metaphor boş', 'konsept B: typography boş', 'palette en az 3 hex', 'heroLayout sözlükte yok', 'motion.approach boş', 'motion.technique teknik kartlarından biri']) assert.ok(e.includes(s), s);
  assert.ok(TECHNIQUES.includes('text-reveal') && TECHNIQUES.includes('static') && TECHNIQUES.length >= 18);
});

test('iki direktör bağımsız puanlar: eksik, geçersiz ve birebir aynı puanlar yakalanır', () => {
  const missing = validRun();
  delete missing.evaluations['motion-director'];
  assert.match(checkRun(missing).errors.join(), /motion-director değerlendirmesi yok/);
  const bad = validRun();
  bad.evaluations['design-director'].B.performance = 7;
  bad.evaluations['design-director'].C.note = '';
  const e = checkRun(bad).errors.join('\n');
  assert.ok(e.includes('Performans (performance) 1–5 tam sayı'));
  assert.ok(e.includes('konsept C için gerekçe'));
  const copy = validRun();
  copy.evaluations['motion-director'] = structuredClone(copy.evaluations['design-director']);
  assert.match(checkRun(copy).warnings.join(), /bağımsızlığı şüpheli/);
});

test('seçim en yüksek puanlı konsept olmalı ya da gerekçeli istisna yazılmalı', () => {
  const run = validRun({ selection: { id: 'B', rationale: 'B daha ucuz uygulanır ve ekibin mevcut 3B varlıklarını kullanır, bu yüzden seçildi.' } });
  assert.match(checkRun(run).errors.join(), /en yüksek puanlı değil/);
  run.selection.override = 'Kullanıcı 3B ürün sahnesini açıkça istedi.';
  assert.deepEqual(checkRun(run).errors, []);
  assert.match(checkRun(validRun({ selection: { id: 'A', rationale: 'kısa' } })).errors.join(), /40 karakter/);
});

test('seçilen konsept için art direction, kalite referansı, storyboard ve koreografi zorunlu', () => {
  const run = validRun({ storyboard: [{ scene: 'tek' }], choreography: [] });
  run.artDirection.references = [];
  run.artDirection.typeScale = '';
  const e = checkRun(run).errors.join('\n');
  for (const s of ['artDirection.typeScale boş', 'en az bir kalite referansı', 'storyboard en az 3 sahne', 'storyboard[0] eksik alan', 'choreography en az 2']) assert.ok(e.includes(s), s);
  const noLead = validRun();
  noLead.choreography = noLead.choreography.map((c) => ({ ...c, role: 'follow' }));
  assert.match(checkRun(noLead).warnings.join(), /role: "lead" yok/);
});

test('kullanıcı hareket istemediyse konseptler "static" teknik kullanmalı', () => {
  const run = validRun({ motionAllowed: false });
  assert.match(checkRun(run).errors.join(), /hareket istemedi/);
  for (const c of run.concepts) c.motion.technique = 'static';
  assert.deepEqual(checkRun(run).errors, []);
});

test('paletteDistance ve compareFingerprints dört boyutu karşılaştırır', () => {
  assert.equal(paletteDistance(['#ffffff', '#000000', '#ff0000'], ['#fefefe', '#010101', '#fe0101']) < 2, true);
  assert.ok(paletteDistance(['#ffffff', '#000000', '#ff0000'], ['#0000ff', '#00ff00', '#888888']) > 30);
  const a = fingerprintOf(concept('A'));
  assert.deepEqual(compareFingerprints(a, a), ['hero düzeni', 'kompozisyon', 'hareket tekniği', 'renk paleti']);
  assert.deepEqual(compareFingerprints({ ...a, technique: 'static' }, { ...a, technique: 'static', heroLayout: 'x', composition: 'y', palette: ['#0000ff', '#00ff00', '#888888'] }), []);
});

test('projeler arası tekrar: 3/4 ortak hata, 2/4 ve 1/4 uyarı, aynı proje yok sayılır', () => {
  const fp = fingerprintOf(validRun().concepts[0]);
  const threeSame = { project: 'baska', date: '2026-11-01', fingerprint: { ...fp, palette: ['#0000ff', '#00ff00', '#888888'] } };
  assert.match(checkRun(validRun(), { ledger: [threeSame], project: 'bu' }).errors.join(), /başka bir projede kullanılan yaklaşım tekrarlanıyor/);
  assert.deepEqual(checkRun(validRun(), { ledger: [threeSame], project: 'baska' }).errors, []);

  const twoSame = { project: 'baska', date: '2026-11-01', fingerprint: { ...fp, composition: 'radial', palette: ['#0000ff', '#00ff00', '#888888'] } };
  const r2 = checkRun(validRun(), { ledger: [twoSame], project: 'bu' });
  assert.deepEqual(r2.errors, []);
  assert.match(r2.warnings.join(), /başka bir projeyle .*ortak/);

  const oneSame = { ...twoSame, fingerprint: { ...twoSame.fingerprint, technique: 'text-reveal' } };
  const r1 = checkRun(validRun(), { ledger: [oneSame], project: 'bu' });
  assert.deepEqual(r1.errors, []);
  assert.match(r1.warnings.join(), /başka bir projeyle ortak: hero düzeni/);
});

test('proje içinde reddedilen veya elenen yaklaşım yeniden seçilemez', () => {
  const fp = fingerprintOf(validRun().concepts[0]);
  const feedback = [{ outcome: 'rejected', subject: 'editoryal hero', concept: { id: 'A', fingerprint: fp } }];
  assert.match(checkRun(validRun(), { feedback }).errors.join(), /reddedilen bir yaklaşımı tekrarlıyor \(geri bildirimde reddedildi: editoryal hero/);
  const history = [{ date: '2026-10-01', selection: { id: 'X' }, concepts: [{ ...concept('Y'), name: 'Eski Y' }] }];
  assert.match(checkRun(validRun(), { history }).errors.join(), /2026-10-01 turunda elendi: Eski Y/);
  assert.deepEqual(checkRun(validRun(), { feedback: [{ ...feedback[0], outcome: 'accepted' }] }).errors, []);
});

function project(ledger) {
  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  initMemory(root);
  const env = { ...process.env, MMS_LEDGER: ledger };
  return { root, env };
}

test('commit: concepts.json, references.md, design-decisions.md ve defter yazılır; ikinci proje aynı yaklaşımı seçemez', () => {
  const ledger = path.join(tmp(), 'ledger.json');
  const p1 = project(ledger);
  initDraft(p1.root, 'redesign');
  const draft = path.join(p1.root, '.melih-motion-studio', 'concepts.draft.json');
  assert.equal(JSON.parse(readFileSync(draft, 'utf8')).concepts.length, 3);
  assert.throws(() => commitDraft(p1.root, p1.env), /denetimden geçmedi/);
  writeFileSync(draft, JSON.stringify(validRun()));
  const r = commitDraft(p1.root, p1.env);
  assert.equal(r.run.selection.id, 'A');
  assert.ok(!existsSync(draft));
  assert.equal(readStore(p1.root).runs.length, 1);
  const refs = readFileSync(path.join(p1.root, '.melih-motion-studio', 'references.md'), 'utf8');
  assert.match(refs, /\| 2026-12-19 \| A — Konsept A: .* \| evet \|/);
  assert.equal((refs.match(/\| hayır \|/g) || []).length, 2);
  assert.match(refs, /https:\/\/supahero\.io\/ \| evet \| odak tek ürün/);
  assert.match(readFileSync(path.join(p1.root, '.melih-motion-studio', 'design-decisions.md'), 'utf8'), /Konsept A \(Konsept A\) seçildi/);
  const book = JSON.parse(readFileSync(ledger, 'utf8'));
  assert.equal(book.entries.length, 1);
  assert.equal(book.entries[0].project, projectId(p1.root));
  assert.ok(!JSON.stringify(book).includes('Konsept A'), 'defterde marka içeriği olmamalı');

  const p2 = project(ledger);
  initDraft(p2.root, 'build');
  writeFileSync(path.join(p2.root, '.melih-motion-studio', 'concepts.draft.json'), JSON.stringify(validRun({ kind: 'build' })));
  assert.throws(() => commitDraft(p2.root, p2.env), /başka bir projede kullanılan yaklaşım/);
  const noLedger = { ...p2.env, MMS_NO_LEDGER: '1' };
  assert.equal(commitDraft(p2.root, noLedger).ledger, null);
});

const goodManifest = () => ({
  pages: { 390: { overflowX: false, consoleErrors: [] }, perf: [{ profile: 'mobile', pass: true, failures: [] }] },
  motion: { 390: { verifiedPhases: 5, totalPhases: 5, rewind: { ok: true }, interrupt: { ok: true } } },
});
const creative = (v, over = {}) => ({ design: v, usability: v, creativity: v, content: v, fidelity: true, note: 'gerekçe', ...over });

test('QC kapısı: teknik testler geçse de yaratıcı kalite düşükse teslim edilmez', () => {
  const low = qcGate(goodManifest(), { 'design-director': creative(9), 'motion-director': creative(5) });
  assert.equal(low.technical.pass, true);
  assert.equal(low.pass, false);
  assert.match(low.creative.problems.join(), /motion-director: ağırlıklı yaratıcı puan 5 < 7/);
  const ok = qcGate(goodManifest(), { 'design-director': creative(8), 'motion-director': creative(7.5) });
  assert.equal(ok.pass, true);
  assert.deepEqual(ok.creative.weighted, { 'design-director': 8, 'motion-director': 7.5 });
});

test('QC kapısı: konsepte sadakat, şablon görünümü ve tek kriter tabanı', () => {
  const v = creativeVerdict({ 'design-director': creative(9, { fidelity: false, fidelityNote: 'hero düzeni değişti' }), 'motion-director': creative(9, { templateLook: true, content: 5 }) });
  const p = v.problems.join('\n');
  for (const s of ['konsepte sadık değil (hero düzeni değişti)', 'şablon/AI görünümünde', 'content 5 < 6']) assert.ok(p.includes(s), s);
  assert.match(creativeVerdict({}).problems.join(), /design-director yaratıcı kalite puanı yok/);
});

test('QC kapısı: teknik taraf faz doğrulaması, geri sarma, kesme, taşma ve perf bütçesini okur', () => {
  const m = goodManifest();
  m.pages[390].overflowX = true;
  m.motion[390] = { verifiedPhases: 3, totalPhases: 5, rewind: { ok: false }, interrupt: { ok: false, reason: 'kesince başa zıpladı' } };
  m.pages.perf[0] = { profile: 'mobile', pass: false, failures: ['p5 FPS 20 < 30'] };
  const t = technicalVerdict(m);
  for (const s of ['390px yatay taşma', 'faz doğrulaması 3/5', 'geri sarma tutarsız', 'kesince başa zıpladı', 'perf mobile: p5 FPS 20 < 30']) assert.ok(t.problems.join('\n').includes(s), s);
  const still = goodManifest();
  still.motion[390].verifiedPhases = 0;
  assert.equal(technicalVerdict(still, { motionAllowed: false }).pass, true);
  const noPerf = goodManifest();
  noPerf.pages.perf = [];
  assert.match(technicalVerdict(noPerf).notes.join(), /performans ölçülmedi/);
});

test('CLI: check hatada 1, gate yaratıcı puan düşükse 1 döner', () => {
  const ledger = path.join(tmp(), 'l.json');
  const { root, env } = project(ledger);
  const draft = path.join(root, 'taslak.json');
  writeFileSync(draft, JSON.stringify(validRun()));
  assert.equal(spawnSync('node', [script, 'check', '--project', root, '--file', draft], { env, encoding: 'utf8' }).status, 0);
  writeFileSync(draft, JSON.stringify(draftTemplate('build')));
  const bad = spawnSync('node', [script, 'check', '--project', root, '--file', draft], { env, encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /Hatalar:/);
  const m = path.join(root, 'm.json');
  const s = path.join(root, 's.json');
  writeFileSync(m, JSON.stringify(goodManifest()));
  writeFileSync(s, JSON.stringify({ 'design-director': creative(8), 'motion-director': creative(4) }));
  const gate = spawnSync('node', [script, 'gate', '--project', root, '--manifest', m, '--scores', s], { env, encoding: 'utf8' });
  assert.equal(gate.status, 1);
  assert.match(gate.stdout, /QC kapısı: KALDI[\s\S]*Teknik: geçti[\s\S]*Yaratıcı kalite: kaldı/);
});

test('conceptTotals eksik puanları sıfır sayar', () => {
  const run = validRun();
  delete run.evaluations['motion-director'].C;
  assert.equal(conceptTotals(run).C, 24 / 2);
});

test('Review Focus #3: kromatik paletteDistance nötr tuval + farklı marka vurgusunu ayırır, yakın vurguyu benzer sayar', () => {
  const diff = paletteDistance(['#ffffff', '#111111', '#1d4ed8'], ['#ffffff', '#111111', '#b45309']);
  assert.ok(diff > 25, `beklenen > 25, gelen ${diff}`);
  const close = paletteDistance(['#ffffff', '#111111', '#1d4ed8'], ['#ffffff', '#111111', '#2563eb']);
  assert.ok(close < 12, `beklenen < 12, gelen ${close}`);
});

test('motionTier: none ve subtle-ui 3 sahneli storyboard ve 5 faz piksel farkı olmadan geçer', () => {
  const noneRun = validRun({
    archetype: 'law-finance', motionTier: 'none', motionAllowed: false, storyboard: [], choreography: [],
  });
  for (const c of noneRun.concepts) c.motion.technique = 'static';
  assert.deepEqual(checkRun(noneRun).errors, []);

  const subtleRun = validRun({
    archetype: 'ecommerce-product', motionTier: 'subtle-ui', motionAllowed: true, storyboard: [], choreography: [],
  });
  assert.deepEqual(checkRun(subtleRun).errors, []);

  const staticManifest = {
    pages: { 390: { overflowX: false, consoleErrors: [], networkErrors: [], brokenImages: [] }, perf: [] },
    motion: {},
  };
  assert.equal(technicalVerdict(staticManifest, { motionTier: 'none' }).pass, true);
  assert.equal(technicalVerdict(staticManifest, { motionTier: 'subtle-ui' }).pass, true);
  assert.equal(technicalVerdict(staticManifest, { motionTier: 'showcase-choreographed' }).pass, false);
});

test('fixedBrandPalette: true aynı marka paletini paylaşan 3 farklı konsepti engellemez', () => {
  const pal = ['#ffffff', '#111111', '#1d4ed8'];
  const run = validRun({ fixedBrandPalette: true });
  run.concepts[0].palette = pal;
  run.concepts[1].palette = pal;
  run.concepts[2].palette = pal;
  assert.deepEqual(checkRun(run).errors, []);
});

test('onay kapısı: approval pending iken commitDraft reddedilir; approveDraft (veya --waive) sonrası geçer', () => {
  const ledger = path.join(tmp(), 'ledger-approval.json');
  const { root, env } = project(ledger);
  initDraft(root, 'build', { archetype: 'law-finance', motionTier: 'none' });
  const draft = path.join(root, '.melih-motion-studio', 'concepts.draft.json');
  const pendingRun = validRun({
    kind: 'build', archetype: 'law-finance', motionTier: 'none', motionAllowed: false,
    storyboard: [], choreography: [], approval: { status: 'pending', approvedBy: '', date: '', note: '' },
  });
  for (const c of pendingRun.concepts) c.motion.technique = 'static';
  writeFileSync(draft, JSON.stringify(pendingRun));

  const chk = checkRun(pendingRun);
  assert.deepEqual(chk.errors, []);
  assert.match(chk.warnings.join(), /onay bekliyor/i);
  assert.throws(() => commitDraft(root, env), /onay/i);

  approveDraft(root, { by: 'Av. Ahmet Yılmaz', note: 'Konsept A onaylandı' });
  const committed = commitDraft(root, env);
  assert.equal(committed.run.approval.status, 'approved');
  assert.equal(committed.run.approval.approvedBy, 'Av. Ahmet Yılmaz');

  // --force ve --waive CLI kontrolü
  initDraft(root, 'redesign', { archetype: 'custom', motionTier: 'subtle-ui', force: true });
  const initForce2 = initDraft(root, 'redesign', { archetype: 'custom', motionTier: 'subtle-ui', force: true });
  assert.ok(existsSync(initForce2));
  const waiveRun = validRun({ kind: 'redesign', approval: { status: 'pending', approvedBy: '', date: '', note: '' } });
  writeFileSync(draft, JSON.stringify(waiveRun));
  const cliApprove = spawnSync('node', [script, 'approve', '--project', root, '--waive', '--note', 'aciliyet'], { env, encoding: 'utf8' });
  assert.equal(cliApprove.status, 0);
  const committed2 = commitDraft(root, env);
  assert.equal(committed2.run.approval.status, 'auto-waived');
});

test('sektör ağırlıklı creativeVerdict: law-finance creativity=5 ile geçer, ecommerce conversion=4 ile kalır', () => {
  const lawScores = {
    'design-director': { design: 8, usability: 9, conversion: 8, content: 8, creativity: 5, fidelity: true, templateLook: false, note: 'sade güvenilir' },
    'motion-director': { design: 8, usability: 8, conversion: 8, content: 8, creativity: 5, fidelity: true, templateLook: false, note: 'statik uygun' },
  };
  const lawRes = creativeVerdict(lawScores, { archetype: 'law-finance' });
  assert.equal(lawRes.pass, true, JSON.stringify(lawRes.problems));

  const ecomScores = {
    'design-director': { design: 8, usability: 8, conversion: 4, content: 8, creativity: 8, fidelity: true, templateLook: false, note: 'sepet belirsiz' },
    'motion-director': { design: 8, usability: 8, conversion: 4, content: 8, creativity: 8, fidelity: true, templateLook: false, note: 'CTA zayıf' },
  };
  const ecomRes = creativeVerdict(ecomScores, { archetype: 'ecommerce-product' });
  assert.equal(ecomRes.pass, false);
  assert.match(ecomRes.problems.join('\n'), /conversion/);
});

test('qcGate --technical-only (narrow) --scores istemeden geçer; brokenImages, networkErrors ve perfReport yakalanır', () => {
  const ledger = path.join(tmp(), 'l-tech.json');
  const { root, env } = project(ledger);
  const mPath = path.join(root, 'm.json');
  const okM = {
    pages: { 390: { overflowX: false, consoleErrors: [], networkErrors: [], brokenImages: [] }, perf: [] },
    motion: {},
  };
  writeFileSync(mPath, JSON.stringify(okM));
  const cliOk = spawnSync('node', [script, 'gate', '--project', root, '--manifest', mPath, '--technical-only', '--motion-tier', 'subtle-ui'], { env, encoding: 'utf8' });
  assert.equal(cliOk.status, 0, cliOk.stdout + cliOk.stderr);

  const badM = {
    pages: {
      390: {
        overflowX: false,
        consoleErrors: ['Uncaught TypeError'],
        networkErrors: [{ url: '/missing.png', status: 404 }],
        brokenImages: ['/missing.png'],
        a11yViolations: [{ rule: 'img-alt', severity: 'critical', selector: 'img' }],
      },
      perf: [],
    },
    reducedMotion: { hiddenElements: ['h1'] },
    motion: {},
  };
  const perfReport = {
    formFactor: 'mobile',
    checks: [{ metric: 'Lighthouse Performance', status: 'fail', value: 62, target: '≥ 90', source: 'lab' }],
  };
  const tv = technicalVerdict(badM, { motionTier: 'none', perfReport });
  assert.equal(tv.pass, false);
  const joined = tv.problems.join('\n');
  for (const s of ['sayfa hatası', 'ağ hatası', 'kırık görsel', 'erişilebilirlik', 'reduced-motion', 'Lighthouse']) {
    assert.ok(joined.includes(s), `eksik problem: ${s} -> ${joined}`);
  }
});
