import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { lstat, mkdtemp, readFile, rename, rm, rmdir, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { loadRoles, renderAgent } from './agents.js';
import { defaultCacheDir, detectSkillHooks, fetchSkills } from './fetch.js';
import { parseFrontmatter } from './frontmatter.js';
import { NotUtf8Error, atomicWriteFile, backupFile, cleanupStaleTemps, digestOfHashes, exists, hashTree, installDirAtomic, isWithin, readUtf8Strict, sha256 } from './fsutil.js';
import { JOURNAL_FILE, Transaction, recoverJournal } from './journal.js';
import { acquireLocks } from './lock.js';
import { MAIN_SKILL, PACKAGE_ROOT, TOOLS, loadManifest, selectSkills, validateManifest } from './manifest.js';
import { analyzeRuleFile, detectEol, insertBlock, removeBlockRange, removeInserted, renderBlock, replaceBlock } from './rules.js';
import { emptyState, hydrateState, readState, serializeState, writeState } from './state.js';
import { resolveTargets, vendorSkillDir } from './targets.js';

export function packageVersion(packageRoot = PACKAGE_ROOT) {
  return JSON.parse(readFileSync(path.join(packageRoot, 'package.json'), 'utf8')).version;
}

export function journalPath(t) {
  return path.join(t.configRoot, JOURNAL_FILE);
}

async function skillMeta(dir) {
  try {
    const { data } = parseFrontmatter(await readFile(path.join(dir, 'SKILL.md'), 'utf8'));
    return { name: data.name ?? null, hooks: detectSkillHooks(data) };
  } catch {
    return { name: null, hooks: [] };
  }
}

async function skillName(dir) {
  return (await skillMeta(dir)).name;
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
    vendorDir: t.vendorDir,
    backupDir: t.backupDir,
    capabilities: t.capabilities,
    skills: {
      installed: [],
      upgraded: [],
      unchanged: [],
      vendored: [],
      migratedFromTopLevel: [],
      foreignIdentical: [],
      pinned: [],
      conflict: [],
      missing: [],
    },
    hooksIsolated: {},
    main: null,
    agents: { installed: [], upgraded: [], unchanged: [], conflict: [] },
    rule: { status: null, action: 'none' },
    backups: [],
    warnings: [],
    counts: { skills: 0, agents: 0 },
  };
}

