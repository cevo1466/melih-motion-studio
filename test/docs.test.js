import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadManifest } from '../src/manifest.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('README kurulum, güncelleme, kaldırma, seçenekler ve örnekleri içerir', () => {
  const t = read('README.md');
  for (const s of ['install --global --agent both', 'update', 'uninstall', 'doctor', '--no-rules', '--with-react', '--dry-run', '--project',
    'antigravity', 'vendor', 'Geçici istisnalar', 'Sadece tasarımı değerlendir', 'Ana sayfamı yenile', 'Bilinen kısıtlar', "GitHub'a yayınlama", 'yeni bir oturum açın']) {
    assert.ok(t.includes(s), s);
  }
});

test('v2.0 temel doküman sözleşmeleri: ince yönlendirici ve merkezi skill-registry', () => {
  const rule = read('templates/default-workflow.md');
  assert.ok(rule.length <= 950, `kural bloğu çok uzun: ${rule.length}`);
  assert.ok(!/supahero/i.test(rule));
  const reg = read('skills/melih-motion-studio/references/skill-registry.md');
  assert.ok(reg.includes('design-taste-frontend'));
  assert.ok(reg.includes('hallmark'));
  assert.ok(reg.includes('unslop'));
});

test('THIRD_PARTY her repo ve SHA\'yı içerir', () => {
  const t = read('THIRD_PARTY.md');
  const m = loadManifest();
  for (const g of [...m.sources, ...m.optional.react]) {
    assert.ok(t.includes(g.repo), g.repo);
    assert.ok(t.includes(g.ref), g.ref);
  }
});

test('CI action\'ları SHA ile sabitli, node 20/22/24, yalnız okuma izni', () => {
  const t = read('.github/workflows/ci.yml');
  const uses = [...t.matchAll(/uses:\s*(\S+)/g)].map((m) => m[1]);
  assert.ok(uses.length > 0);
  for (const u of uses) assert.match(u, /@[0-9a-f]{40}$/, u);
  assert.ok(t.includes('node: [20, 22, 24]'));
  assert.ok(t.includes('contents: read'));
  assert.ok(!t.includes('e2e-agents'));
});

test('package.json: tek bin, lifecycle script yok', () => {
  const p = JSON.parse(read('package.json'));
  assert.deepEqual(Object.keys(p.bin), ['melih-motion-studio']);
  for (const k of ['preinstall', 'install', 'postinstall', 'prepare', 'prepack', 'postpack']) assert.ok(!(k in p.scripts), k);
});
