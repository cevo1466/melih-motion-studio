#!/usr/bin/env node
// Melih Motion Studio — Creative Concept Engine. Bağımlılıksız.
//
//   node concepts.mjs init   --project <kök> --kind build|redesign|hero   taslak: .melih-motion-studio/concepts.draft.json
//   node concepts.mjs check  --project <kök> [--file taslak.json]           analiz, konseptler, puanlar, seçim, tekrar
//   node concepts.mjs commit --project <kök>                                 kaydet, hafızaya yaz, parmak izini deftere ekle
//   node concepts.mjs gate   --project <kök> --manifest qc/manifest.json --scores puan.json [--record]
//
// Dar kapsamlı (narrow) ve audit işlerinde kullanılmaz. Ayrıntılar: references/creative-concept-engine.md
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MEMORY_DIR, appendTableRow, readFeedback, conceptFingerprint, findConcept } from './memory.mjs';

export { findConcept };

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const RUN_KINDS = ['build', 'redesign', 'hero'];
export const MIN_CONCEPTS = 3;
export const HERO_LAYOUTS = ['centered-stack', 'split-media', 'full-bleed-media', 'editorial-asymmetric', 'typographic-poster',
  'product-stage', 'scroll-scene', 'grid-mosaic', 'layered-collage', 'interactive-canvas'];
export const COMPOSITIONS = ['symmetric', 'asymmetric', 'diagonal', 'layered-depth', 'grid-break', 'single-focus',
  'horizontal-narrative', 'radial', 'modular-grid'];
/** Hareket tekniği sözlüğü: references/motion/techniques kartları + hareket yasaklı işler için "static". */
export const TECHNIQUES = [...readdirSync(path.join(HERE, '..', 'references', 'motion', 'techniques'))
  .filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort(), 'static'];
export const CONCEPT_FIELDS = ['name', 'thesis', 'metaphor', 'visualIdentity', 'typography', 'composition', 'heroLayout', 'storytelling'];
export const CRITERIA = { originality: 'Özgünlük', brandFit: 'Marka uyumu', visualQuality: 'Görsel kalite', storytelling: 'Hikâye anlatımı', usability: 'Kullanılabilirlik', performance: 'Performans' };
export const DIRECTORS = ['design-director', 'motion-director'];
export const ANALYSIS_FIELDS = ['brand', 'audience', 'valueProposition', 'proof', 'conversionGoal'];
/** Awwwards jüri ağırlıkları (Design 40, Usability 30, Creativity 20, Content 10), 1–10 ölçeği. */
export const CREATIVE_WEIGHTS = { design: 0.4, usability: 0.3, creativity: 0.2, content: 0.1 };
export const CREATIVE_MIN_WEIGHTED = 7;
export const CREATIVE_MIN_EACH = 6;
export const PALETTE_DELTA_E = 12;
const STORYBOARD_FIELDS = ['scene', 'element', 'purpose', 'from', 'to', 'timing', 'easing', 'trigger', 'mobile', 'reducedMotion'];

const memDir = (root) => path.join(path.resolve(root), MEMORY_DIR);
const draftPath = (root) => path.join(memDir(root), 'concepts.draft.json');
const storePath = (root) => path.join(memDir(root), 'concepts.json');
const today = () => new Date().toISOString().slice(0, 10);
const filled = (v) => typeof v === 'string' ? v.trim().length > 0 && !/^<.*>$/.test(v.trim()) : v !== undefined && v !== null;

export function ledgerPath(env = process.env) {
  if (env.MMS_LEDGER) return env.MMS_LEDGER;
  return path.join(env.XDG_STATE_HOME || path.join(homedir(), '.local', 'state'), 'melih-motion-studio', 'concept-ledger.json');
}
/** Projeyi deftere adıyla değil, yolunun kısa özetiyle yazar: marka bilgisi projeler arasında taşınmaz. */
export const projectId = (root) => createHash('sha256').update(path.resolve(root)).digest('hex').slice(0, 16);

