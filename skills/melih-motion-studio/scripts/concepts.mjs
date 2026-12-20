#!/usr/bin/env node
// Melih Motion Studio — Creative Concept Engine. Bağımlılıksız.
//
//   node concepts.mjs init    --project <kök> --kind build|redesign|hero [--archetype <id>] [--motion-tier <tier>] [--force]
//   node concepts.mjs check   --project <kök> [--file taslak.json]
//   node concepts.mjs approve --project <kök> --by "<onaylayan>" [--note "…"] | --waive [--note "…"]
//   node concepts.mjs commit  --project <kök>
//   node concepts.mjs gate    --project <kök> --manifest qc/manifest.json [--scores puan.json | --technical-only] [--archetype <id>] [--motion-tier <tier>] [--perf-report perf.json] [--record]
//
// Dar kapsamlı (narrow) ve audit işlerinde konsept motoru çalışmaz; narrow QC için gate --technical-only kullanılır.
// Ayrıntılar: references/creative-concept-engine.md
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { MEMORY_DIR, appendTableRow, readFeedback, conceptFingerprint, findConcept } from './memory.mjs';
import { ARCHETYPES, MOTION_TIERS, selectStrategy } from './strategy.mjs';

export { findConcept, ARCHETYPES, MOTION_TIERS };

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
/** Geriye dönük varsayılan Awwwards ağırlıkları (archetype belirtilmediğinde ve conversion yoksa). */
export const CREATIVE_WEIGHTS = { design: 0.4, usability: 0.3, creativity: 0.2, content: 0.1 };
export const CREATIVE_MIN_WEIGHTED = 7;
export const CREATIVE_MIN_EACH = 6;
export const PALETTE_DELTA_E = 12;
const CHROMA_THRESHOLD = 8;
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

/**
 * Saf işlev. İki paletin ortalama en yakın renk uzaklığı (CIE76 ΔE), iki yönde simetrik.
 * Her iki palette de kromatik vurgu (C* >= 8) varsa nötr tuval/metin renkleri (beyaz/siyah/gri) elenir,
 * böylece farklı marka vurguları nötr zemin paylaşımı yüzünden aynı sayılmaz.
 */
export function paletteDistance(a = [], b = []) {
  const A = a.map(hexToLab).filter(Boolean);
  const B = b.map(hexToLab).filter(Boolean);
  if (!A.length || !B.length) return Infinity;
  const isChromatic = (lab) => Math.hypot(lab[1], lab[2]) >= CHROMA_THRESHOLD;
  const cA = A.filter(isChromatic);
  const cB = B.filter(isChromatic);
  const useA = cA.length > 0 && cB.length > 0 ? cA : A;
  const useB = cA.length > 0 && cB.length > 0 ? cB : B;
  const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const near = (from, to) => from.reduce((s, p) => s + Math.min(...to.map((q) => d(p, q))), 0) / from.length;
  return (near(useA, useB) + near(useB, useA)) / 2;
}

export const fingerprintOf = conceptFingerprint;

/** Saf işlev. Hangi boyutlarda aynı: hero düzeni, kompozisyon, hareket tekniği, renk paleti. */
export function compareFingerprints(a, b, { ignorePalette = false } = {}) {
  const same = [];
  if (a.heroLayout && a.heroLayout === b.heroLayout) same.push('hero düzeni');
  if (a.composition && a.composition === b.composition) same.push('kompozisyon');
  if (a.technique && a.technique !== 'static' && a.technique === b.technique) same.push('hareket tekniği');
  if (!ignorePalette && paletteDistance(a.palette, b.palette) < PALETTE_DELTA_E) same.push('renk paleti');
  return same;
}

const isVocab = (v, list) => list.includes(v) || /^other:\S/.test(String(v || ''));

/** Saf işlev. Her konsept için iki direktörün puan ortalamalarının toplamı (en çok 30). */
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

