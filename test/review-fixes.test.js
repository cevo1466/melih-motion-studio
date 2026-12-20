import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, symlinkSync, renameSync, cpSync, lstatSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { makeEnv, makeProject } from './helpers/env.js';
import { tmp } from './helpers/fixtures.js';
import { BEGIN } from '../src/rules.js';
import { acquireLock, LockedError, LOCK_FILE } from '../src/lock.js';
import { Transaction, recoverJournal } from '../src/journal.js';
import { ProjectRootError } from '../src/targets.js';

const count = (s, sub) => s.split(sub).length - 1;
const blocks = (f) => (existsSync(f) ? count(readFileSync(f, 'utf8'), BEGIN) : 0);

test('1: UTF-8 olmayan CLAUDE.md değiştirilmez, kural engellenir, doctor raporlar', async () => {
  const e = await makeEnv();
  const f = path.join(e.home, '.claude', 'CLAUDE.md');
  mkdirSync(path.dirname(f));
  const bytes = Buffer.from([0x23, 0x20, 0x6b, 0x75, 0x72, 0x61, 0x6c, 0xfe, 0x0a]);
  writeFileSync(f, bytes);
  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.targets[0].rule.status, 'not-utf8');
  assert.equal(r.targets[0].rule.action, 'blocked');
  assert.ok(readFileSync(f).equals(bytes));
  assert.equal((await e.doctor({ agents: ['claude'] })).targets[0].rule, 'not-utf8');
  await e.uninstall({ agents: ['claude'] });
  assert.ok(readFileSync(f).equals(bytes));
});

test('2: --project git deposu yoksa ya da kök HOME ise reddedilir, global kurulum korunur', async () => {
  const e = await makeEnv();
  await e.install();
  const before = await e.digest();
  const noGit = tmp('mms-nogit-');
  await assert.rejects(e.install({ scope: 'project', cwd: noGit }), ProjectRootError);
  mkdirSync(path.join(e.home, '.git'));
  await assert.rejects(e.install({ scope: 'project', cwd: path.join(e.home) }), ProjectRootError);
  await assert.rejects(e.uninstall({ scope: 'project', cwd: e.home }), ProjectRootError);
  // .git dizini dışında HOME değişmedi
  const { rmSync } = await import('node:fs');
  rmSync(path.join(e.home, '.git'), { recursive: true });
  assert.equal(await e.digest(), before);
  assert.equal((await e.doctor()).ok, true);
});

test('3a: proje klasörü taşındıktan sonra uninstall yeni konumda temizler', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'AGENTS.md'), '# proje\n');
  await e.install({ scope: 'project', cwd: root, agents: ['codex'] });
  const moved = path.join(path.dirname(root), 'taşınmış proje');
  renameSync(root, moved);
  const r = await e.uninstall({ scope: 'project', cwd: moved, agents: ['codex'] });
  assert.equal(r.ok, true, JSON.stringify(r.targets));
  assert.equal(readFileSync(path.join(moved, 'AGENTS.md'), 'utf8'), '# proje\n');
  assert.deepEqual(readdirSync(path.join(moved, '.agents', 'skills')), []);
});

test('3b: kopyalanan projede uninstall orijinal projeye dokunmaz', async () => {
  const e = await makeEnv();
  const root = makeProject();
  await e.install({ scope: 'project', cwd: root, agents: ['claude'] });
  const copy = path.join(path.dirname(root), 'kopya');
  cpSync(root, copy, { recursive: true, verbatimSymlinks: true });
  const before = await e.digest(root);
  await e.uninstall({ scope: 'project', cwd: copy, agents: ['claude'] });
  assert.equal(await e.digest(root), before);
  assert.equal(blocks(path.join(copy, 'CLAUDE.md')), 0);
});

test('4a: @AGENTS.md + dolu override → Claude kendi bloğunu yazar (kuralsız kalmaz)', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'CLAUDE.md'), '@AGENTS.md\n');
  writeFileSync(path.join(root, 'AGENTS.override.md'), '# override\n');
  const r = await e.install({ scope: 'project', cwd: root });
  assert.equal(r.ok, true);
  assert.equal(blocks(path.join(root, 'CLAUDE.md')), 1);
  assert.equal(blocks(path.join(root, 'AGENTS.override.md')), 1);
  assert.equal(blocks(path.join(root, 'AGENTS.md')), 0);
});

test('4b: önce codex sonra claude kurulumu → Claude içe aktarma ile kapsanır, tek blok görünür', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'CLAUDE.md'), '# p\n@AGENTS.md\n');
  await e.install({ scope: 'project', cwd: root, agents: ['codex'] });
  const r = await e.install({ scope: 'project', cwd: root, agents: ['claude'] });
  assert.equal(r.targets[0].rule.status, 'covered');
  assert.equal(blocks(path.join(root, 'CLAUDE.md')), 0);
  assert.equal(blocks(path.join(root, 'AGENTS.md')), 1);
  const d = await e.doctor({ scope: 'project', cwd: root });
  assert.equal(d.ok, true, JSON.stringify(d.targets.map((t) => t.problems)));
  assert.equal(d.targets[0].rule, 'covered');
});