function hexToLab(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  const lin = (c) => (c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(lin);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Saf işlev. İki paletin ortalama en yakın renk uzaklığı (CIE76 ΔE), iki yönde simetrik. */
export function paletteDistance(a = [], b = []) {
  const A = a.map(hexToLab).filter(Boolean);
  const B = b.map(hexToLab).filter(Boolean);
  if (!A.length || !B.length) return Infinity;
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const near = (from, to) => from.reduce((s, p) => s + Math.min(...to.map((q) => d(p, q))), 0) / from.length;
  return (near(A, B) + near(B, A)) / 2;
}

export const fingerprintOf = conceptFingerprint;

/** Saf işlev. Hangi boyutlarda aynı: hero düzeni, kompozisyon, hareket tekniği, renk paleti. */
export function compareFingerprints(a, b) {
  const same = [];
  if (a.heroLayout && a.heroLayout === b.heroLayout) same.push('hero düzeni');
  if (a.composition && a.composition === b.composition) same.push('kompozisyon');
  if (a.technique && a.technique !== 'static' && a.technique === b.technique) same.push('hareket tekniği');
  if (paletteDistance(a.palette, b.palette) < PALETTE_DELTA_E) same.push('renk paleti');
  return same;
}

const isVocab = (v, list) => list.includes(v) || /^other:\S/.test(String(v || ''));

/** Saf işlev. Her konsept için iki direktörün puan ortalamalarının toplamı (en çok 60). */
export function conceptTotals(run) {
  const totals = {};
  for (const c of run.concepts || []) {
    totals[c.id] = DIRECTORS.reduce((sum, dir) => {
      const s = run.evaluations?.[dir]?.[c.id] || {};
      return sum + Object.keys(CRITERIA).reduce((t, k) => t + (Number(s[k]) || 0), 0);
    }, 0) / DIRECTORS.length;
  }
  return totals;
}

/**
 * Saf işlev. Bir konsept turunu denetler.
 * ctx: { history: önceki turlar (aynı proje), feedback: geri bildirim kayıtları, ledger: defter girdileri, project: proje özeti }
 */
export function checkRun(run, ctx = {}) {
  const errors = [];
  const warnings = [];
  if (!run || typeof run !== 'object') return { errors: ['konsept turu okunamadı'], warnings };
  if (run.kind === 'narrow' || run.kind === 'audit') errors.push(`${run.kind} işlerinde Creative Concept Engine çalıştırılmaz`);
  else if (!RUN_KINDS.includes(run.kind)) errors.push(`kind şunlardan biri olmalı: ${RUN_KINDS.join(', ')}`);

  // 1. Analiz: marka, hedef kitle, rakipler, değer önerisi, somut kanıt, dönüşüm hedefi.
  const a = run.analysis || {};
  for (const f of ANALYSIS_FIELDS) if (!filled(a[f])) errors.push(`analysis.${f} boş`);
  const competitors = Array.isArray(a.competitors) ? a.competitors : [];
  if (competitors.length < 2) errors.push('analysis.competitors en az 2 rakip içermeli (bilinmiyorsa "doğrulanmalı" notuyla)');
  for (const [i, c] of competitors.entries()) {
    if (!filled(c?.name) || !filled(c?.pattern) || !filled(c?.differentiation)) errors.push(`analysis.competitors[${i}]: name, pattern ve differentiation gerekli`);
  }
  if (filled(a.proof) && !/kaynak|source|https?:\/\/|doğrulanmalı/i.test(a.proof)) {
    warnings.push('analysis.proof kaynak göstermiyor; kaynak ekleyin ya da "doğrulanmalı" diye işaretleyin');
  }

  // 2. Konseptler: en az üç, alanları dolu, sözlük değerleri geçerli, birbirinden gerçekten farklı.
  const concepts = Array.isArray(run.concepts) ? run.concepts : [];
  if (concepts.length < MIN_CONCEPTS) errors.push(`en az ${MIN_CONCEPTS} konsept gerekli (${concepts.length} var)`);
  const ids = concepts.map((c) => c.id);
  if (new Set(ids).size !== ids.length || ids.some((id) => !filled(id))) errors.push('her konseptin benzersiz bir id değeri olmalı');
  const motionAllowed = run.motionAllowed !== false;
  for (const c of concepts) {
    const tag = `konsept ${c.id ?? '?'}`;
    for (const f of CONCEPT_FIELDS) if (!filled(c[f])) errors.push(`${tag}: ${f} boş`);
    if (!Array.isArray(c.palette) || c.palette.length < 3 || c.palette.some((h) => !hexToLab(h))) errors.push(`${tag}: palette en az 3 hex renk olmalı`);
    if (filled(c.heroLayout) && !isVocab(c.heroLayout, HERO_LAYOUTS)) errors.push(`${tag}: heroLayout sözlükte yok (${c.heroLayout}); "other:<ad>" kullanın`);
    if (filled(c.composition) && !isVocab(c.composition, COMPOSITIONS)) errors.push(`${tag}: composition sözlükte yok (${c.composition})`);
    if (!filled(c.motion?.approach)) errors.push(`${tag}: motion.approach boş`);
    if (!TECHNIQUES.includes(c.motion?.technique)) errors.push(`${tag}: motion.technique teknik kartlarından biri olmalı (${c.motion?.technique ?? 'yok'})`);
    if (!motionAllowed && c.motion?.technique !== 'static') errors.push(`${tag}: kullanıcı hareket istemedi; motion.technique "static" olmalı`);
  }
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length; j++) {
      const same = compareFingerprints(fingerprintOf(concepts[i]), fingerprintOf(concepts[j]));
      if (same.length >= 2) errors.push(`konsept ${concepts[i].id} ve ${concepts[j].id} gerçekten farklı değil (aynı: ${same.join(', ')})`);
    }
  }

  // 3. Bağımsız değerlendirme: iki direktör her konsepti altı kriterde 1–5 puanlar.
  const ev = run.evaluations || {};
  for (const dir of DIRECTORS) {
    if (!ev[dir]) {
      errors.push(`${dir} değerlendirmesi yok`);
      continue;
    }
    for (const c of concepts) {
      const s = ev[dir][c.id];
      if (!s) {
        errors.push(`${dir}: konsept ${c.id} puanlanmamış`);
        continue;
      }
      for (const [k, label] of Object.entries(CRITERIA)) {
        if (!Number.isInteger(s[k]) || s[k] < 1 || s[k] > 5) errors.push(`${dir}: konsept ${c.id} ${label} (${k}) 1–5 tam sayı olmalı`);
      }
      if (!filled(s.note)) errors.push(`${dir}: konsept ${c.id} için gerekçe (note) yok`);
    }
  }
  if (ev[DIRECTORS[0]] && ev[DIRECTORS[1]]) {
    const strip = (o) => JSON.stringify(Object.fromEntries(Object.entries(o).map(([id, s]) => [id, Object.keys(CRITERIA).map((k) => s?.[k])])));
    if (strip(ev[DIRECTORS[0]]) === strip(ev[DIRECTORS[1]])) warnings.push('iki direktörün puanları birebir aynı; değerlendirmelerin bağımsızlığı şüpheli');
  }

  // 4. Seçim: en yüksek toplam ya da gerekçeli istisna.
  const totals = conceptTotals(run);
  const sel = run.selection || {};
  if (!ids.includes(sel.id)) errors.push('selection.id konseptlerden biri olmalı');
  if (!filled(sel.rationale) || String(sel.rationale).trim().length < 40) errors.push('selection.rationale en az 40 karakterlik bir gerekçe olmalı');
  const best = Math.max(...Object.values(totals), -Infinity);
  if (ids.includes(sel.id) && totals[sel.id] < best && !filled(sel.override)) {
    errors.push(`seçilen konsept ${sel.id} en yüksek puanlı değil (${totals[sel.id]} < ${best}); selection.override ile nedenini yazın`);
  }

  // 5. Seçilen konsept için art direction, storyboard ve koreografi.
  const ad = run.artDirection || {};
  for (const f of ['summary', 'typeScale', 'colorTokens', 'layout', 'imagery']) if (!filled(ad[f])) errors.push(`artDirection.${f} boş`);
  const refs = Array.isArray(ad.references) ? ad.references : [];
  if (!refs.length) errors.push('artDirection.references: en az bir kalite referansı (Awwwards, Supahero, CSS Design Awards düzeyi) gerekli');
  for (const [i, r] of refs.entries()) {
    if (!/^https?:\/\//.test(r?.url || '') || !filled(r?.principle) || typeof r?.live !== 'boolean') errors.push(`artDirection.references[${i}]: url, principle ve live (true/false) gerekli`);
  }
  const board = Array.isArray(run.storyboard) ? run.storyboard : [];
  if (board.length < 3) errors.push('storyboard en az 3 sahne içermeli (başlangıç, gelişme, sonuç)');
  for (const [i, s] of board.entries()) {
    const miss = STORYBOARD_FIELDS.filter((f) => !filled(s?.[f]));
    if (miss.length) errors.push(`storyboard[${i}] eksik alan: ${miss.join(', ')}`);
  }
  const chor = Array.isArray(run.choreography) ? run.choreography : [];
  if (chor.length < 2) errors.push('choreography en az 2 öğe içermeli (ne önde, ne arkada, ne sabit)');
  for (const [i, c] of chor.entries()) {
    if (!filled(c?.element) || !filled(c?.role) || !Number.isFinite(c?.startMs) || !Number.isFinite(c?.durationMs)) errors.push(`choreography[${i}]: element, role, startMs ve durationMs gerekli`);
  }
  if (motionAllowed && chor.length && !chor.some((c) => c?.role === 'lead')) warnings.push('choreography içinde role: "lead" yok; hareketi kimin başlattığı belirsiz');

  // 6. Tekrar önleme: proje içi reddedilenler ve projeler arası defter.
  const chosen = concepts.find((c) => c.id === sel.id);
  if (chosen) {
    const fp = fingerprintOf(chosen);
    const rejected = [
      ...(ctx.feedback || []).filter((f) => f.outcome === 'rejected' && f.concept?.fingerprint).map((f) => ({ fp: f.concept.fingerprint, why: `geri bildirimde reddedildi: ${f.subject}` })),
      ...(ctx.history || []).flatMap((r) => (r.concepts || []).filter((c) => c.id !== r.selection?.id).map((c) => ({ fp: fingerprintOf(c), why: `${r.date} turunda elendi: ${c.name}` }))),
    ];
    for (const r of rejected) {
      const same = compareFingerprints(fp, r.fp);
      if (same.length >= 3) errors.push(`seçilen konsept daha önce reddedilen bir yaklaşımı tekrarlıyor (${r.why}; aynı: ${same.join(', ')})`);
    }
    for (const e of (ctx.ledger || []).filter((x) => x.project !== ctx.project)) {
      const same = compareFingerprints(fp, e.fingerprint);
      if (same.length >= 2) errors.push(`başka bir projede kullanılan yaklaşım tekrarlanıyor (${e.date}; aynı: ${same.join(', ')})`);
      else if (same.length === 1) warnings.push(`başka bir projeyle ortak: ${same[0]} (${e.date})`);
    }
  }
  return { errors, warnings, totals };
}

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback;
  return JSON.parse(readFileSync(file, 'utf8'));
}
export const readStore = (root) => readJson(storePath(root), { schemaVersion: 1, runs: [] });
export function readLedger(env = process.env) {
  if (env.MMS_NO_LEDGER === '1') return [];
  return readJson(ledgerPath(env), { entries: [] }).entries || [];
}

