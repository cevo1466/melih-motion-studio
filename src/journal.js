import { writeFileSync, renameSync, mkdirSync, rmSync, existsSync, readFileSync as rf } from 'node:fs';
import { rm, rename, readFile } from 'node:fs/promises';
import * as path from 'node:path';
import { atomicWriteFile } from './fsutil.js';

export const JOURNAL_FILE = 'melih-motion-studio.journal.json';

/**
 * Write-ahead journal for one install/update/uninstall run. Every mutation is recorded
 * before it happens so an interrupted run can be rolled back (now or on the next run).
 */
export class Transaction {
  constructor(journalPath) {
    this.journalPath = journalPath;
    this.ops = [];
    this.done = false;
  }

  #flush() {
    mkdirSync(path.dirname(this.journalPath), { recursive: true });
    const tmp = `${this.journalPath}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify({ pid: process.pid, ops: this.ops }, null, 2));
    renameSync(tmp, this.journalPath);
  }

  /** A path that did not exist and will be created (file or dir). */
  created(p) {
    this.ops.push({ type: 'created', path: p });
    this.#flush();
  }

  /** A path moved aside to `aside` (restored on rollback, deleted on commit). */
  movedAside(p, aside) {
    this.ops.push({ type: 'movedAside', path: p, aside });
    this.#flush();
  }

  /** A file whose original bytes are saved in `backup` (kept as user backup on commit). */
  fileReplaced(p, backup) {
    this.ops.push({ type: 'fileReplaced', path: p, backup });
    this.#flush();
  }

  async commit() {
    // Mark committed first: a crash after this point must never roll the new files back.
    const tmp = `${this.journalPath}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify({ pid: process.pid, committed: true, ops: this.ops }, null, 2));
    renameSync(tmp, this.journalPath);
    await finishCommitted(this.ops);
    rmSync(this.journalPath, { force: true });
    this.done = true;
  }

  async rollback() {
    await rollbackOps(this.ops);
    rmSync(this.journalPath, { force: true });
    this.done = true;
  }
}

async function finishCommitted(ops) {
  for (const op of ops) if (op.type === 'movedAside') await rm(op.aside, { recursive: true, force: true });
}

async function rollbackOps(ops) {
  const errors = [];
  for (const op of [...ops].reverse()) {
    try {
      if (op.type === 'created') {
        await rm(op.path, { recursive: true, force: true });
      } else if (op.type === 'movedAside') {
        if (existsSync(op.aside)) {
          await rm(op.path, { recursive: true, force: true });
          await rename(op.aside, op.path);
        }
      } else if (op.type === 'fileReplaced') {
        if (op.backup && existsSync(op.backup)) {
          await atomicWriteFile(op.path, await readFile(op.backup));
          await rm(op.backup, { force: true });
        }
      }
    } catch (err) {
      errors.push(`${op.type} ${op.path}: ${err.message}`);
    }
  }
  if (errors.length) throw new Error(`Geri alma kısmen başarısız:\n${errors.join('\n')}`);
}

/** Roll back a journal left by an interrupted run. Returns true when something was recovered. */
export async function recoverJournal(journalPath) {
  if (!existsSync(journalPath)) return false;
  let data;
  try {
    data = JSON.parse(rf(journalPath, 'utf8'));
  } catch {
    rmSync(journalPath, { force: true });
    return false;
  }
  if (data.committed) await finishCommitted(data.ops || []);
  else await rollbackOps(data.ops || []);
  rmSync(journalPath, { force: true });
  return true;
}
