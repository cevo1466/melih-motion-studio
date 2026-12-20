import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, readdirSync, symlinkSync, appendFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { makeEnv, makeProject } from './helpers/env.js';
import { tmp, makeFixtureSources } from './helpers/fixtures.js';
import { BEGIN } from '../src/rules.js';
import { LockedError } from '../src/lock.js';
import { runInstall } from '../src/install.js';
import { defaultVendorDir, vendorSkillDir } from '../src/targets.js';
import { selectSkills } from '../src/manifest.js';
import { digestOfHashes, hashTree, treeDigest } from '../src/fsutil.js';

const count = (s, sub) => s.split(sub).length - 1;
const skillDirs = (d) => (existsSync(d) ? readdirSync(d).filter((e) => existsSync(path.join(d, e, 'SKILL.md'))) : []);

test('temiz global kurulum: üst dizinde yalnız melih-motion-studio, 21 skill izole vendor\'da, 2 rol ve tek blok', async () => {
  const e = await makeEnv();
  const r = await e.install();
  assert.equal(r.ok, true, JSON.stringify(r.targets.map((t) => [t.tool, t.rule, t.warnings])));
  const [c, x] = r.targets;
  assert.equal(c.counts.skills, 22);
  assert.equal(x.counts.skills, 22);
  assert.equal(c.skills.vendored.length, 21);
  assert.equal(x.skills.vendored.length, 21);
  assert.equal(c.counts.agents, 2);

  // Üst-seviye skill dizinlerinde YALNIZ melih-motion-studio bulunur (sıfır tetikleme çakışması)
  assert.deepEqual(skillDirs(path.join(e.home, '.claude', 'skills')), ['melih-motion-studio']);
  assert.deepEqual(skillDirs(path.join(e.home, '.agents', 'skills')), ['melih-motion-studio']);

  // 21 bağımlılık tek kopya olarak vendorDir altında tutulur
  const vDir = defaultVendorDir({}, e.home);
  const specs = selectSkills(e.src.manifest, { withReact: false });
  for (const s of specs) {
    const cPath = vendorSkillDir(vDir, s, 'claude');
    const xPath = vendorSkillDir(vDir, s, 'codex');
    assert.ok(existsSync(path.join(cPath, 'SKILL.md')), `${s.name} claude vendor eksik`);
    assert.ok(existsSync(path.join(xPath, 'SKILL.md')), `${s.name} codex vendor eksik`);
    assert.equal(await treeDigest(cPath), s.variants.claude.contentSha256);
    assert.equal(await treeDigest(xPath), s.variants.codex.contentSha256);
  }
  // impeccable araç başına doğru varyantı vendor alt klasöründe barındırır
  const impSpec = specs.find((s) => s.name === 'impeccable');
  assert.ok(readFileSync(path.join(vendorSkillDir(vDir, impSpec, 'claude'), 'SKILL.md'), 'utf8').includes('(claude)'));
  assert.ok(readFileSync(path.join(vendorSkillDir(vDir, impSpec, 'codex'), 'SKILL.md'), 'utf8').includes('(codex)'));

  assert.ok(existsSync(path.join(e.home, '.claude', 'agents', 'design-director.md')));
  assert.ok(existsSync(path.join(e.home, '.codex', 'agents', 'motion-director.toml')));
  const claudeMd = readFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), 'utf8');
  const agentsMd = readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8');
  assert.equal(count(claudeMd, BEGIN), 1);
  assert.equal(count(agentsMd, BEGIN), 1);
  assert.ok(claudeMd.includes(path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'SKILL.md')));
  assert.ok(agentsMd.includes(path.join(e.home, '.agents', 'skills', 'melih-motion-studio', 'SKILL.md')));

  // installed-paths.md ve roller izole vendor yollarını gösterir
  const unslopSpec = specs.find((s) => s.name === 'unslop');
  const unslopVendorMd = path.join(vendorSkillDir(vDir, unslopSpec, 'claude'), 'SKILL.md');
  const cp = readFileSync(path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'references', 'installed-paths.md'), 'utf8');
  const xp = readFileSync(path.join(e.home, '.agents', 'skills', 'melih-motion-studio', 'references', 'installed-paths.md'), 'utf8');
  assert.ok(cp.includes(unslopVendorMd) && !cp.includes('/.agents/skills/'));
  assert.ok(xp.includes(unslopVendorMd) && !xp.includes('/.claude/skills/'));
  assert.ok(readFileSync(path.join(e.home, '.codex', 'agents', 'design-director.toml'), 'utf8').includes(unslopVendorMd));

  const d = await e.doctor();
  assert.equal(d.ok, true, JSON.stringify(d.targets.map((t) => t.problems)));
});