export function contextFor(root, env = process.env) {
  return { history: readStore(root).runs, feedback: readFeedback(root), ledger: readLedger(env), project: projectId(root) };
}

export function draftTemplate(kind) {
  const concept = (id) => ({
    id, name: '', thesis: '', metaphor: '', visualIdentity: '', typography: '', palette: ['#000000', '#777777', '#ffffff'],
    composition: '', heroLayout: '', storytelling: '', motion: { approach: '', technique: '' },
  });
  const scores = Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, 0]));
  const evaluation = Object.fromEntries(['A', 'B', 'C'].map((id) => [id, { ...scores, note: '' }]));
  return {
    kind, date: today(), motionAllowed: true,
    analysis: { brand: '', audience: '', competitors: [{ name: '', pattern: '', differentiation: '' }, { name: '', pattern: '', differentiation: '' }], valueProposition: '', proof: '', conversionGoal: '' },
    concepts: ['A', 'B', 'C'].map(concept),
    evaluations: { 'design-director': evaluation, 'motion-director': structuredClone(evaluation) },
    selection: { id: '', rationale: '', override: '' },
    artDirection: { summary: '', typeScale: '', colorTokens: '', layout: '', imagery: '', references: [{ url: '', principle: '', live: false }], doNot: [] },
    storyboard: [],
    choreography: [],
    qc: [],
  };
}

