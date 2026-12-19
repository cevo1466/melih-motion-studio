import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmp } from './helpers/fixtures.js';
import { initMemory, readMemory, MEMORY_FILES, recordFeedback, readFeedback, checkMemory, missingBrandFields, appendTableRow, summarizeFeedback } from '../skills/melih-motion-studio/scripts/memory.mjs';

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

const memRoot = () => {
  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  initMemory(root);
  return root;
};

test('appendTableRow başlığın altındaki tabloya ekler, yoksa bölüm açar, | kaçırılır', () => {
  const md = '# X\n\n## T\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n## Sonraki\n';
  const out = appendTableRow(md, 'T', ['a', 'b'], ['3', 'x|y']);
  assert.match(out, /\| 1 \| 2 \|\n\| 3 \| x\\\|y \|\n\n## Sonraki/);
  assert.match(appendTableRow('# X\n', 'Yeni', ['a'], ['1']), /## Yeni\n\| a \|\n\| --- \|\n\| 1 \|/);
});

test('marka değerlendirmesi: boş alanlar check ile reddedilir, dolunca hafıza tam', () => {
  const root = memRoot();
  const r = checkMemory(root);
  assert.equal(r.ok, false);
  assert.match(r.errors.join(), /Hedef kitle, Ürün vaadi, Somut kanıt, Ana dönüşüm hedefi/);
  const f = path.join(root, '.melih-motion-studio', 'brand-context.md');
  writeFileSync(f, readFileSync(f, 'utf8')
    .replace('- Hedef kitle:', '- Hedef kitle: çalışan ebeveynler')
    .replace('- Ürün vaadi:', '- Ürün vaadi: 2 dakikada haftalık menü')
    .replace('- Somut kanıt (kaynakla):', '- Somut kanıt (kaynakla): doğrulanmalı')
    .replace('- Ana dönüşüm hedefi (ölçütüyle):', '- Ana dönüşüm hedefi (ölçütüyle): deneme başlatma, CTA tıklama oranı'));
  assert.deepEqual(missingBrandFields(readFileSync(f, 'utf8')), []);
  assert.equal(checkMemory(root).ok, true);
  const cli = execFileSync('node', [path.join(skillDir, 'scripts', 'memory.mjs'), 'check', '--project', root]).toString();
  assert.match(cli, /Hafıza tam/);
});

test('geri bildirim: kabul/ret/revize nedeni, kanıtı ve ölçümüyle hem JSON hem tabloya yazılır', () => {
  const root = memRoot();
  mkdirSync(path.join(root, '.melih-motion-studio', 'screens'), { recursive: true });
  writeFileSync(path.join(root, '.melih-motion-studio', 'screens', 'w390-full.png'), 'png');
  recordFeedback(root, { outcome: 'ret', subject: 'Koyu hero', reason: 'marka sıcak görünmeli', evidence: ['.melih-motion-studio/screens/w390-full.png'], metric: 'CTA tıklama %2,1 → %1,4', date: '2026-12-19' });
  recordFeedback(root, { outcome: 'kabul', subject: 'Editoryal başlık', reason: 'okunaklı', date: '2026-12-19' });
  recordFeedback(root, { outcome: 'revize', subject: 'Kart gölgesi', reason: 'fazla parlak', date: '2026-12-19' });
  const entries = readFeedback(root);
  assert.deepEqual(entries.map((e) => e.outcome), ['rejected', 'accepted', 'revised']);
  assert.equal(entries[0].metric, 'CTA tıklama %2,1 → %1,4');
  const dd = readFileSync(path.join(root, '.melih-motion-studio', 'design-decisions.md'), 'utf8');
  assert.match(dd, /\| 2026-12-19 \| Koyu hero \| ret \| marka sıcak görünmeli \| .melih-motion-studio\/screens\/w390-full.png \| CTA tıklama %2,1 → %1,4 \| — \|/);
  assert.deepEqual(summarizeFeedback(entries).counts, { accepted: 1, rejected: 1, revised: 1 });
  assert.match(readMemory(root), /Geri bildirim: 1 kabul, 1 ret, 1 revize\. Son ret: Koyu hero: marka sıcak görünmeli/);
});

test('geri bildirim: geçersiz sonuç, eksik neden, olmayan veya proje dışı kanıt reddedilir', () => {
  const root = memRoot();
  assert.throws(() => recordFeedback(root, { outcome: 'belki', subject: 's', reason: 'r' }), /kabul, ret veya revize/);
  assert.throws(() => recordFeedback(root, { outcome: 'ret', subject: 's', reason: '' }), /--reason gerekli/);
  assert.throws(() => recordFeedback(root, { outcome: 'ret', subject: 's', reason: 'r', evidence: ['yok.png'] }), /Kanıt dosyası yok/);
  assert.throws(() => recordFeedback(root, { outcome: 'ret', subject: 's', reason: 'r', evidence: ['../disari.png'] }), /proje dışında/);
  assert.deepEqual(readFeedback(root), []);
});

test('geri bildirim CLI: --concept son konsept turunun parmak izini kopyalar', async () => {
  const { validRun } = await import('./helpers/concept-fixture.js');
  const root = memRoot();
  writeFileSync(path.join(root, '.melih-motion-studio', 'concepts.json'), JSON.stringify({ schemaVersion: 1, runs: [validRun()] }));
  execFileSync('node', [path.join(skillDir, 'scripts', 'memory.mjs'), 'feedback', '--project', root, '--outcome', 'ret', '--subject', 'Konsept A hero', '--reason', 'fazla editoryal', '--concept', 'A']);
  const [e] = readFeedback(root);
  assert.equal(e.concept.id, 'A');
  assert.equal(e.concept.fingerprint.heroLayout, 'editorial-asymmetric');
});
