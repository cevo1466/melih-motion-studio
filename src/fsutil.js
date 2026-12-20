import { createHash, randomBytes } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';

export class UnsafePathError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UnsafePathError';
  }
}

export function sha256(data) {
  return createHash('sha256').update(data).digest('hex');
}

export async function exists(p) {
  try {
    await fs.lstat(p);
    return true;
  } catch {
    return false;
  }
}

export function isWithin(child, parent) {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

async function realpathOrSelf(p) {
  try {
    return await fs.realpath(p);
  } catch {
    return path.resolve(p);
  }
}

/** Resolve the deepest existing ancestor of p through realpath, then re-append the rest. */
async function realpathDeep(p) {
  const abs = path.resolve(p);
  const rest = [];
  let cur = abs;
  for (;;) {
    try {
      const real = await fs.realpath(cur);
      return path.join(real, ...rest.reverse());
    } catch {
      const parent = path.dirname(cur);
      if (parent === cur) return abs;
      rest.push(path.basename(cur));
      cur = parent;
    }
  }
}

/**
 * Throw UnsafePathError unless p (after resolving symlinks) is inside one of allowedRoots.
 * An empty/undefined allowedRoots disables the check.
 */
export async function assertAllowed(p, allowedRoots) {
  if (!allowedRoots || allowedRoots.length === 0) return;
  const real = await realpathDeep(p);
  for (const root of allowedRoots) {
    const realRoot = await realpathOrSelf(root);
    if (isWithin(real, realRoot)) return;
  }
  throw new UnsafePathError(`İzin verilen dizinlerin dışına yazma engellendi: ${p} → ${real}`);
}

function tmpName(base) {
  return `.${base}.mms-tmp-${process.pid}-${randomBytes(4).toString('hex')}`;
}

/**
 * Atomically write a file. Writes through symlinks (to their realpath) only when the
 * target stays inside allowedRoots. Preserves the existing file mode.
 */
export async function atomicWriteFile(p, data, { allowedRoots, mode } = {}) {
  let target = path.resolve(p);
  let st = null;
  try {
    st = await fs.lstat(target);
  } catch {}
  if (st && st.isSymbolicLink()) {
    target = await fs.realpath(target);
    st = await fs.stat(target);
  }
  await assertAllowed(target, allowedRoots);
  const finalMode = st ? st.mode & 0o7777 : (mode ?? 0o644);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = path.join(path.dirname(target), tmpName(path.basename(target)));
  const fh = await fs.open(tmp, 'wx', finalMode);
  try {
    await fh.writeFile(data);
    await fh.sync();
  } finally {
    await fh.close();
  }
  await fs.chmod(tmp, finalMode);
  await fs.rename(tmp, target);
}

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Copy a file as a timestamped backup. When `backupDir` is given, writes inside `backupDir`
 * so the source directory (e.g. a client repository root) stays clean. Returns the backup path or null.
 */
export async function backupFile(p, { backupDir } = {}) {
  let real;
  try {
    real = await fs.realpath(p);
  } catch {
    return null;
  }
  const srcAbs = path.resolve(p);
  const dir = backupDir ? path.resolve(backupDir) : path.dirname(srcAbs);
  if (backupDir) await fs.mkdir(dir, { recursive: true });
  const base = path.basename(srcAbs);
  const s = stamp();
  let dest = path.join(dir, `${base}.melih-motion-studio.bak-${s}`);
  let i = 1;
  while (await exists(dest)) dest = path.join(dir, `${base}.melih-motion-studio.bak-${s}-${i++}`);
  await fs.copyFile(real, dest);
  const st = await fs.stat(real);
  await fs.chmod(dest, st.mode & 0o7777).catch((err) => {
    if (process.platform !== 'win32') throw err;
  });
  return dest;
}

async function copyTree(srcRoot, src, dest) {
  const st = await fs.lstat(src);
  if (st.isSymbolicLink()) {
    const target = await fs.readlink(src);
    const resolved = path.resolve(path.dirname(src), target);
    if (path.isAbsolute(target) || !isWithin(resolved, srcRoot)) {
      throw new UnsafePathError(`Kaynak ağacının dışını gösteren symlink reddedildi: ${src} → ${target}`);
    }
    await fs.symlink(target, dest);
    return;
  }
  if (st.isDirectory()) {
    await fs.mkdir(dest, { mode: st.mode & 0o7777 });
    for (const entry of await fs.readdir(src)) {
      if (entry === '.git') continue;
      await copyTree(srcRoot, path.join(src, entry), path.join(dest, entry));
    }
    await fs.chmod(dest, st.mode & 0o7777 | 0o700);
    return;
  }
  if (st.isFile()) {
    await fs.copyFile(src, dest);
    await fs.chmod(dest, st.mode & 0o7777);
  }
}

/**
 * Copy srcDir to destDir atomically (via a sibling temp dir + rename).
 * Refuses when destDir exists, or when the destination parent is outside allowedRoots.
 */
export async function installDirAtomic(srcDir, destDir, { allowedRoots } = {}) {
  const dest = path.resolve(destDir);
  if (await exists(dest)) throw new Error(`Hedef zaten var: ${dest}`);
  const parent = path.dirname(dest);
  await assertAllowed(parent, allowedRoots);
  await fs.mkdir(parent, { recursive: true });
  await assertAllowed(parent, allowedRoots);
  const tmp = path.join(parent, tmpName(path.basename(dest)));
  try {
    await copyTree(path.resolve(srcDir), path.resolve(srcDir), tmp);
    await fs.rename(tmp, dest);
  } catch (err) {
    await fs.rm(tmp, { recursive: true, force: true });
    throw err;
  }
}

/** Remove leftover *.mms-tmp-* entries in dir. Returns removed names. */
export async function cleanupStaleTemps(dir) {
  let entries;
  try {
    entries = await fs.readdir(dir);
  } catch {
    return [];
  }
  const removed = [];
  for (const e of entries) {
    if (/\.mms-tmp-\d+/.test(e)) {
      await fs.rm(path.join(dir, e), { recursive: true, force: true });
      removed.push(e);
    }
  }
  return removed;
}

/** Map of POSIX relative path → sha256 (files) or "link:<target>" (symlinks). Skips .git. */
export async function hashTree(dir) {
  const out = {};
  async function walk(abs, rel) {
    const st = await fs.lstat(abs);
    if (st.isSymbolicLink()) {
      out[rel] = `link:${await fs.readlink(abs)}`;
    } else if (st.isDirectory()) {
      for (const e of (await fs.readdir(abs)).sort()) {
        if (e === '.git') continue;
        await walk(path.join(abs, e), rel ? `${rel}/${e}` : e);
      }
    } else if (st.isFile()) {
      out[rel] = sha256(await fs.readFile(abs));
    }
  }
  await walk(path.resolve(dir), '');
  return out;
}

/** Deterministic digest of a whole tree (order independent of filesystem). */
export function digestOfHashes(hashes) {
  const lines = Object.keys(hashes)
    .sort()
    .map((k) => `${k}\0${hashes[k]}\n`)
    .join('');
  return sha256(lines);
}

export async function treeDigest(dir) {
  return digestOfHashes(await hashTree(dir));
}

export async function readText(p) {
  return fs.readFile(p, 'utf8');
}

export class NotUtf8Error extends Error {
  constructor(p) {
    super(`${p} geçerli UTF-8 değil; bayt bozulmasını önlemek için dosyaya dokunulmadı.`);
    this.name = 'NotUtf8Error';
  }
}

/** Read a text file strictly as UTF-8. Returns null when missing; throws NotUtf8Error on invalid bytes. */
export async function readUtf8Strict(p) {
  let buf;
  try {
    buf = await fs.readFile(p);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(buf);
  } catch {
    throw new NotUtf8Error(p);
  }
}
