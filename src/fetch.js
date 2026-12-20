import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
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

/** Cross-platform non-interactive git environment. Avoids GIT_ASKPASS='echo' on win32. */
export function gitEnv(platform = process.platform, env = process.env) {
  const out = { ...env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' };
  if (platform === 'win32') delete out.GIT_ASKPASS;
  else out.GIT_ASKPASS = 'echo';
  return out;
}

/** Detect hook event names declared in a skill's YAML frontmatter `hooks:` field. */
export function detectSkillHooks(frontmatterData) {
  if (!frontmatterData || typeof frontmatterData !== 'object' || !frontmatterData.hooks) return [];
  const h = frontmatterData.hooks;
  if (Array.isArray(h)) return h.length ? ['hooks'] : [];
  if (typeof h === 'object') return Object.keys(h).filter((k) => h[k] != null).sort();
  return [];
}

async function git(args, { timeoutMs = 60000, ...opts } = {}) {
  const env = gitEnv();
  return run('git', ['-c', 'core.autocrlf=false', '-c', 'advice.detachedHead=false', ...args], {
    env,
    maxBuffer: 16 * 1024 * 1024,
    timeout: timeoutMs,
    ...opts,
  });
}

export async function gitVersion() {
  const { stdout } = await run('git', ['--version']);
  return stdout.trim();
}

async function fetchRepoAt({ repo, ref, paths, gitBase, cacheDir, log, timeoutMs }) {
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
  const tmp = `${dir}.tmp-${process.pid}-${randomBytes(4).toString('hex')}`;
  await rm(tmp, { recursive: true, force: true });
  await mkdir(tmp, { recursive: true });
  const url = `${gitBase}${repo}.git`;
  log?.(`git fetch ${repo}@${ref.slice(0, 7)}`);
  try {
    await git(['init', '-q', tmp], { timeoutMs });
    await git(['-C', tmp, 'remote', 'add', 'origin', url], { timeoutMs });
    await git(['-C', tmp, 'sparse-checkout', 'set', '--no-cone', ...paths.map((p) => `/${p}/`)], { timeoutMs });
    await git(['-C', tmp, 'fetch', '-q', '--depth', '1', '--filter=blob:none', 'origin', ref], { timeoutMs });
    await git(['-C', tmp, 'checkout', '-q', 'FETCH_HEAD'], { timeoutMs });
    const { stdout } = await git(['-C', tmp, 'rev-parse', 'HEAD'], { timeoutMs });
    if (stdout.trim() !== ref) throw new Error(`HEAD ${stdout.trim()} != ${ref}`);
  } catch (err) {
    await rm(tmp, { recursive: true, force: true });
    if (err.killed || err.signal === 'SIGTERM' || err.code === 'ETIMEDOUT') {
      throw new FetchError(repo, `zaman aşımı (timeout ${timeoutMs}ms)`);
    }
    throw new FetchError(repo, (err.stderr || err.message || '').toString().trim().split('\n').slice(-2).join(' '));
  }
  await writeFile(path.join(tmp, '.mms-paths.json'), JSON.stringify(paths));
  await rm(dir, { recursive: true, force: true });
  await mkdir(path.dirname(dir), { recursive: true });
  await rename(tmp, dir);
  return dir;
}

/**
 * Fetch pinned skills with bounded concurrency and per-command timeouts.
 * Verifies commit SHA, SKILL.md name and content digest per tool variant, and records
 * any frontmatter `hooks:` events in `hooksDetected` (if a Map is supplied).
 * @param {import('./manifest.js').SkillSpec[]} specs
 * @returns {Promise<Map<string, Record<string,string>>>} name → { tool → absolute skill dir }
 */
export async function fetchSkills(
  specs,
  { tools = ['claude', 'codex'], gitBase, cacheDir, log, verifyDigest = true, concurrency = 4, timeoutMs = 60000, hooksDetected } = {},
) {
  gitBase = gitBase || process.env.MMS_GIT_BASE || 'https://github.com/';
  cacheDir = cacheDir || defaultCacheDir();
  const byRepo = new Map();
  for (const s of specs) {
    const key = `${s.repo}@${s.ref}`;
    if (!byRepo.has(key)) byRepo.set(key, { repo: s.repo, ref: s.ref, specs: [] });
    byRepo.get(key).specs.push(s);
  }
  const groups = [...byRepo.values()];
  const result = new Map();
  let cursor = 0;

  async function processGroup({ repo, ref, specs: group }) {
    const paths = [...new Set(group.flatMap((s) => tools.map((t) => s.variants[t].path)))];
    const root = await fetchRepoAt({ repo, ref, paths, gitBase, cacheDir, log, timeoutMs });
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
        const hookEvents = detectSkillHooks(data);
        if (hookEvents.length && hooksDetected instanceof Map) {
          hooksDetected.set(s.name, [...new Set([...(hooksDetected.get(s.name) || []), ...hookEvents])].sort());
        }
        if (verifyDigest) {
          const digest = await treeDigest(dir);
          if (digest !== v.contentSha256) throw new IntegrityError(s.name, tool, v.contentSha256, digest);
        }
        dirs[tool] = dir;
      }
      result.set(s.name, dirs);
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), groups.length || 1);
  const workers = Array.from({ length: workerCount }, async () => {
    while (cursor < groups.length) {
      const idx = cursor++;
      await processGroup(groups[idx]);
    }
  });
  await Promise.all(workers);
  return result;
}