test('--with-react: 23 skill (gsap-react vendor\'da, üst dizinde değil)', async () => {
  const e = await makeEnv();
  const r = await e.install({ withReact: true, agents: ['claude'] });
  assert.equal(r.targets[0].counts.skills, 23);
  assert.deepEqual(skillDirs(path.join(e.home, '.claude', 'skills')), ['melih-motion-studio']);
  const reactSpec = selectSkills(e.src.manifest, { withReact: true }).find((s) => s.name === 'gsap-react');
  const reactVendor = vendorSkillDir(defaultVendorDir({}, e.home), reactSpec, 'claude');
  assert.ok(existsSync(path.join(reactVendor, 'SKILL.md')));
  assert.ok(readFileSync(path.join(e.home, '.claude', 'agents', 'motion-director.md'), 'utf8').includes(path.join(reactVendor, 'SKILL.md')));
});

test('ikinci kurulum hiçbir dosyayı değiştirmez ve ikinci blok eklemez', async () => {
  const e = await makeEnv();
  await e.install();
  const before = await e.digest();
  const r = await e.install();
  assert.equal(r.ok, true);
  assert.deepEqual(r.plannedOps, []);
  assert.equal(await e.digest(), before);
});

test('tek araç seçimi diğer aracın dosyalarına dokunmaz', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  assert.ok(!existsSync(path.join(e.home, '.codex')));
  assert.ok(!existsSync(path.join(e.home, '.agents')));
  assert.ok(!existsSync(path.join(e.home, '.gemini')));
});

test('--dry-run hiçbir şey yazmaz ama planı gösterir', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.claude'));
  writeFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), 'mevcut\n');
  const before = await e.digest();
  const r = await e.install({ dryRun: true });
  assert.equal(await e.digest(), before);
  assert.ok(r.plannedOps.some((o) => o.includes('CLAUDE.md')));
  assert.ok(r.plannedOps.some((o) => o.startsWith('kur ')));
  assert.ok(!existsSync(path.join(e.home, '.claude', 'skills')));
});

test('üst dizinde yabancı skill varsa dokunulmaz, çakışma uyarısı verilir ve roller izole vendor kopyasını kullanır', async () => {
  const e = await makeEnv();
  const fs1 = path.join(e.home, '.claude', 'skills', 'find-skills');
  mkdirSync(fs1, { recursive: true });
  writeFileSync(path.join(fs1, 'SKILL.md'), '---\nname: find-skills\ndescription: başka sürüm\n---\nkullanıcının\n');
  const r = await e.install({ agents: ['claude'] });
  const t = r.targets[0];
  assert.equal(r.ok, true);
  assert.equal(readFileSync(path.join(fs1, 'SKILL.md'), 'utf8').includes('kullanıcının'), true);
  assert.ok(t.warnings.some((w) => w.includes('find-skills') && w.includes('çakışma')));
  const paths = readFileSync(path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'references', 'installed-paths.md'), 'utf8');
  assert.ok(paths.includes(defaultVendorDir({}, e.home)));
  assert.equal(t.rule.action, 'inserted');
  const d = await e.doctor({ agents: ['claude'] });
  assert.equal(d.ok, true);
  assert.ok(d.targets[0].isolation.topLevelDuplicates.includes('find-skills'));
});

