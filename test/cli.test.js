import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { fixtureSources } from './helpers/env.js';
import { tmp } from './helpers/fixtures.js';

const cli = fileURLToPath(new URL('../bin/cli.js', import.meta.url));

async function run(args, { cwd, home } = {}) {
  const src = await fixtureSources();
  home = home || tmp('mms-clihome-');
  const r = spawnSync('node', [cli, ...args], {
    cwd: cwd || tmp('mms-cwd-'),
    env: { PATH: process.env.PATH, HOME: home, MMS_GIT_BASE: src.gitBase, MMS_MANIFEST: src.manifestPath, MMS_CACHE_DIR: src.cacheDir },
    encoding: 'utf8',
  });
  return { ...r, home };
}

test('--help 0 ile çıkar ve seçenekleri listeler', async () => {
  const r = await run(['--help']);
  assert.equal(r.status, 0);
  for (const s of ['--global', '--project', '--agent', '--dry-run', '--no-rules', '--with-react', 'doctor', 'update', 'uninstall']) assert.ok(r.stdout.includes(s), s);
});

test('bilinmeyen bayrak 64 ile çıkar', async () => {
  assert.equal((await run(['install', '--bilinmeyen'])).status, 64);
  assert.equal((await run(['install', '--agent', 'vim'])).status, 64);
  assert.equal((await run(['kur'])).status, 64);
});

test('install --global --agent both başka bir cwd\'den çalışır, yeni oturum bilgisini verir', async () => {
  const r = await run(['install', '--global', '--agent', 'both']);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(r.stdout.includes('yeni bir oturum'));
  assert.ok(existsSync(path.join(r.home, '.claude', 'skills', 'melih-motion-studio', 'SKILL.md')));
  const d = await run(['doctor', '--json'], { home: r.home });
  assert.equal(d.status, 0, d.stdout);
  const j = JSON.parse(d.stdout);
  assert.equal(j.ok, true);
  assert.deepEqual(j.targets.map((t) => [t.tool, t.counts.skills, t.counts.agents]), [['claude', 22, 2], ['codex', 22, 2]]);
  const dt = await run(['doctor'], { home: r.home });
  assert.ok(dt.stdout.includes('gerçek oturum davranışı ayrıdır'));
});

test('--project boşluk ve Türkçe karakterli yolun alt dizininden proje köküne kurar', async () => {
  const root = path.join(tmp('mms-p-'), 'tasarım skilli', 'örnek proje');
  const sub = path.join(root, 'alt', 'dizin');
  mkdirSync(sub, { recursive: true });
  mkdirSync(path.join(root, '.git'));
  const r = await run(['install', '--project', '--agent', 'claude'], { cwd: sub });
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.ok(existsSync(path.join(root, '.claude', 'skills', 'melih-motion-studio', 'SKILL.md')));
  assert.ok(readFileSync(path.join(root, 'CLAUDE.md'), 'utf8').includes('.claude/skills/melih-motion-studio/SKILL.md'));
  assert.ok(!existsSync(path.join(sub, '.claude')));
  assert.ok(!existsSync(path.join(r.home, '.claude')));
});

test('--dry-run planı yazar ve çıkış 0', async () => {
  const r = await run(['install', '--dry-run']);
  assert.equal(r.status, 0);
  assert.ok(r.stdout.includes('hiçbir dosya yazılmadı'));
  assert.ok(!existsSync(path.join(r.home, '.claude')));
});

test('çakışmada çıkış kodu 2', async () => {
  const home = tmp('mms-clihome-');
  mkdirSync(path.join(home, '.claude', 'skills', 'melih-motion-studio'), { recursive: true });
  const r = await run(['install', '--agent', 'claude'], { home });
  assert.equal(r.status, 2, r.stdout);
});

test('--agent antigravity, --agent all, --agent claude,antigravity ve --agent auto çalışır', async () => {
  // auto: yalnız ~/.claude varsa sadece Claude'a kurar
  const claudeOnlyHome = tmp('mms-clihome-');
  mkdirSync(path.join(claudeOnlyHome, '.claude'));
  const rAuto = await run(['install', '--agent', 'auto', '--json'], { home: claudeOnlyHome });
  assert.equal(rAuto.status, 0, rAuto.stderr + rAuto.stdout);
  const autoJson = JSON.parse(rAuto.stdout);
  assert.deepEqual(autoJson.targets.map((t) => t.tool), ['claude']);
  assert.ok(!existsSync(path.join(claudeOnlyHome, '.codex')));
  assert.ok(!existsSync(path.join(claudeOnlyHome, '.gemini')));

  // antigravity + dürüst yetenek raporu + vendor izolasyon çıktısı
  const agHome = tmp('mms-clihome-');
  const rAg = await run(['install', '--agent', 'antigravity'], { home: agHome });
  assert.equal(rAg.status, 0, rAg.stderr + rAg.stdout);
  assert.ok(rAg.stdout.includes('Vendor kütüphanesi: 21 skill'));
  assert.ok(rAg.stdout.includes('nativeRoleFiles: false'));
  assert.ok(existsSync(path.join(agHome, '.gemini', 'GEMINI.md')));

  // all + JSON hooksIsolated ve capabilities alanları
  const allHome = tmp('mms-clihome-');
  const rAll = await run(['install', '--agent', 'all', '--json'], { home: allHome });
  assert.equal(rAll.status, 0, rAll.stderr + rAll.stdout);
  const allJson = JSON.parse(rAll.stdout);
  assert.deepEqual(allJson.targets.map((t) => t.tool), ['claude', 'codex', 'antigravity']);
  for (const t of allJson.targets) {
    assert.ok('hooksIsolated' in t);
    assert.ok('capabilities' in t);
    assert.equal(t.skills.vendored.length, 21);
  }
  assert.equal(allJson.targets.find((t) => t.tool === 'antigravity').capabilities.nativeRoleFiles, false);

  // csv: claude,antigravity
  const csvHome = tmp('mms-clihome-');
  const rCsv = await run(['install', '--agent', 'claude,antigravity', '--json'], { home: csvHome });
  assert.equal(rCsv.status, 0, rCsv.stderr + rCsv.stdout);
  assert.deepEqual(JSON.parse(rCsv.stdout).targets.map((t) => t.tool), ['claude', 'antigravity']);
});
