import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync, appendFileSync, rmSync, readdirSync } from 'node:fs';
import * as path from 'node:path';
import { makeEnv, makeProject } from './helpers/env.js';
import { tmp, makeFixtureSources } from './helpers/fixtures.js';
import { BEGIN } from '../src/rules.js';
import { runInstall } from '../src/install.js';
import { runDoctor } from '../src/doctor.js';
import { selectSkills } from '../src/manifest.js';
import { defaultVendorDir, vendorSkillDir } from '../src/targets.js';

const count = (s, sub) => s.split(sub).length - 1;

test('uninstall kullanıcı dosyalarını bayt düzeyinde ve izinleriyle geri bırakır, boş vendorDir temizlenir', async () => {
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
  assert.ok(!existsSync(defaultVendorDir({}, e.home)), 'kalan hedef yokken boş vendorDir temizlenmeli');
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
  writeFileSync(f, readFileSync(f, 'utf8').replace('Yalnız ana ajan içindir', 'BENİM: Yalnız ana ajan içindir'));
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

test('değiştirilmiş ana skill dosyası update ile ezilmez, uninstall ile silinmez', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const f = path.join(e.home, '.claude', 'skills', 'melih-motion-studio', 'SKILL.md');
  appendFileSync(f, '\nkendi notum\n');
  const u = await e.install({ mode: 'update', agents: ['claude'] });
  assert.ok(readFileSync(f, 'utf8').includes('kendi notum'));
  assert.equal(u.targets[0].main, 'conflict');
  const r = await e.uninstall({ agents: ['claude'] });
  assert.ok(existsSync(f));
  assert.ok(r.targets[0].kept.some((k) => k.includes('melih-motion-studio')));
});

test('update: yeni pin içeriği vendorDir\'e gelir, eski ref temizlenir, blok tek kalır', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['codex'] });
  const vDir = defaultVendorDir({}, e.home);
  const v1Unslop = vendorSkillDir(vDir, selectSkills(e.src.manifest).find((s) => s.name === 'unslop'), 'codex');
  const d2 = tmp('mms-v2-');
  const v2 = await makeFixtureSources(d2, { version: 'v2' });
  const r = await runInstall({ mode: 'update', agents: ['codex'], home: e.home, cwd: e.home, env: {}, manifestPath: v2.manifestPath, gitBase: v2.gitBase, cacheDir: path.join(d2, 'c') });
  assert.equal(r.ok, true);
  assert.equal(r.targets[0].skills.upgraded.length, 21);
  const v2Unslop = vendorSkillDir(vDir, selectSkills(v2.manifest).find((s) => s.name === 'unslop'), 'codex');
  assert.ok(readFileSync(path.join(v2Unslop, 'references', 'helper.md'), 'utf8').includes('v2'));
  assert.ok(!existsSync(v1Unslop), 'eski ref vendor dizini silinmeli');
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

test('doctor eksik ve bozulmuş vendor parçalarını ayrı ayrı raporlar', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude'] });
  const vDir = defaultVendorDir({}, e.home);
  const specs = selectSkills(e.src.manifest);
  const gsapUtilsDir = vendorSkillDir(vDir, specs.find((s) => s.name === 'gsap-utils'), 'claude');
  const unslopDir = vendorSkillDir(vDir, specs.find((s) => s.name === 'unslop'), 'claude');
  rmSync(gsapUtilsDir, { recursive: true });
  appendFileSync(path.join(unslopDir, 'SKILL.md'), '\nbozuldu\n');
  rmSync(path.join(e.home, '.claude', 'agents', 'motion-director.md'));

  const d = await e.doctor({ agents: ['claude'] });
  assert.equal(d.ok, false);
  const t = d.targets[0];
  assert.deepEqual(t.skills.filter((s) => s.status === 'missing').map((s) => s.name), ['gsap-utils']);
  assert.deepEqual(t.skills.filter((s) => s.status === 'vendor-corrupted').map((s) => s.name), ['unslop']);
  assert.equal(t.agents.find((a) => a.name === 'motion-director').status, 'missing');
  assert.equal(t.agents.find((a) => a.name === 'design-director').status, 'ok');
  assert.equal(t.rule, 'current');
  // install eksikleri ve bozuk vendor'u onarır
  const r = await e.install({ agents: ['claude'] });
  assert.equal(r.ok, true);
  assert.equal((await e.doctor({ agents: ['claude'] })).ok, true);
});

