#!/usr/bin/env node
// Melih Motion Studio — performans bütçesi değerlendirmesi. Bağımlılıksız.
// node perf.mjs --url <url> | --lhr <lighthouse.json> [--form-factor mobile|desktop] [--field <saha.json>] [--json]
// saha.json: { "inp_ms": 180, "lcp_ms": 2100, "cls": 0.05, "source": "CrUX p75" }
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

export const LIGHTHOUSE_PIN = 'lighthouse@13.9.0';
export const FORM_FACTORS = ['mobile', 'desktop'];
export const BUDGET = {
  performance: 90,
  accessibility: 95,
  bestPractices: 95,
  seo: 95,
  lcpMs: 2500,
  cls: 0.1,
  inpMs: 200,
};

const score = (lhr, id) => {
  const s = lhr?.categories?.[id]?.score;
  return typeof s === 'number' ? Math.round(s * 100) : null;
};
const audit = (lhr, id) => {
  const v = lhr?.audits?.[id]?.numericValue;
  return typeof v === 'number' ? v : null;
};

function check(metric, target, value, cmp, source) {
  const status = value === null || value === undefined ? 'not-measured' : cmp(value, target) ? 'pass' : 'fail';
  return { metric, target, value: value ?? null, status, source };
}
const gte = (v, t) => v >= t;
const lte = (v, t) => v <= t;

/** Lighthouse CLI argümanlarını form-factor'e göre üretir. */
export function lighthouseArgs(url, lhrPath, formFactor = 'mobile') {
  if (!FORM_FACTORS.includes(formFactor)) {
    throw new Error(`Geçersiz --form-factor: ${formFactor}. Beklenen: ${FORM_FACTORS.join(', ')}`);
  }
  const ffFlag = formFactor === 'desktop' ? '--preset=desktop' : '--form-factor=mobile';
  return [
    '--yes', LIGHTHOUSE_PIN, url,
    ffFlag,
    '--output=json',
    `--output-path=${lhrPath}`,
    '--quiet',
    '--chrome-flags=--headless=new --no-sandbox --disable-crash-reporter',
  ];
}

/** Evaluate a Lighthouse result (lab) and optional field data against the budget. */
export function evaluateBudget(lhr, field = null, { formFactor = 'mobile' } = {}) {
  const ff = FORM_FACTORS.includes(formFactor) ? formFactor : 'mobile';
  const lab = lhr
    ? {
        performance: score(lhr, 'performance'),
        accessibility: score(lhr, 'accessibility'),
        bestPractices: score(lhr, 'best-practices'),
        seo: score(lhr, 'seo'),
        lcpMs: audit(lhr, 'largest-contentful-paint'),
        cls: audit(lhr, 'cumulative-layout-shift'),
        tbtMs: audit(lhr, 'total-blocking-time'),
      }
    : null;
  const L = lab || {};
  const checks = [
    check('Lighthouse Performance', `≥ ${BUDGET.performance}`, L.performance, (v) => gte(v, BUDGET.performance), 'lab'),
    check('Lighthouse Accessibility', `≥ ${BUDGET.accessibility}`, L.accessibility, (v) => gte(v, BUDGET.accessibility), 'lab'),
    check('Lighthouse Best Practices', `≥ ${BUDGET.bestPractices}`, L.bestPractices, (v) => gte(v, BUDGET.bestPractices), 'lab'),
    check('Lighthouse SEO', `≥ ${BUDGET.seo}`, L.seo, (v) => gte(v, BUDGET.seo), 'lab'),
    check('LCP (lab)', `≤ ${BUDGET.lcpMs} ms`, L.lcpMs, (v) => lte(v, BUDGET.lcpMs), 'lab'),
    check('CLS (lab)', `≤ ${BUDGET.cls}`, L.cls, (v) => lte(v, BUDGET.cls), 'lab'),
    check('INP (saha)', `≤ ${BUDGET.inpMs} ms`, field?.inp_ms, (v) => lte(v, BUDGET.inpMs), 'field'),
    check('LCP (saha)', `≤ ${BUDGET.lcpMs} ms`, field?.lcp_ms, (v) => lte(v, BUDGET.lcpMs), 'field'),
    check('CLS (saha)', `≤ ${BUDGET.cls}`, field?.cls, (v) => lte(v, BUDGET.cls), 'field'),
  ];
  const notes = [
    `Form-factor (lab): ${ff}.`,
    'INP laboratuvarda ölçülemez; TBT yalnızca vekildir ve INP yerine geçmez.',
  ];
  if (L.tbtMs !== null && L.tbtMs !== undefined) notes.push(`TBT (lab, vekil): ${Math.round(L.tbtMs)} ms`);
  if (!field) notes.push('Saha verisi (CrUX/RUM) verilmedi: saha ölçütleri "ölçülmedi".');
  const pass = !checks.some((c) => c.status === 'fail');
  return { formFactor: ff, lab, field, checks, notes, pass };
}

export function formatReport(r) {
  const icon = { pass: 'GEÇTİ', fail: 'KALDI', 'not-measured': 'ölçülmedi' };
  const lines = [
    `Form-factor: ${r.formFactor || 'mobile'}`,
    'Ölçüt | Hedef | Değer | Kaynak | Durum',
    '--- | --- | --- | --- | ---',
  ];
  for (const c of r.checks) lines.push(`${c.metric} | ${c.target} | ${c.value ?? '—'} | ${c.source === 'lab' ? 'lab' : 'saha'} | ${icon[c.status]}`);
  return `${lines.join('\n')}\n\n${r.notes.map((n) => `- ${n}`).join('\n')}\n`;
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    console.log('Kullanım: perf.mjs --url <url> | --lhr <rapor.json> [--form-factor mobile|desktop] [--field <saha.json>] [--json]');
    process.exit(0);
  }
  const url = arg('--url', argv);
  let lhrPath = arg('--lhr', argv);
  const fieldPath = arg('--field', argv);
  const formFactor = arg('--form-factor', argv) || 'mobile';
  if (!FORM_FACTORS.includes(formFactor)) {
    console.error(`Geçersiz --form-factor: ${formFactor}. Seçenekler: ${FORM_FACTORS.join(', ')}`);
    process.exit(64);
  }
  if (!url && !lhrPath) {
    console.error('Kullanım: perf.mjs --url <url> | --lhr <rapor.json> [--form-factor mobile|desktop] [--field <saha.json>] [--json]');
    process.exit(64);
  }
  let tmpDir = null;
  try {
    if (!lhrPath) {
      tmpDir = mkdtempSync(path.join(tmpdir(), 'mms-lh-'));
      lhrPath = path.join(tmpDir, 'lhr.json');
      try {
        execFileSync('npx', lighthouseArgs(url, lhrPath, formFactor), { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
      } catch (err) {
        const stderr = (err.stderr || err.message || '').toString().trim();
        console.error(`Lighthouse çalıştırılamadı (Chrome yok, ağ erişimi yok veya hata oluştu). Sonuç: ölçülmedi.${stderr ? `\nStderr: ${stderr}` : ''}`);
        process.exit(3);
      }
    }
    const lhr = JSON.parse(readFileSync(lhrPath, 'utf8'));
    const field = fieldPath ? JSON.parse(readFileSync(fieldPath, 'utf8')) : null;
    const report = evaluateBudget(lhr, field, { formFactor });
    console.log(argv.includes('--json') ? JSON.stringify(report, null, 2) : formatReport(report));
    process.exit(report.pass ? 0 : 2);
  } finally {
    if (tmpDir) rmSync(tmpDir, { recursive: true, force: true });
  }
}