test('v1 → v2 geçişi: 19 değişmemiş v1 skill üst dizinden temizlenir, değiştirilmiş ve yabancı skill korunur', async () => {
  const e = await makeEnv();
  const claudeSkills = path.join(e.home, '.claude', 'skills');
  mkdirSync(claudeSkills, { recursive: true });
  const specs = selectSkills(e.src.manifest, { withReact: false });
  const v1SkillsState = {};

  // 20 skill'i v1 tarzında üst dizine kur (19'u değişmemiş, 1'i kullanıcı tarafından değiştirilmiş)
  for (let i = 0; i < 20; i++) {
    const s = specs[i];
    const dir = path.join(claudeSkills, s.name);
    mkdirSync(path.join(dir, 'references'), { recursive: true });
    writeFileSync(path.join(dir, 'SKILL.md'), `---\nname: ${s.name}\ndescription: v1\n---\n# ${s.name}\n`);
    writeFileSync(path.join(dir, 'references', 'helper.md'), 'v1\n');
    const origDigest = digestOfHashes(await hashTree(dir));
    v1SkillsState[s.name] = { owner: 'mms', ref: s.ref, dir, digest: origDigest };
    if (i === 19) {
      appendFileSync(path.join(dir, 'SKILL.md'), '\nkullanıcı değişikliği\n');
    }
  }
  const modifiedName = specs[19].name;
  // 21. skill yabancı olarak (state kaydı olmadan) üst dizinde bulunsun
  const foreignName = specs[20].name;
  const foreignDir = path.join(claudeSkills, foreignName);
  mkdirSync(foreignDir, { recursive: true });
  writeFileSync(path.join(foreignDir, 'SKILL.md'), `---\nname: ${foreignName}\ndescription: yabancı\n---\nyabancı içerik\n`);

  writeFileSync(
    path.join(e.home, '.claude', 'melih-motion-studio.state.json'),
    JSON.stringify({ schemaVersion: 1, packageVersion: '1.0.0', tool: 'claude', scope: 'global', root: null, withReact: false, skills: v1SkillsState, agents: {}, rule: null }, null, 2),
  );

  const r = await e.install({ mode: 'update', agents: ['claude'] });
  assert.equal(r.ok, true, JSON.stringify(r.targets[0].warnings));
  const t = r.targets[0];
  assert.equal(t.skills.migratedFromTopLevel.length, 19);
  // 19 değişmemiş v1 kopyası üst dizinden silinmiş olmalı
  for (let i = 0; i < 19; i++) {
    assert.ok(!existsSync(path.join(claudeSkills, specs[i].name)), `${specs[i].name} üst dizinden taşınmalıydı`);
  }
  // Değiştirilmiş ve yabancı kopyalar korunmuş olmalı
  assert.ok(readFileSync(path.join(claudeSkills, modifiedName, 'SKILL.md'), 'utf8').includes('kullanıcı değişikliği'));
  assert.ok(readFileSync(path.join(foreignDir, 'SKILL.md'), 'utf8').includes('yabancı içerik'));
  assert.ok(t.warnings.some((w) => w.includes(modifiedName)));
  assert.ok(t.warnings.some((w) => w.includes(foreignName)));
  // Tüm 21 skill vendorDir'de doğrulanmış olmalı
  assert.equal(t.skills.vendored.length, 21);
});

test('hooks: içeren üçüncü parti skill hooksIsolated\'a kaydedilir ve asla üst skill dizinine yazılmaz', async () => {
  const d = tmp('mms-hook-');
  const work = path.join(d, 'work');
  const bare = path.join(d, 'repos', 'org', 'hooked.git');
  const gitSync = (args, cwd) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'pipe' });
  const src = await makeFixtureSources(path.join(d, 'base'));
  // design-taste-frontend reposunu hooks: ile değiştirip yeniden paketle
  const manifest = structuredClone(src.manifest);
  mkdirSync(path.join(work, 'skills', 'taste-skill'), { recursive: true });
  writeFileSync(
    path.join(work, 'skills', 'taste-skill', 'SKILL.md'),
    '---\nname: design-taste-frontend\ndescription: hooklu\nhooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: node gate.mjs\n---\n# taste\n',
  );
  gitSync(['init', '-q'], work);
  gitSync(['add', '-A'], work);
  gitSync(['commit', '-q', '-m', 'init'], work);
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work }).toString().trim();
  mkdirSync(path.dirname(bare), { recursive: true });
  gitSync(['clone', '-q', '--bare', work, bare], d);
  gitSync(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  gitSync(['config', 'uploadpack.allowFilter', 'true'], bare);
  const digest = await treeDigest(path.join(work, 'skills', 'taste-skill'));
  const entry = manifest.sources.find((g) => g.repo === 'leonxlnx/taste-skill');
  entry.ref = sha;
  entry.skills[0].contentSha256 = digest;
  // bare repo'yu base/repos/leonxlnx/taste-skill.git olarak kopyala
  const { cpSync, rmSync } = await import('node:fs');
  const targetBare = path.join(d, 'base', 'repos', 'leonxlnx', 'taste-skill.git');
  rmSync(targetBare, { recursive: true, force: true });
  cpSync(bare, targetBare, { recursive: true });
  const mPath = path.join(d, 'manifest.json');
  writeFileSync(mPath, JSON.stringify(manifest, null, 2));

  const home = tmp('mms-hookhome-');
  const r = await runInstall({ home, cwd: home, env: {}, agents: ['claude'], manifestPath: mPath, gitBase: src.gitBase, cacheDir: path.join(d, 'cache') });
  assert.equal(r.ok, true);
  assert.deepEqual(r.targets[0].hooksIsolated['design-taste-frontend'], ['Stop']);
  assert.ok(!existsSync(path.join(home, '.claude', 'skills', 'design-taste-frontend')));
});

