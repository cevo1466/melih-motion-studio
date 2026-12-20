import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmp } from './helpers/fixtures.js';
import { initMemory, readMemory, MEMORY_FILES, EXTENDED_MEMORY_FILES, recordFeedback, readFeedback, checkMemory, missingBrandFields, appendTableRow, summarizeFeedback } from '../skills/melih-motion-studio/scripts/memory.mjs';

const skillDir = fileURLToPath(new URL('../skills/melih-motion-studio/', import.meta.url));

test('init 8 dosya (6 çekirdek + asset-inventory + information-architecture) oluşturur, ikinci çağrı hiçbir şeyi ezmez', () => {
  const root = tmp();
  mkdirSync(path.join(root, '.git'));
  const r1 = initMemory(root);
  assert.equal(r1.created.length, 8);
  assert.ok(r1.created.includes('asset-inventory.md'));
  assert.ok(r1.created.includes('information-architecture.md'));
  assert.deepEqual(EXTENDED_MEMORY_FILES, ['asset-inventory.md', 'information-architecture.md']);
  const f = path.join(root, '.melih-motion-studio', 'design-decisions.md');
  writeFileSync(f, 'kullanıcı kararı');
  const r2 = initMemory(root);
  assert.deepEqual(r2.created, []);
  assert.equal(r2.existing.length, 8);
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
  assert.match(r.errors.join(), /Hedef kitle, Ürün vaadi, Somut kanıt, Ana dönüşüm hedefi, Rakipler ve farkımız/);
  const f = path.join(root, '.melih-motion-studio', 'brand-context.md');
  writeFileSync(f, readFileSync(f, 'utf8')
    .replace('- Hedef kitle:', '- Hedef kitle: çalışan ebeveynler')
    .replace('- Ürün vaadi:', '- Ürün vaadi: 2 dakikada haftalık menü')
    .replace('- Somut kanıt (kaynakla):', '- Somut kanıt (kaynakla): doğrulanmalı')
    .replace('- Ana dönüşüm hedefi (ölçütüyle):', '- Ana dönüşüm hedefi (ölçütüyle): deneme başlatma, CTA tıklama oranı')
    .replace('- Rakipler ve farkımız:', '- Rakipler ve farkımız: Rakip X ve Y stok görsel kullanıyor; biz canlı planlayıcı gösteriyoruz'));
  assert.deepEqual(missingBrandFields(readFileSync(f, 'utf8')), []);
  assert.equal(checkMemory(root).ok, true);
  const cli = execFileSync('node', [path.join(skillDir, 'scripts', 'memory.mjs'), 'check', '--project', root]).toString();
  assert.match(cli, /Hafıza tam/);
});

test('missingBrandFields: İngilizce etiketleri kabul eder, çöp değerleri reddeder, doğrulanmalı/to-verify kabul eder', () => {
  const enValid = [
    '# Brand Context',
    '- Target audience: enterprise security leads',
    '- Value proposition: automated SOC2 evidence collection',
    '- Concrete proof: to-verify',
    '- Primary conversion goal: book security demo',
    '- Competitors: Vanta & Drata (we support on-prem)',
  ].join('\n');
  assert.deepEqual(missingBrandFields(enValid), []);

  const junk = [
    '- Hedef kitle: -',
    '- Ürün vaadi: TBD',
    '- Somut kanıt (kaynakla): ...',
    '- Ana dönüşüm hedefi (ölçütüyle): N/A',
    '- Rakipler ve farkımız: —',
  ].join('\n');
  assert.equal(missingBrandFields(junk).length, 5);

  const missingComp = enValid.replace('- Competitors: Vanta & Drata (we support on-prem)', '- Competitors: ');
  assert.deepEqual(missingBrandFields(missingComp), ['Rakipler ve farkımız']);
});

test('readMemory --summary: 200 satırlık karar tablosunda bile < 4000 karakter döner, son kararları ve ret kaydını korur', () => {
  const root = memRoot();
  const ddPath = path.join(root, '.melih-motion-studio', 'design-decisions.md');
  let dd = readFileSync(ddPath, 'utf8');
  for (let i = 1; i <= 200; i++) {
    dd = appendTableRow(dd, 'Alınan tasarım kararları', ['Tarih', 'Karar', 'Gerekçe', 'Reddedilen alternatif'],
      [`2026-01-${String((i % 28) + 1).padStart(2, '0')}`, `Karar #${i}`, `Detaylı gerekçe açıklaması satır ${i} uzun içerik`, `Alt ${i}`]);
  }
  writeFileSync(ddPath, dd);
  recordFeedback(root, { outcome: 'ret', subject: 'Neon gradyan', reason: 'hukuk bürosuna uymaz', date: '2026-12-20' });

  const sum = readMemory(root, { summary: true });
  assert.ok(sum.length < 4000, `summary çok uzun: ${sum.length}`);
  assert.ok(sum.includes('Karar #200'), 'son karar korunmalı');
  assert.ok(sum.includes('Neon gradyan'), 'son ret kaydı korunmalı');

  const cli = execFileSync('node', [path.join(skillDir, 'scripts', 'memory.mjs'), 'read', '--project', root, '--summary'], { encoding: 'utf8' });
  assert.ok(cli.length < 4000);
  assert.ok(cli.includes('Karar #200'));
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
