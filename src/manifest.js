import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TOOLS = ['claude', 'codex', 'antigravity'];
export const REQUIRED_SKILLS = [
  'find-skills',
  'ui-ux-pro-max',
  'design-taste-frontend',
  'unslop',
  'using-superpowers',
  'impeccable',
  'gsap-core',
  'gsap-scrolltrigger',
  'gsap-timeline',
  'gsap-performance',
  'gsap-plugins',
  'gsap-utils',
  'gsap-frameworks',
  'gsap-framer-scroll-animation',
  'hallmark',
  'emil-design-eng',
  'animate',
  'choreograph',
  'animation-performance',
  'interrupt-ui',
  'review-animations',
];
export const MAIN_SKILL = 'melih-motion-studio';
export const ROLES = ['design-director', 'motion-director'];

/**
 * @typedef {{path: string, contentSha256: string}} Variant
 * @typedef {{name: string, repo: string, ref: string, license: string, variants: {claude: Variant, codex: Variant, antigravity: Variant}}} SkillSpec
 */

export function loadManifest(p) {
  const file = p || process.env.MMS_MANIFEST || path.join(PACKAGE_ROOT, 'skills.manifest.json');
  return JSON.parse(readFileSync(file, 'utf8'));
}

function normalize(source, skill) {
  let variants;
  if (skill.variants) {
    variants = {
      claude: skill.variants.claude,
      codex: skill.variants.codex,
      antigravity: skill.variants.antigravity || skill.variants.codex,
    };
  } else {
    const shared = { path: skill.path, contentSha256: skill.contentSha256 };
    variants = { claude: shared, codex: shared, antigravity: shared };
  }
  return { name: skill.name, repo: source.repo, ref: source.ref, license: source.license, variants };
}

function flatten(groups) {
  const out = [];
  for (const source of groups || []) for (const skill of source.skills || []) out.push(normalize(source, skill));
  return out;
}

/** @returns {SkillSpec[]} */
export function selectSkills(m, { withReact = false } = {}) {
  const list = flatten(m.sources);
  if (withReact) list.push(...flatten(m.optional?.react));
  return list;
}

export function validateManifest(m) {
  const errors = [];
  if (m?.schemaVersion !== 1) errors.push('schemaVersion 1 olmalı');
  const all = [...flatten(m?.sources), ...flatten(m?.optional?.react)];
  const groups = [...(m?.sources || []), ...(m?.optional?.react || [])];
  for (const g of groups) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(g.repo || '')) errors.push(`geçersiz repo: ${g.repo}`);
    if (!/^[0-9a-f]{40}$/.test(g.ref || '')) errors.push(`${g.repo}: ref 40 karakterlik commit SHA olmalı`);
    if (!g.license) errors.push(`${g.repo}: license eksik`);
  }
  const seen = new Set();
  for (const s of all) {
    if (seen.has(s.name)) errors.push(`yinelenen skill: ${s.name}`);
    seen.add(s.name);
    for (const tool of TOOLS) {
      const v = s.variants?.[tool];
      if (!v?.path) errors.push(`${s.name}: ${tool} yolu eksik`);
      else if (v.path.startsWith('/') || v.path.split('/').includes('..')) errors.push(`${s.name}: güvensiz yol ${v.path}`);
      if (!/^[0-9a-f]{64}$/.test(v?.contentSha256 || '')) errors.push(`${s.name}: ${tool} contentSha256 eksik`);
    }
  }
  const required = flatten(m?.sources).map((s) => s.name);
  const missing = REQUIRED_SKILLS.filter((n) => !required.includes(n));
  const extra = required.filter((n) => !REQUIRED_SKILLS.includes(n));
  if (missing.length) errors.push(`zorunlu skill eksik: ${missing.join(', ')}`);
  if (extra.length) errors.push(`zorunlu listede beklenmeyen skill: ${extra.join(', ')}`);
  if (JSON.stringify(m?.roles) !== JSON.stringify(ROLES)) errors.push('roles listesi design-director, motion-director olmalı');
  return errors;
}
