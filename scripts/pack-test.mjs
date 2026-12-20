#!/usr/bin/env node
// Paketlenmiş kurucuyu dener: npm pack → tarball içeriği kontrolü → başka bir cwd ve geçici HOME ile
// `npx --yes <tgz> install --global --agent both` (fixture git kaynaklarıyla, ağ gerektirmez; yaml için npm kayıt erişimi gerekir).
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeFixtureSources } from '../test/helpers/fixtures.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(path.join(tmpdir(), 'mms-pack-'));
const fail = (m) => {
  console.error(`pack-test BAŞARISIZ: ${m}`);
  process.exit(1);
};

const packJson = JSON.parse(execFileSync('npm', ['pack', '--json', '--pack-destination', work], { cwd: root, encoding: 'utf8' }));
const files = packJson[0].files.map((f) => f.path);
const tgz = path.join(work, packJson[0].filename);
for (const must of ['bin/cli.js', 'src/install.js', 'skills/melih-motion-studio/SKILL.md', 'roles/design-director.md', 'templates/default-workflow.md', 'skills.manifest.json', 'package.json']) {
  if (!files.includes(must)) fail(`tarball'da ${must} yok`);
}
for (const f of files) if (f.startsWith('test/') || f.startsWith('scripts/') || f.startsWith('docs/')) fail(`tarball'da beklenmeyen dosya: ${f}`);
const cliMode = packJson[0].files.find((f) => f.path === 'bin/cli.js').mode;
if (!(cliMode & 0o111)) fail('bin/cli.js çalıştırılabilir değil');

const src = await makeFixtureSources(path.join(work, 'src'));
const home = path.join(work, 'home');
const cwd = path.join(work, 'baska-dizin');
for (const d of [home, cwd]) execFileSync('mkdir', ['-p', d]);
const env = {
  PATH: process.env.PATH,
  HOME: home,
  npm_config_cache: path.join(work, 'npm-cache'),
  MMS_GIT_BASE: src.gitBase,
  MMS_MANIFEST: src.manifestPath,
  MMS_CACHE_DIR: path.join(work, 'git-cache'),
};
const r = spawnSync('npx', ['--yes', '--package', tgz, 'melih-motion-studio', 'install', '--global', '--agent', 'all', '--json'], { cwd, env, encoding: 'utf8' });
if (r.status !== 0) fail(`npx install çıkış ${r.status}\n${r.stderr}\n${r.stdout}`);
const rep = JSON.parse(r.stdout);
const summary = rep.targets.map((t) => `${t.tool} ${t.counts.skills}/${t.counts.agents}`).join(', ');
if (rep.targets.length !== 3) fail(`3 hedef bekleniyordu (claude, codex, antigravity), bulunan: ${summary}`);
for (const t of rep.targets) if (t.counts.skills !== 22 || t.counts.agents !== 2) fail(`beklenmeyen sayılar: ${summary}`);
for (const sdir of [path.join(home, '.claude', 'skills'), path.join(home, '.agents', 'skills')]) {
  const top = readdirSync(sdir);
  if (top.length !== 1 || top[0] !== 'melih-motion-studio') fail(`${sdir} yalnızca melih-motion-studio içermeli, bulunan: ${top.join(', ')}`);
}
const npxCache = path.join(work, 'npm-cache', '_npx');
const ruleFiles = [path.join(home, '.claude', 'CLAUDE.md'), path.join(home, '.codex', 'AGENTS.md'), path.join(home, '.gemini', 'GEMINI.md')];
for (const f of ruleFiles) {
  const text = execFileSync('cat', [f], { encoding: 'utf8' });
  if (text.includes('_npx') || text.includes(npxCache)) fail(`${f} geçici npx önbelleğine bağlantı içeriyor`);
}
const d = spawnSync('npx', ['--yes', '--package', tgz, 'melih-motion-studio', 'doctor', '--agent', 'all', '--json'], { cwd, env, encoding: 'utf8' });
if (d.status !== 0) fail(`doctor çıkış ${d.status}\n${d.stdout}`);
console.log(`pack-test OK: ${summary} (tarball ${files.length} dosya, cwd=${cwd})`);
rmSync(work, { recursive: true, force: true });
