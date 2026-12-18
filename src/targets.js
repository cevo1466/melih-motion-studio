import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import * as path from 'node:path';
import { MAIN_SKILL } from './manifest.js';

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

/** Nearest ancestor (inclusive) containing .git; falls back to cwd. */
export function findProjectRoot(cwd) {
  let cur = path.resolve(cwd);
  for (;;) {
    if (existsSync(path.join(cur, '.git'))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return path.resolve(cwd);
    cur = parent;
  }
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
 * @typedef {{tool:'claude'|'codex', scope:'global'|'project', projectRoot:string|null, configRoot:string,
 *   skillsDir:string, agentsDir:string, agentExt:'.md'|'.toml', ruleFile:string, stateFile:string,
 *   skillMdPath:string, pinnedDir:string, allowedRoots:string[], displayPath:(abs:string)=>string}} Target
 */

/**
 * Resolve install locations. Pure apart from reading which instruction files exist.
 * @returns {Target[]}
 */
export function resolveTargets({ scope, agents, cwd, env, home }) {
  const out = [];
  const projectRoot = scope === 'project' ? resolveProjectRoot(cwd, home) : null;
  for (const tool of ['claude', 'codex']) {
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
        };
      } else {
        const configRoot = path.resolve(env.CODEX_HOME || path.join(home, '.codex'));
        t = {
          configRoot,
          skillsDir: path.join(home, '.agents', 'skills'),
          agentsDir: path.join(configRoot, 'agents'),
          agentExt: '.toml',
          ruleFile: codexRuleFile(configRoot),
          stateFile: path.join(configRoot, STATE_FILE),
        };
      }
      const roots = [home, t.configRoot];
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
        };
      } else {
        const configRoot = path.join(projectRoot, '.codex');
        t = {
          configRoot,
          skillsDir: path.join(projectRoot, '.agents', 'skills'),
          agentsDir: path.join(configRoot, 'agents'),
          agentExt: '.toml',
          ruleFile: codexRuleFile(projectRoot),
          stateFile: path.join(configRoot, STATE_FILE),
        };
      }
      t.allowedRoots = [projectRoot];
    }
    if (scope === 'project') {
      const globalRoot = tool === 'claude' ? env.CLAUDE_CONFIG_DIR || path.join(home, '.claude') : env.CODEX_HOME || path.join(home, '.codex');
      if (real(t.configRoot) === real(globalRoot)) throw new ProjectRootError(`Proje yapılandırma dizini global dizinle aynı (${t.configRoot}); --project reddedildi.`);
    }
    t.tool = tool;
    t.scope = scope;
    t.projectRoot = projectRoot;
    t.pinnedDir = path.join(t.configRoot, 'melih-motion-studio', 'pinned');
    t.displayPath = (abs) => (projectRoot ? path.relative(projectRoot, abs).split(path.sep).join('/') : abs);
    t.skillMdPath = t.displayPath(path.join(t.skillsDir, MAIN_SKILL, 'SKILL.md'));
    out.push(t);
  }
  return out;
}