export function initDraft(root, kind) {
  if (!RUN_KINDS.includes(kind)) throw new Error(`--kind şunlardan biri olmalı: ${RUN_KINDS.join(', ')} (narrow ve audit işlerinde konsept motoru çalışmaz)`);
  const dir = memDir(root);
  if (!existsSync(dir)) throw new Error(`Hafıza yok: ${dir}. Önce: memory.mjs init`);
  const file = draftPath(root);
  if (existsSync(file)) throw new Error(`Taslak zaten var: ${file}`);
  writeFileSync(file, `${JSON.stringify(draftTemplate(kind), null, 2)}\n`);
  return file;
}

/** Denetimden geçen taslağı kaydeder; references.md ve design-decisions.md'ye yazar, parmak izini deftere ekler. */
export function commitDraft(root, env = process.env) {
  const run = readJson(draftPath(root), null);
  if (!run) throw new Error(`Taslak yok: ${draftPath(root)}`);
  const r = checkRun(run, contextFor(root, env));
  if (r.errors.length) {
    const err = new Error(`Taslak denetimden geçmedi:\n${r.errors.map((e) => `- ${e}`).join('\n')}`);
    err.result = r;
    throw err;
  }
  const store = readStore(root);
  run.committedAt = new Date().toISOString();
  run.totals = r.totals;
  store.runs.push(run);
  writeFileSync(storePath(root), `${JSON.stringify(store, null, 2)}\n`);
  rmSync(draftPath(root));
  const chosen = run.concepts.find((c) => c.id === run.selection.id);
  const refFile = path.join(memDir(root), 'references.md');
  let refs = existsSync(refFile) ? readFileSync(refFile, 'utf8') : '# Görsel referanslar ve konseptler\n';
  for (const c of run.concepts) {
    refs = appendTableRow(refs, 'Kullanılan ve elenen konseptler', ['Tarih', 'Konsept tezi', 'Seçildi mi?', 'Not'],
      [run.date, `${c.id} — ${c.name}: ${c.thesis}`, c.id === chosen.id ? 'evet' : 'hayır', `puan ${r.totals[c.id]} · ${c.heroLayout}, ${c.composition}, ${c.motion.technique}`]);
  }
  for (const ref of run.artDirection.references) {
    refs = appendTableRow(refs, 'Görsel referanslar', ['Kaynak (URL)', 'Canlı incelendi mi?', 'Alınan ilke (kopya değil)', 'Tarih'],
      [ref.url, ref.live ? 'evet' : 'hayır', ref.principle, run.date]);
  }
  writeFileSync(refFile, refs);
  const ddFile = path.join(memDir(root), 'design-decisions.md');
  const dd = existsSync(ddFile) ? readFileSync(ddFile, 'utf8') : '# Tasarım kararları\n';
  const others = run.concepts.filter((c) => c.id !== chosen.id).map((c) => `${c.id} ${c.name}`).join(', ');
  writeFileSync(ddFile, appendTableRow(dd, 'Alınan tasarım kararları', ['Tarih', 'Karar', 'Gerekçe', 'Reddedilen alternatif'],
    [run.date, `Konsept ${chosen.id} (${chosen.name}) seçildi`, run.selection.rationale, others]));
  let ledger = null;
  if (env.MMS_NO_LEDGER !== '1') {
    ledger = ledgerPath(env);
    const data = readJson(ledger, { schemaVersion: 1, entries: [] });
    data.entries.push({ project: projectId(root), date: run.date, kind: run.kind, fingerprint: fingerprintOf(chosen) });
    mkdirSync(path.dirname(ledger), { recursive: true });
    writeFileSync(ledger, `${JSON.stringify(data, null, 2)}\n`);
  }
  return { run, warnings: r.warnings, ledger };
}

