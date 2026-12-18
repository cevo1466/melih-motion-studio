import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { parseFrontmatter } from './frontmatter.js';
import { treeDigest } from './fsutil.js';

const run = promisify(execFile);

export class FetchError extends Error {
  constructor(repo, message) {
    super(`${repo} kaynağı çekilemedi: ${message}`);
    this.name = 'FetchError';
    this.repo = repo;
  }
}
export class MissingSkillError extends Error {
  constructor(name, repo, detail) {
    super(`"${name}" skill'i ${repo} içinde doğrulanamadı: ${detail}. Alternatif seçilmedi.`);
    this.name = 'MissingSkillError';
    this.skill = name;
  }
}
export class IntegrityError extends Error {
  constructor(name, tool, expected, actual) {
    super(`"${name}" (${tool}) içerik özeti sabitlenen değerle eşleşmiyor: beklenen ${expected.slice(0, 12)}…, bulunan ${actual.slice(0, 12)}…`);
    this.name = 'IntegrityError';
    this.skill = name;
  }
}

export function defaultCacheDir(env = process.env, home = homedir()) {
  if (env.MMS_CACHE_DIR) return path.resolve(env.MMS_CACHE_DIR);
  const base = env.XDG_CACHE_HOME || path.join(home, '.cache');
  return path.join(base, 'melih-motion-studio', 'git');
}

async function git(args, opts = {}) {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: 'echo' };
  return run('git', ['-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', ...args], { env, maxBuffer: 16 * 1024 * 1024, ...opts });
}

export async function gitVersion() {
  const { stdout } = await run('git', ['--version']);
  return stdout.trim();
}

async function fetchRepoAt({ repo, ref, paths, gitBase, cacheDir, log }) {
  const dir = path.join(cacheDir, `${repo.replace('/', '__')}@${ref}`);
  const marker = path.join(dir, '.mms-paths.json');
  if (existsSync(marker)) {
    const have = JSON.parse(await readFile(marker, 'utf8'));
    if (paths.every((p) => have.includes(p))) {
      log?.(`önbellek: ${repo}@${ref.slice(0, 7)}`);
      return dir;
    }
    paths = [...new Set([...have, ...paths])];
  }
  const tmp = `${dir}.tmp-${process.pid}`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const url = `${gitBase}${repo}.git`;
  log?.(`git fetch ${repo}@${ref.slice(0, 7)}`);
  try {
    await git(['init', '-q', tmp]);
    await git(['-C', tmp, 'remote', 'add', 'origin', url]);
    await git(['-C', tmp, 'sparse-checkout', 'set', '--no-cone', ...paths.map((p) => `/${p}/`)]);
    await git(['-C', tmp, 'fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', ref]);
    await git(['-C', tmp, 'checkout', '-q', 'FETCH_HEAD']);
    const { stdout } = await git(['-C', tmp, 'rev-parse', 'HEAD']);
    if (stdout.trim() !== ref) throw new Error(`HEAD ${stdout.trim()} != ${ref}`);
  } catch (err) {
    await rm(tmp, { recursive: true, force: true });
    throw new FetchError(repo, (err.stderr || err.message || '').toString().trim().split('\n').slice(-2).join(' '));
  }
  await writeFile(path.join(tmp, '.mms-paths.json'), JSON.stringify(paths));
  await rm(dir, { recursive: true, force: true });
  await mkdir(path.dirname(dir), { recursive: true });
  await rename(tmp, dir);
  return dir;
}

/**
 * Fetch pinned skills. Verifies commit SHA, SKILL.md name and content digest per tool variant.
 * @param {import('./manifest.js').SkillSpec[]} specs
 * @returns {Promise<Map<string, Record<string,string>>>} name → { tool → absolute skill dir }
 */
export async function fetchSkills(specs, { tools = ['claude', 'codex'], gitBase, cacheDir, log, verifyDigest = true } = {}) {
  gitBase = gitBase || process.env.MMS_GIT_BASE || 'https://github.com/';
  cacheDir = cacheDir || defaultCacheDir();
  const byRepo = new Map();
  for (const s of specs) {
    const key = `${s.repo}@${s.ref}`;
    if (!byRepo.has(key)) byRepo.set(key, { repo: s.repo, ref: s.ref, specs: [] });
    byRepo.get(key).specs.push(s);
  }
  const result = new Map();
  for (const { repo, ref, specs: group } of byRepo.values()) {
    const paths = [...new Set(group.flatMap((s) => tools.map((t) => s.variants[t].path)))];
    const root = await fetchRepoAt({ repo, ref, paths, gitBase, cacheDir, log });
    for (const s of group) {
      const dirs = {};
      for (const tool of tools) {
        const v = s.variants[tool];
        const dir = path.join(root, v.path);
        const skillMd = path.join(dir, 'SKILL.md');
        if (!existsSync(skillMd)) throw new MissingSkillError(s.name, repo, `${v.path}/SKILL.md yok`);
        let data;
        try {
          ({ data } = parseFrontmatter(await readFile(skillMd, 'utf8')));
        } catch (err) {
          throw new MissingSkillError(s.name, repo, err.message);
        }
        if (data.name !== s.name) throw new MissingSkillError(s.name, repo, `SKILL.md adı "${data.name}"`);
        if (verifyDigest) {
          const digest = await treeDigest(dir);
          if (digest !== v.contentSha256) throw new IntegrityError(s.name, tool, v.contentSha256, digest);
        }
        dirs[tool] = dir;
      }
      result.set(s.name, dirs);
    }
  }
  return result;
}
