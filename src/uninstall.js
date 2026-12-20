import { realpathSync } from 'node:fs';
import { readdir, readFile, rename, rmdir } from 'node:fs/promises';
import * as path from 'node:path';
import { NotUtf8Error, assertAllowed, atomicWriteFile, backupFile, digestOfHashes, exists, hashTree, isWithin, readUtf8Strict, sha256 } from './fsutil.js';
import { Transaction, recoverJournal } from './journal.js';
import { acquireLocks } from './lock.js';
import { TOOLS } from './manifest.js';
import { analyzeRuleFile, removeBlockRange, removeInserted } from './rules.js';
import { hydrateState, readState } from './state.js';
import { resolveTargets } from './targets.js';
import { journalPath } from './install.js';

function realOrSelf(p) {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/**
 * Remove only what the installer added and nobody changed since. Foreign skills, user rules and
 * modified files are left in place and reported. Preserves shared vendor/skill directories while
 * any other installed tool still references them, and warns when removing a rule file that a peer
 * tool depended on via coverage.
 */
export async function runUninstall({ scope = 'global', agents = ['claude', 'codex'], cwd = process.cwd(), env = process.env, home, dryRun = false }) {
  const targets = resolveTargets({ scope, agents, cwd, env, home });
  const allScopePeers = resolveTargets({ scope, agents: TOOLS, cwd, env, home });
  const uninstalling = new Set(targets.map((t) => t.tool));
  const report = { ok: true, dryRun, targets: [], plannedOps: [] };
  const lockDirs = targets.flatMap((t) => [t.configRoot, t.skillsDir, t.vendorDir]);
  const release = dryRun ? async () => {} : await acquireLocks(lockDirs);
  const txs = [];
  const vendorParentsToPrune = new Set();
  let committed = false;

  try {
    // Collect peer states that will remain installed after this uninstall run.
    const remainingPeerStates = [];
    for (const p of allScopePeers) {
      if (uninstalling.has(p.tool)) continue;
      const ps = hydrateState(await readState(p.stateFile), p);
      if (ps) remainingPeerStates.push({ peer: p, state: ps });
    }
    // When uninstalling a project install, also protect vendor dirs referenced by any global install.
    if (scope === 'project') {
      const globalPeers = resolveTargets({ scope: 'global', agents: TOOLS, cwd, env, home });
      for (const gp of globalPeers) {
        const gs = hydrateState(await readState(gp.stateFile), gp);
        if (gs) remainingPeerStates.push({ peer: gp, state: gs });
      }
    }

    const retainedSkillDirs = new Set();
    for (const { state: ps } of remainingPeerStates) {
      for (const rec of Object.values(ps.skills || {})) {
        if (rec?.dir) retainedSkillDirs.add(path.resolve(rec.dir));
        if (rec?.pinned) retainedSkillDirs.add(path.resolve(rec.pinned));
      }
    }

    for (const t of targets) {
      const tr = { tool: t.tool, removed: [], kept: [], warnings: [], rule: { action: 'none' }, notInstalled: false };
      report.targets.push(tr);
      if (!dryRun) await recoverJournal(journalPath(t));
      const state = hydrateState(await readState(t.stateFile), t);
      if (!state) {
        tr.notInstalled = true;
        continue;
      }
      const tx = dryRun ? null : new Transaction(journalPath(t));
      if (tx) txs.push(tx);
      const trash = async (p) => {
        try {
          await assertAllowed(p, t.allowedRoots);
        } catch {
          tr.kept.push(`${p} (izinli dizinlerin dışında; dokunulmadı)`);
          report.ok = false;
          return;
        }
        report.plannedOps.push(`sil ${p}`);
        tr.removed.push(p);
        if (dryRun) return;
        const aside = path.join(path.dirname(p), `.${path.basename(p)}.mms-old-${process.pid}`);
        tx.movedAside(p, aside);
        await rename(p, aside);
      };

      // Rule block
      if (state.rule && !state.rule.covered) {
        let text = null;
        try {
          text = await readUtf8Strict(state.rule.file);
        } catch (err) {
          if (!(err instanceof NotUtf8Error)) throw err;
          tr.kept.push(`${state.rule.file} (${err.message})`);
          report.ok = false;
        }
        if (text !== null) {
          const a = analyzeRuleFile(text, null, state.rule.blockSha);
          if (a.status === 'outdated') {
            // Warn if any remaining peer in the same scope relied on this rule file via coverage.
            for (const { peer, state: ps } of remainingPeerStates) {
              if (peer.scope !== t.scope) continue;
              if (ps.rule?.covered && ps.rule.file && realOrSelf(ps.rule.file) === realOrSelf(state.rule.file)) {
                tr.warnings.push(
                  `${peer.tool} aracı ${state.rule.file} kural bloğu üzerinden kapsanıyordu; bu blok kaldırıldığı için ${peer.tool} kuralsız kaldı. Gerekirse "melih-motion-studio install --agent ${peer.tool}" çalıştırın.`,
                );
              }
            }
            const next = removeInserted(text, state.rule.inserted) ?? removeBlockRange(text, a.start, a.end);
            report.plannedOps.push(`kuralı kaldır ${state.rule.file}`);
            tr.rule = { action: 'removed', file: state.rule.file };
            if (next === '' && state.rule.createdFile) await trash(state.rule.file);
            else if (!dryRun) {
              const b = await backupFile(state.rule.file, { backupDir: t.backupDir });
              if (b) tx.fileReplaced(state.rule.file, b);
              await atomicWriteFile(state.rule.file, next, { allowedRoots: t.allowedRoots });
            }
          } else if (a.status !== 'absent') {
            tr.rule = { action: 'kept', file: state.rule.file, reason: `blok durumu: ${a.status}` };
            tr.kept.push(`${state.rule.file} (kural bloğu değiştirilmiş; elle kaldırın)`);
            report.ok = false;
          }
        }
      }

      // Roles
      for (const [, rec] of Object.entries(state.agents || {})) {
        const cur = await readFile(rec.file, 'utf8').catch(() => null);
        if (cur === null) continue;
        if (sha256(cur) === rec.sha) await trash(rec.file);
        else {
          tr.kept.push(`${rec.file} (değiştirilmiş)`);
          report.ok = false;
        }
      }

      // Skills (top-level main skill, vendor skills, legacy pinned copies)
      const vendorRoot = path.resolve(t.vendorDir);
      for (const [, rec] of Object.entries(state.skills || {})) {
        if (rec.pinned && (await exists(rec.pinned)) && !retainedSkillDirs.has(path.resolve(rec.pinned))) {
          if (digestOfHashes(await hashTree(rec.pinned)) === rec.pinnedDigest) await trash(rec.pinned);
          else tr.kept.push(`${rec.pinned} (değiştirilmiş)`);
        }
        if (rec.owner !== 'mms') continue;
        if (!rec.dir || !(await exists(rec.dir))) continue;
        const absDir = path.resolve(rec.dir);
        if (retainedSkillDirs.has(absDir)) continue;
        if (digestOfHashes(await hashTree(absDir)) === rec.digest) {
          await trash(absDir);
          if (isWithin(absDir, vendorRoot) && absDir !== vendorRoot) {
            const parent = path.dirname(absDir);
            if (parent !== vendorRoot && isWithin(parent, vendorRoot)) vendorParentsToPrune.add(parent);
          }
        } else {
          tr.kept.push(`${rec.dir} (değiştirilmiş)`);
          report.ok = false;
        }
      }

      if (!dryRun) {
        const aside = `${t.stateFile}.mms-old-${process.pid}`;
        tx.movedAside(t.stateFile, aside);
        await rename(t.stateFile, aside);
      }
    }

    for (const tx of txs) await tx.commit();
    committed = true;
    return report;
  } catch (err) {
    for (const tx of txs.reverse()) if (!tx.done) await tx.rollback().catch(() => {});
    throw err;
  } finally {
    await release();
    if (committed && !dryRun) {
      for (const dir of vendorParentsToPrune) await rmdir(dir).catch(() => {});
      for (const t of targets) {
        const leftoverVendor = await readdir(t.vendorDir).catch(() => null);
        if (leftoverVendor && leftoverVendor.length === 0) await rmdir(t.vendorDir).catch(() => {});
        for (const d of [t.pinnedDir, path.dirname(t.pinnedDir), t.agentsDir]) {
          await rmdir(d).catch(() => {});
        }
      }
    }
  }
}
