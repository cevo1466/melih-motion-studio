import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, readdirSync, symlinkSync } from 'node:fs';
import * as path from 'node:path';
import { makeEnv, makeProject } from './helpers/env.js';
import { tmp } from './helpers/fixtures.js';
import { BEGIN } from '../src/rules.js';
import { LockedError } from '../src/lock.js';
import { runInstall } from '../src/install.js';
import { makeFixtureSources } from './helpers/fixtures.js';

const count = (s, sub) => s.split(sub).length - 1;
const skillDirs = (d) => (existsSync(d) ? readdirSync(d).filter((e) => existsSync(path.join(d, e, 'SKILL.md'))) : []);

test('temiz global kurulum: araç başına 15 skill + 2 rol, tek blok, doğru yollar', async () => {
  const e = await makeEnv();
  const r = await e.install();
  assert.equal(r.ok, true, JSON.stringify(r.targets.map((t) => [t.tool, t.rule, t.warnings])));
  const [c, x] = r.targets;
  assert.equal(c.counts.skills, 15);
  assert.equal(x.counts.skills, 15);
  assert.equal(c.counts.agents, 2);
  assert.equal(skillDirs(path.join(e.home, '.claude', 'skills')).length, 15);
  assert.equal(skillDirs(path.join(e.home, '.agents', 'skills')).length, 15);
  assert.ok(existsSync(path.join(e.home, '.claude', 'agents', 'design-director.md')));
  assert.ok(existsSync(path.join(e.home, '.codex', 'agents', 'motion-director.toml')));
  const claudeMd = readFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), 'utf8');
  const agentsMd = readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8');
  assert.equal(count(claudeMd, BEGIN), 1);
  assert.equal(count(agentsMd, BEGIN), 1);
  assert.ok(claudeMd.includes(path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'SKILL.md')));
  assert.ok(agentsMd.includes(path.join(e.home, '.agents', 'skills', 'melih-motion-studio', 'SKILL.md')));
  // her aracın installed-paths.md'si yalnız kendi yollarını içerir
  const cp = readFileSync(path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'references', 'installed-paths.md'), 'utf8');
  const xp = readFileSync(path.join(e.home, '.agents', 'skills', 'melih-motion-studio', 'references', 'installed-paths.md'), 'utf8');
  assert.ok(cp.includes('/.claude/skills/unslop/SKILL.md') && !cp.includes('/.agents/skills/'));
  assert.ok(xp.includes('/.agents/skills/unslop/SKILL.md') && !xp.includes('/.claude/skills/'));
  // impeccable araç başına doğru varyant
  assert.ok(readFileSync(path.join(e.home, '.claude', 'skills', 'impeccable', 'SKILL.md'), 'utf8').includes('(claude)'));
  assert.ok(readFileSync(path.join(e.home, '.agents', 'skills', 'impeccable', 'SKILL.md'), 'utf8').includes('(codex)'));
  // rol dosyaları doğru araca ait yolları içerir
  assert.ok(readFileSync(path.join(e.home, '.codex', 'agents', 'design-director.toml'), 'utf8').includes(path.join(e.home, '.agents', 'skills', 'unslop', 'SKILL.md')));
  const d = await e.doctor();
  assert.equal(d.ok, true, JSON.stringify(d.targets.map((t) => t.problems)));
});

test('--with-react: 16 skill', async () => {
  const e = await makeEnv();
  const r = await e.install({ withReact: true, agents: ['claude'] });
  assert.equal(r.targets[0].counts.skills, 16);
  assert.ok(existsSync(path.join(e.home, '.claude', 'skills', 'gsap-react', 'SKILL.md')));
  assert.ok(readFileSync(path.join(e.home, '.claude', 'agents', 'motion-director.md'), 'utf8').includes('gsap-react/SKILL.md'));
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

test('aynı adlı yabancı skill: aynı içerikse doğrulanır, farklıysa korunur ve sabitlenmiş kopya kullanılır', async () => {
  const e = await makeEnv();
  // farklı içerikli find-skills (kullanıcının başka kaynaktan kurduğu)
  const fs1 = path.join(e.home, '.claude', 'skills', 'find-skills');
  mkdirSync(fs1, { recursive: true });
  writeFileSync(path.join(fs1, 'SKILL.md'), '---\nname: find-skills\ndescription: başka sürüm\n---\nkullanıcının\n');
  // birebir aynı içerikli unslop (fixture kaynağından kopya)
  const work = path.join(e.src.dir, 'work', 'cursor__plugins', 'pstack', 'skills', 'unslop');
  const us = path.join(e.home, '.claude', 'skills', 'unslop');
  mkdirSync(path.join(us, 'references'), { recursive: true });
  writeFileSync(path.join(us, 'SKILL.md'), readFileSync(path.join(work, 'SKILL.md')));
  writeFileSync(path.join(us, 'references', 'helper.md'), readFileSync(path.join(work, 'references', 'helper.md')));
  const r = await e.install({ agents: ['claude'] });
  const t = r.targets[0];
  assert.equal(r.ok, true);
  assert.deepEqual(t.skills.foreignIdentical, ['unslop']);
  assert.deepEqual(t.skills.pinned, ['find-skills']);
  assert.equal(readFileSync(path.join(fs1, 'SKILL.md'), 'utf8').includes('kullanıcının'), true);
  const pinned = path.join(e.home, '.claude', 'melih-motion-studio', 'pinned');
  assert.equal(readdirSync(pinned).length, 1);
  const paths = readFileSync(path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'references', 'installed-paths.md'), 'utf8');
  assert.ok(paths.includes('melih-motion-studio/pinned/find-skills@'));
  assert.equal(t.rule.action, 'inserted');
  const d = await e.doctor({ agents: ['claude'] });
  assert.equal(d.targets[0].skills.find((s) => s.name === 'find-skills').status, 'foreign-pinned');
  assert.equal(d.targets[0].skills.find((s) => s.name === 'unslop').status, 'ok-foreign');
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

test('dolu CLAUDE.md (CRLF, 0600): yalnız blok eklenir, izin korunur, yedek alınır', async () => {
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
  assert.equal(readFileSync(r.targets[0].backups[0], 'utf8'), '# Benim kurallarım\r\nTürkçe satır');
});

test('--no-rules kural dosyasına dokunmaz', async () => {
  const e = await makeEnv();
  const r = await e.install({ rules: false });
  assert.equal(r.targets[0].rule.action, 'skipped-no-rules');
  assert.ok(!existsSync(path.join(e.home, '.claude', 'CLAUDE.md')));
  assert.ok(!existsSync(path.join(e.home, '.codex', 'AGENTS.md')));
  assert.equal(r.targets[0].counts.skills, 15);
});

test('izinli kök dışını gösteren CLAUDE.md symlinki: kurulum geri alınır', async () => {
  const e = await makeEnv();
  const outside = tmp('mms-out-');
  writeFileSync(path.join(outside, 'CLAUDE.md'), 'dış');
  mkdirSync(path.join(e.home, '.claude'));
  symlinkSync(path.join(outside, 'CLAUDE.md'), path.join(e.home, '.claude', 'CLAUDE.md'));
  const before = await e.digest();
  await assert.rejects(e.install({ agents: ['claude'] }), /İzin verilen dizinlerin dışına/);
  assert.equal(readFileSync(path.join(outside, 'CLAUDE.md'), 'utf8'), 'dış');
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

test('senaryo e: projede CLAUDE.md + AGENTS.md + dolu override birlikte', async () => {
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
  // global dizinlere dokunulmadı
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