test('install mevcut geçerli vendor sürümünü korur; update yeni manifest SHA\'sına yükseltir ve eski sürümü temizler', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const vDir = defaultVendorDir({}, e.home);
  const v1Unslop = vendorSkillDir(vDir, selectSkills(e.src.manifest).find((s) => s.name === 'unslop'), 'claude');
  assert.ok(existsSync(v1Unslop));

  const d2 = tmp('mms-up2-');
  const v2 = await makeFixtureSources(d2, { version: 'v2' });
  const v2Unslop = vendorSkillDir(vDir, selectSkills(v2.manifest).find((s) => s.name === 'unslop'), 'claude');

  // mode: 'install' mevcut geçerli sürümü korur
  const rInstall = await runInstall({ mode: 'install', agents: ['claude'], home: e.home, cwd: e.home, env: {}, manifestPath: v2.manifestPath, gitBase: v2.gitBase, cacheDir: path.join(d2, 'c') });
  assert.equal(rInstall.ok, true);
  assert.equal(rInstall.targets[0].skills.unchanged.length, 21);
  assert.ok(existsSync(v1Unslop));
  assert.ok(!existsSync(v2Unslop));

  // mode: 'update' yükseltir ve eski <name>@<oldRef7> dizinini temizler
  const rUpdate = await runInstall({ mode: 'update', agents: ['claude'], home: e.home, cwd: e.home, env: {}, manifestPath: v2.manifestPath, gitBase: v2.gitBase, cacheDir: path.join(d2, 'c') });
  assert.equal(rUpdate.ok, true);
  assert.equal(rUpdate.targets[0].skills.upgraded.length, 21);
  assert.ok(existsSync(v2Unslop));
  assert.ok(!existsSync(v1Unslop), 'eski vendor sürümü temizlenmeli');
});

test('bozulmuş vendor dizini diskte olsa bile digest kontrolü ile onarılır', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const vDir = defaultVendorDir({}, e.home);
  const unslopSpec = selectSkills(e.src.manifest).find((s) => s.name === 'unslop');
  const unslopDir = vendorSkillDir(vDir, unslopSpec, 'claude');
  appendFileSync(path.join(unslopDir, 'SKILL.md'), '\nBOZUK\n');

  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.ok, true);
  assert.equal(await treeDigest(unslopDir), unslopSpec.variants.claude.contentSha256);
});

test('claude + codex + antigravity birlikte ve ardışık kurulumda .agents/skills paylaşımı çakışmaz', async () => {
  const e = await makeEnv();
  const r = await e.install({ agents: ['claude', 'codex', 'antigravity'] });
  assert.equal(r.ok, true, JSON.stringify(r.targets.map((t) => [t.tool, t.main, t.rule, t.warnings])));
  assert.deepEqual(skillDirs(path.join(e.home, '.agents', 'skills')), ['melih-motion-studio']);
  assert.ok(existsSync(path.join(e.home, '.gemini', 'GEMINI.md')));
  assert.ok(existsSync(path.join(e.home, '.gemini', 'melih-motion-studio', 'roles', 'design-director.md')));
  const ag = r.targets.find((t) => t.tool === 'antigravity');
  assert.equal(ag.capabilities.nativeRoleFiles, false);
  assert.equal(ag.capabilities.runtimeSubagents, true);
  const d = await e.doctor({ agents: ['claude', 'codex', 'antigravity'] });
  assert.equal(d.ok, true, JSON.stringify(d.targets.map((t) => [t.tool, t.problems])));

  // Ardışık kurulum: önce codex, sonra antigravity
  const e2 = await makeEnv();
  assert.equal((await e2.install({ agents: ['codex'] })).ok, true);
  const rAg = await e2.install({ agents: ['antigravity'] });
  assert.equal(rAg.ok, true, JSON.stringify(rAg.targets[0].warnings));
  assert.equal((await e2.doctor({ agents: ['codex', 'antigravity'] })).ok, true);
});

