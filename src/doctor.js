import { readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { loadRoles, renderAgent } from './agents.js';
import { parseFrontmatter } from './frontmatter.js';
import { digestOfHashes, exists, hashTree, readUtf8Strict, sha256 } from './fsutil.js';
import { MAIN_SKILL, PACKAGE_ROOT, loadManifest, selectSkills } from './manifest.js';
import { analyzeRuleFile, detectEol, renderBlock } from './rules.js';
import { readState, rebaseState } from './state.js';
import { resolveTargets } from './targets.js';
import { findCoverage } from './install.js';

async function nameOf(dir) {
  try {
    return parseFrontmatter(await readFile(path.join(dir, 'SKILL.md'), 'utf8')).data.name ?? null;
  } catch {
    return null;
  }
}

/** Check every installed part per tool. Separates file checks from observed session behaviour. */
export async function runDoctor({ scope = 'global', agents = ['claude', 'codex'], cwd = process.cwd(), env = process.env, home, manifestPath, packageRoot = PACKAGE_ROOT }) {
  const manifest = loadManifest(manifestPath);
  const targets = resolveTargets({ scope, agents, cwd, env, home });
  const template = await readFile(path.join(packageRoot, 'templates', 'default-workflow.md'), 'utf8');
  const roles = await loadRoles(path.join(packageRoot, 'roles'));
  const report = { ok: true, scope, targets: [] };
  for (const t of targets) {
    const state = rebaseState(await readState(t.stateFile), t);
    const specs = selectSkills(manifest, { withReact: !!state?.withReact });
    const tr = { tool: t.tool, configRoot: t.configRoot, ruleFile: t.ruleFile, installed: !!state, rule: null, main: null, skills: [], agents: [], problems: [] };
    report.targets.push(tr);
    // Rule
    let text = null;
    try {
      text = await readUtf8Strict(t.ruleFile);
    } catch {
      tr.rule = 'not-utf8';
    }
    const expected = renderBlock(template, t.skillMdPath, text ? detectEol(text) : '\n');
    const recSha = state?.rule && !state.rule.covered && path.resolve(state.rule.file) === path.resolve(t.ruleFile) ? state.rule.blockSha : null;
    if (!tr.rule) tr.rule = text === null ? 'missing-file' : analyzeRuleFile(text, expected, recSha).status;
    if (state?.rule?.covered) {
      const peers = Object.fromEntries(resolveTargets({ scope, agents: ['claude', 'codex'], cwd, env, home }).map((x) => [x.tool, x]));
      if (await findCoverage(t, peers, template, text)) tr.rule = 'covered';
    }
    if (state?.rule && !state.rule.covered && path.resolve(state.rule.file) !== path.resolve(t.ruleFile)) tr.problems.push(`Etkin kural dosyası değişti: blok ${state.rule.file} içinde, etkin dosya ${t.ruleFile}. "update" çalıştırın.`);
    if (tr.rule !== 'current' && tr.rule !== 'covered') tr.problems.push(`Kural bloğu: ${tr.rule}`);
    // Main skill
    const mainDir = path.join(t.skillsDir, MAIN_SKILL);
    const mainRec = state?.skills?.[MAIN_SKILL];
    if ((await nameOf(mainDir)) !== MAIN_SKILL) tr.main = 'missing';
    else if (mainRec && digestOfHashes(await hashTree(mainDir)) !== mainRec.digest) tr.main = 'modified';
    else tr.main = mainRec ? 'ok' : 'foreign';
    if (tr.main !== 'ok') tr.problems.push(`Ana skill: ${tr.main}`);
    // Dependencies
    for (const s of specs) {
      const rec = state?.skills?.[s.name];
      const dest = path.join(t.skillsDir, s.name);
      let status;
      if (rec?.status === 'pinned') {
        status = (await nameOf(rec.pinned)) === s.name ? 'foreign-pinned' : 'missing';
      } else if ((await nameOf(dest)) !== s.name) status = 'missing';
      else {
        const digest = digestOfHashes(await hashTree(dest));
        if (rec?.owner === 'mms') status = digest === rec.digest ? 'ok-mms' : 'modified';
        else status = digest === s.variants[t.tool].contentSha256 ? 'ok-foreign' : 'foreign-unverified';
      }
      tr.skills.push({ name: s.name, status });
      if (['missing', 'modified', 'foreign-unverified'].includes(status)) tr.problems.push(`Skill ${s.name}: ${status}`);
    }
    // Roles
    for (const r of roles) {
      const file = path.join(t.agentsDir, r.name + t.agentExt);
      const rec = state?.agents?.[r.name];
      const cur = await readFile(file, 'utf8').catch(() => null);
      const status = cur === null ? 'missing' : rec && sha256(cur) === rec.sha ? 'ok' : 'modified';
      tr.agents.push({ name: r.name, file, status });
      if (status !== 'ok') tr.problems.push(`Rol ${r.name}: ${status}`);
    }
    tr.counts = { skills: (tr.main === 'ok' ? 1 : 0) + tr.skills.filter((s) => s.status.startsWith('ok') || s.status === 'foreign-pinned').length, agents: tr.agents.filter((a) => a.status === 'ok').length };
    if (tr.problems.length) report.ok = false;
  }
  return report;
}

export function formatDoctor(r) {
  const L = [];
  for (const t of r.targets) {
    L.push(`\n[${t.tool === 'claude' ? 'Claude Code' : 'Codex'}] ${t.installed ? '' : '(kurulum kaydı yok) '}`);
    L.push(`  Etkin kural dosyası : ${t.ruleFile}`);
    L.push(`  Kural bloğu         : ${t.rule}${t.rule === 'current' ? ' (tekil ve güncel)' : t.rule === 'covered' ? ' (diğer aracın bloğu bu araca da görünüyor)' : ''}`);
    L.push(`  Ana skill           : ${t.main}`);
    for (const s of t.skills) L.push(`  Skill ${s.name.padEnd(30)}: ${s.status}`);
    for (const a of t.agents) L.push(`  Rol ${a.name.padEnd(32)}: ${a.status} (${a.file})`);
    L.push(`  Toplam              : ${t.counts.skills} skill, ${t.counts.agents} rol`);
    for (const p of t.problems) L.push(`  ! ${p}`);
  }
  L.push('\nKurulu dosyalar ile gerçek oturum davranışı ayrıdır:');
  L.push('  - Bu komut yalnızca dosyaları denetler. Ajanların gerçekten başlatıldığını doğrulamaz.');
  L.push('  - Gerçek oturum testi: npm run test:e2e:paid (ücretli, açık onay gerektirir).');
  L.push('  - Yerel talimatlar, kullanıcının o görevdeki istisnaları, izin modları veya alt ajan desteği olmayan ortamlar kuralın uygulanmasını engelleyebilir.');
  L.push(`\nSonuç: ${r.ok ? 'SORUN YOK' : 'EKSİK/ÇAKIŞAN PARÇALAR VAR'}`);
  return L.join('\n');
}
