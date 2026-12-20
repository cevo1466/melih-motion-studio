import { existsSync } from 'node:fs';
import { access, readdir, readFile } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import * as path from 'node:path';
import { loadRoles } from './agents.js';
import { detectSkillHooks, gitVersion } from './fetch.js';
import { parseFrontmatter } from './frontmatter.js';
import { digestOfHashes, exists, hashTree, isWithin, readUtf8Strict, sha256 } from './fsutil.js';
import { JOURNAL_FILE } from './journal.js';
import { MAIN_SKILL, PACKAGE_ROOT, TOOLS, loadManifest, selectSkills, validateManifest } from './manifest.js';
import { BEGIN, END, analyzeRuleFile, detectEol, renderBlock } from './rules.js';
import { hydrateState, readState } from './state.js';
import { resolveTargets, vendorSkillDir } from './targets.js';
import { findCoverage, journalPath } from './install.js';

async function readSkillMeta(dir) {
  try {
    const { data } = parseFrontmatter(await readFile(path.join(dir, 'SKILL.md'), 'utf8'));
    return { name: data.name ?? null, hooks: detectSkillHooks(data) };
  } catch {
    return { name: null, hooks: [] };
  }
}

async function nameOf(dir) {
  return (await readSkillMeta(dir)).name;
}

async function hasBinary(bin, env = process.env) {
  const pathEnv = env.PATH || '';
  const exts = process.platform === 'win32' ? ['', '.exe', '.cmd', '.bat'] : [''];
  for (const dir of pathEnv.split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) {
      const candidate = path.join(dir, bin + ext);
      try {
        await access(candidate, fsConstants.X_OK);
        return true;
      } catch {}
    }
  }
  return false;
}

/**
 * Inspect the non-MMS portion of a global rule file for likely client/project/server-specific
 * leakage (IPv4 addresses, SSH/server configs, or project repo paths). Purely advisory.
 */
