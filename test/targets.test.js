import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { resolveTargets, findProjectRoot } from '../src/targets.js';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'mms-t-'));

test('global varsayılan yollar', () => {
  const home = tmp();
  const [c, x] = resolveTargets({ scope: 'global', agents: ['claude', 'codex'], cwd: home, env: {}, home });
  assert.equal(c.ruleFile, path.join(home, '.claude', 'CLAUDE.md'));
  assert.equal(c.skillsDir, path.join(home, '.claude', 'skills'));
  assert.equal(c.agentsDir, path.join(home, '.claude', 'agents'));
  assert.equal(x.ruleFile, path.join(home, '.codex', 'AGENTS.md'));
  assert.equal(x.skillsDir, path.join(home, '.agents', 'skills'));
  assert.equal(x.agentsDir, path.join(home, '.codex', 'agents'));
  assert.ok(path.isAbsolute(c.skillMdPath) && !c.skillMdPath.includes('_npx'));
  assert.equal(x.skillMdPath, path.join(home, '.agents', 'skills', 'melih-motion-studio', 'SKILL.md'));
});

test('CLAUDE_CONFIG_DIR ve CODEX_HOME esas alınır', () => {
  const home = tmp();
  const env = { CLAUDE_CONFIG_DIR: path.join(home, 'cc'), CODEX_HOME: path.join(home, 'cx') };
  const [c, x] = resolveTargets({ scope: 'global', agents: ['claude', 'codex'], cwd: home, env, home });
  assert.equal(c.ruleFile, path.join(home, 'cc', 'CLAUDE.md'));
  assert.equal(x.ruleFile, path.join(home, 'cx', 'AGENTS.md'));
  assert.equal(x.agentsDir, path.join(home, 'cx', 'agents'));
});

test('dolu override seçilir, boş override seçilmez', () => {
  const home = tmp();
  mkdirSync(path.join(home, '.codex'));
  writeFileSync(path.join(home, '.codex', 'AGENTS.override.md'), '   \n');
  let [x] = resolveTargets({ scope: 'global', agents: ['codex'], cwd: home, env: {}, home });
  assert.equal(x.ruleFile, path.join(home, '.codex', 'AGENTS.md'));
  writeFileSync(path.join(home, '.codex', 'AGENTS.override.md'), '# kural\n');
  [x] = resolveTargets({ scope: 'global', agents: ['codex'], cwd: home, env: {}, home });
  assert.equal(x.ruleFile, path.join(home, '.codex', 'AGENTS.override.md'));
});

test('tek araç seçimi diğerini içermez', () => {
  const home = tmp();
  const t = resolveTargets({ scope: 'global', agents: ['codex'], cwd: home, env: {}, home });
  assert.deepEqual(t.map((x) => x.tool), ['codex']);
});

test('proje: yalnız .claude/CLAUDE.md varsa o seçilir', () => {
  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  mkdirSync(path.join(root, '.claude'));
  writeFileSync(path.join(root, '.claude', 'CLAUDE.md'), 'x');
  const [c] = resolveTargets({ scope: 'project', agents: ['claude'], cwd: root, env: {}, home: tmp() });
  assert.equal(c.ruleFile, path.join(root, '.claude', 'CLAUDE.md'));
  writeFileSync(path.join(root, 'CLAUDE.md'), 'y');
  const [c2] = resolveTargets({ scope: 'project', agents: ['claude'], cwd: root, env: {}, home: tmp() });
  assert.equal(c2.ruleFile, path.join(root, 'CLAUDE.md'));
});

test('boşluk ve Türkçe karakterli yol, alt dizinden çağrı', () => {
  const base = path.join(tmp(), 'tasarım skilli', 'örnek proje');
  const sub = path.join(base, 'alt', 'dizin');
  mkdirSync(sub, { recursive: true });
  mkdirSync(path.join(base, '.git'));
  assert.equal(findProjectRoot(sub), base);
  const [c, x] = resolveTargets({ scope: 'project', agents: ['claude', 'codex'], cwd: sub, env: {}, home: tmp() });
  assert.equal(c.projectRoot, base);
  assert.equal(c.skillMdPath, '.claude/skills/melih-motion-studio/SKILL.md');
  assert.equal(x.skillMdPath, '.agents/skills/melih-motion-studio/SKILL.md');
  assert.equal(x.agentsDir, path.join(base, '.codex', 'agents'));
  assert.deepEqual(c.allowedRoots, [base]);
});
