import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, mkdtemp, readFile, rename, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { loadRoles, renderAgent } from './agents.js';
import { fetchSkills } from './fetch.js';
import { parseFrontmatter } from './frontmatter.js';
import { NotUtf8Error, atomicWriteFile, backupFile, cleanupStaleTemps, digestOfHashes, exists, hashTree, installDirAtomic, readUtf8Strict, sha256 } from './fsutil.js';
import { JOURNAL_FILE, Transaction, recoverJournal } from './journal.js';
import { acquireLocks } from './lock.js';
import { MAIN_SKILL, PACKAGE_ROOT, loadManifest, selectSkills, validateManifest } from './manifest.js';
import { analyzeRuleFile, detectEol, insertBlock, removeBlockRange, removeInserted, renderBlock, replaceBlock } from './rules.js';
import { emptyState, readState, rebaseState, writeState } from './state.js';
import { resolveTargets } from './targets.js';

export function packageVersion(packageRoot = PACKAGE_ROOT) {
  return JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
}

export function journalPath(t) {
  return path.join(t.configRoot, JOURNAL_FILE);
}

async function readTextOrEmpty(p) {
  try {
    return await readFile(p, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function skillName(dir) {
  try {
    return parseFrontmatter(await readFile(path.join(dir, 'SKILL.md'), 'utf8')).data.name ?? null;
  } catch {
    return null;
  }
}

/** Relative links in SKILL.md that point to missing files (compatibility check). */
async function brokenLinks(dir) {
  let text;
  try {
    text = await readFile(path.join(dir, 'SKILL.md'), 'utf8');
  } catch {
    return ['SKILL.md'];
  }
  const out = [];
  for (const m of text.matchAll(/\]\(([^)#\s]+)\)/g)) {
    const l = m[1];
    if (/^[a-z]+:/i.test(l) || l.startsWith('/')) continue;
    if (!existsSync(path.resolve(dir, l))) out.push(l);
  }
  return out;
}

/**
 * Classify an existing skill directory we did not install.
 * @returns {Promise<'absent'|'foreign-identical'|'foreign-different'|'foreign-incompatible'>}
 */
export async function classifyExisting(dir, name, expectedDigest) {
  if (!(await exists(dir))) return 'absent';
  const n = await skillName(dir);
  if (n !== name) return 'foreign-incompatible';
  if ((await brokenLinks(dir)).length) return 'foreign-incompatible';
  const digest = digestOfHashes(await hashTree(dir));
  return digest === expectedDigest ? 'foreign-identical' : 'foreign-different';
}

const ref7 = (ref) => ref.slice(0, 7);

function newTargetReport(t) {
  return {
    tool: t.tool,
    scope: t.scope,
    ruleFile: t.ruleFile,
    skillsDir: t.skillsDir,
    agentsDir: t.agentsDir,
    skills: { installed: [], upgraded: [], unchanged: [], foreignIdentical: [], pinned: [], conflict: [], missing: [] },
    main: null,
    agents: { installed: [], upgraded: [], unchanged: [], conflict: [] },
    rule: { status: null, action: 'none' },
    backups: [],
    warnings: [],
    counts: { skills: 0, agents: 0 },
  };
}

/** Decide what to do for one dependency in one target (no writes). */
async function planDep(t, spec, state) {
  const variant = spec.variants[t.tool];
  const dest = path.join(t.skillsDir, spec.name);
  const pinned = path.join(t.pinnedDir, `${spec.name}@${ref7(spec.ref)}`);
  const rec = state?.skills?.[spec.name];
  if (rec?.owner === 'mms') {
    if (!(await exists(dest))) return { action: 'install', dest, variant };
    const disk = digestOfHashes(await hashTree(dest));
    if (disk !== rec.digest) return { action: 'pin', dest, pinned, variant, why: 'modified' };
    if (disk === variant.contentSha256) return { action: 'unchanged', dest, variant };
    return { action: 'upgrade', dest, variant };
  }
  const cls = await classifyExisting(dest, spec.name, variant.contentSha256);
  if (cls === 'absent') return { action: 'install', dest, variant };
  if (cls === 'foreign-identical') return { action: 'foreign-identical', dest, variant };
  return { action: 'pin', dest, pinned, variant, why: cls };
}

function skillTable(rows) {
  return rows.map((r) => `| ${r.name} | \`${r.path}\` | ${r.source} |`).join('\n');
}

/**
 * Install or update the main skill, its 14 (+1) dependencies and two roles for each selected tool,
 * then activate the managed rule block. All writes are journaled and rolled back on failure.
 */
export async function runInstall(opts) {
  const {
    mode = 'install',
    scope = 'global',
    agents = ['claude', 'codex'],
    cwd = process.cwd(),
    env = process.env,
    home,
    dryRun = false,
    rules = true,
    withReact = false,
    manifestPath,
    gitBase,
    cacheDir,
    packageRoot = PACKAGE_ROOT,
    log = () => {},
    faultInjection = env.MMS_FAULT_INJECTION,
  } = opts;
  const manifest = loadManifest(manifestPath);
  const problems = validateManifest(manifest);
  if (problems.length) throw new Error(`Manifest geçersiz:\n- ${problems.join('\n- ')}`);
  const specs = selectSkills(manifest, { withReact });
  const targets = resolveTargets({ scope, agents, cwd, env, home });
  const peers = Object.fromEntries(resolveTargets({ scope, agents: ['claude', 'codex'], cwd, env, home }).map((x) => [x.tool, x]));
  const version = packageVersion(packageRoot);
  const template = await readFile(path.join(packageRoot, 'templates', 'default-workflow.md'), 'utf8');
  const pathsTemplate = await readFile(path.join(packageRoot, 'templates', 'installed-paths.md'), 'utf8');
  const roles = await loadRoles(path.join(packageRoot, 'roles'));
  const report = { ok: false, mode, scope, dryRun, version, targets: [], plannedOps: [], recovered: [] };
  const op = (s) => report.plannedOps.push(s);

  const release = dryRun ? async () => {} : await acquireLocks(targets.flatMap((t) => [t.configRoot, t.skillsDir]));
  const txs = [];
  try {
    if (!dryRun) {
      for (const t of targets) {
        if (await recoverJournal(journalPath(t))) report.recovered.push(t.tool);
        for (const d of [t.skillsDir, t.agentsDir, t.pinnedDir, t.configRoot]) await cleanupStaleTemps(d);
      }
    }

    // 1. Plan every target before touching anything.
    const plans = [];
    for (const t of targets) {
      const state = rebaseState(await readState(t.stateFile), t);
      const tr = newTargetReport(t);
      const deps = [];
      for (const spec of specs) deps.push({ spec, ...(await planDep(t, spec, state)) });
      plans.push({ t, state, tr, deps });
      report.targets.push(tr);
    }

    // 2. Fetch only what has to be copied (nothing in dry-run).
    const needed = new Map();
    for (const { t, deps } of plans) for (const d of deps) if (['install', 'upgrade', 'pin'].includes(d.action)) {
      if (d.action === 'pin' && (await exists(d.pinned))) continue;
      if (!needed.has(d.spec.name)) needed.set(d.spec.name, { spec: d.spec, tools: new Set() });
      needed.get(d.spec.name).tools.add(t.tool);
    }
    let fetched = new Map();
    if (!dryRun && needed.size) {
      const tools = [...new Set([...needed.values()].flatMap((n) => [...n.tools]))];
      fetched = await fetchSkills([...needed.values()].map((n) => n.spec), { tools, gitBase, cacheDir, log });
    }

    // 3. Apply per target inside a journaled transaction.
    // Codex first: Claude's rule may be covered by the AGENTS.md block Codex writes in this run.
    const ordered = [...plans].sort((a, b) => (a.t.tool === b.t.tool ? 0 : a.t.tool === 'codex' ? -1 : 1));
    for (const { t, state: prevState, tr, deps } of ordered) {
      const tx = dryRun ? null : new Transaction(journalPath(t));
      if (tx) txs.push(tx);
      const state = prevState ? structuredClone(prevState) : emptyState(t, version, withReact);
      state.root = t.projectRoot;
      state.packageVersion = version;
      state.withReact = withReact;
      const allowedRoots = t.allowedRoots;
      const resolvedPaths = {};
      const tableRows = [];
      let blocked = false;

      for (const d of deps) {
        const { spec } = d;
        const src = fetched.get(spec.name)?.[t.tool];
        if (d.action === 'install' || d.action === 'upgrade') {
          op(`${d.action === 'install' ? 'kur' : 'güncelle'} ${d.dest}`);
          if (!dryRun) {
            if (d.action === 'upgrade') {
              const aside = path.join(path.dirname(d.dest), `.${spec.name}.mms-old-${process.pid}`);
              tx.movedAside(d.dest, aside);
              await rename(d.dest, aside);
            }
            await createDirTx(tx, src, d.dest, allowedRoots);
            state.skills[spec.name] = { owner: 'mms', ref: spec.ref, dir: d.dest, digest: d.variant.contentSha256 };
          }
          tr.skills[d.action === 'install' ? 'installed' : 'upgraded'].push(spec.name);
          resolvedPaths[spec.name] = d.dest;
          tableRows.push({ name: spec.name, path: t.displayPath(path.join(d.dest, 'SKILL.md')), source: `${spec.repo}@${ref7(spec.ref)}` });
        } else if (d.action === 'unchanged') {
          tr.skills.unchanged.push(spec.name);
          resolvedPaths[spec.name] = d.dest;
          tableRows.push({ name: spec.name, path: t.displayPath(path.join(d.dest, 'SKILL.md')), source: `${spec.repo}@${ref7(spec.ref)}` });
        } else if (d.action === 'foreign-identical') {
          op(`atla (aynı içerikli mevcut skill) ${d.dest}`);
          tr.skills.foreignIdentical.push(spec.name);
          if (!dryRun) state.skills[spec.name] = { owner: 'foreign', status: 'foreign-identical', ref: spec.ref, dir: d.dest, digest: d.variant.contentSha256 };
          resolvedPaths[spec.name] = d.dest;
          tableRows.push({ name: spec.name, path: t.displayPath(path.join(d.dest, 'SKILL.md')), source: `${spec.repo}@${ref7(spec.ref)} (mevcut, içerik doğrulandı)` });
        } else if (d.action === 'pin') {
          const reason = d.why === 'modified' ? 'kullanıcı değiştirmiş' : d.why === 'foreign-different' ? 'başka sürüm' : 'uyumsuz';
          tr.warnings.push(`${spec.name}: ${d.dest} korunuyor (${reason}); roller sabitlenmiş kopyayı kullanacak.`);
          if (!(await exists(d.pinned))) {
            op(`sabitlenmiş kopya ${d.pinned}`);
            if (!dryRun) {
              await createDirTx(tx, src, d.pinned, allowedRoots);
            }
          }
          if (!dryRun) {
            const prev = state.skills[spec.name];
            state.skills[spec.name] = {
              owner: prev?.owner === 'mms' ? 'mms' : 'foreign',
              status: 'pinned',
              ref: spec.ref,
              dir: d.dest,
              digest: prev?.owner === 'mms' ? prev.digest : undefined,
              pinned: d.pinned,
              pinnedDigest: d.variant.contentSha256,
            };
          }
          tr.skills.pinned.push(spec.name);
          resolvedPaths[spec.name] = d.pinned;
          tableRows.push({ name: spec.name, path: t.displayPath(path.join(d.pinned, 'SKILL.md')), source: `${spec.repo}@${ref7(spec.ref)} (sabitlenmiş kopya; ${t.displayPath(d.dest)} korunuyor)` });
        }
      }
      // Remove gsap-react bookkeeping if react was dropped? Keep files (user may rely on them); just don't advertise.

      // Main skill: stage package copy + generated installed-paths.md
      const mainDest = path.join(t.skillsDir, MAIN_SKILL);
      const roleCtx = {
        skillPaths: Object.fromEntries(Object.entries(resolvedPaths).map(([n, d]) => [n, t.displayPath(path.join(d, 'SKILL.md'))])),
        mmsDir: t.displayPath(mainDest),
      };
      const pathsDoc = pathsTemplate
        .replaceAll('{{TOOL}}', t.tool === 'claude' ? 'Claude Code' : 'Codex')
        .replaceAll('{{SCOPE}}', t.scope === 'global' ? 'kullanıcı (global)' : 'proje')
        .replace('{{SKILL_TABLE}}', skillTable([{ name: MAIN_SKILL, path: t.skillMdPath, source: `melih-motion-studio@${version}` }, ...tableRows]))
        .replace('{{ROLES}}', roles.map((r) => `\`${t.displayPath(path.join(t.agentsDir, r.name + t.agentExt))}\``).join(', '));
      const staging = await mkdtemp(path.join(tmpdir(), 'mms-stage-'));
      const stagedMain = path.join(staging, MAIN_SKILL);
      try {
        await copyForStage(path.join(packageRoot, 'skills', MAIN_SKILL), stagedMain);
        await writeFile(path.join(stagedMain, 'references', 'installed-paths.md'), pathsDoc);
        const newDigest = digestOfHashes(await hashTree(stagedMain));
        const rec = prevState?.skills?.[MAIN_SKILL];
        let mainAction;
        if (!(await exists(mainDest))) mainAction = 'install';
        else if (rec?.owner === 'mms') {
          const disk = digestOfHashes(await hashTree(mainDest));
          mainAction = disk !== rec.digest ? 'conflict' : disk === newDigest ? 'unchanged' : 'upgrade';
        } else mainAction = 'conflict';
        tr.main = mainAction;
        if (mainAction === 'conflict') {
          blocked = true;
          tr.warnings.push(`${mainDest} kurucunun yazdığı halden farklı veya başka kaynaktan; üzerine yazılmadı.`);
        } else if (mainAction !== 'unchanged') {
          op(`${mainAction === 'install' ? 'kur' : 'güncelle'} ${mainDest}`);
          if (!dryRun) {
            if (mainAction === 'upgrade') {
              const aside = path.join(t.skillsDir, `.${MAIN_SKILL}.mms-old-${process.pid}`);
              tx.movedAside(mainDest, aside);
              await rename(mainDest, aside);
            }
            await createDirTx(tx, stagedMain, mainDest, allowedRoots);
          }
        }
        if (!dryRun && mainAction !== 'conflict') state.skills[MAIN_SKILL] = { owner: 'mms', ref: version, dir: mainDest, digest: newDigest };
      } finally {
        await rm(staging, { recursive: true, force: true });
      }

      // Roles
      for (const role of roles) {
        const file = path.join(t.agentsDir, role.name + t.agentExt);
        const content = renderAgent(t.tool, role, roleCtx);
        const newSha = sha256(content);
        const rec = prevState?.agents?.[role.name];
        const st = await lstat(file).catch(() => null);
        const cur = st && st.isFile() ? await readFile(file, 'utf8') : null;
        let action;
        if (!st) action = 'install';
        else if (!st.isFile()) action = 'conflict';
        else if (rec && sha256(cur) === rec.sha) action = sha256(cur) === newSha ? 'unchanged' : 'upgrade';
        else action = 'conflict';
        if (action === 'conflict') {
          blocked = true;
          tr.agents.conflict.push(role.name);
          tr.warnings.push(`${file} kurucunun yazdığı halden farklı veya başka kaynaktan; üzerine yazılmadı.`);
          continue;
        }
        tr.agents[action === 'install' ? 'installed' : action === 'upgrade' ? 'upgraded' : 'unchanged'].push(role.name);
        if (action !== 'unchanged') {
          op(`${action === 'install' ? 'rol yaz' : 'rol güncelle'} ${file}`);
          if (!dryRun) {
            if (action === 'install') {
              if (await lstat(file).catch(() => null)) throw new Error(`${file} beklenmedik şekilde oluştu (eş zamanlı değişiklik); işlem geri alındı.`);
              tx.created(file);
            }
            else {
              // Our own unmodified generated file: keep the old copy only until commit.
              const aside = `${file}.mms-old-${process.pid}`;
              tx.movedAside(file, aside);
              await rename(file, aside);
            }
            await mkdir(path.dirname(file), { recursive: true });
            await atomicWriteFile(file, content, { allowedRoots });
          }
        }
        if (!dryRun) state.agents[role.name] = { file, sha: newSha };
      }

      if (faultInjection === 'before-rule') throw new Error('Test: kural yazılmadan önce yapay kesinti');

      // Verification (real files after apply; predicted in dry-run)
      const missing = [];
      if (!dryRun) {
        for (const spec of specs) {
          const d = resolvedPaths[spec.name];
          if (!d || (await skillName(d)) !== spec.name) missing.push(spec.name);
        }
        if (tr.main !== 'conflict' && (await skillName(mainDest)) !== MAIN_SKILL) missing.push(MAIN_SKILL);
        for (const role of roles) if (!tr.agents.conflict.includes(role.name) && !(await exists(path.join(t.agentsDir, role.name + t.agentExt)))) missing.push(role.name);
      }
      tr.skills.missing = missing;
      tr.counts.skills = Object.keys(resolvedPaths).length + (tr.main !== 'conflict' ? 1 : 0);
      tr.counts.agents = roles.length - tr.agents.conflict.length;
      if (missing.length) blocked = true;

      // Rule block
      await applyRule({ t, tr, state, prevState, template, rules, blocked, dryRun, tx, op, peers });

      if (!dryRun) {
        if (await exists(t.stateFile)) tx.fileReplaced(t.stateFile, await backupStateForTx(t.stateFile));
        else tx.created(t.stateFile);
        await writeState(t.stateFile, state, { allowedRoots: t.allowedRoots });
      }
    }

    for (const tx of txs) await tx.commit();
    for (const tr of report.targets) await cleanupStateBackups(tr);
    report.ok = report.targets.every((tr) => tr.skills.missing.length === 0 && tr.rule.action !== 'blocked' && tr.main !== 'conflict' && tr.agents.conflict.length === 0);
    return report;
  } catch (err) {
    for (const tx of txs.reverse()) if (!tx.done) await tx.rollback().catch((e) => (err.message += `\n${e.message}`));
    throw err;
  } finally {
    await release();
  }
}

const stateBackups = new Set();
async function backupStateForTx(p) {
  const b = await backupFile(p);
  stateBackups.add(b);
  return b;
}
async function cleanupStateBackups() {
  for (const b of stateBackups) await rm(b, { force: true });
  stateBackups.clear();
}

async function createDirTx(tx, src, dest, allowedRoots) {
  if (await exists(dest)) throw new Error(`${dest} beklenmedik şekilde oluştu (eş zamanlı değişiklik); işlem geri alındı.`);
  tx.created(dest);
  await installDirAtomic(src, dest, { allowedRoots });
}

async function copyForStage(src, dest) {
  const { cp } = await import('node:fs/promises');
  await cp(src, dest, { recursive: true, verbatimSymlinks: true });
}

function realOrSelf(p) {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/** Files referenced by `@path` import lines, resolved relative to the importing file. */
function importedFiles(file, text) {
  const out = [];
  for (const m of text.matchAll(/^\s*@(\S+\.md)\s*$/gm)) out.push(path.resolve(path.dirname(file), m[1]));
  return out;
}

/**
 * Is the rule already visible to tool t through a block that belongs to the other tool?
 * Cases: Claude imports AGENTS.md (`@AGENTS.md`), or both tools' instruction files are the same
 * real file (e.g. CLAUDE.md → AGENTS.md symlink). Coverage requires the other tool's block to be
 * the single, current managed block in that file and its main SKILL.md to exist.
 */
export async function findCoverage(t, peers, template, ownText) {
  const other = peers[t.tool === 'claude' ? 'codex' : 'claude'];
  if (!other) return null;
  const candidates = [];
  if (realOrSelf(t.ruleFile) === realOrSelf(other.ruleFile)) candidates.push(other.ruleFile);
  if (t.tool === 'claude' && ownText) {
    for (const f of importedFiles(t.ruleFile, ownText)) if (realOrSelf(f) === realOrSelf(other.ruleFile)) candidates.push(f);
  }
  const otherSkill = path.isAbsolute(other.skillMdPath) ? other.skillMdPath : path.join(other.projectRoot, other.skillMdPath);
  if (!existsSync(otherSkill)) return null;
  for (const f of candidates) {
    let text;
    try {
      text = await readUtf8Strict(f);
    } catch {
      continue;
    }
    if (!text) continue;
    const block = renderBlock(template, other.skillMdPath, detectEol(text));
    if (analyzeRuleFile(text, block, null).status === 'current') return f;
  }
  return null;
}

async function removeOwnOldBlock({ t, tr, prevRule, dryRun, tx, op, reasonPrefix }) {
  let old;
  try {
    old = await readUtf8Strict(prevRule.file);
  } catch (err) {
    if (err instanceof NotUtf8Error) {
      tr.warnings.push(err.message);
      return;
    }
    throw err;
  }
  if (old === null) return;
  const a = analyzeRuleFile(old, null, prevRule.blockSha);
  if (a.status !== 'outdated') {
    if (a.status !== 'absent') tr.warnings.push(`Eski kural bloğu değiştirilmiş (${prevRule.file}); dokunulmadı.`);
    return;
  }
  const next = removeInserted(old, prevRule.inserted) ?? removeBlockRange(old, a.start, a.end);
  op(`${reasonPrefix}: eski bloğu kaldır ${prevRule.file}`);
  tr.moved = prevRule.file;
  if (dryRun) return;
  if (next === '' && prevRule.createdFile) {
    const aside = `${prevRule.file}.mms-old-${process.pid}`;
    tx.movedAside(prevRule.file, aside);
    await rename(prevRule.file, aside);
    return;
  }
  tx.fileReplaced(prevRule.file, await backupFile(prevRule.file));
  await atomicWriteFile(prevRule.file, next, { allowedRoots: t.allowedRoots });
}

async function applyRule({ t, tr, state, prevState, template, rules, blocked, dryRun, tx, op, peers }) {
  if (!rules) {
    tr.rule = { status: 'skipped', action: 'skipped-no-rules' };
    return;
  }
  if (blocked) {
    tr.rule = { status: 'blocked', action: 'blocked', reason: 'Ana skill, bağımlılıklar veya roller doğrulanamadı; kural etkinleştirilmedi.' };
    return;
  }
  let cur;
  try {
    cur = await readUtf8Strict(t.ruleFile);
  } catch (err) {
    if (!(err instanceof NotUtf8Error)) throw err;
    tr.rule = { status: 'not-utf8', action: 'blocked', reason: err.message };
    return;
  }
  const prevRule = prevState?.rule && !prevState.rule.covered ? prevState.rule : null;

  // The other tool's block may already be visible to this tool (import or shared file).
  const coveredBy = await findCoverage(t, peers, template, cur);
  if (coveredBy) {
    if (prevRule && realOrSelf(prevRule.file) !== realOrSelf(coveredBy)) await removeOwnOldBlock({ t, tr, prevRule, dryRun, tx, op, reasonPrefix: 'kapsandı' });
    tr.rule = { status: 'covered', action: 'none', file: coveredBy, reason: `Kural ${coveredBy} üzerinden zaten görünüyor; ikinci blok yazılmadı.` };
    if (!dryRun) state.rule = { covered: true, file: coveredBy };
    return;
  }

  // Active file changed (e.g. a non-empty AGENTS.override.md appeared): remove our untouched old block.
  let moved = null;
  if (prevRule && path.resolve(prevRule.file) !== path.resolve(t.ruleFile)) {
    await removeOwnOldBlock({ t, tr, prevRule, dryRun, tx, op, reasonPrefix: 'kuralı taşı' });
    moved = tr.moved ?? null;
  }
  const text = cur ?? '';
  const eol = text ? detectEol(text) : '\n';
  const block = renderBlock(template, t.skillMdPath, eol);
  const sameFile = prevRule && path.resolve(prevRule.file) === path.resolve(t.ruleFile);
  const recordedSha = sameFile ? prevRule.blockSha : null;
  const a = analyzeRuleFile(text, block, recordedSha);
  let next = null;
  let inserted = sameFile ? prevRule.inserted : null;
  if (a.status === 'absent') {
    ({ text: next, inserted } = insertBlock(text, block, eol));
    tr.rule = { status: 'absent', action: moved ? 'moved' : 'inserted' };
  } else if (a.status === 'current') {
    tr.rule = { status: 'current', action: 'none' };
    if (!inserted || !text.includes(inserted)) inserted = block;
  } else if (a.status === 'outdated') {
    next = replaceBlock(text, a.start, a.end, block);
    inserted = inserted && text.includes(inserted) ? inserted.replace(a.block, () => block) : block;
    tr.rule = { status: 'outdated', action: 'replaced' };
  } else {
    const why = { modified: 'blok elle değiştirilmiş ya da başka bir kurulumdan', duplicate: 'birden fazla işaretçi çifti var', malformed: 'işaretçiler eksik veya bozuk' }[a.status];
    tr.rule = { status: a.status, action: 'blocked', reason: `${t.ruleFile}: ${why}; üzerine yazılmadı.` };
    return;
  }
  if (moved) tr.rule.moved = moved;
  tr.rule.file = t.ruleFile;
  const createdFile = sameFile ? !!prevRule.createdFile : cur === null;
  if (next !== null) {
    op(`kural ${tr.rule.action}: ${t.ruleFile}`);
    if (!dryRun) {
      if (cur !== null) {
        const b = await backupFile(t.ruleFile);
        tr.backups.push(b);
        tx.fileReplaced(t.ruleFile, b);
      } else tx.created(t.ruleFile);
      await atomicWriteFile(t.ruleFile, next, { allowedRoots: t.allowedRoots });
    }
  }
  if (!dryRun) state.rule = { file: t.ruleFile, blockSha: sha256(block), inserted, createdFile };
}