function detectGlobalRuleLeakage(text) {
  if (!text) return [];
  let userText = text;
  const bIdx = userText.indexOf(BEGIN);
  const eIdx = userText.indexOf(END);
  if (bIdx !== -1 && eIdx !== -1 && eIdx > bIdx) {
    userText = userText.slice(0, bIdx) + userText.slice(eIdx + END.length);
  }
  const hints = [];
  const ipv4s = [...userText.matchAll(/\b((?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d))\b/g)]
    .map((m) => m[1])
    .filter((ip) => ip !== '127.0.0.1' && ip !== '0.0.0.0');
  if (ipv4s.length) hints.push(`IPv4 adresi (${ipv4s[0]})`);
  if (/\bssh\s+[a-z0-9._-]+@[a-z0-9.-]+/i.test(userText) || /\b(?:sunucu|server|vps|ssh|prod(?:uction)?\s+host)\s*[:=]\s*\S+/i.test(userText)) {
    hints.push('sunucu/SSH bilgisi');
  }
  if (/\/(?:home|Users)\/[^\s'"]+\/(?:Desktop|Projects|repos|work|code|src)\/[^\s'"]+/.test(userText)) {
    hints.push('proje repo dosya yolu');
  }
  return hints;
}

async function checkInstalledPathsIntegrity(mainDir, target) {
  const file = path.join(mainDir, 'references', 'installed-paths.md');
  if (!(await exists(file))) return ['references/installed-paths.md eksik'];
  const text = await readFile(file, 'utf8').catch(() => '');
  const broken = [];
  for (const m of text.matchAll(/^\|\s*([^|]+?)\s*\|\s*`([^`]+)`\s*\|/gm)) {
    const skill = m[1].trim();
    const p = m[2].trim();
    if (skill === 'Skill') continue;
    const abs = path.isAbsolute(p) ? p : target.projectRoot ? path.resolve(target.projectRoot, p) : path.resolve(p);
    if (!existsSync(abs)) broken.push(`${skill} → ${p}`);
  }
  return broken;
}

async function findStaleArtifacts(dirs, jPath) {
  const stale = [];
  if (existsSync(jPath)) stale.push(JOURNAL_FILE);
  for (const d of dirs) {
    const entries = await readdir(d).catch(() => []);
    for (const e of entries) {
      if (/\.mms-tmp-\d+/.test(e) || /\.mms-old-\d+/.test(e)) stale.push(path.join(d, e));
    }
  }
  return stale;
}

function toolDisplayName(tool) {
  if (tool === 'claude') return 'Claude Code';
  if (tool === 'codex') return 'Codex';
  if (tool === 'antigravity') return 'Antigravity / Gemini CLI';
  return tool;
}

/** Check every installed part per tool. Separates file checks from observed session behaviour. */
export async function runDoctor({ scope = 'global', agents = ['claude', 'codex'], cwd = process.cwd(), env = process.env, home, manifestPath, packageRoot = PACKAGE_ROOT }) {
  const manifest = loadManifest(manifestPath);
  const manifestErrors = validateManifest(manifest);
  const targets = resolveTargets({ scope, agents, cwd, env, home });
  const peers = Object.fromEntries(resolveTargets({ scope, agents: TOOLS, cwd, env, home }).map((x) => [x.tool, x]));
  const template = await readFile(path.join(packageRoot, 'templates', 'default-workflow.md'), 'utf8');
  const roles = await loadRoles(path.join(packageRoot, 'roles'));

  const environment = {
    git: await gitVersion().catch(() => null),
    binaries: {
      claude: await hasBinary('claude', env),
      codex: await hasBinary('codex', env),
      antigravity: (await hasBinary('agy', env)) || (await hasBinary('gemini', env)),
    },
  };

  const report = { ok: manifestErrors.length === 0, scope, manifestErrors, environment, targets: [] };
  if (!environment.git) report.ok = false;

  const allManifestSkillNames = new Set(selectSkills(manifest, { withReact: true }).map((s) => s.name));

  for (const t of targets) {
    const state = hydrateState(await readState(t.stateFile), t);
    const specs = selectSkills(manifest, { withReact: !!state?.withReact });
    const tr = {
      tool: t.tool,
      configRoot: t.configRoot,
      ruleFile: t.ruleFile,
      vendorDir: t.vendorDir,
      capabilities: t.capabilities,
      installed: !!state,
      rule: null,
      main: null,
      skills: [],
      agents: [],
      isolation: { topLevelDuplicates: [], topLevelHooks: {} },
      problems: [],
      warnings: [],
    };
    report.targets.push(tr);

    // 1. Rule block + coverage (works even when state.rule.covered wasn't pre-set)
    let text = null;
    try {
      text = await readUtf8Strict(t.ruleFile);
    } catch {
      tr.rule = 'not-utf8';
    }
    const expected = renderBlock(template, t.skillMdPath, text ? detectEol(text) : '\n');
    const recSha = state?.rule && !state.rule.covered && path.resolve(state.rule.file) === path.resolve(t.ruleFile) ? state.rule.blockSha : null;
    if (!tr.rule) tr.rule = text === null ? 'missing-file' : analyzeRuleFile(text, expected, recSha).status;
    if (tr.rule !== 'current') {
      if (await findCoverage(t, peers, template, text)) tr.rule = 'covered';
    }
    if (state?.rule && !state.rule.covered && path.resolve(state.rule.file) !== path.resolve(t.ruleFile)) {
      tr.problems.push(`Etkin kural dosyası değişti: blok ${state.rule.file} içinde, etkin dosya ${t.ruleFile}. "update" çalıştırın.`);
    }
    if (tr.rule !== 'current' && tr.rule !== 'covered') tr.problems.push(`Kural bloğu: ${tr.rule}`);

    // 2. Global rule hygiene warning (non-blocking)
    if (scope === 'global' && text) {
      const leakage = detectGlobalRuleLeakage(text);
      if (leakage.length) {
        tr.warnings.push(
          `Global kural dosyasında (${t.ruleFile}) proje/müşteri/sunucuya özgü ifade tespit edildi (${leakage.join(', ')}); bunları proje düzeyindeki kural dosyasına taşımanız önerilir.`,
        );
      }
    }

    // 3. Main skill + installed-paths.md link integrity
    const mainDir = path.join(t.skillsDir, MAIN_SKILL);
    const mainRec = state?.skills?.[MAIN_SKILL];
    if ((await nameOf(mainDir)) !== MAIN_SKILL) tr.main = 'missing';
    else if (mainRec && digestOfHashes(await hashTree(mainDir)) !== mainRec.digest) tr.main = 'modified';
    else tr.main = mainRec ? 'ok' : 'foreign';
    if (tr.main !== 'ok') tr.problems.push(`Ana skill: ${tr.main}`);
    else {
      const broken = await checkInstalledPathsIntegrity(mainDir, t);
      if (broken.length) tr.problems.push(`installed-paths.md kırık bağlantılar: ${broken.slice(0, 3).join(', ')}`);
    }

    // 4. Dependencies (verify treeDigest against manifest in vendorDir)
    const vendorRoot = path.resolve(t.vendorDir);
    for (const s of specs) {
      const rec = state?.skills?.[s.name];
      const expectedSha = s.variants[t.tool].contentSha256;
      const expectedVendor = vendorSkillDir(t.vendorDir, s, t.tool);
      const targetDir = rec?.dir && isWithin(path.resolve(rec.dir), vendorRoot) ? rec.dir : expectedVendor;
      let status;
      if (rec?.dir && isWithin(path.resolve(rec.dir), path.resolve(t.skillsDir))) {
        // Legacy v1 top-level installation
        if (!(await exists(rec.dir)) || (await nameOf(rec.dir)) !== s.name) status = 'missing';
        else {
          const digest = digestOfHashes(await hashTree(rec.dir));
          status = digest === expectedSha ? 'ok-legacy-top-level' : 'modified';
          if (status === 'ok-legacy-top-level') {
            tr.warnings.push(`${s.name}: v1 üst-dizin kurulumunda duruyor; izole vendor kütüphanesine geçmek için "update" çalıştırın.`);
          }
        }
      } else if (!(await exists(targetDir))) {
        status = 'missing';
      } else {
        const nm = await nameOf(targetDir);
        const digest = digestOfHashes(await hashTree(targetDir));
        if (nm !== s.name || digest !== expectedSha) status = 'vendor-corrupted';
        else status = 'ok-vendor';
      }
      tr.skills.push({ name: s.name, status, dir: targetDir });
      if (['missing', 'modified', 'vendor-corrupted', 'foreign-unverified'].includes(status)) {
        tr.problems.push(`Skill ${s.name}: ${status}`);
      }
    }

    // 5. Isolation audit: top-level duplicates (trigger collision) & top-level hooks:
    const topEntries = await readdir(t.skillsDir).catch(() => []);
    for (const entry of topEntries.sort()) {
      if (entry === MAIN_SKILL || entry.startsWith('.')) continue;
      const entryDir = path.join(t.skillsDir, entry);
      const meta = await readSkillMeta(entryDir);
      if (!meta.name) continue;
      if (allManifestSkillNames.has(entry) || allManifestSkillNames.has(meta.name)) {
        tr.isolation.topLevelDuplicates.push(entry);
        tr.warnings.push(
          `Tetikleme çakışması riski: "${entry}" skill'i üst dizinde (${entryDir}) de bulunuyor; vendor kütüphanesinde izole olduğu için üst kopyayı kaldırmanız önerilir.`,
        );
      }
      if (meta.hooks.length) {
        tr.isolation.topLevelHooks[entry] = meta.hooks;
        tr.warnings.push(
          `Üst-dizin hook uyarısı: "${entry}" (${entryDir}) frontmatter içinde hooks (${meta.hooks.join(', ')}) tanımlıyor.`,
        );
      }
    }

    // 6. Roles
    for (const r of roles) {
      const file = path.join(t.agentsDir, r.name + t.agentExt);
      const rec = state?.agents?.[r.name];
      const cur = await readFile(file, 'utf8').catch(() => null);
      const status = cur === null ? 'missing' : rec && sha256(cur) === rec.sha ? 'ok' : 'modified';
      tr.agents.push({ name: r.name, file, status });
      if (status !== 'ok') tr.problems.push(`Rol ${r.name}: ${status}`);
    }

    // 7. Stale journals or temp entries
    const stale = await findStaleArtifacts([t.configRoot, t.skillsDir, t.agentsDir, t.vendorDir], journalPath(t));
    if (stale.length) {
      tr.warnings.push(`Artık günlük/geçici dosya tespit edildi (${stale.length} adet): ${stale.slice(0, 3).join(', ')}`);
    }

    tr.counts = {
      skills: (tr.main === 'ok' ? 1 : 0) + tr.skills.filter((s) => s.status.startsWith('ok')).length,
      agents: tr.agents.filter((a) => a.status === 'ok').length,
    };
    if (tr.problems.length) report.ok = false;
  }
  return report;
}

