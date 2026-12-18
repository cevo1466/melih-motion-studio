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