/** Decide what to do for one dependency in one target (no writes). */
async function planDep(t, spec, state, mode) {
  const variant = spec.variants[t.tool];
  const vendorDest = vendorSkillDir(t.vendorDir, spec, t.tool);
  const rec = state?.skills?.[spec.name];

  // Detect v1 top-level copy owned by MMS inside t.skillsDir so we can migrate it cleanly.
  let migrateTopLevel = null;
  if (rec?.owner === 'mms' && rec.dir && isWithin(path.resolve(rec.dir), path.resolve(t.skillsDir))) {
    if (await exists(rec.dir)) {
      const oldDisk = digestOfHashes(await hashTree(rec.dir));
      migrateTopLevel = { dir: rec.dir, clean: oldDisk === rec.digest };
    }
  }

  // Detect legacy v1 pinned copy to clean up once migrated to vendorDir.
  let legacyPinned = null;
  if (rec?.pinned && (await exists(rec.pinned))) {
    const pinnedDisk = digestOfHashes(await hashTree(rec.pinned));
    if (pinnedDisk === rec.pinnedDigest) legacyPinned = rec.pinned;
  }

  // Detect any unrelated/foreign top-level skill with the same name (never overwritten).
  const topLevelDest = path.join(t.skillsDir, spec.name);
  const topLevelDuplicate = (!migrateTopLevel || !migrateTopLevel.clean) && (await exists(topLevelDest))
    ? topLevelDest
    : null;

  // In `install` mode, preserve an already-valid v2 vendor install at an earlier ref;
  // `update` upgrades it to the current manifest ref.
  if (
    mode === 'install'
    && rec?.owner === 'mms'
    && rec.dir
    && isWithin(path.resolve(rec.dir), path.resolve(t.vendorDir))
    && path.resolve(rec.dir) !== path.resolve(vendorDest)
    && (await exists(rec.dir))
  ) {
    const existingName = await skillName(rec.dir);
    const existingDigest = digestOfHashes(await hashTree(rec.dir));
    if (existingName === spec.name && existingDigest === rec.digest) {
      return {
        action: 'unchanged',
        dest: rec.dir,
        ref: rec.ref,
        digest: rec.digest,
        variant,
        needsFetch: false,
        alreadyOnDisk: true,
        replaceCorrupted: false,
        migrateTopLevel,
        legacyPinned,
        prevVendorDir: null,
        topLevelDuplicate,
      };
    }
  }

  const prevVendorDir =
    rec?.owner === 'mms'
    && rec.dir
    && isWithin(path.resolve(rec.dir), path.resolve(t.vendorDir))
    && path.resolve(rec.dir) !== path.resolve(vendorDest)
      ? rec.dir
      : null;

  // Always verify treeDigest even when vendorDest already exists on disk.
  if (await exists(vendorDest)) {
    const diskName = await skillName(vendorDest);
    const diskDigest = digestOfHashes(await hashTree(vendorDest));
    if (diskName === spec.name && diskDigest === variant.contentSha256) {
      const sameRec = rec?.owner === 'mms' && rec.dir && path.resolve(rec.dir) === path.resolve(vendorDest) && rec.digest === variant.contentSha256;
      return {
        action: sameRec ? 'unchanged' : prevVendorDir ? 'upgrade' : 'install',
        dest: vendorDest,
        ref: spec.ref,
        digest: variant.contentSha256,
        variant,
        needsFetch: false,
        alreadyOnDisk: true,
        replaceCorrupted: false,
        migrateTopLevel,
        legacyPinned,
        prevVendorDir,
        topLevelDuplicate,
      };
    }
    return {
      action: prevVendorDir || rec?.owner === 'mms' ? 'upgrade' : 'install',
      dest: vendorDest,
      ref: spec.ref,
      digest: variant.contentSha256,
      variant,
      needsFetch: true,
      alreadyOnDisk: false,
      replaceCorrupted: true,
      migrateTopLevel,
      legacyPinned,
      prevVendorDir,
      topLevelDuplicate,
    };
  }

  return {
    action: prevVendorDir ? 'upgrade' : 'install',
    dest: vendorDest,
    ref: spec.ref,
    digest: variant.contentSha256,
    variant,
    needsFetch: true,
    alreadyOnDisk: false,
    replaceCorrupted: false,
    migrateTopLevel,
    legacyPinned,
    prevVendorDir,
    topLevelDuplicate,
  };
}

function skillTable(rows) {
  return rows.map((r) => `| ${r.name} | \`${r.path}\` | ${r.source} |`).join('\n');
}

function formatRoleListForMain(t, peers, roles) {
  if (t.tool === 'claude') {
    return {
      toolLabel: 'Claude Code',
      rolesLine: roles.map((r) => `\`${t.displayPath(path.join(t.agentsDir, r.name + t.agentExt))}\``).join(', '),
    };
  }
  // Codex and Antigravity share `.agents/skills/melih-motion-studio`; render a deterministic
  // shared roles list so both tools always produce the exact same main-skill digest.
  const sharedPeers = [peers.codex, peers.antigravity].filter(Boolean);
  const parts = [];
  for (const p of sharedPeers) {
    const label = p.tool === 'codex' ? 'Codex' : 'Antigravity';
    const files = roles.map((r) => `\`${p.displayPath(path.join(p.agentsDir, r.name + p.agentExt))}\``).join(', ');
    parts.push(`${label}: ${files}`);
  }
  return {
    toolLabel: 'Codex / Antigravity',
    rolesLine: parts.join(' | '),
  };
}

