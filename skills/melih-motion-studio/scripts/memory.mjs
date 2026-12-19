#!/usr/bin/env node
// Melih Motion Studio — proje tasarım hafızası. Bağımlılıksız.
// Kullanım: node memory.mjs init --project <kök> [--force-root]
//           node memory.mjs read --project <kök>
//           node memory.mjs check --project <kök>
//           node memory.mjs feedback --project <kök> --outcome kabul|ret|revize --subject "…" --reason "…"
//                [--evidence a.png,b.png] [--metric "CLS 0.02 → 0.01"] [--concept A]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MEMORY_DIR = '.melih-motion-studio';
export const MEMORY_FILES = ['brand-context.md', 'design-system.md', 'motion-system.md', 'design-decisions.md', 'references.md', 'audit-report.md'];
export const FEEDBACK_FILE = 'feedback.json';
export const OUTCOMES = { kabul: 'accepted', ret: 'rejected', revize: 'revised', accepted: 'accepted', rejected: 'rejected', revised: 'revised' };
const OUTCOME_TR = { accepted: 'kabul', rejected: 'ret', revised: 'revize' };
/** Hero'ya geçmeden önce brand-context.md içinde dolu olması gereken marka değerlendirmesi alanları. */
export const BRAND_FIELDS = ['Hedef kitle', 'Ürün vaadi', 'Somut kanıt', 'Ana dönüşüm hedefi'];
const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'memory');

const memDir = (root) => path.join(path.resolve(root), MEMORY_DIR);

/** Tekrar karşılaştırmasında kullanılan konsept parmak izi: hero düzeni, kompozisyon, hareket tekniği, palet. */
export const conceptFingerprint = (c) => ({ heroLayout: c.heroLayout, composition: c.composition, technique: c.motion?.technique, palette: c.palette || [] });

/** Son kaydedilmiş konsept turundaki konsepti parmak iziyle döndürür (concepts.json). */
export function findConcept(root, id) {
  const file = path.join(memDir(root), 'concepts.json');
  if (!existsSync(file)) return null;
  const runs = JSON.parse(readFileSync(file, 'utf8')).runs || [];
  const run = runs[runs.length - 1];
  const c = run?.concepts?.find((x) => x.id === id);
  return c ? { run: run.date, id: c.id, name: c.name, fingerprint: conceptFingerprint(c) } : null;
}
const today = () => new Date().toISOString().slice(0, 10);

export function initMemory(root, { forceRoot = false } = {}) {
  const abs = path.resolve(root);
  if (!existsSync(abs)) throw new Error(`Proje kökü yok: ${abs}`);
  if (!forceRoot && !existsSync(path.join(abs, '.git'))) {
    throw new Error(`${abs} bir git kökü değil. Proje kökünü verin ya da --force-root kullanın.`);
  }
  const dir = path.join(abs, MEMORY_DIR);
  mkdirSync(dir, { recursive: true });
  const created = [];
  const existing = [];
  for (const f of MEMORY_FILES) {
    const dest = path.join(dir, f);
    try {
      writeFileSync(dest, readFileSync(path.join(TEMPLATES, f)), { flag: 'wx' });
      created.push(f);
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      existing.push(f);
    }
  }
  return { dir, created, existing };
}

export function readFeedback(root) {
  const file = path.join(memDir(root), FEEDBACK_FILE);
  if (!existsSync(file)) return [];
  const data = JSON.parse(readFileSync(file, 'utf8'));
  return Array.isArray(data.entries) ? data.entries : [];
}

/** Saf işlev. Geri bildirim kayıtlarının özetini döndürür. */
export function summarizeFeedback(entries) {
  const counts = { accepted: 0, rejected: 0, revised: 0 };
  for (const e of entries) if (counts[e.outcome] !== undefined) counts[e.outcome]++;
  const lastRejected = [...entries].reverse().find((e) => e.outcome === 'rejected');
  return { counts, total: entries.length, lastRejected: lastRejected ? `${lastRejected.subject}: ${lastRejected.reason}` : null };
}

export function readMemory(root) {
  const dir = memDir(root);
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
  let out = files.map((f) => `<!-- ${MEMORY_DIR}/${f} -->\n${readFileSync(path.join(dir, f), 'utf8').trim()}\n`).join('\n');
  const fb = readFeedback(root);
  if (fb.length) {
    const s = summarizeFeedback(fb);
    out += `\n<!-- ${MEMORY_DIR}/${FEEDBACK_FILE} -->\nGeri bildirim: ${s.counts.accepted} kabul, ${s.counts.rejected} ret, ${s.counts.revised} revize.` +
      `${s.lastRejected ? ` Son ret: ${s.lastRejected}.` : ''} Reddedilen yaklaşımlara kullanıcı açıkça istemedikçe dönme.\n`;
  }
  return out;
}

/**
 * Saf işlev. Markdown'da başlığın altındaki ilk tabloya satır ekler. Başlık yoksa tabloyla birlikte dosya sonuna ekler.
 * Hücrelerdeki | ve satır sonları kaçırılır.
 */
export function appendTableRow(md, heading, header, cells) {
  const cell = (v) => String(v ?? '').replaceAll('|', '\\|').replace(/\r?\n/g, ' ').trim();
  const row = `| ${cells.map(cell).join(' | ')} |`;
  const lines = md.replace(/\s+$/, '').split('\n');
  const h = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (h === -1) {
    const sep = `| ${header.map(() => '---').join(' | ')} |`;
    return `${lines.join('\n')}\n\n## ${heading}\n| ${header.join(' | ')} |\n${sep}\n${row}\n`;
  }
  let i = h + 1;
  while (i < lines.length && !lines[i].trim().startsWith('|') && !lines[i].startsWith('## ')) i++;
  if (i >= lines.length || lines[i].startsWith('## ')) {
    const sep = `| ${header.map(() => '---').join(' | ')} |`;
    lines.splice(h + 1, 0, `| ${header.join(' | ')} |`, sep, row);
    return `${lines.join('\n')}\n`;
  }
  while (i < lines.length && lines[i].trim().startsWith('|')) i++;
  lines.splice(i, 0, row);
  return `${lines.join('\n')}\n`;
}

