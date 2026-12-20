import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import * as path from 'node:path';
import { isWithin } from './fsutil.js';
import { MAIN_SKILL, TOOLS } from './manifest.js';

export const STATE_FILE = 'melih-motion-studio.state.json';

export class ProjectRootError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ProjectRootError';
  }
}

function real(p) {
  try {
    return realpathSync(p);
  } catch {
    return path.resolve(p);
  }
}

/** Nearest ancestor (inclusive) containing .git, or null. */
export function findGitRoot(cwd) {
  let cur = path.resolve(cwd);
  for (;;) {
    if (existsSync(path.join(cur, '.git'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

/**
 * Project root for --project. Refuses when no git repository is found or when the root is the
 * home directory (that would collide with the global install).
 */
export function resolveProjectRoot(cwd, home) {
  const root = findGitRoot(cwd);
  if (!root) throw new ProjectRootError(`--project için git deposu bulunamadı (${cwd}). Proje kökünde "git init" çalıştırın ya da --global kullanın.`);
  if (real(root) === real(home)) throw new ProjectRootError(`Proje kökü ana dizininizle aynı (${root}); bu, global kurulumla çakışır. Proje klasörünün içinden çalıştırın ya da --global kullanın.`);
  return root;
}

export function defaultVendorDir(env = process.env, home) {
  if (env.MMS_VENDOR_DIR) return path.resolve(env.MMS_VENDOR_DIR);
  const base = env.XDG_DATA_HOME || path.join(home, '.local', 'share');
  return path.resolve(path.join(base, 'melih-motion-studio', 'vendor'));
}

export function defaultBackupDir(env = process.env, home, scope = 'global', projectRoot = null) {
  if (env.MMS_BACKUP_DIR) return path.resolve(env.MMS_BACKUP_DIR);
  const base = env.XDG_STATE_HOME || path.join(home, '.local', 'state');
  const bucket = scope === 'project' && projectRoot
    ? createHash('sha256').update(path.resolve(projectRoot)).digest('hex').slice(0, 12)
    : 'global';
  return path.resolve(path.join(base, 'melih-motion-studio', 'backups', bucket));
}

/**
 * Deterministic isolated vendor path for one manifest skill.
 * Shared across all tools when variants are identical; splits only when content differs
 * (e.g. `impeccable`), with Antigravity reusing Codex's variant when identical.
 */
export function vendorSkillDir(vendorDir, spec, tool) {
  const ref7 = spec.ref.slice(0, 7);
  const base = path.join(vendorDir, `${spec.name}@${ref7}`);
  const shas = new Set(Object.values(spec.variants || {}).map((v) => v?.contentSha256).filter(Boolean));
  if (shas.size <= 1) return base;
  const v = spec.variants?.[tool];
  const canonicalTool =
    tool === 'antigravity' && spec.variants?.codex && v?.contentSha256 === spec.variants.codex.contentSha256
      ? 'codex'
      : tool;
  return path.join(base, canonicalTool);
}

/**
 * Detect which supported agent harnesses already exist on disk without fabricating missing ones.
 * @returns {('claude'|'codex'|'antigravity')[]}
 */
export function detectInstalledAgents({ env = process.env, home, cwd = process.cwd(), scope = 'global' } = {}) {
  const detected = [];
  if (scope === 'project') {
    const root = findGitRoot(cwd);
    if (root) {
      if (existsSync(path.join(root, '.claude')) || existsSync(path.join(root, 'CLAUDE.md'))) detected.push('claude');
      if (existsSync(path.join(root, '.codex')) || existsSync(path.join(root, 'AGENTS.md')) || existsSync(path.join(root, 'AGENTS.override.md'))) detected.push('codex');
      if (existsSync(path.join(root, '.gemini')) || existsSync(path.join(root, 'GEMINI.md'))) detected.push('antigravity');
      if (detected.length) return detected;
    }
  }
  if (existsSync(path.resolve(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')))) detected.push('claude');
  if (existsSync(path.resolve(env.CODEX_HOME || path.join(home, '.codex')))) detected.push('codex');
  if (existsSync(path.resolve(env.GEMINI_HOME || path.join(home, '.gemini')))) detected.push('antigravity');
  return detected;
}

export function isFilled(p) {
  try {
    if (!statSync(p).isFile()) return false;
    return readFileSync(p, 'utf8').trim().length > 0;
  } catch {
    return false;
  }
}

/** Codex: a non-empty AGENTS.override.md in the same directory wins; never create one. */
export function codexRuleFile(dir) {
  const override = path.join(dir, 'AGENTS.override.md');
  return isFilled(override) ? override : path.join(dir, 'AGENTS.md');
}

/** Claude project: prefer existing ./CLAUDE.md, then ./.claude/CLAUDE.md, else create ./CLAUDE.md. */
export function claudeProjectRuleFile(root) {
  const a = path.join(root, 'CLAUDE.md');
  const b = path.join(root, '.claude', 'CLAUDE.md');
  if (existsSync(a)) return a;
  if (existsSync(b)) return b;
  return a;
}

/**
 * @typedef {{tool:'claude'|'codex'|'antigravity', scope:'global'|'project', projectRoot:string|null, configRoot:string,
 *   skillsDir:string, agentsDir:string, agentExt:'.md'|'.toml', ruleFile:string, stateFile:string,
 *   skillMdPath:string, pinnedDir:string, vendorDir:string, backupDir:string,
 *   capabilities:{nativeRoleFiles:boolean, runtimeSubagents:boolean, skillAutoDiscovery:boolean},
 *   allowedRoots:string[], displayPath:(abs:string)=>string}} Target
 */

/**
 * Resolve install locations. Pure apart from reading which instruction files exist.
 * @returns {Target[]}
 */
export function resolveTargets({ scope, agents, cwd, env, home }) {
  const out = [];
  const projectRoot = scope === 'project' ? resolveProjectRoot(cwd, home) : null;
  const vendorDir = defaultVendorDir(env, home);
  const backupDir = defaultBackupDir(env, home, scope, projectRoot);
  for (const tool of TOOLS) {
    if (!agents.includes(tool)) continue;
    let t;
    if (scope === 'global') {
      if (tool === 'claude') {
        const configRoot = path.resolve(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'));
        t = {
          configRoot,
          skillsDir: path.join(configRoot, 'skills'),
          agentsDir: path.join(configRoot, 'agents'),
          agentExt: '.md',
          ruleFile: path.join(configRoot, 'CLAUDE.md'),
          stateFile: path.join(configRoot, STATE_FILE),
          capabilities: { nativeRoleFiles: true, runtimeSubagents: true, skillAutoDiscovery: true },
        };
      } else if (tool === 'codex') {
        const configRoot = path.resolve(env.CODEX_HOME || path.join(home, '.codex'));
        t = {
          configRoot,
          skillsDir: path.join(home, '.agents', 'skills'),
          agentsDir: path.join(configRoot, 'agents'),
          agentExt: '.toml',
          ruleFile: codexRuleFile(configRoot),
          stateFile: path.join(configRoot, STATE_FILE),
          capabilities: { nativeRoleFiles: true, runtimeSubagents: true, skillAutoDiscovery: true },
        };
      } else {
        const configRoot = path.resolve(env.GEMINI_HOME || path.join(home, '.gemini'));
        t = {
          configRoot,
          skillsDir: path.join(home, '.agents', 'skills'),
          agentsDir: path.join(configRoot, 'melih-motion-studio', 'roles'),
          agentExt: '.md',
          ruleFile: path.join(configRoot, 'GEMINI.md'),
          stateFile: path.join(configRoot, STATE_FILE),
          capabilities: { nativeRoleFiles: false, runtimeSubagents: true, skillAutoDiscovery: true },
        };
      }
      const roots = [t.configRoot, t.skillsDir, path.dirname(t.ruleFile), vendorDir, backupDir];
      t.allowedRoots = [...new Set(roots.map((r) => path.resolve(r)))];
    } else {
      if (tool === 'claude') {
        const configRoot = path.join(projectRoot, '.claude');
        t = {
          configRoot,
          skillsDir: path.join(configRoot, 'skills'),
          agentsDir: path.join(configRoot, 'agents'),
          agentExt: '.md',
          ruleFile: claudeProjectRuleFile(projectRoot),
          stateFile: path.join(configRoot, STATE_FILE),
          capabilities: { nativeRoleFiles: true, runtimeSubagents: true, skillAutoDiscovery: true },
        };
      } else if (tool === 'codex') {
        const configRoot = path.join(projectRoot, '.codex');
        t = {
          configRoot,
          skillsDir: path.join(projectRoot, '.agents', 'skills'),
          agentsDir: path.join(configRoot, 'agents'),
          agentExt: '.toml',
          ruleFile: codexRuleFile(projectRoot),
          stateFile: path.join(configRoot, STATE_FILE),
          capabilities: { nativeRoleFiles: true, runtimeSubagents: true, skillAutoDiscovery: true },
        };
      } else {
        const configRoot = path.join(projectRoot, '.gemini');
        t = {
          configRoot,
          skillsDir: path.join(projectRoot, '.agents', 'skills'),
          agentsDir: path.join(configRoot, 'melih-motion-studio', 'roles'),
          agentExt: '.md',
          ruleFile: path.join(projectRoot, 'GEMINI.md'),
          stateFile: path.join(configRoot, STATE_FILE),
          capabilities: { nativeRoleFiles: false, runtimeSubagents: true, skillAutoDiscovery: true },
        };
      }
      t.allowedRoots = [...new Set([projectRoot, vendorDir, backupDir].map((r) => path.resolve(r)))];
    }
    if (scope === 'project') {
      const globalRoot =
        tool === 'claude'
          ? env.CLAUDE_CONFIG_DIR || path.join(home, '.claude')
          : tool === 'codex'
            ? env.CODEX_HOME || path.join(home, '.codex')
            : env.GEMINI_HOME || path.join(home, '.gemini');
      if (real(t.configRoot) === real(globalRoot)) throw new ProjectRootError(`Proje yapılandırma dizini global dizinle aynı (${t.configRoot}); --project reddedildi.`);
    }
    t.tool = tool;
    t.scope = scope;
    t.projectRoot = projectRoot;
    t.vendorDir = vendorDir;
    t.backupDir = backupDir;
    t.pinnedDir = path.join(t.configRoot, 'melih-motion-studio', 'pinned');
    t.displayPath = (abs) => (projectRoot && isWithin(path.resolve(abs), path.resolve(projectRoot))
      ? path.relative(projectRoot, abs).split(path.sep).join('/')
      : abs);
    t.skillMdPath = t.displayPath(path.join(t.skillsDir, MAIN_SKILL, 'SKILL.md'));
    out.push(t);
  }
  return out;
}
