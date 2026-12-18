import { open, readFile, unlink, mkdir } from 'node:fs/promises';
import * as path from 'node:path';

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

/** Acquire an exclusive lock file in dir. Returns an async release(). */
export async function acquireLock(dir, { staleMs = 10 * 60 * 1000 } = {}) {
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, LOCK_FILE);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fh = await open(file, 'wx', 0o644);
      await fh.writeFile(JSON.stringify({ pid: process.pid, startedAt: Date.now() }));
      await fh.close();
      let released = false;
      return async () => {
        if (released) return;
        released = true;
        await unlink(file).catch(() => {});
      };
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      let info = null;
      try {
        info = JSON.parse(await readFile(file, 'utf8'));
      } catch {}
      const stale = !info || !alive(info.pid) || Date.now() - (info.startedAt || 0) > staleMs;
      if (stale && attempt === 0) {
        await unlink(file).catch(() => {});
        continue;
      }
      throw new LockedError(file, info);
    }
  }
  throw new LockedError(file, null);
}

/** Acquire several locks in a stable order; release all on failure. */
export async function acquireLocks(dirs, opts) {
  const releases = [];
  try {
    for (const d of [...new Set(dirs)].sort()) releases.push(await acquireLock(d, opts));
  } catch (err) {
    for (const r of releases.reverse()) await r();
    throw err;
  }
  return async () => {
    for (const r of releases.reverse()) await r();
  };
}