/** Saf işlev. brand-context.md içindeki "- Alan: değer" satırlarından boş kalan marka değerlendirmesi alanlarını bulur. */
export function missingBrandFields(md) {
  return BRAND_FIELDS.filter((f) => {
    const m = md.match(new RegExp(`^-\\s*${f}[^:\\n]*:[ \\t]*(.*)$`, 'mi'));
    return !m || !m[1].trim();
  });
}

/** Hafızanın eksiksizliğini denetler: altı dosya var ve dolu mu, marka değerlendirmesi doldurulmuş mu. */
export function checkMemory(root) {
  const dir = memDir(root);
  const errors = [];
  if (!existsSync(dir)) return { ok: false, errors: [`hafıza dizini yok: ${dir}`] };
  for (const f of MEMORY_FILES) {
    const p = path.join(dir, f);
    if (!existsSync(p) || !readFileSync(p, 'utf8').trim()) errors.push(`${f} eksik veya boş`);
  }
  const brand = path.join(dir, 'brand-context.md');
  if (existsSync(brand)) {
    const missing = missingBrandFields(readFileSync(brand, 'utf8'));
    if (missing.length) errors.push(`brand-context.md marka değerlendirmesi eksik: ${missing.join(', ')}`);
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Kullanıcının bir tasarım kararına verdiği tepkiyi kaydeder: feedback.json (makine) + design-decisions.md (insan).
 * Kanıt dosyaları proje içinde var olmalıdır. --concept verilirse son konsept turundaki parmak izi kopyalanır;
 * concepts.mjs check reddedilen parmak izlerine benzeyen yeni konseptleri engeller.
 */
export function recordFeedback(root, { outcome, subject, reason, evidence = [], metric = '', concept = null, date = today(), conceptLookup = null }) {
  const abs = path.resolve(root);
  const dir = memDir(abs);
  if (!existsSync(dir)) throw new Error(`Hafıza yok: ${dir}. Önce: memory.mjs init`);
  const norm = OUTCOMES[String(outcome || '').toLowerCase()];
  if (!norm) throw new Error('--outcome kabul, ret veya revize olmalı');
  if (!subject?.trim()) throw new Error('--subject gerekli: hangi karar veya öğe?');
  if (!reason?.trim()) throw new Error('--reason gerekli: kullanıcı neden bu tepkiyi verdi?');
  for (const e of evidence) {
    const p = path.resolve(abs, e);
    if (!p.startsWith(abs + path.sep)) throw new Error(`Kanıt proje dışında: ${e}`);
    if (!existsSync(p)) throw new Error(`Kanıt dosyası yok: ${e}`);
  }
  let conceptRef = null;
  if (concept) {
    conceptRef = conceptLookup ? conceptLookup(abs, concept) : { id: concept };
    if (!conceptRef) throw new Error(`Konsept bulunamadı: ${concept}`);
  }
  const entry = { date, outcome: norm, subject: subject.trim(), reason: reason.trim(), evidence, metric: metric.trim(), concept: conceptRef };
  const file = path.join(dir, FEEDBACK_FILE);
  const entries = readFeedback(abs);
  entries.push(entry);
  writeFileSync(file, `${JSON.stringify({ schemaVersion: 1, entries }, null, 2)}\n`);
  const dd = path.join(dir, 'design-decisions.md');
  const md = existsSync(dd) ? readFileSync(dd, 'utf8') : '# Tasarım kararları\n';
  writeFileSync(dd, appendTableRow(md, 'Geri bildirim kaydı', ['Tarih', 'Öğe', 'Sonuç', 'Neden', 'Kanıt', 'Ölçüm', 'Konsept'],
    [date, entry.subject, OUTCOME_TR[norm], entry.reason, evidence.join(', ') || '—', entry.metric || '—', conceptRef ? `${conceptRef.run || ''} ${conceptRef.id}`.trim() : '—']));
  return entry;
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [cmd, ...rest] = process.argv.slice(2);
  const project = arg('--project', rest) || process.cwd();
  try {
    if (cmd === 'init') {
      console.log(JSON.stringify(initMemory(project, { forceRoot: rest.includes('--force-root') }), null, 2));
    } else if (cmd === 'read') {
      const out = readMemory(project);
      console.log(out ?? `Hafıza yok: ${path.join(project, MEMORY_DIR)}`);
    } else if (cmd === 'check') {
      const r = checkMemory(project);
      console.log(r.ok ? 'Hafıza tam: 6/6 dosya dolu, marka değerlendirmesi tamam.' : r.errors.map((e) => `- ${e}`).join('\n'));
      process.exit(r.ok ? 0 : 1);
    } else if (cmd === 'feedback') {
      const e = recordFeedback(project, {
        outcome: arg('--outcome', rest), subject: arg('--subject', rest), reason: arg('--reason', rest),
        evidence: (arg('--evidence', rest) || '').split(',').map((s) => s.trim()).filter(Boolean),
        metric: arg('--metric', rest) || '', concept: arg('--concept', rest) || null, conceptLookup: findConcept,
      });
      console.log(`Kaydedildi: ${OUTCOME_TR[e.outcome]} — ${e.subject}`);
    } else {
      console.error('Kullanım: memory.mjs <init|read|check|feedback> --project <kök> [--force-root]');
      process.exit(64);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