test('4c: Claude bloğu varken @AGENTS.md eklenirse eski Claude bloğu kaldırılır', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'CLAUDE.md'), '# p\n');
  await e.install({ scope: 'project', cwd: root, agents: ['claude'] });
  assert.equal(blocks(path.join(root, 'CLAUDE.md')), 1);
  writeFileSync(path.join(root, 'CLAUDE.md'), readFileSync(path.join(root, 'CLAUDE.md'), 'utf8') + '@AGENTS.md\n');
  const r = await e.install({ scope: 'project', cwd: root });
  assert.equal(r.ok, true);
  assert.equal(blocks(path.join(root, 'CLAUDE.md')), 0);
  assert.equal(blocks(path.join(root, 'AGENTS.md')), 1);
  assert.ok(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8').includes('@AGENTS.md'));
});

test('4d: .claude/CLAUDE.md içindeki @AGENTS.md .claude/AGENTS.md\'ye çözülür → kapsama yok', async () => {
  const e = await makeEnv();
  const root = makeProject();
  mkdirSync(path.join(root, '.claude'));
  writeFileSync(path.join(root, '.claude', 'CLAUDE.md'), '@AGENTS.md\n');
  const r = await e.install({ scope: 'project', cwd: root });
  assert.equal(r.ok, true);
  assert.equal(blocks(path.join(root, '.claude', 'CLAUDE.md')), 1);
  assert.equal(blocks(path.join(root, 'AGENTS.md')), 1);
});

test('4e: CLAUDE.md → AGENTS.md symlink: tek blok, iki araç da sorunsuz, tekrar kurulumda çakışma yok', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'AGENTS.md'), '# ortak\n');
  symlinkSync('AGENTS.md', path.join(root, 'CLAUDE.md'));
  let r = await e.install({ scope: 'project', cwd: root });
  assert.equal(r.ok, true, JSON.stringify(r.targets.map((t) => t.rule)));
  assert.equal(blocks(path.join(root, 'AGENTS.md')), 1);
  assert.ok(lstatSync(path.join(root, 'CLAUDE.md')).isSymbolicLink());
  r = await e.install({ scope: 'project', cwd: root });
  assert.equal(r.ok, true);
  assert.equal((await e.doctor({ scope: 'project', cwd: root })).ok, true);
  await e.uninstall({ scope: 'project', cwd: root });
  assert.equal(readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), '# ortak\n');
});

test('4f: kod bloğu (``` ve ~~~) içindeki @AGENTS.md yanlış kapsama tetiklemez', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(
    path.join(root, 'CLAUDE.md'),
    '# Örnek kullanım\n\n```md\n@AGENTS.md\n```\n\n~~~markdown\n@AGENTS.md\n~~~\n',
  );
  const r = await e.install({ scope: 'project', cwd: root, agents: ['claude', 'codex'] });
  assert.equal(r.ok, true);
  const ct = r.targets.find((t) => t.tool === 'claude');
  assert.notEqual(ct.rule.status, 'covered');
  assert.equal(blocks(path.join(root, 'CLAUDE.md')), 1);
  assert.equal(blocks(path.join(root, 'AGENTS.md')), 1);
});

test('5: canlı süreçteki eski kilit devralınmaz; başkasının kilidi bırakılmaz', async () => {
  const d = tmp();
  writeFileSync(path.join(d, LOCK_FILE), JSON.stringify({ pid: process.pid, token: 'x', startedAt: 0 }));
  await assert.rejects(acquireLock(d), LockedError);
  const { rmSync } = await import('node:fs');
  rmSync(path.join(d, LOCK_FILE));
  const release = await acquireLock(d);
  writeFileSync(path.join(d, LOCK_FILE), JSON.stringify({ pid: process.pid, token: 'baskası' }));
  await release();
  assert.ok(existsSync(path.join(d, LOCK_FILE)));
});

test('6: sahipsiz (dangling) rol symlinki korunur ve çakışma raporlanır', async () => {
  const e = await makeEnv();
  const f = path.join(e.home, '.claude', 'agents', 'design-director.md');
  mkdirSync(path.dirname(f), { recursive: true });
  symlinkSync(path.join(e.home, 'yok.md'), f);
  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.ok, false);
  assert.ok(r.targets[0].agents.conflict.includes('design-director'));
  assert.ok(lstatSync(f).isSymbolicLink());
});

test('7: kural taşınınca kurucunun oluşturduğu boş AGENTS.md silinir', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['codex'] });
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), '# override\n');
  const r = await e.install({ agents: ['codex'] });
  assert.equal(r.targets[0].rule.action, 'moved');
  assert.ok(!existsSync(path.join(e.home, '.codex', 'AGENTS.md')));
  assert.equal(blocks(path.join(e.home, '.codex', 'AGENTS.override.md')), 1);
});

test('9: commit işaretli günlük kurtarmada yeni dosyaları geri almaz', async () => {
  const d = tmp();
  const j = path.join(d, 'j.json');
  const fresh = path.join(d, 'yeni');
  const aside = path.join(d, '.eski.aside');
  mkdirSync(fresh);
  mkdirSync(aside);
  writeFileSync(j, JSON.stringify({ committed: true, ops: [{ type: 'created', path: fresh }, { type: 'movedAside', path: fresh, aside }] }));
  assert.equal(await recoverJournal(j), true);
  assert.ok(existsSync(fresh));
  assert.ok(!existsSync(aside));
});

test('8: Codex skill dizini de kilitlenir (eş zamanlı farklı CODEX_HOME)', async () => {
  const e = await makeEnv();
  const results = await Promise.allSettled([
    e.install({ agents: ['codex'], env: { CODEX_HOME: path.join(e.home, 'cx1') } }),
    e.install({ agents: ['codex'], env: { CODEX_HOME: path.join(e.home, 'cx2') } }),
  ]);
  assert.equal(results.filter((x) => x.status === 'rejected' && x.reason instanceof LockedError).length, 1);
});
