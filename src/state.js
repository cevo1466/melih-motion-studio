import { readFile, rm } from 'node:fs/promises';
import * as path from 'node:path';
import { atomicWriteFile, isWithin } from './fsutil.js';

/**
 * @typedef {{schemaVersion:1, packageVersion:string, tool:string, scope:string, withReact:boolean,
 *  skills:Record<string,{owner:'mms'|'foreign', status?:string, ref:string|null, dir:string, files:Record<string,string>}>,
 *  agents:Record<string,{file:string, sha:string}>,
 *  rule:{file:string, blockSha:string, inserted:string}|null}} State
 */

export async function readState(p) {
  try {
    return JSON.parse(await readFile(p, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new Error(`State dosyası okunamadı (${p}): ${err.message}`);
  }
}

export async function writeState(p, state, opts) {
  await atomicWriteFile(p, `${JSON.stringify(state, null, 2)}\n`, opts);
}

export async function removeState(p) {
  await rm(p, { force: true });
}

export function emptyState(target, packageVersion, withReact) {
  return { schemaVersion: 1, packageVersion, tool: target.tool, scope: target.scope, root: target.projectRoot, withReact, skills: {}, agents: {}, rule: null };
}

/**
 * Project state stores absolute paths. When the project folder was moved or copied, rebase every
 * path from the recorded root onto the current one so we never act on another folder's files.
 */
export function rebaseState(state, target) {
  if (!state) return state;
  const cur = target.projectRoot;
  const prev = state.root;
  if (!cur || !prev || path.resolve(prev) === path.resolve(cur)) return state;
  const fix = (p) => (p && path.isAbsolute(p) && isWithin(path.resolve(p), path.resolve(prev)) ? path.join(cur, path.relative(prev, p)) : p);
  if (state.rule?.file) state.rule.file = fix(state.rule.file);
  for (const rec of Object.values(state.skills || {})) {
    rec.dir = fix(rec.dir);
    if (rec.pinned) rec.pinned = fix(rec.pinned);
  }
  for (const rec of Object.values(state.agents || {})) rec.file = fix(rec.file);
  state.root = cur;
  return state;
}

const VENDOR_TOKEN = '$VENDOR';

/**
 * Convert project-scoped state into portable POSIX relative paths (and $VENDOR/... tokens for
 * user-level vendor paths) so zero local absolute paths leak into client repositories.
 */
export function serializeState(state, target) {
  if (!state) return state;
  const out = structuredClone(state);
  if (target.scope !== 'project' || !target.projectRoot) return out;
  const root = path.resolve(target.projectRoot);
  const vendor = target.vendorDir ? path.resolve(target.vendorDir) : null;
  const toPortable = (p) => {
    if (!p) return p;
    const abs = path.resolve(p);
    if (isWithin(abs, root)) return path.relative(root, abs).split(path.sep).join('/') || '.';
    if (vendor && isWithin(abs, vendor)) {
      const rel = path.relative(vendor, abs).split(path.sep).join('/');
      return rel ? `${VENDOR_TOKEN}/${rel}` : VENDOR_TOKEN;
    }
    return p;
  };
  if (out.rule?.file) out.rule.file = toPortable(out.rule.file);
  for (const rec of Object.values(out.skills || {})) {
    if (rec.dir) rec.dir = toPortable(rec.dir);
    if (rec.pinned) rec.pinned = toPortable(rec.pinned);
  }
  for (const rec of Object.values(out.agents || {})) {
    if (rec.file) rec.file = toPortable(rec.file);
  }
  out.root = null;
  out.pathMode = 'relative';
  return out;
}

/**
 * Hydrate a loaded state back into exact absolute paths for the current target.
 * Transparently supports both v2 relative project states and legacy v1 absolute states.
 */
export function hydrateState(state, target) {
  if (!state) return null;
  const out = structuredClone(state);
  if (out.pathMode === 'relative' && target.projectRoot) {
    const root = path.resolve(target.projectRoot);
    const vendor = target.vendorDir ? path.resolve(target.vendorDir) : null;
    const fromPortable = (p) => {
      if (!p) return p;
      if (p === VENDOR_TOKEN && vendor) return vendor;
      if (p.startsWith(`${VENDOR_TOKEN}/`) && vendor) {
        return path.join(vendor, ...p.slice(VENDOR_TOKEN.length + 1).split('/'));
      }
      if (!path.isAbsolute(p)) return path.resolve(root, ...p.split('/'));
      return p;
    };
    if (out.rule?.file) out.rule.file = fromPortable(out.rule.file);
    for (const rec of Object.values(out.skills || {})) {
      if (rec.dir) rec.dir = fromPortable(rec.dir);
      if (rec.pinned) rec.pinned = fromPortable(rec.pinned);
    }
    for (const rec of Object.values(out.agents || {})) {
      if (rec.file) rec.file = fromPortable(rec.file);
    }
    out.root = root;
    return out;
  }
  return rebaseState(out, target);
}