export function formatDoctor(r) {
  const L = [];
  if (r.manifestErrors?.length) {
    L.push('! Manifest hataları:');
    for (const e of r.manifestErrors) L.push(`  - ${e}`);
  }
  if (r.environment) {
    L.push(`Ortam: git=${r.environment.git || 'YOK'}, claude=${r.environment.binaries.claude ? 'var' : 'yok'}, codex=${r.environment.binaries.codex ? 'var' : 'yok'}, antigravity=${r.environment.binaries.antigravity ? 'var' : 'yok'}`);
  }
  for (const t of r.targets) {
    L.push(`\n[${toolDisplayName(t.tool)}] ${t.installed ? '' : '(kurulum kaydı yok) '}`);
    L.push(`  Etkin kural dosyası : ${t.ruleFile}`);
    L.push(`  Kural bloğu         : ${t.rule}${t.rule === 'current' ? ' (tekil ve güncel)' : t.rule === 'covered' ? ' (diğer aracın bloğu bu araca da görünüyor)' : ''}`);
    L.push(`  Vendor kütüphanesi  : ${t.vendorDir}`);
    L.push(`  Platform yetenekleri: nativeRoleFiles=${t.capabilities.nativeRoleFiles}, runtimeSubagents=${t.capabilities.runtimeSubagents}, skillAutoDiscovery=${t.capabilities.skillAutoDiscovery}`);
    L.push(`  Ana skill           : ${t.main}`);
    for (const s of t.skills) L.push(`  Skill ${s.name.padEnd(30)}: ${s.status}`);
    for (const a of t.agents) L.push(`  Rol ${a.name.padEnd(32)}: ${a.status} (${a.file})`);
    L.push(`  Toplam              : ${t.counts.skills} skill, ${t.counts.agents} rol`);
    for (const w of t.warnings) L.push(`  ~ Uyarı: ${w}`);
    for (const p of t.problems) L.push(`  ! ${p}`);
  }
  L.push('\nKurulu dosyalar ile gerçek oturum davranışı ayrıdır:');
  L.push('  - Bu komut yalnızca dosyaları denetler. Ajanların gerçekten başlatıldığını doğrulamaz.');
  L.push('  - Gerçek oturum testi: npm run test:e2e:paid (ücretli, açık onay gerektirir).');
  L.push('  - Yerel talimatlar, kullanıcının o görevdeki istisnaları, izin modları veya alt ajan desteği olmayan ortamlar kuralın uygulanmasını engelleyebilir.');
  L.push(`\nSonuç: ${r.ok ? 'SORUN YOK' : 'EKSİK/ÇAKIŞAN PARÇALAR VAR'}`);
  return L.join('\n');
}
