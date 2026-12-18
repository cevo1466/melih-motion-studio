import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, appendFileSync, rmSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { makeEnv, makeProject } from './helpers/env.js';
import { tmp, makeFixtureSources } from './helpers/fixtures.js';
import { BEGIN } from '../src/rules.js';
import { runInstall } from '../src/install.js';
import { runDoctor } from '../src/doctor.js';

const count = (s, sub) => s.split(sub).length - 1;

test('uninstall kullanıcı dosyalarını bayt düzeyinde ve izinleriyle geri bırakır', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.claude'));
  mkdirSync(path.join(e.home, '.codex'));
  const cm = Buffer.from('# Kurallarım\r\nTürkçe: ğüşiöç\r\nson satır newline yok', 'utf8');
  const am = Buffer.from('codex kuralı\n\n\n', 'utf8');
  writeFileSync(path.join(e.home, '.claude', 'CLAUDE.md'), cm, { mode: 0o640 });
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.md'), am);
  // kurulumdan önce var olan kullanıcı skill'i
  mkdirSync(path.join(e.home, '.claude', 'skills', 'benim-skill'), { recursive: true });
  writeFileSync(path.join(e.home, '.claude', 'skills', 'benim-skill', 'SKILL.md'), '---\nname: benim-skill\ndescription: x\n---\n');
  await e.install();
  const r = await e.uninstall();
  assert.equal(r.ok, true, JSON.stringify(r.targets));
  assert.ok(readFileSync(path.join(e.home, '.claude', 'CLAUDE.md')).equals(cm));
  assert.ok(readFileSync(path.join(e.home, '.codex', 'AGENTS.md')).equals(am));
  assert.equal(statSync(path.join(e.home, '.claude', 'CLAUDE.md')).mode & 0o777, 0o640);
  assert.deepEqual(readdirSync(path.join(e.home, '.claude', 'skills')), ['benim-skill']);
  assert.deepEqual(readdirSync(path.join(e.home, '.agents', 'skills')), []);
  assert.ok(!existsSync(path.join(e.home, '.claude', 'melih-motion-studio.state.json')));
  assert.ok(!existsSync(path.join(e.home, '.codex', 'agents', 'design-director.toml')));
});

test('kurulumdan sonra eklenen kullanıcı içeriği uninstall sonrası kalır', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const f = path.join(e.home, '.claude', 'CLAUDE.md');
  appendFileSync(f, '\n## Sonradan eklediğim kural\n');
  mkdirSync(path.join(e.home, '.claude', 'skills', 'yeni-skill'));
  writeFileSync(path.join(e.home, '.claude', 'skills', 'yeni-skill', 'SKILL.md'), '---\nname: yeni-skill\ndescription: x\n---\n');
  await e.uninstall({ agents: ['claude'] });
  const t = readFileSync(f, 'utf8');
  assert.equal(count(t, BEGIN), 0);
  assert.ok(t.includes('## Sonradan eklediğim kural'));
  assert.ok(existsSync(path.join(e.home, '.claude', 'skills', 'yeni-skill', 'SKILL.md')));
});

test('elle değiştirilmiş blok: update yazmaz, uninstall silmez, ikisi de raporlar', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const f = path.join(e.home, '.claude', 'CLAUDE.md');
  writeFileSync(f, readFileSync(f, 'utf8').replace('Bu kural yalnızca', 'BENİM: Bu kural yalnızca'));
  const before = readFileSync(f, 'utf8');
  const u = await e.install({ mode: 'update', agents: ['claude'] });
  assert.equal(u.targets[0].rule.status, 'modified');
  assert.equal(u.targets[0].rule.action, 'blocked');
  assert.equal(readFileSync(f, 'utf8'), before);
  const d = await e.doctor({ agents: ['claude'] });
  assert.equal(d.targets[0].rule, 'modified');
  const r = await e.uninstall({ agents: ['claude'] });
  assert.equal(r.ok, false);
  assert.equal(readFileSync(f, 'utf8'), before);
});