/**
 * Saf işlev. Teknik QC'yi capture.mjs manifest'inden çıkarır. Teknik geçiş tek başına görsel kalite sayılmaz.
 */
export function technicalVerdict(manifest, { motionAllowed = true } = {}) {
  const problems = [];
  const notes = [];
  for (const [w, p] of Object.entries(manifest.pages || {})) {
    if (w === 'perf') continue;
    if (p.overflowX) problems.push(`${w}px yatay taşma`);
    if (p.consoleErrors?.length) problems.push(`${w}px ${p.consoleErrors.length} sayfa hatası`);
  }
  if (motionAllowed) {
    for (const [w, m] of Object.entries(manifest.motion || {})) {
      if (m.verifiedPhases !== m.totalPhases) problems.push(`${w}px faz doğrulaması ${m.verifiedPhases}/${m.totalPhases}`);
      if (m.rewind?.ok === false) problems.push(`${w}px geri sarma tutarsız`);
      if (m.interrupt?.ok === false) problems.push(`${w}px yarıda kesme: ${m.interrupt.reason}`);
      if (m.interrupt?.ok === null) notes.push(`${w}px yarıda kesme ölçülemedi`);
    }
    if (!Object.keys(manifest.motion || {}).length) problems.push('manifest faz doğrulaması içermiyor (eski capture.mjs?)');
  }
  const perf = manifest.pages?.perf || [];
  if (!perf.length) notes.push('performans ölçülmedi (capture.mjs --perf)');
  for (const e of perf) if (!e.pass) problems.push(`perf ${e.profile}: ${e.failures.join('; ')}`);
  return { pass: problems.length === 0, problems, notes };
}

