import { readdir, readFile, rename, rmdir } from 'node:fs/promises';
import * as path from 'node:path';
import { NotUtf8Error, assertAllowed, atomicWriteFile, backupFile, digestOfHashes, exists, hashTree, readUtf8Strict, sha256 } from './fsutil.js';
import { Transaction, recoverJournal } from './journal.js';
import { acquireLocks } from './lock.js';
import { analyzeRuleFile, removeBlockRange, removeInserted } from './rules.js';
import { readState, rebaseState } from './state.js';
import { resolveTargets } from './targets.js';
import { journalPath } from './install.js';

/**
 * Remove only what the installer added and nobody changed since. Foreign skills, user rules and
 * modified files are left in place and reported.
 */
export async function runUninstall({ scope = 'global', agents = ['claude', 'codex'], cwd = process.cwd(), env = process.env, home, dryRun = false }) {
  const targets = resolveTargets({ scope, agents, cwd, env, home });
  const report = { ok: true, dryRun, targets: [], plannedOps: [] };
  const release = dryRun ? async () => {} : await acquireLocks(targets.flatMap((t) => [t.configRoot, t.skillsDir]));
  const txs = [];
  try {
    for (const t of targets) {
      const tr = { tool: t.tool, removed: [], kept: [], rule: { action: 'none' }, notInstalled: false };
      report.targets.push(tr);
      if (!dryRun) await recoverJournal(journalPath(t));
      const state = rebaseState(await readState(t.stateFile), t);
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
            const next = removeInserted(text, state.rule.inserted) ?? removeBlockRange(text, a.start, a.end);
            report.plannedOps.push(`kuralı kaldır ${state.rule.file}`);
            tr.rule = { action: 'removed', file: state.rule.file };
            if (next === '' && state.rule.createdFile) await trash(state.rule.file);
            else if (!dryRun) {
              tx.fileReplaced(state.rule.file, await backupFile(state.rule.file));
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
      for (const [name, rec] of Object.entries(state.agents || {})) {
        const cur = await readFile(rec.file, 'utf8').catch(() => null);
        if (cur === null) continue;
        if (sha256(cur) === rec.sha) await trash(rec.file);
        else {
          tr.kept.push(`${rec.file} (değiştirilmiş)`);
          report.ok = false;
        }
      }
      // Skills and pinned copies
      for (const [name, rec] of Object.entries(state.skills || {})) {
        if (rec.pinned && (await exists(rec.pinned))) {
          if (digestOfHashes(await hashTree(rec.pinned)) === rec.pinnedDigest) await trash(rec.pinned);
          else tr.kept.push(`${rec.pinned} (değiştirilmiş)`);
        }
        if (rec.owner !== 'mms') continue;
        if (!(await exists(rec.dir))) continue;
        if (digestOfHashes(await hashTree(rec.dir)) === rec.digest) await trash(rec.dir);
        else {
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
    for (const t of targets) {
      if (!dryRun) {
        for (const d of [t.pinnedDir, path.dirname(t.pinnedDir)]) await rmdir(d).catch(() => {});
      }
    }
    return report;
  } catch (err) {
    for (const tx of txs.reverse()) if (!tx.done) await tx.rollback().catch(() => {});
    throw err;
  } finally {
    await release();
  }
}
