import { readFile, rm } from 'node:fs/promises';
import { atomicWriteFile } from './fsutil.js';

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
  return { schemaVersion: 1, packageVersion, tool: target.tool, scope: target.scope, withReact, skills: {}, agents: {}, rule: null };
}
