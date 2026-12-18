import * as path from 'node:path';
import { mkdirSync } from 'node:fs';
import { makeFixtureSources, tmp } from './fixtures.js';
import { runInstall } from '../../src/install.js';
import { runUninstall } from '../../src/uninstall.js';
import { runDoctor } from '../../src/doctor.js';
import { hashTree, digestOfHashes } from '../../src/fsutil.js';

let shared = null;
/** One fixture source set per test file (building repos is the slow part). */
export async function fixtureSources() {
  if (!shared) {
    const d = tmp('mms-src-');
    shared = { dir: d, ...(await makeFixtureSources(d)), cacheDir: path.join(d, 'cache') };
  }
  return shared;
}

export async function makeEnv({ env = {} } = {}) {
  const src = await fixtureSources();
  const home = tmp('mms-home-');
  const base = { home, env, manifestPath: src.manifestPath, gitBase: src.gitBase, cacheDir: src.cacheDir, cwd: home };
  return {
    home,
    src,
    install: (o = {}) => runInstall({ ...base, ...o }),
    uninstall: (o = {}) => runUninstall({ ...base, ...o }),
    doctor: (o = {}) => runDoctor({ ...base, ...o }),
    digest: async (dir = home) => digestOfHashes(await hashTree(dir)),
  };
}

export function makeProject(parent) {
  const root = path.join(parent || tmp('mms-proj-'), 'örnek proje');
  mkdirSync(path.join(root, '.git'), { recursive: true });
  return root;
}