function resolveEffectiveMotionTier(run) {
  if (run?.motionTier) return run.motionTier;
  return run?.motionAllowed === false ? 'none' : 'showcase-choreographed';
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

  if (run.archetype && !ARCHETYPES.includes(run.archetype)) {
    errors.push(`archetype geçersiz (${run.archetype}); beklenen: ${ARCHETYPES.join(', ')}`);
  }
  if (run.motionTier && !MOTION_TIERS.includes(run.motionTier)) {
    errors.push(`motionTier geçersiz (${run.motionTier}); beklenen: ${MOTION_TIERS.join(', ')}`);
  }

  const effectiveMotionTier = resolveEffectiveMotionTier(run);
  const motionAllowed = run.motionAllowed !== false && effectiveMotionTier !== 'none';
  const requiresStoryboard = motionAllowed && (effectiveMotionTier === 'editorial-reveal' || effectiveMotionTier === 'showcase-choreographed');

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
  const ignorePalette = Boolean(run.fixedBrandPalette);
  for (let i = 0; i < concepts.length; i++) {
    for (let j = i + 1; j < concepts.length; j++) {
      const same = compareFingerprints(fingerprintOf(concepts[i]), fingerprintOf(concepts[j]), { ignorePalette });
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

  // 5. Seçilen konsept için art direction; storyboard ve koreografi yalnızca editorial-reveal / showcase-choreographed için zorunlu.
  const ad = run.artDirection || {};
  for (const f of ['summary', 'typeScale', 'colorTokens', 'layout', 'imagery']) if (!filled(ad[f])) errors.push(`artDirection.${f} boş`);
  const refs = Array.isArray(ad.references) ? ad.references : [];
  if (!refs.length) errors.push('artDirection.references: en az bir kalite referansı (sektöre uygun veya Awwwards/Supahero düzeyi) gerekli');
  for (const [i, r] of refs.entries()) {
    if (!/^https?:\/\//.test(r?.url || '') || !filled(r?.principle) || typeof r?.live !== 'boolean') errors.push(`artDirection.references[${i}]: url, principle ve live (true/false) gerekli`);
  }
  const board = Array.isArray(run.storyboard) ? run.storyboard : [];
  if (requiresStoryboard && board.length < 3) errors.push('storyboard en az 3 sahne içermeli (başlangıç, gelişme, sonuç)');
  for (const [i, s] of board.entries()) {
    const miss = STORYBOARD_FIELDS.filter((f) => !filled(s?.[f]));
    if (miss.length) errors.push(`storyboard[${i}] eksik alan: ${miss.join(', ')}`);
  }
  const chor = Array.isArray(run.choreography) ? run.choreography : [];
  if (requiresStoryboard && chor.length < 2) errors.push('choreography en az 2 öğe içermeli (ne önde, ne arkada, ne sabit)');
  for (const [i, c] of chor.entries()) {
    if (!filled(c?.element) || !filled(c?.role) || !Number.isFinite(c?.startMs) || !Number.isFinite(c?.durationMs)) errors.push(`choreography[${i}]: element, role, startMs ve durationMs gerekli`);
  }
  if (requiresStoryboard && chor.length && !chor.some((c) => c?.role === 'lead')) warnings.push('choreography içinde role: "lead" yok; hareketi kimin başlattığı belirsiz');

  // Onay durumu uyarısı (commitDraft onay yoksa kesin reddeder).
  if (run.approval?.status === 'pending') {
    warnings.push('konsept onay bekliyor (commit öncesi concepts.mjs approve --by "<onaylayan>" çalıştırın)');
  }

  // 6. Tekrar önleme: proje içi reddedilenler ve projeler arası defter (3/4 engel, 2/4 ve 1/4 uyarı).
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
      if (same.length >= 3) errors.push(`başka bir projede kullanılan yaklaşım tekrarlanıyor (${e.date}; aynı: ${same.join(', ')})`);
      else if (same.length === 2) warnings.push(`başka bir projeyle 2 boyutta ortak: ${same.join(', ')} (${e.date})`);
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

export function draftTemplate(kind, { archetype = 'custom', motionTier = null } = {}) {
  const strategy = selectStrategy({ archetype, scope: kind, userOverrides: motionTier ? { motionTier } : {} });
  const tier = motionTier || strategy.motionTier;
  const concept = (id) => ({
    id, name: '', thesis: '', metaphor: '', visualIdentity: '', typography: '', palette: ['#000000', '#777777', '#ffffff'],
    composition: '', heroLayout: '', storytelling: '', motion: { approach: '', technique: tier === 'none' ? 'static' : '' },
  });
  const scores = Object.fromEntries(Object.keys(CRITERIA).map((k) => [k, 0]));
  const evaluation = Object.fromEntries(['A', 'B', 'C'].map((id) => [id, { ...scores, note: '' }]));
  return {
    kind, date: today(),
    archetype: strategy.archetype,
    motionTier: tier,
    motionAllowed: tier !== 'none',
    fixedBrandPalette: false,
    approval: { status: 'pending', approvedBy: '', date: '', note: '' },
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

export function initDraft(root, kind, { archetype = 'custom', motionTier = null, force = false } = {}) {
  if (!RUN_KINDS.includes(kind)) throw new Error(`--kind şunlardan biri olmalı: ${RUN_KINDS.join(', ')} (narrow ve audit işlerinde konsept motoru çalışmaz)`);
  if (!ARCHETYPES.includes(archetype)) throw new Error(`--archetype geçersiz: ${archetype}`);
  if (motionTier && !MOTION_TIERS.includes(motionTier)) throw new Error(`--motion-tier geçersiz: ${motionTier}`);
  const dir = memDir(root);
  if (!existsSync(dir)) throw new Error(`Hafıza yok: ${dir}. Önce: memory.mjs init`);
  const file = draftPath(root);
  if (existsSync(file) && !force) throw new Error(`Taslak zaten var: ${file} (üzerine yazmak için --force kullanın)`);
  writeFileSync(file, `${JSON.stringify(draftTemplate(kind, { archetype, motionTier }), null, 2)}\n`);
  return file;
}

/** Taslak konsepti müşteri/kullanıcı onayıyla (veya açık istisna --waive ile) onaylar. */
export function approveDraft(root, { by = '', note = '', waive = false } = {}) {
  const file = draftPath(root);
  const run = readJson(file, null);
  if (!run) throw new Error(`Taslak yok: ${file}`);
  if (!waive && !filled(by)) {
    throw new Error('Onay için --by "<onaylayan>" gerekli (veya açık istisna için --waive)');
  }
  run.approval = waive
    ? { status: 'auto-waived', approvedBy: filled(by) ? String(by).trim() : 'auto-waive', date: today(), note: String(note || 'Kullanıcı onaysız devamı açıkça istedi').trim() }
    : { status: 'approved', approvedBy: String(by).trim(), date: today(), note: String(note || '').trim() };
  writeFileSync(file, `${JSON.stringify(run, null, 2)}\n`);
  return run.approval;
}

/** Denetimden ve onay kapısından geçen taslağı kaydeder; references.md ve design-decisions.md'ye yazar, parmak izini deftere ekler. */
export function commitDraft(root, env = process.env) {
  const run = readJson(draftPath(root), null);
  if (!run) throw new Error(`Taslak yok: ${draftPath(root)}`);
  const r = checkRun(run, contextFor(root, env));
  if (r.errors.length) {
    const err = new Error(`Taslak denetimden geçmedi:\n${r.errors.map((e) => `- ${e}`).join('\n')}`);
    err.result = r;
    throw err;
  }
  const status = run.approval?.status;
  if (status !== 'approved' && status !== 'auto-waived') {
    throw new Error('Konsept onayı olmadan commit yapılamaz. Önce: concepts.mjs approve --project <kök> --by "<onaylayan>" (veya açık istisna için --waive)');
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
    [run.date, `Konsept ${chosen.id} (${chosen.name}) seçildi [${run.approval.status}: ${run.approval.approvedBy}]`, run.selection.rationale, others]));
  let ledger = null;
  if (env.MMS_NO_LEDGER !== '1') {
    ledger = ledgerPath(env);
    const data = readJson(ledger, { schemaVersion: 1, entries: [] });
    data.entries.push({ project: projectId(root), date: run.date, kind: run.kind, archetype: run.archetype || 'custom', fingerprint: fingerprintOf(chosen) });
    mkdirSync(path.dirname(ledger), { recursive: true });
    writeFileSync(ledger, `${JSON.stringify(data, null, 2)}\n`);
  }
  return { run, warnings: r.warnings, ledger };
}

function inspectRouteManifest(routeLabel, m, { requirePhases }, problems, notes) {
  const prefix = routeLabel ? `[${routeLabel}] ` : '';
  for (const [w, p] of Object.entries(m.pages || {})) {
    if (w === 'perf') continue;
    if (p.overflowX) problems.push(`${prefix}${w}px yatay taşma`);
    if (p.consoleErrors?.length) problems.push(`${prefix}${w}px ${p.consoleErrors.length} sayfa hatası`);
    if (p.networkErrors?.length) problems.push(`${prefix}${w}px ${p.networkErrors.length} ağ hatası (HTTP ≥400 / failed)`);
    if (p.brokenImages?.length) problems.push(`${prefix}${w}px ${p.brokenImages.length} kırık görsel`);
    const severeA11y = (p.a11yViolations || []).filter((v) => v.severity === 'critical' || v.severity === 'serious');
    if (severeA11y.length) problems.push(`${prefix}${w}px ${severeA11y.length} kritik erişilebilirlik ihlali (${severeA11y.map((v) => v.rule).join(', ')})`);
    const minorA11y = (p.a11yViolations || []).filter((v) => v.severity !== 'critical' && v.severity !== 'serious');
    if (minorA11y.length) notes.push(`${prefix}${w}px ${minorA11y.length} küçük erişilebilirlik uyarısı`);
  }
  if (m.reducedMotion?.hiddenElements?.length) {
    problems.push(`${prefix}prefers-reduced-motion altında gizli kalan içerik: ${m.reducedMotion.hiddenElements.join(', ')}`);
  }
  if (requirePhases) {
    for (const [w, mo] of Object.entries(m.motion || {})) {
      if (mo.verifiedPhases !== mo.totalPhases) problems.push(`${prefix}${w}px faz doğrulaması ${mo.verifiedPhases}/${mo.totalPhases}`);
      if (mo.rewind?.ok === false) problems.push(`${prefix}${w}px geri sarma tutarsız`);
      if (mo.interrupt?.ok === false) problems.push(`${prefix}${w}px yarıda kesme: ${mo.interrupt.reason}`);
      if (mo.interrupt?.ok === null) notes.push(`${prefix}${w}px yarıda kesme ölçülemedi`);
    }
    if (!Object.keys(m.motion || {}).length) problems.push(`${prefix}manifest faz doğrulaması içermiyor (eski capture.mjs?)`);
  }
  const perf = m.pages?.perf || [];
  if (!perf.length) notes.push(`${prefix}performans ölçülmedi (capture.mjs --perf)`);
  for (const e of perf) if (!e.pass) problems.push(`${prefix}perf ${e.profile}: ${e.failures.join('; ')}`);
}

/**
 * Saf işlev. Teknik QC'yi capture.mjs manifest'inden ve opsiyonel perf.mjs raporundan çıkarır.
 * 5 faz piksel doğrulaması yalnızca editorial-reveal ve showcase-choreographed seviyelerinde zorunludur.
 */
export function technicalVerdict(manifest, { motionAllowed = true, motionTier = null, perfReport = null } = {}) {
  const problems = [];
  const notes = [];
  const effectiveTier = motionTier || (motionAllowed === false ? 'none' : 'showcase-choreographed');
  const requirePhases = motionAllowed !== false && (effectiveTier === 'editorial-reveal' || effectiveTier === 'showcase-choreographed');

  if (manifest?.routes && Object.keys(manifest.routes).length > 0) {
    for (const [slug, routeManifest] of Object.entries(manifest.routes)) {
      inspectRouteManifest(slug, routeManifest, { requirePhases }, problems, notes);
    }
  } else {
    inspectRouteManifest('', manifest || {}, { requirePhases }, problems, notes);
  }

  if (perfReport && Array.isArray(perfReport.checks)) {
    for (const c of perfReport.checks) {
      if (c.status === 'fail') {
        problems.push(`Lighthouse (${perfReport.formFactor || 'lab'}) ${c.metric}: ${c.value} (hedef ${c.target})`);
      }
    }
  }
  return { pass: problems.length === 0, problems, notes };
}

/**
 * Saf işlev. İki direktörün yaratıcı kalite puanları (1–10) ve konsepte sadakat.
 * archetype verilirse sektör ağırlıkları (conversion dahil) ve sektör tabanları uygulanır;
 * verilmezse geriye dönük 4'lü Awwwards ağırlıkları korunur.
 */
export function creativeVerdict(scores, { archetype = null } = {}) {
  const problems = [];
  const weighted = {};
  const useSector = Boolean(archetype) || DIRECTORS.some((d) => scores?.[d]?.conversion !== undefined);
  const strategy = useSector ? selectStrategy({ archetype: archetype || 'custom' }) : null;
  const weights = strategy ? strategy.creativeWeights : CREATIVE_WEIGHTS;
  const minWeighted = strategy ? strategy.creativeFloor : CREATIVE_MIN_WEIGHTED;
  const criterionFloors = strategy ? strategy.criterionFloors : null;

  for (const dir of DIRECTORS) {
    const s = scores?.[dir];
    if (!s) {
      problems.push(`${dir} yaratıcı kalite puanı yok`);
      continue;
    }
    let total = 0;
    for (const [k, w] of Object.entries(weights)) {
      const v = s[k];
      if (!Number.isFinite(v) || v < 1 || v > 10) {
        problems.push(`${dir}: ${k} 1–10 arasında olmalı`);
        continue;
      }
      const floor = criterionFloors ? (criterionFloors[k] ?? CREATIVE_MIN_EACH) : CREATIVE_MIN_EACH;
      if (v < floor) problems.push(`${dir}: ${k} ${v} < ${floor}`);
      total += v * w;
    }
    weighted[dir] = Math.round(total * 100) / 100;
    if (total < minWeighted) problems.push(`${dir}: ağırlıklı yaratıcı puan ${weighted[dir]} < ${minWeighted}`);
    if (s.fidelity !== true) problems.push(`${dir}: uygulama seçilen konsepte sadık değil${filled(s.fidelityNote) ? ` (${s.fidelityNote})` : ''}`);
    if (s.templateLook === true) problems.push(`${dir}: sonuç şablon/AI görünümünde`);
    if (!filled(s.note)) problems.push(`${dir}: yaratıcı değerlendirme gerekçesi (note) yok`);
  }
  return { pass: problems.length === 0, problems, weighted, weights };
}

/** QC kapısı: tam işlerde teknik VE yaratıcı kalite birlikte geçmeli; narrow işlerde --technical-only. */
export function qcGate(manifest, scores, opts = {}) {
  const technical = technicalVerdict(manifest, opts);
  if (opts.technicalOnly) {
    return { pass: technical.pass, technicalOnly: true, technical, creative: null };
  }
  const creative = creativeVerdict(scores, { archetype: opts.archetype || null });
  return { pass: technical.pass && creative.pass, technicalOnly: false, technical, creative };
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
      const file = initDraft(project, arg('--kind', rest), {
        archetype: arg('--archetype', rest) || 'custom',
        motionTier: arg('--motion-tier', rest) || null,
        force: rest.includes('--force'),
      });
      console.log(`Taslak oluşturuldu: ${file}`);
    } else if (cmd === 'check') {
      const file = arg('--file', rest) || draftPath(project);
      const r = checkRun(readJson(file, null), contextFor(project));
      console.log([list('Hatalar:', r.errors), list('Uyarılar:', r.warnings), `Toplam puanlar: ${JSON.stringify(r.totals)}`].filter(Boolean).join('\n'));
      process.exit(r.errors.length ? 1 : 0);
    } else if (cmd === 'approve') {
      const ap = approveDraft(project, {
        by: arg('--by', rest) || '',
        note: arg('--note', rest) || '',
        waive: rest.includes('--waive'),
      });
      console.log(`Konsept taslağı onaylandı: ${ap.status} (${ap.approvedBy}, ${ap.date})`);
    } else if (cmd === 'commit') {
      const r = commitDraft(project);
      console.log(`Konsept ${r.run.selection.id} kaydedildi → ${storePath(project)}${r.ledger ? `; parmak izi defterde: ${r.ledger}` : ''}`);
      if (r.warnings.length) console.log(list('Uyarılar:', r.warnings));
    } else if (cmd === 'gate') {
      const manifestFile = arg('--manifest', rest);
      const scoresFile = arg('--scores', rest);
      const technicalOnly = rest.includes('--technical-only');
      if (!manifestFile || (!technicalOnly && !scoresFile)) {
        throw new Error('--manifest ve (--scores veya --technical-only) gerekli');
      }
      const store = readStore(project);
      const run = store.runs[store.runs.length - 1];
      const perfFile = arg('--perf-report', rest);
      const perfReport = perfFile ? readJson(perfFile, null) : null;
      const g = qcGate(
        readJson(manifestFile, {}),
        technicalOnly ? null : readJson(scoresFile, {}),
        {
          technicalOnly,
          motionAllowed: run ? run.motionAllowed !== false : true,
          motionTier: arg('--motion-tier', rest) || run?.motionTier || null,
          archetype: arg('--archetype', rest) || run?.archetype || null,
          perfReport,
        },
      );
      const lines = [
        `QC kapısı: ${g.pass ? 'GEÇTİ' : 'KALDI'}${technicalOnly ? ' (yalnızca teknik / narrow)' : ''}`,
        `Teknik: ${g.technical.pass ? 'geçti' : 'kaldı'}`,
        list('  Sorunlar:', g.technical.problems),
        list('Notlar:', g.technical.notes),
      ];
      if (!technicalOnly && g.creative) {
        lines.push(`Yaratıcı kalite: ${g.creative.pass ? 'geçti' : 'kaldı'} ${JSON.stringify(g.creative.weighted)}`, list('  Sorunlar:', g.creative.problems));
      }
      console.log(lines.filter(Boolean).join('\n'));
      if (rest.includes('--record')) {
        if (!run) throw new Error('Kaydedilmiş konsept turu yok; --record kullanılamaz');
        run.qc = [...(run.qc || []), { date: new Date().toISOString(), manifest: manifestFile, ...g }];
        writeFileSync(storePath(project), `${JSON.stringify(store, null, 2)}\n`);
      }
      process.exit(g.pass ? 0 : 1);
    } else {
      console.error('Kullanım: concepts.mjs <init|check|approve|commit|gate> --project <kök> [--kind build|redesign|hero] [--archetype <id>] [--motion-tier <tier>] [--force] [--by … | --waive] [--file …] [--manifest … (--scores … | --technical-only) --perf-report … --record]');
      process.exit(64);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