test('yabancı rol dosyası varsa kural etkinleşmez ve dosya korunur', async () => {
  const e = await makeEnv();
  const f = path.join(e.home, '.claude', 'agents', 'design-director.md');
  mkdirSync(path.dirname(f), { recursive: true });
  writeFileSync(f, 'benim ajanım');
  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.ok, false);
  assert.equal(r.targets[0].rule.action, 'blocked');
  assert.equal(readFileSync(f, 'utf8'), 'benim ajanım');
  assert.ok(!existsSync(path.join(e.home, '.claude', 'CLAUDE.md')));
});

test('eksik skill: kural yazılmaz, yarım dizin kalmaz; düzeltilince tamamlanır', async () => {
  const d = tmp('mms-omit-');
  const bad = await makeFixtureSources(d, { omit: 'gsap-utils' });
  const home = tmp('mms-home-');
  await assert.rejects(
    runInstall({ home, cwd: home, env: {}, manifestPath: bad.manifestPath, gitBase: bad.gitBase, cacheDir: path.join(d, 'c') }),
    /gsap-utils/,
  );
  assert.ok(!existsSync(path.join(home, '.claude', 'CLAUDE.md')));
  assert.deepEqual(skillDirs(path.join(home, '.claude', 'skills')), []);
  const e = await makeEnv();
  const r = await runInstall({ home, cwd: home, env: {}, manifestPath: e.src.manifestPath, gitBase: e.src.gitBase, cacheDir: e.src.cacheDir });
  assert.equal(r.ok, true);
});

test('kural yazılmadan önce kesinti: rollback HOME\'u kurulum öncesine döndürür', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.claude'));
  writeFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), 'kullanıcı\r\n');
  const before = await e.digest();
  await assert.rejects(e.install({ faultInjection: 'before-rule' }), /yapay kesinti/);
  assert.equal(await e.digest(), before);
  const r = await e.install();
  assert.equal(r.ok, true);
});

test('eş zamanlı iki kurulumdan biri kilit hatası alır', async () => {
  const e = await makeEnv();
  const results = await Promise.allSettled([e.install({ agents: ['claude'] }), e.install({ agents: ['claude'] })]);
  const rejected = results.filter((x) => x.status === 'rejected');
  assert.equal(rejected.length, 1);
  assert.ok(rejected[0].reason instanceof LockedError);
  assert.equal(results.find((x) => x.status === 'fulfilled').value.ok, true);
});

test('dolu CLAUDE.md (CRLF, 0600): yalnız blok eklenir, izin korunur, yedek backupDir\'e alınır', async () => {
  const e = await makeEnv();
  const f = path.join(e.home, '.claude', 'CLAUDE.md');
  mkdirSync(path.dirname(f));
  writeFileSync(f, '# Benim kurallarım\r\nTürkçe satır', { mode: 0o600 });
  const r = await e.install({ agents: ['claude'] });
  const text = readFileSync(f, 'utf8');
  assert.ok(text.startsWith('# Benim kurallarım\r\nTürkçe satır\r\n\r\n<!-- melih'));
  assert.ok(!/(?<!\r)\n/.test(text));
  assert.equal(statSync(f).mode & 0o777, 0o600);
  assert.equal(r.targets[0].backups.length, 1);
  assert.ok(r.targets[0].backups[0].startsWith(r.targets[0].backupDir + path.sep));
  assert.equal(readFileSync(r.targets[0].backups[0], 'utf8'), '# Benim kurallarım\r\nTürkçe satır');
});

test('--no-rules kural dosyasına dokunmaz', async () => {
  const e = await makeEnv();
  const r = await e.install({ rules: false });
  assert.equal(r.targets[0].rule.action, 'skipped-no-rules');
  assert.ok(!existsSync(path.join(e.home, '.claude', 'CLAUDE.md')));
  assert.ok(!existsSync(path.join(e.home, '.codex', 'AGENTS.md')));
  assert.equal(r.targets[0].counts.skills, 22);
});

