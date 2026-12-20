import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { resolveTargets, findGitRoot, defaultVendorDir, defaultBackupDir, detectInstalledAgents, vendorSkillDir } from '../src/targets.js';
import { assertAllowed, UnsafePathError } from '../src/fsutil.js';
import { serializeState, hydrateState } from '../src/state.js';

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
  assert.equal(findGitRoot(sub), base);
  const [c, x] = resolveTargets({ scope: 'project', agents: ['claude', 'codex'], cwd: sub, env: {}, home: tmp() });
  assert.equal(c.projectRoot, base);
  assert.equal(c.skillMdPath, '.claude/skills/melih-motion-studio/SKILL.md');
  assert.equal(x.skillMdPath, '.agents/skills/melih-motion-studio/SKILL.md');
  assert.equal(x.agentsDir, path.join(base, '.codex', 'agents'));
  assert.ok(c.allowedRoots.includes(base));
  assert.ok(c.allowedRoots.includes(c.vendorDir));
  assert.ok(c.allowedRoots.includes(c.backupDir));
});

test('global allowedRoots ham HOME dizinini içermez ve ~/.bashrc yazımını reddeder', async () => {
  const home = tmp();
  const targets = resolveTargets({ scope: 'global', agents: ['claude', 'codex'], cwd: home, env: {}, home });
  for (const t of targets) {
    assert.ok(!t.allowedRoots.includes(path.resolve(home)), `${t.tool} allowedRoots raw home içermemeli`);
    assert.ok(t.vendorDir && path.isAbsolute(t.vendorDir));
    assert.ok(t.backupDir && path.isAbsolute(t.backupDir));
    await assert.rejects(assertAllowed(path.join(home, '.bashrc'), t.allowedRoots), UnsafePathError);
    await assert.rejects(assertAllowed(path.join(home, '.ssh', 'config'), t.allowedRoots), UnsafePathError);
  }
});

test('defaultVendorDir ve defaultBackupDir XDG ve MMS env değişkenlerine uyar', () => {
  const home = tmp();
  assert.equal(defaultVendorDir({}, home), path.join(home, '.local', 'share', 'melih-motion-studio', 'vendor'));
  assert.equal(defaultVendorDir({ XDG_DATA_HOME: path.join(home, 'xdata') }, home), path.join(home, 'xdata', 'melih-motion-studio', 'vendor'));
  assert.equal(defaultVendorDir({ MMS_VENDOR_DIR: path.join(home, 'custom-v') }, home), path.join(home, 'custom-v'));

  assert.equal(defaultBackupDir({}, home, 'global'), path.join(home, '.local', 'state', 'melih-motion-studio', 'backups', 'global'));
  assert.equal(defaultBackupDir({ MMS_BACKUP_DIR: path.join(home, 'custom-b') }, home, 'project', '/p'), path.join(home, 'custom-b'));
  const pb = defaultBackupDir({}, home, 'project', path.join(home, 'proj-a'));
  assert.ok(pb.startsWith(path.join(home, '.local', 'state', 'melih-motion-studio', 'backups') + path.sep));
  assert.notEqual(pb, defaultBackupDir({}, home, 'project', path.join(home, 'proj-b')));
});

test('serializeState proje state\'inde home/projectRoot sızdırmaz, hydrateState taşınınca yolları kurtarır', () => {
  const home = tmp();
  const root1 = path.join(tmp(), 'proj-1');
  const root2 = path.join(tmp(), 'proj-2');
  mkdirSync(path.join(root1, '.git'), { recursive: true });
  mkdirSync(path.join(root2, '.git'), { recursive: true });
  const [t1] = resolveTargets({ scope: 'project', agents: ['claude'], cwd: root1, env: {}, home });
  const [t2] = resolveTargets({ scope: 'project', agents: ['claude'], cwd: root2, env: {}, home });
  const raw = {
    schemaVersion: 1,
    packageVersion: '2.0.0',
    tool: 'claude',
    scope: 'project',
    root: root1,
    withReact: false,
    skills: {
      'melih-motion-studio': { owner: 'mms', ref: '2.0.0', dir: path.join(root1, '.claude', 'skills', 'melih-motion-studio'), digest: 'a' },
      unslop: { owner: 'mms', ref: 'abc1234', dir: path.join(t1.vendorDir, 'unslop@abc1234'), digest: 'b' },
    },
    agents: {
      'design-director': { file: path.join(root1, '.claude', 'agents', 'design-director.md'), sha: 'c' },
    },
    rule: { file: path.join(root1, 'CLAUDE.md'), blockSha: 'd', inserted: 'x', createdFile: true },
  };
  const serialized = serializeState(raw, t1);
  const dump = JSON.stringify(serialized);
  assert.equal(serialized.pathMode, 'relative');
  assert.equal(serialized.root, null);
  assert.ok(!dump.includes(root1), `root1 sızdı: ${dump}`);
  assert.ok(!dump.includes(home), `home sızdı: ${dump}`);

  const hydrated = hydrateState(serialized, t2);
  assert.equal(hydrated.root, root2);
  assert.equal(hydrated.rule.file, path.join(root2, 'CLAUDE.md'));
  assert.equal(hydrated.agents['design-director'].file, path.join(root2, '.claude', 'agents', 'design-director.md'));
  assert.equal(hydrated.skills['melih-motion-studio'].dir, path.join(root2, '.claude', 'skills', 'melih-motion-studio'));
  assert.equal(hydrated.skills.unslop.dir, path.join(t2.vendorDir, 'unslop@abc1234'));

  // v1 mutlak state'i de şeffaf biçimde rebase eder
  const legacyHydrated = hydrateState(raw, t2);
  assert.equal(legacyHydrated.rule.file, path.join(root2, 'CLAUDE.md'));
  assert.equal(legacyHydrated.skills['melih-motion-studio'].dir, path.join(root2, '.claude', 'skills', 'melih-motion-studio'));
});