test('değiştirilmiş skill dosyası update ile ezilmez, uninstall ile silinmez', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const f = path.join(e.home, '.claude', 'skills', 'gsap-core', 'SKILL.md');
  appendFileSync(f, '\nkendi notum\n');
  const u = await e.install({ mode: 'update', agents: ['claude'] });
  assert.ok(readFileSync(f, 'utf8').includes('kendi notum'));
  assert.ok(u.targets[0].skills.pinned.includes('gsap-core'));
  const r = await e.uninstall({ agents: ['claude'] });
  assert.ok(existsSync(f));
  assert.ok(r.targets[0].kept.some((k) => k.includes('gsap-core')));
});

test('update: yeni pin içeriği gelir, blok tek kalır', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['codex'] });
  const d2 = tmp('mms-v2-');
  const v2 = await makeFixtureSources(d2, { version: 'v2' });
  const r = await runInstall({ mode: 'update', agents: ['codex'], home: e.home, cwd: e.home, env: {}, manifestPath: v2.manifestPath, gitBase: v2.gitBase, cacheDir: path.join(d2, 'c') });
  assert.equal(r.ok, true);
  assert.equal(r.targets[0].skills.upgraded.length, 14);
  assert.ok(readFileSync(path.join(e.home, '.agents', 'skills', 'unslop', 'references', 'helper.md'), 'utf8').includes('v2'));
  assert.equal(count(readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8'), BEGIN), 1);
  const doc = await runDoctor({ agents: ['codex'], home: e.home, cwd: e.home, env: {}, manifestPath: v2.manifestPath });
  assert.equal(doc.ok, true, JSON.stringify(doc.targets[0].problems));
});

test('kurulumdan sonra dolu AGENTS.override.md oluşursa blok taşınır, AGENTS.md eski haline döner', async () => {
  const e = await makeEnv();
  mkdirSync(path.join(e.home, '.codex'));
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'özgün\n');
  await e.install({ agents: ['codex'] });
  writeFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), '# override\n');
  const pre = await e.doctor({ agents: ['codex'] });
  assert.equal(pre.ok, false);
  const r = await e.install({ mode: 'update', agents: ['codex'] });
  assert.equal(r.ok, true);
  assert.equal(r.targets[0].rule.action, 'moved');
  assert.equal(readFileSync(path.join(e.home, '.codex', 'AGENTS.md'), 'utf8'), 'özgün\n');
  assert.equal(count(readFileSync(path.join(e.home, '.codex', 'AGENTS.override.md'), 'utf8'), BEGIN), 1);
  assert.equal((await e.doctor({ agents: ['codex'] })).ok, true);
});

test('bozuk blok (iki BEGIN): doctor duplicate raporlar, install yazmaz', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const f = path.join(e.home, '.claude', 'CLAUDE.md');
  const t = readFileSync(f, 'utf8');
  writeFileSync(f, t + '\n' + t);
  const before = readFileSync(f, 'utf8');
  assert.equal((await e.doctor({ agents: ['claude'] })).targets[0].rule, 'duplicate');
  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.targets[0].rule.action, 'blocked');
  assert.equal(readFileSync(f, 'utf8'), before);
});

test('doctor eksik parçaları ayrı ayrı raporlar', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  rmSync(path.join(e.home, '.claude', 'skills', 'gsap-utils'), { recursive: true });
  rmSync(path.join(e.home, '.claude', 'agents', 'motion-director.md'));
  const d = await e.doctor({ agents: ['claude'] });
  assert.equal(d.ok, false);
  const t = d.targets[0];
  assert.deepEqual(t.skills.filter((s) => s.status === 'missing').map((s) => s.name), ['gsap-utils']);
  assert.equal(t.agents.find((a) => a.name === 'motion-director').status, 'missing');
  assert.equal(t.agents.find((a) => a.name === 'design-director').status, 'ok');
  assert.equal(t.rule, 'current');
  // install eksikleri tamamlar
  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.ok, true);
  assert.equal((await e.doctor({ agents: ['claude'] })).ok, true);
});

test('proje kapsamı: kaldırma sonrası proje dosyaları korunur', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'AGENTS.md'), '# proje\n');
  await e.install({ scope: 'project', cwd: root });
  await e.uninstall({ scope: 'project', cwd: root });
  assert.equal(readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), '# proje\n');
  assert.ok(!existsSync(path.join(root, 'CLAUDE.md')), 'kurucunun oluşturduğu boş CLAUDE.md silinmeli');
});
