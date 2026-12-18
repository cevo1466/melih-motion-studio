import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmp } from './helpers/fixtures.js';
import { initMemory, readMemory, MEMORY_FILES } from '../skills/melih-motion-studio/scripts/memory.mjs';

const skillDir = fileURLToPath(new URL('../skills/melih-motion-studio/', import.meta.url));

test('init 6 dosya oluşturur, ikinci çağrı hiçbir şeyi ezmez', () => {
  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  const r1 = initMemory(root);
  assert.equal(r1.created.length, 6);
  const f = path.join(root, '.melih-motion-studio', 'design-decisions.md');
  writeFileSync(f, 'kullanıcı kararı');
  const r2 = initMemory(root);
  assert.deepEqual(r2.created, []);
  assert.equal(r2.existing.length, 6);
  assert.equal(readFileSync(f, 'utf8'), 'kullanıcı kararı');
  assert.ok(readMemory(root).includes('kullanıcı kararı'));
});

test('git kökü olmayan dizinde reddedilir; CLI çıkış kodu 1', () => {
  const root = tmp();
  assert.throws(() => initMemory(root), /git kökü değil/);
  assert.ok(!existsSync(path.join(root, '.melih-motion-studio')));
  let code = 0;
  try {
    execFileSync('node', [path.join(skillDir, 'scripts', 'memory.mjs'), 'init', '--project', root], { stdio: 'pipe' });
  } catch (e) {
    code = e.status;
  }
  assert.equal(code, 1);
});

test('şablonlar 13 bilgi başlığını kapsar', () => {
  const all = MEMORY_FILES.map((f) => readFileSync(path.join(skillDir, 'templates', 'memory', f), 'utf8')).join('\n');
  for (const h of ['Marka karakteri', 'Hedef kitle', 'Renk paleti', 'Tipografi', 'Grid sistemi', 'Spacing sistemi', 'Border radius kuralları',
    'Component standartları', 'Animasyon süreleri', 'Easing değerleri', 'Görsel referanslar', 'Alınan tasarım kararları',
    'Kullanıcının beğendiği yaklaşımlar', 'Kullanıcının reddettiği yaklaşımlar']) {
    assert.ok(all.includes(`## ${h}`), h);
  }
});

test('project-memory.md audit ve yalıtım kurallarını içerir', () => {
  const t = readFileSync(path.join(skillDir, 'references', 'project-memory.md'), 'utf8');
  assert.ok(t.includes('Audit-only'));
  assert.ok(t.includes('hiçbir dosya yazılmaz'));
  assert.ok(t.includes('Başka bir projenin hafızasını okuma'));
});