test('antigravity hedefi global ve proje yollarını ve dürüst yetenek bayraklarını çözer', () => {
  const home = tmp();
  const [ag] = resolveTargets({ scope: 'global', agents: ['antigravity'], cwd: home, env: {}, home });
  assert.equal(ag.tool, 'antigravity');
  assert.equal(ag.ruleFile, path.join(home, '.gemini', 'GEMINI.md'));
  assert.equal(ag.skillsDir, path.join(home, '.agents', 'skills'));
  assert.equal(ag.agentsDir, path.join(home, '.gemini', 'melih-motion-studio', 'roles'));
  assert.equal(ag.agentExt, '.md');
  assert.deepEqual(ag.capabilities, { nativeRoleFiles: false, runtimeSubagents: true, skillAutoDiscovery: true });
  assert.ok(!ag.allowedRoots.includes(path.resolve(home)));

  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  const [ap] = resolveTargets({ scope: 'project', agents: ['antigravity'], cwd: root, env: {}, home });
  assert.equal(ap.ruleFile, path.join(root, 'GEMINI.md'));
  assert.equal(ap.skillsDir, path.join(root, '.agents', 'skills'));
  assert.equal(ap.agentsDir, path.join(root, '.gemini', 'melih-motion-studio', 'roles'));
  assert.equal(ap.skillMdPath, '.agents/skills/melih-motion-studio/SKILL.md');
});

test('detectInstalledAgents yalnızca mevcut araç dizinlerini tespit eder', () => {
  const home = tmp();
  assert.deepEqual(detectInstalledAgents({ env: {}, home, cwd: home, scope: 'global' }), []);
  mkdirSync(path.join(home, '.claude'));
  assert.deepEqual(detectInstalledAgents({ env: {}, home, cwd: home, scope: 'global' }), ['claude']);
  mkdirSync(path.join(home, '.gemini'));
  assert.deepEqual(detectInstalledAgents({ env: {}, home, cwd: home, scope: 'global' }), ['claude', 'antigravity']);
  mkdirSync(path.join(home, '.codex'));
  assert.deepEqual(detectInstalledAgents({ env: {}, home, cwd: home, scope: 'global' }), ['claude', 'codex', 'antigravity']);
});

test('vendorSkillDir ortak skill\'leri tek klasörde, farklı varyantları araç alt klasöründe tutar', () => {
  const v = '/tmp/vendor';
  const shared = {
    name: 'unslop',
    ref: '1234567890abcdef1234567890abcdef12345678',
    variants: {
      claude: { path: 'a', contentSha256: 'a'.repeat(64) },
      codex: { path: 'a', contentSha256: 'a'.repeat(64) },
      antigravity: { path: 'a', contentSha256: 'a'.repeat(64) },
    },
  };
  assert.equal(vendorSkillDir(v, shared, 'claude'), '/tmp/vendor/unslop@1234567');
  assert.equal(vendorSkillDir(v, shared, 'codex'), '/tmp/vendor/unslop@1234567');
  assert.equal(vendorSkillDir(v, shared, 'antigravity'), '/tmp/vendor/unslop@1234567');

  const split = {
    name: 'impeccable',
    ref: 'abcdef1234567890abcdef1234567890abcdef12',
    variants: {
      claude: { path: '.claude/skills/impeccable', contentSha256: '1'.repeat(64) },
      codex: { path: '.agents/skills/impeccable', contentSha256: '2'.repeat(64) },
      antigravity: { path: '.agents/skills/impeccable', contentSha256: '2'.repeat(64) },
    },
  };
  assert.equal(vendorSkillDir(v, split, 'claude'), '/tmp/vendor/impeccable@abcdef1/claude');
  assert.equal(vendorSkillDir(v, split, 'codex'), '/tmp/vendor/impeccable@abcdef1/codex');
  assert.equal(vendorSkillDir(v, split, 'antigravity'), '/tmp/vendor/impeccable@abcdef1/codex');
});
