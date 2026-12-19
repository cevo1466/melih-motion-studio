import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as path from 'node:path';
import { makeFixtureSources, tmp } from './helpers/fixtures.js';
import { fetchSkills, MissingSkillError, FetchError, IntegrityError } from '../src/fetch.js';
import { selectSkills } from '../src/manifest.js';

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
