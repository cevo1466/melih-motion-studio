#!/usr/bin/env node
// Melih Motion Studio — proje tasarım hafızası. Bağımlılıksız.
// Kullanım: node memory.mjs init --project <kök> [--force-root]
//           node memory.mjs read --project <kök> [--summary]
//           node memory.mjs check --project <kök>
//           node memory.mjs feedback --project <kök> --outcome kabul|ret|revize --subject "…" --reason "…"
//                [--evidence a.png,b.png] [--metric "CLS 0.02 → 0.01"] [--concept A]
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MEMORY_DIR = '.melih-motion-studio';
export const MEMORY_FILES = ['brand-context.md', 'design-system.md', 'motion-system.md', 'design-decisions.md', 'references.md', 'audit-report.md'];
export const EXTENDED_MEMORY_FILES = ['asset-inventory.md', 'information-architecture.md'];
export const ALL_MEMORY_FILES = [...MEMORY_FILES, ...EXTENDED_MEMORY_FILES];
export const FEEDBACK_FILE = 'feedback.json';
export const OUTCOMES = { kabul: 'accepted', ret: 'rejected', revize: 'revised', accepted: 'accepted', rejected: 'rejected', revised: 'revised' };
const OUTCOME_TR = { accepted: 'kabul', rejected: 'ret', revised: 'revize' };
/** Hero'ya geçmeden önce brand-context.md içinde dolu olması gereken marka değerlendirmesi alanları (TR/EN). */
export const BRAND_FIELDS = ['Hedef kitle', 'Ürün vaadi', 'Somut kanıt', 'Ana dönüşüm hedefi', 'Rakipler ve farkımız'];
const BRAND_FIELD_PATTERNS = [
  { label: 'Hedef kitle', aliases: ['Hedef kitle', 'Target audience'] },
  { label: 'Ürün vaadi', aliases: ['Ürün vaadi', 'Value proposition'] },
  { label: 'Somut kanıt', aliases: ['Somut kanıt', 'Concrete proof'] },
  { label: 'Ana dönüşüm hedefi', aliases: ['Ana dönüşüm hedefi', 'Primary conversion goal'] },
  { label: 'Rakipler ve farkımız', aliases: ['Rakipler ve farkımız', 'Rakipler', 'Competitors'] },
];
const JUNK_VALUE_RE = /^(?:[-—–_.*?\s]+|\.{2,}|tbd|n\/a|na|todo|none|yok\s*\?|<[^>]+>)$/i;
const VALID_DEFER_RE = /^(?:doğrulanmalı|to-verify)$/i;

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
  for (const f of ALL_MEMORY_FILES) {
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

function summarizeMarkdownFile(text, { maxLines = 24, maxChars = 460 } = {}) {
  const lines = text.trim().split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim().startsWith('|')) {
      const table = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        table.push(lines[i]);
        i++;
      }
      if (table.length <= 4) {
        out.push(...table);
      } else {
        // Tablo başlığı + ayırıcı + son 2 satırı koru (en güncel kararlar)
        out.push(table[0], table[1], `| … (${table.length - 4} önceki satır) |`, ...table.slice(-2));
      }
      continue;
    }
    if (line.trim() && !line.startsWith('>')) out.push(line);
    i++;
  }
  const clippedLines = out.slice(0, maxLines).map((l) => (l.length > 140 ? `${l.slice(0, 137)}…` : l));
  let joined = clippedLines.join('\n');
  if (joined.length > maxChars) {
    // Önce son satırları değil, uzun satırları kırp; hâlâ uzunsa son satırları koru
    const tight = clippedLines.map((l) => (l.length > 90 ? `${l.slice(0, 87)}…` : l));
    joined = tight.join('\n');
    if (joined.length > maxChars) {
      joined = `${joined.slice(0, maxChars - 16)}\n… (kısaltıldı)`;
    }
  }
  return joined;
}

export function readMemory(root, { summary = false, maxLinesPerFile = 24 } = {}) {
  const dir = memDir(root);
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
  let out;
  if (summary) {
    const perFileChars = Math.max(260, Math.floor(3300 / Math.max(files.length, 1)));
    out = files.map((f) => {
      const content = readFileSync(path.join(dir, f), 'utf8').trim();
      const budget = f === 'design-decisions.md' ? Math.max(perFileChars, 650) : perFileChars;
      return `<!-- ${MEMORY_DIR}/${f} (özet) -->\n${summarizeMarkdownFile(content, { maxLines: maxLinesPerFile, maxChars: budget })}\n`;
    }).join('\n');
  } else {
    out = files.map((f) => `<!-- ${MEMORY_DIR}/${f} -->\n${readFileSync(path.join(dir, f), 'utf8').trim()}\n`).join('\n');
  }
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

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isMeaningfulValue(raw) {
  const v = String(raw || '').trim();
  if (!v) return false;
  if (VALID_DEFER_RE.test(v)) return true;
  if (JUNK_VALUE_RE.test(v)) return false;
  return v.length >= 2;
}

/**
 * Saf işlev. brand-context.md içindeki "- Alan: değer" satırlarından (TR veya EN)
 * boş kalan veya çöp yer tutucu (-, —, ..., TBD, N/A) içeren marka değerlendirmesi alanlarını bulur.
 * "doğrulanmalı" ve "to-verify" geçerli kabul edilir.
 */
export function missingBrandFields(md) {
  return BRAND_FIELD_PATTERNS.filter(({ aliases }) => {
    const alt = aliases.map(escapeRe).join('|');
    const re = new RegExp(`^-\\s*(?:${alt})[^:\\n]*:[ \\t]*(.*)$`, 'gmi');
    let match;
    while ((match = re.exec(md)) !== null) {
      if (isMeaningfulValue(match[1])) return false;
    }
    return true;
  }).map(({ label }) => label);
}

/** Hafızanın eksiksizliğini denetler: 8 dosya var ve dolu mu, marka değerlendirmesi doldurulmuş mu. */
export function checkMemory(root) {
  const dir = memDir(root);
  const errors = [];
  if (!existsSync(dir)) return { ok: false, errors: [`hafıza dizini yok: ${dir}`] };
  for (const f of ALL_MEMORY_FILES) {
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
      const out = readMemory(project, { summary: rest.includes('--summary') });
      console.log(out ?? `Hafıza yok: ${path.join(project, MEMORY_DIR)}`);
    } else if (cmd === 'check') {
      const r = checkMemory(project);
      console.log(r.ok ? `Hafıza tam: ${ALL_MEMORY_FILES.length}/${ALL_MEMORY_FILES.length} dosya dolu, marka değerlendirmesi tamam.` : r.errors.map((e) => `- ${e}`).join('\n'));
      process.exit(r.ok ? 0 : 1);
    } else if (cmd === 'feedback') {
      const e = recordFeedback(project, {
        outcome: arg('--outcome', rest), subject: arg('--subject', rest), reason: arg('--reason', rest),
        evidence: (arg('--evidence', rest) || '').split(',').map((s) => s.trim()).filter(Boolean),
        metric: arg('--metric', rest) || '', concept: arg('--concept', rest) || null, conceptLookup: findConcept,
      });
      console.log(`Kaydedildi: ${OUTCOME_TR[e.outcome]} — ${e.subject}`);
    } else {
      console.error('Kullanım: memory.mjs <init|read|check|feedback> --project <kök> [--force-root] [--summary]');
      process.exit(64);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
