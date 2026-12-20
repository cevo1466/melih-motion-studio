import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { makeFixtureSources, tmp } from './helpers/fixtures.js';
import { fetchSkills, MissingSkillError, FetchError, IntegrityError, detectSkillHooks, gitEnv } from '../src/fetch.js';
import { selectSkills } from '../src/manifest.js';
import { execFileSync } from 'node:child_process';
import { treeDigest } from '../src/fsutil.js';

test('fixture kaynaklarından 21 skill çekilir, yardımcı dosyalar korunur, önbellek kullanılır', async () => {
  const d = tmp();
  const { gitBase, manifest } = await makeFixtureSources(d);
  const specs = selectSkills(manifest, { withReact: false });
  const logs = [];
  const res = await fetchSkills(specs, { gitBase, cacheDir: path.join(d, 'cache'), log: (m) => logs.push(m) });
  assert.equal(res.size, 21);
  assert.ok(existsSync(path.join(res.get('unslop').claude, 'references', 'helper.md')));
  assert.notEqual(res.get('impeccable').claude, res.get('impeccable').codex);
  const fetchesBefore = logs.filter((l) => l.startsWith('git fetch')).length;
  assert.equal(fetchesBefore, 10);
  logs.length = 0;
  await fetchSkills(specs, { gitBase, cacheDir: path.join(d, 'cache'), log: (m) => logs.push(m) });
  assert.equal(logs.filter((l) => l.startsWith('git fetch')).length, 0);
});

test('yanlış ref hata verir', async () => {
  const d = tmp();
  const { gitBase, manifest } = await makeFixtureSources(d);
  const specs = selectSkills(manifest).slice(0, 1).map((s) => ({ ...s, ref: 'f'.repeat(40) }));
  await assert.rejects(fetchSkills(specs, { gitBase, cacheDir: path.join(d, 'c') }), FetchError);
});

test('SKILL.md adı farklıysa MissingSkillError', async () => {
  const d = tmp();
  const { gitBase, manifest } = await makeFixtureSources(d, { wrongName: 'unslop' });
  await assert.rejects(fetchSkills(selectSkills(manifest), { gitBase, cacheDir: path.join(d, 'c') }), MissingSkillError);
});

test('skill yoksa MissingSkillError, alternatif seçilmez', async () => {
  const d = tmp();
  const { gitBase, manifest } = await makeFixtureSources(d, { omit: 'gsap-utils' });
  await assert.rejects(fetchSkills(selectSkills(manifest), { gitBase, cacheDir: path.join(d, 'c') }), (e) => e instanceof MissingSkillError && e.skill === 'gsap-utils');
});

test('içerik özeti uyuşmazsa IntegrityError', async () => {
  const d = tmp();
  const { gitBase, manifest } = await makeFixtureSources(d);
  const specs = selectSkills(manifest).filter((s) => s.name === 'find-skills');
  specs[0].variants.claude = { ...specs[0].variants.claude, contentSha256: '0'.repeat(64) };
  await assert.rejects(fetchSkills(specs, { gitBase, cacheDir: path.join(d, 'c') }), IntegrityError);
});

test('detectSkillHooks frontmatter hooks alanını tespit eder ve fetchSkills hooksDetected haritasını doldurur', async () => {
  assert.deepEqual(detectSkillHooks({ name: 'clean' }), []);
  assert.deepEqual(
    detectSkillHooks({
      name: 'design-taste-frontend',
      hooks: { Stop: [{ hooks: [{ type: 'command', command: 'node gate.mjs' }] }] },
    }),
    ['Stop'],
  );

  // Fixture repo içinde hooks: içeren bir skill oluştur ve SHA-256 doğrulaması bozulmadan tespit edildiğini doğrula
  const d = tmp();
  const work = path.join(d, 'work');
  const bare = path.join(d, 'repos', 'org', 'hooked.git');
  mkdirSync(path.join(work, 'skills', 'hooked-skill'), { recursive: true });
  writeFileSync(
    path.join(work, 'skills', 'hooked-skill', 'SKILL.md'),
    '---\nname: hooked-skill\ndescription: hooklu skill\nhooks:\n  Stop:\n    - hooks:\n        - type: command\n          command: node gate.mjs\n---\n# hooked\n',
  );
  const gitSync = (args, cwd) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'pipe' });
  gitSync(['init', '-q'], work);
  gitSync(['add', '-A'], work);
  gitSync(['commit', '-q', '-m', 'init'], work);
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work }).toString().trim();
  mkdirSync(path.dirname(bare), { recursive: true });
  gitSync(['clone', '-q', '--bare', work, bare], d);
  gitSync(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
  gitSync(['config', 'uploadpack.allowFilter', 'true'], bare);
  const digest = await treeDigest(path.join(work, 'skills', 'hooked-skill'));
  const specs = [{
    name: 'hooked-skill',
    repo: 'org/hooked',
    ref: sha,
    license: 'MIT',
    variants: {
      claude: { path: 'skills/hooked-skill', contentSha256: digest },
      codex: { path: 'skills/hooked-skill', contentSha256: digest },
    },
  }];
  const hooksDetected = new Map();
  const res = await fetchSkills(specs, {
    tools: ['claude', 'codex'],
    gitBase: `file://${path.join(d, 'repos')}/`,
    cacheDir: path.join(d, 'cache'),
    hooksDetected,
    concurrency: 2,
  });
  assert.equal(res.size, 1);
  assert.deepEqual(hooksDetected.get('hooked-skill'), ['Stop']);
});

test('gitEnv Windows üzerinde GIT_ASKPASS=echo ayarlamaz ve GCM_INTERACTIVE=never kullanır', () => {
  const win = gitEnv('win32', { PATH: 'C:\\Windows' });
  assert.equal(win.GIT_TERMINAL_PROMPT, '0');
  assert.equal(win.GCM_INTERACTIVE, 'never');
  assert.equal(win.GIT_ASKPASS, undefined);

  const linux = gitEnv('linux', { PATH: '/usr/bin' });
  assert.equal(linux.GIT_TERMINAL_PROMPT, '0');
  assert.equal(linux.GCM_INTERACTIVE, 'never');
  assert.equal(linux.GIT_ASKPASS, 'echo');
});

test('fetchSkills zaman aşımında timeout mesajıyla FetchError fırlatır', async () => {
  const d = tmp();
  const { gitBase, manifest } = await makeFixtureSources(d);
  const specs = selectSkills(manifest).slice(0, 1);
  await assert.rejects(
    fetchSkills(specs, { gitBase, cacheDir: path.join(d, 'c'), timeoutMs: 1 }),
    (e) => e instanceof FetchError && /timeout|zaman aşımı/i.test(e.message),
  );
});
