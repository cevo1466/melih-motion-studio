import { link, readFile, unlink, mkdir, writeFile } from 'node:fs/promises';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';

export const LOCK_FILE = 'melih-motion-studio.lock';

export class LockedError extends Error {
  constructor(file, info) {
    super(`Başka bir melih-motion-studio işlemi sürüyor (pid ${info?.pid ?? '?'}, kilit: ${file}). Bitmesini bekleyin.`);
    this.name = 'LockedError';
    this.file = file;
  }
}

function alive(pid) {
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

async function readInfo(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Acquire an exclusive lock file in dir. The lock content is written to a temp file first and
 * hard-linked into place, so another process never sees an empty lock. A lock is only taken over
 * when its owner process is dead. Returns an async release() that only removes our own lock.
 */
export async function acquireLock(dir) {
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, LOCK_FILE);
  const token = `${process.pid}-${randomBytes(6).toString('hex')}`;
  const tmp = path.join(dir, `.${LOCK_FILE}.${token}`);
  await writeFile(tmp, JSON.stringify({ pid: process.pid, token, startedAt: Date.now() }));
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await link(tmp, file);
        return async () => {
          const info = await readInfo(file);
          if (info?.token === token) await unlink(file).catch(() => {});
        };
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
        const info = await readInfo(file);
        if (info && !alive(info.pid) && attempt === 0) {
          // Owner is dead: remove only if it is still the same stale lock.
          const again = await readInfo(file);
          if (again?.token === info.token) await unlink(file).catch(() => {});
          continue;
        }
        throw new LockedError(file, info);
      }
    }
    throw new LockedError(file, await readInfo(file));
  } finally {
    await unlink(tmp).catch(() => {});
  }
}

/** Acquire several locks in a stable order; release all on failure. */
export async function acquireLocks(dirs) {
  const releases = [];
  try {
    for (const d of [...new Set(dirs.map((x) => path.resolve(x)))].sort()) releases.push(await acquireLock(d));
  } catch (err) {
    for (const r of releases.reverse()) await r();
    throw err;
  }
  return async () => {
    for (const r of releases.reverse()) await r();
  };
}