/**
 * Install or update the main skill, its 21 (+1) isolated vendor dependencies and two roles for each
 * selected tool, then activate the managed rule block. All writes are journaled and rolled back on failure.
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
  const peers = Object.fromEntries(resolveTargets({ scope, agents: TOOLS, cwd, env, home }).map((x) => [x.tool, x]));
  const version = packageVersion(packageRoot);
  const template = await readFile(path.join(packageRoot, 'templates', 'default-workflow.md'), 'utf8');
  const pathsTemplate = await readFile(path.join(packageRoot, 'templates', 'installed-paths.md'), 'utf8');
  const roles = await loadRoles(path.join(packageRoot, 'roles'));
  const report = { ok: false, mode, scope, dryRun, version, targets: [], plannedOps: [], recovered: [] };
  const op = (s) => report.plannedOps.push(s);
  const resolvedCacheDir = cacheDir || defaultCacheDir(env, home);

  const lockDirs = [...targets.flatMap((t) => [t.configRoot, t.skillsDir, t.vendorDir]), resolvedCacheDir];
  const release = dryRun ? async () => {} : await acquireLocks(lockDirs);
  const txs = [];
  const localStateBackups = [];
  try {
    if (!dryRun) {
      for (const t of targets) {
        if (await recoverJournal(journalPath(t))) report.recovered.push(t.tool);
        for (const d of [t.skillsDir, t.agentsDir, t.pinnedDir, t.configRoot, t.vendorDir]) await cleanupStaleTemps(d);
      }
    }

    // Load peer states (for shared main-skill ownership & superseded vendor dir checks).
    const peerStates = new Map();
    for (const p of Object.values(peers)) {
      const s = hydrateState(await readState(p.stateFile), p);
      if (s) peerStates.set(p.tool, s);
    }

    // 1. Plan every target before touching anything.
    const plans = [];
    for (const t of targets) {
      const state = peerStates.get(t.tool) ?? null;
      const tr = newTargetReport(t);
      const deps = [];
      for (const spec of specs) deps.push({ spec, ...(await planDep(t, spec, state, mode)) });
      plans.push({ t, state, tr, deps });
      report.targets.push(tr);
    }

    // 2. Fetch only what has to be copied (nothing in dry-run).
    const needed = new Map();
    for (const { t, deps } of plans) {
      for (const d of deps) {
        if (!d.needsFetch) continue;
        if (!needed.has(d.spec.name)) needed.set(d.spec.name, { spec: d.spec, tools: new Set() });
        needed.get(d.spec.name).tools.add(t.tool);
      }
    }
    const hooksDetected = new Map();
    let fetched = new Map();
    if (!dryRun && needed.size) {
      const tools = [...new Set([...needed.values()].flatMap((n) => [...n.tools]))];
      fetched = await fetchSkills([...needed.values()].map((n) => n.spec), {
        tools,
        gitBase,
        cacheDir: resolvedCacheDir,
        log,
        hooksDetected,
      });
    }

    // 3. Apply per target inside a journaled transaction.
    // Codex first: Claude's rule may be covered by AGENTS.md, and Antigravity shares .agents/skills.
    const orderRank = { codex: 0, claude: 1, antigravity: 2 };
    const ordered = [...plans].sort((a, b) => (orderRank[a.t.tool] ?? 9) - (orderRank[b.t.tool] ?? 9));
    const writtenVendorDirs = new Set();
    const supersededVendorDirs = new Set();
    const updatedStates = new Map();
    const emptyParentCandidates = new Set();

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

        // v1 → v2 migration of top-level skill copies
        if (d.migrateTopLevel) {
          if (d.migrateTopLevel.clean) {
            op(`taşı (v1→v2 izole) ${d.migrateTopLevel.dir}`);
            if (!dryRun && (await exists(d.migrateTopLevel.dir))) {
              const aside = path.join(path.dirname(d.migrateTopLevel.dir), `.${spec.name}.mms-old-${process.pid}`);
              tx.movedAside(d.migrateTopLevel.dir, aside);
              await rename(d.migrateTopLevel.dir, aside);
            }
            tr.skills.migratedFromTopLevel.push(spec.name);
          } else {
            tr.warnings.push(`${spec.name}: üst dizindeki kopya (${d.migrateTopLevel.dir}) kullanıcı tarafından değiştirildiği için korundu; roller izole vendor kopyasını kullanacak.`);
          }
        } else if (d.topLevelDuplicate) {
          tr.warnings.push(`${spec.name}: üst dizinde (${d.topLevelDuplicate}) başka bir kopya var (tetikleme çakışması riski); dokunulmadı, roller izole vendor kopyasını kullanacak.`);
        }

        // Clean up legacy v1 pinned copy if unmodified
        if (d.legacyPinned && !dryRun && (await exists(d.legacyPinned))) {
          const aside = path.join(path.dirname(d.legacyPinned), `.${path.basename(d.legacyPinned)}.mms-old-${process.pid}`);
          tx.movedAside(d.legacyPinned, aside);
          await rename(d.legacyPinned, aside);
        }

        const absDest = path.resolve(d.dest);
        if (d.action === 'install' || d.action === 'upgrade') {
          if (d.prevVendorDir) supersededVendorDirs.add(path.resolve(d.prevVendorDir));
          if (!d.alreadyOnDisk && !writtenVendorDirs.has(absDest)) {
            op(`${d.action === 'install' ? 'kur (vendor)' : 'güncelle (vendor)'} ${d.dest}`);
            if (!dryRun) {
              if (d.replaceCorrupted && (await exists(d.dest))) {
                const aside = path.join(path.dirname(d.dest), `.${path.basename(d.dest)}.mms-old-${process.pid}`);
                tx.movedAside(d.dest, aside);
                await rename(d.dest, aside);
              }
              await createDirTx(tx, src, d.dest, allowedRoots);
              writtenVendorDirs.add(absDest);
            }
          }
          if (!dryRun) {
            state.skills[spec.name] = { owner: 'mms', storage: 'vendor', ref: d.ref, dir: d.dest, digest: d.digest };
          }
          tr.skills[d.action === 'install' ? 'installed' : 'upgraded'].push(spec.name);
        } else {
          tr.skills.unchanged.push(spec.name);
          if (!dryRun) {
            state.skills[spec.name] = { owner: 'mms', storage: 'vendor', ref: d.ref, dir: d.dest, digest: d.digest };
          }
        }

        tr.skills.vendored.push(spec.name);
        resolvedPaths[spec.name] = d.dest;
        tableRows.push({
          name: spec.name,
          path: t.displayPath(path.join(d.dest, 'SKILL.md')),
          source: `${spec.repo}@${ref7(d.ref)} (vendor)`,
        });

        // Record isolated hooks metadata (from fetch or already-installed vendor SKILL.md)
        let hookEvents = hooksDetected.get(spec.name);
        if (!hookEvents && !dryRun && (await exists(d.dest))) {
          hookEvents = (await skillMeta(d.dest)).hooks;
        }
        if (hookEvents && hookEvents.length) {
          tr.hooksIsolated[spec.name] = hookEvents;
        }
      }

      // Main skill: ONLY melih-motion-studio goes into top-level t.skillsDir
      const mainDest = path.join(t.skillsDir, MAIN_SKILL);
      const roleCtx = {
        skillPaths: Object.fromEntries(Object.entries(resolvedPaths).map(([n, d]) => [n, t.displayPath(path.join(d, 'SKILL.md'))])),
        mmsDir: t.displayPath(mainDest),
      };
      const { toolLabel, rolesLine } = formatRoleListForMain(t, peers, roles);
      const pathsDoc = pathsTemplate
        .replaceAll('{{TOOL}}', toolLabel)
        .replaceAll('{{SCOPE}}', t.scope === 'global' ? 'kullanıcı (global)' : 'proje')
        .replaceAll('{{VENDOR_DIR}}', t.vendorDir)
        .replace('{{SKILL_TABLE}}', skillTable([{ name: MAIN_SKILL, path: t.skillMdPath, source: `melih-motion-studio@${version}` }, ...tableRows]))
        .replace('{{ROLES}}', rolesLine);

      const staging = await mkdtemp(path.join(tmpdir(), 'mms-stage-'));
      const stagedMain = path.join(staging, MAIN_SKILL);
      try {
        await copyForStage(path.join(packageRoot, 'skills', MAIN_SKILL), stagedMain);
        await writeFile(path.join(stagedMain, 'references', 'installed-paths.md'), pathsDoc);
        const newDigest = digestOfHashes(await hashTree(stagedMain));
        const rec = prevState?.skills?.[MAIN_SKILL];
        let mainAction;
        if (!(await exists(mainDest))) {
          mainAction = 'install';
        } else {
          const disk = digestOfHashes(await hashTree(mainDest));
          if (rec?.owner === 'mms') {
            mainAction = disk === newDigest ? 'unchanged' : disk === rec.digest ? 'upgrade' : 'conflict';
          } else if (disk === newDigest) {
            // Identical verified MMS main skill (e.g. shared .agents/skills between Codex & Antigravity)
            mainAction = 'unchanged';
          } else {
            // Check if a peer sharing this skillsDir owns this exact unmodified MMS main skill
            const peerOwnsMain = [...peerStates.values()].some(
              (ps) => ps.skills?.[MAIN_SKILL]?.owner === 'mms'
                && ps.skills[MAIN_SKILL].dir
                && path.resolve(ps.skills[MAIN_SKILL].dir) === path.resolve(mainDest)
                && ps.skills[MAIN_SKILL].digest === disk,
            );
            mainAction = peerOwnsMain ? 'upgrade' : 'conflict';
          }
        }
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
        if (!dryRun && mainAction !== 'conflict') {
          state.skills[MAIN_SKILL] = { owner: 'mms', storage: 'top-level', ref: version, dir: mainDest, digest: newDigest };
        }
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
            } else {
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
        for (const role of roles) {
          if (!tr.agents.conflict.includes(role.name) && !(await exists(path.join(t.agentsDir, role.name + t.agentExt)))) {
            missing.push(role.name);
          }
        }
      }
      tr.skills.missing = missing;
      tr.counts.skills = Object.keys(resolvedPaths).length + (tr.main !== 'conflict' ? 1 : 0);
      tr.counts.agents = roles.length - tr.agents.conflict.length;
      if (missing.length) blocked = true;

      // Rule block
      await applyRule({ t, tr, state, prevState, template, rules, blocked, dryRun, tx, op, peers });

      if (!dryRun) {
        if (await exists(t.stateFile)) {
          const b = await backupFile(t.stateFile, { backupDir: t.backupDir });
          if (b) {
            localStateBackups.push(b);
            tx.fileReplaced(t.stateFile, b);
          }
        } else {
          tx.created(t.stateFile);
        }
        await writeState(t.stateFile, serializeState(state, t), { allowedRoots: t.allowedRoots });
        updatedStates.set(t.tool, state);
      }
    }

    // Clean up superseded `<name>@<oldRef7>` vendor directories if no peer target still references them.
    if (!dryRun && supersededVendorDirs.size && txs.length) {
      const referenced = new Set();
      for (const p of Object.values(peers)) {
        const s = updatedStates.get(p.tool) ?? peerStates.get(p.tool);
        if (!s) continue;
        for (const rec of Object.values(s.skills || {})) {
          if (rec?.dir) referenced.add(path.resolve(rec.dir));
        }
      }
      const lastTx = txs.at(-1);
      const vendorRoot = path.resolve(targets[0].vendorDir);
      for (const oldDir of supersededVendorDirs) {
        if (referenced.has(oldDir)) continue;
        if (!isWithin(oldDir, vendorRoot) || oldDir === vendorRoot) continue;
        if (!(await exists(oldDir))) continue;
        const aside = path.join(path.dirname(oldDir), `.${path.basename(oldDir)}.mms-old-${process.pid}`);
        lastTx.movedAside(oldDir, aside);
        await rename(oldDir, aside);
        const parent = path.dirname(oldDir);
        if (parent !== vendorRoot && isWithin(parent, vendorRoot)) emptyParentCandidates.add(parent);
      }
    }

    for (const tx of txs) await tx.commit();
    for (const b of localStateBackups) await rm(b, { force: true });
    for (const dir of emptyParentCandidates) await rmdir(dir).catch(() => {});
    for (const t of targets) {
      if (!dryRun) {
        await rmdir(t.pinnedDir).catch(() => {});
      }
    }

    report.ok = report.targets.every(
      (tr) => tr.skills.missing.length === 0 && tr.rule.action !== 'blocked' && tr.main !== 'conflict' && tr.agents.conflict.length === 0,
    );
    return report;
  } catch (err) {
    for (const tx of txs.reverse()) if (!tx.done) await tx.rollback().catch((e) => (err.message += `\n${e.message}`));
    for (const b of localStateBackups) await rm(b, { force: true }).catch(() => {});
    throw err;
  } finally {
    await release();
  }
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

/** Remove triple-backtick and triple-tilde fenced code blocks before scanning Markdown directives. */
export function stripFencedBlocks(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let fence = null;
  for (const line of lines) {
    if (!fence) {
      const m = /^[ ]{0,3}(`{3,}|~{3,})/.exec(line);
      if (m) {
        fence = { ch: m[1][0], len: m[1].length };
        continue;
      }
      out.push(line);
    } else {
      const closeRe = new RegExp(`^[ ]{0,3}${fence.ch}{${fence.len},}[ \\t]*$`);
      if (closeRe.test(line)) fence = null;
    }
  }
  return out.join('\n');
}

/** Files referenced by `@path` import lines outside fenced code blocks, resolved relative to the importing file. */
export function importedFiles(file, text) {
  const clean = stripFencedBlocks(text);
  const out = [];
  for (const m of clean.matchAll(/^\s*@(\S+\.md)\s*$/gm)) out.push(path.resolve(path.dirname(file), m[1]));
  return out;
}

/**
 * Is the rule already visible to tool t through a block that belongs to another tool?
 * Cases: Claude imports AGENTS.md (`@AGENTS.md` outside fenced blocks), or two tools' instruction
 * files are the same real file (e.g. CLAUDE.md → AGENTS.md symlink). Coverage requires the other
 * tool's block to be the single, current managed block in that file and its main SKILL.md to exist.
 */
export async function findCoverage(t, peers, template, ownText) {
  const others = Object.values(peers || {}).filter((p) => p && p.tool !== t.tool);
  for (const other of others) {
    const candidates = [];
    if (realOrSelf(t.ruleFile) === realOrSelf(other.ruleFile)) candidates.push(other.ruleFile);
    if (t.tool === 'claude' && ownText) {
      for (const f of importedFiles(t.ruleFile, ownText)) {
        if (realOrSelf(f) === realOrSelf(other.ruleFile)) candidates.push(f);
      }
    }
    if (!candidates.length) continue;
    const otherSkill = path.isAbsolute(other.skillMdPath) ? other.skillMdPath : path.join(other.projectRoot, other.skillMdPath);
    if (!existsSync(otherSkill)) continue;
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
  const b = await backupFile(prevRule.file, { backupDir: t.backupDir });
  if (b) {
    tr.backups.push(b);
    tx.fileReplaced(prevRule.file, b);
  }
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

  // Another tool's block may already be visible to this tool (import or shared file).
  const coveredBy = await findCoverage(t, peers, template, cur);
  if (coveredBy) {
    if (prevRule && realOrSelf(prevRule.file) !== realOrSelf(coveredBy)) {
      await removeOwnOldBlock({ t, tr, prevRule, dryRun, tx, op, reasonPrefix: 'kapsandı' });
    }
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
        const b = await backupFile(t.ruleFile, { backupDir: t.backupDir });
        if (b) {
          tr.backups.push(b);
          tx.fileReplaced(t.ruleFile, b);
        }
      } else {
        tx.created(t.ruleFile);
      }
      await atomicWriteFile(t.ruleFile, next, { allowedRoots: t.allowedRoots });
    }
  }
  if (!dryRun) state.rule = { file: t.ruleFile, blockSha: sha256(block), inserted, createdFile };
}