/** Saf işlev. İki direktörün yaratıcı kalite puanları (1–10, Awwwards ağırlıkları) ve konsepte sadakat. */
export function creativeVerdict(scores) {
  const problems = [];
  const weighted = {};
  for (const dir of DIRECTORS) {
    const s = scores?.[dir];
    if (!s) {
      problems.push(`${dir} yaratıcı kalite puanı yok`);
      continue;
    }
    let total = 0;
    for (const [k, w] of Object.entries(CREATIVE_WEIGHTS)) {
      const v = s[k];
      if (!Number.isFinite(v) || v < 1 || v > 10) {
        problems.push(`${dir}: ${k} 1–10 arasında olmalı`);
        continue;
      }
      if (v < CREATIVE_MIN_EACH) problems.push(`${dir}: ${k} ${v} < ${CREATIVE_MIN_EACH}`);
      total += v * w;
    }
    weighted[dir] = Math.round(total * 100) / 100;
    if (total < CREATIVE_MIN_WEIGHTED) problems.push(`${dir}: ağırlıklı yaratıcı puan ${weighted[dir]} < ${CREATIVE_MIN_WEIGHTED}`);
    if (s.fidelity !== true) problems.push(`${dir}: uygulama seçilen konsepte sadık değil${filled(s.fidelityNote) ? ` (${s.fidelityNote})` : ''}`);
    if (s.templateLook === true) problems.push(`${dir}: sonuç şablon/AI görünümünde`);
    if (!filled(s.note)) problems.push(`${dir}: yaratıcı değerlendirme gerekçesi (note) yok`);
  }
  return { pass: problems.length === 0, problems, weighted };
}