test('doctor: üst-dizin çakışma/hook denetimi, global kural hijyen uyarısı ve antigravity yetenek raporu', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['claude', 'antigravity'] });

  // Üst dizine yinelenen hallmark ve hooks: içeren bir skill bırak
  const dupHallmark = path.join(e.home, '.claude', 'skills', 'hallmark');
  mkdirSync(dupHallmark, { recursive: true });
  writeFileSync(path.join(dupHallmark, 'SKILL.md'), '---\nname: hallmark\ndescription: dup\n---\n');
  const hookedTop = path.join(e.home, '.claude', 'skills', 'custom-hooked');
  mkdirSync(hookedTop, { recursive: true });
  writeFileSync(
    path.join(hookedTop, 'SKILL.md'),
    '---\nname: custom-hooked\ndescription: h\nhooks:\n  Stop:\n    - type: command\n---\n',
  );
  // Global CLAUDE.md içine istemci/sunucu IP sızıntısı ekle (managed blok dışında)
  const cm = path.join(e.home, '.claude', 'CLAUDE.md');
  writeFileSync(cm, `Sunucu: 10.24.8.15\nssh deploy@prod.example.com\n\n${readFileSync(cm, 'utf8')}`);

  const d = await e.doctor({ agents: ['claude', 'antigravity'] });
  // Uyarılar bilgilendiricidir, kurulum ok kalır
  assert.equal(d.ok, true, JSON.stringify(d.targets.map((x) => x.problems)));
  const ct = d.targets.find((x) => x.tool === 'claude');
  assert.ok(ct.isolation.topLevelDuplicates.includes('hallmark'));
  assert.deepEqual(ct.isolation.topLevelHooks['custom-hooked'], ['Stop']);
  assert.ok(ct.warnings.some((w) => w.includes('hallmark') && w.includes('çakışma')));
  assert.ok(ct.warnings.some((w) => w.includes('custom-hooked') && w.includes('hooks')));
  assert.ok(ct.warnings.some((w) => w.includes('Global kural dosyasında') && w.includes('10.24.8.15')));

  const ag = d.targets.find((x) => x.tool === 'antigravity');
  assert.deepEqual(ag.capabilities, { nativeRoleFiles: false, runtimeSubagents: true, skillAutoDiscovery: true });
});

test('proje kapsamı: kaldırma sonrası proje dosyaları korunur ve kökte sıfır .bak-* kalır', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'AGENTS.md'), '# proje\n');
  await e.install({ scope: 'project', cwd: root });
  await e.uninstall({ scope: 'project', cwd: root });
  assert.equal(readFileSync(path.join(root, 'AGENTS.md'), 'utf8'), '# proje\n');
  assert.ok(!existsSync(path.join(root, 'CLAUDE.md')), 'kurucunun oluşturduğu boş CLAUDE.md silinmeli');
  assert.deepEqual(readdirSync(root).filter((f) => f.includes('.bak-')), []);
});

test('uninstall --agent codex: Claude kuruluysa ortak vendorDir korunur ve kapsama uyarısı verilir', async () => {
  const e = await makeEnv();
  const root = makeProject();
  writeFileSync(path.join(root, 'CLAUDE.md'), '# proje\n@AGENTS.md\n');
  await e.install({ scope: 'project', cwd: root, agents: ['claude', 'codex'] });

  const u = await e.uninstall({ scope: 'project', cwd: root, agents: ['codex'] });
  assert.equal(u.ok, true);
  const ct = u.targets[0];
  assert.ok(ct.warnings.some((w) => w.includes('claude') && w.includes('kuralsız')), JSON.stringify(ct.warnings));

  // Paylaşılan vendorDir Claude için hâlâ sağlam olmalı
  const vDir = defaultVendorDir({}, e.home);
  assert.ok(existsSync(vDir));
  const specs = selectSkills(e.src.manifest);
  const unslopDir = vendorSkillDir(vDir, specs.find((s) => s.name === 'unslop'), 'claude');
  assert.ok(existsSync(path.join(unslopDir, 'SKILL.md')));
});

test('uninstall --agent codex Antigravity kuruluysa ortak .agents/skills/melih-motion-studio\'yu korur', async () => {
  const e = await makeEnv();
  await e.install({ agents: ['codex', 'antigravity'] });
  await e.uninstall({ agents: ['codex'] });
  assert.ok(existsSync(path.join(e.home, '.agents', 'skills', 'melih-motion-studio', 'SKILL.md')));
  assert.equal((await e.doctor({ agents: ['antigravity'] })).ok, true);
  await e.uninstall({ agents: ['antigravity'] });
  assert.ok(!existsSync(path.join(e.home, '.agents', 'skills', 'melih-motion-studio')));
  assert.ok(!existsSync(defaultVendorDir({}, e.home)));
});