test('izinli kök dışını (veya ~/.bashrc\'yi) gösteren CLAUDE.md symlinki: kurulum geri alınır', async () => {
  const e = await makeEnv();
  writeFileSync(path.join(e.home, '.bashrc'), 'export SAFE=1\n');
  mkdirSync(path.join(e.home, '.claude'));
  symlinkSync(path.join(e.home, '.bashrc'), path.join(e.home, '.claude', 'CLAUDE.md'));
  const before = await e.digest();
  await assert.rejects(e.install({ agents: ['claude'] }), /İzin verilen dizinlerin dışına/);
  assert.equal(readFileSync(path.join(e.home, '.bashrc'), 'utf8'), 'export SAFE=1\n');
  assert.equal(await e.digest(), before);
});

// Talimat dosyalarının bir arada bulunduğu senaryolar (her biri ayrı)
test('senaryo a: yalnız CLAUDE.md (global)', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.claude'));
  writeFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), 'a\n');
  await e.install();
  assert.equal(count(readFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), 'utf8'), BEGIN), 1);
  assert.equal(count(readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8'), BEGIN), 1);
});

test('senaryo b: yalnız AGENTS.md (global)', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.codex'));
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.md'), '# codex\n');
  await e.install({ agents: ['codex'] });
  const t = readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8');
  assert.ok(t.startsWith('# codex\n\n'));
  assert.equal(count(t, BEGIN), 1);
});

test('senaryo c: AGENTS.md + dolu AGENTS.override.md → blok override\'da, AGENTS.md değişmez', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.codex'));
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'temel\n');
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), 'geçersiz kılan\n');
  await e.install({ agents: ['codex'] });
  assert.equal(readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8'), 'temel\n');
  assert.equal(count(readFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), 'utf8'), BEGIN), 1);
});

test('senaryo d: AGENTS.md + boş override → blok AGENTS.md\'de, override boş kalır', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.codex'));
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), '\n');
  await e.install({ agents: ['codex'] });
  assert.equal(readFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), 'utf8'), '\n');
  assert.equal(count(readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8'), BEGIN), 1);
});

test('senaryo e: projede temiz repo — sıfır 3. parti skill, sıfır .bak-*, sıfır mutlak path sızıntısı', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'CLAUDE.md'), '# claude\n');
  writeFileSync(path.join(root, 'AGENTS.md'), '# agents\n');
  writeFileSync(path.join(root, 'AGENTS.override.md'), '# override\n');
  const r = await e.install({ scope: 'project', cwd: path.join(root) });
  assert.equal(r.ok, true);
  assert.equal(count(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8'), BEGIN), 1);
  assert.equal(readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), '# agents\n');
  const ov = readFileSync(path.join(root, 'AGENTS.override.md'), 'utf8');
  assert.equal(count(ov, BEGIN), 1);
  assert.ok(ov.includes('.agents/skills/melih-motion-studio/SKILL.md') && !ov.includes(root));
  assert.ok(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8').includes('.claude/skills/melih-motion-studio/SKILL.md'));

  // Müşteri reposunda sıfır 3. parti skill ve sıfır .bak-* dosyası
  assert.deepEqual(skillDirs(path.join(root, '.claude', 'skills')), ['melih-motion-studio']);
  assert.deepEqual(skillDirs(path.join(root, '.agents', 'skills')), ['melih-motion-studio']);
  assert.deepEqual(readdirSync(root).filter((f) => f.includes('.bak-')), []);

  // state.json içinde home veya root mutlak yolu sızmamalı
  for (const sf of [path.join(root, '.claude', 'melih-motion-studio.state.json'), path.join(root, '.codex', 'melih-motion-studio.state.json')]) {
    const raw = readFileSync(sf, 'utf8');
    assert.ok(!raw.includes(root), `root sızdı: ${sf}`);
    assert.ok(!raw.includes(e.home), `home sızdı: ${sf}`);
    assert.equal(JSON.parse(raw).pathMode, 'relative');
  }
  // global araç dizinlerine dokunulmadı
  assert.ok(!existsSync(path.join(e.home, '.claude')));
});

test('proje: CLAUDE.md @AGENTS.md içe aktarıyorsa blok yalnız AGENTS.md\'de', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'CLAUDE.md'), '# proje\n@AGENTS.md\n');
  const r = await e.install({ scope: 'project', cwd: root });
  assert.equal(r.ok, true);
  assert.equal(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8'), '# proje\n@AGENTS.md\n');
  assert.equal(count(readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), BEGIN), 1);
  assert.equal(r.targets[0].rule.status, 'covered');
});