/** QC kapısı: teknik VE yaratıcı kalite birlikte geçmeli. */
export function qcGate(manifest, scores, opts = {}) {
  const technical = technicalVerdict(manifest, opts);
  const creative = creativeVerdict(scores);
  return { pass: technical.pass && creative.pass, technical, creative };
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}
const list = (title, items) => (items.length ? `${title}\n${items.map((x) => `  - ${x}`).join('\n')}` : '');

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [cmd, ...rest] = process.argv.slice(2);
  const project = arg('--project', rest) || process.cwd();
  try {
    if (cmd === 'init') {
      console.log(`Taslak oluşturuldu: ${initDraft(project, arg('--kind', rest))}`);
    } else if (cmd === 'check') {
      const file = arg('--file', rest) || draftPath(project);
      const r = checkRun(readJson(file, null), contextFor(project));
      console.log([list('Hatalar:', r.errors), list('Uyarılar:', r.warnings), `Toplam puanlar: ${JSON.stringify(r.totals)}`].filter(Boolean).join('\n'));
      process.exit(r.errors.length ? 1 : 0);
    } else if (cmd === 'commit') {
      const r = commitDraft(project);
      console.log(`Konsept ${r.run.selection.id} kaydedildi → ${storePath(project)}${r.ledger ? `; parmak izi defterde: ${r.ledger}` : ''}`);
      if (r.warnings.length) console.log(list('Uyarılar:', r.warnings));
    } else if (cmd === 'gate') {
      const manifestFile = arg('--manifest', rest);
      const scoresFile = arg('--scores', rest);
      if (!manifestFile || !scoresFile) throw new Error('--manifest ve --scores gerekli');
      const store = readStore(project);
      const run = store.runs[store.runs.length - 1];
      const g = qcGate(readJson(manifestFile, {}), readJson(scoresFile, {}), { motionAllowed: run ? run.motionAllowed !== false : true });
      console.log([
        `QC kapısı: ${g.pass ? 'GEÇTİ' : 'KALDI'}`,
        `Teknik: ${g.technical.pass ? 'geçti' : 'kaldı'}`, list('  Sorunlar:', g.technical.problems), list('Notlar:', g.technical.notes),
        `Yaratıcı kalite: ${g.creative.pass ? 'geçti' : 'kaldı'} ${JSON.stringify(g.creative.weighted)}`, list('  Sorunlar:', g.creative.problems),
      ].filter(Boolean).join('\n'));
      if (rest.includes('--record')) {
        if (!run) throw new Error('Kaydedilmiş konsept turu yok; --record kullanılamaz');
        run.qc = [...(run.qc || []), { date: new Date().toISOString(), manifest: manifestFile, ...g }];
        writeFileSync(storePath(project), `${JSON.stringify(store, null, 2)}\n`);
      }
      process.exit(g.pass ? 0 : 1);
    } else {
      console.error('Kullanım: concepts.mjs <init|check|commit|gate> --project <kök> [--kind build|redesign|hero] [--file …] [--manifest … --scores … --record]');
      process.exit(64);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
