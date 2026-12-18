import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { parseFrontmatter, validateSkillFrontmatter } from '../src/frontmatter.js';

const dir = fileURLToPath(new URL('../skills/melih-motion-studio/', import.meta.url));
const skillMd = readFileSync(path.join(dir, 'SKILL.md'), 'utf8');

function walk(d) {
  return readdirSync(d).flatMap((e) => {
    const p = path.join(d, e);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const links = (text) => [...text.matchAll(/\]\(([^)#\s]+)\)/g)].map((m) => m[1]).filter((l) => !/^https?:/.test(l));

test('SKILL.md frontmatter geçerli ve TR/EN tetikleyiciler içerir', () => {
  const { data } = parseFrontmatter(skillMd);
  assert.deepEqual(validateSkillFrontmatter(data, path.basename(dir)), []);
  for (const w of ['ana sayfa', 'animasyon', 'redesign', 'hero', 'landing page', 'SMTP']) assert.ok(data.description.includes(w), w);
  assert.ok(skillMd.split('\n').length < 500);
});

test('tüm Markdown bağlantıları gerçek dosyalara gider', () => {
  for (const f of walk(dir).filter((f) => f.endsWith('.md'))) {
    for (const l of links(readFileSync(f, 'utf8'))) {
      assert.ok(existsSync(path.resolve(path.dirname(f), l)), `${path.relative(dir, f)} → ${l}`);
    }
  }
});

test('references altında yetim dosya yok', () => {
  const linked = new Set();
  for (const f of walk(dir).filter((f) => f.endsWith('.md'))) {
    for (const l of links(readFileSync(f, 'utf8'))) linked.add(path.resolve(path.dirname(f), l));
  }
  for (const f of walk(path.join(dir, 'references'))) {
    const viaDir = [...linked].some((l) => f.startsWith(l.endsWith('/') ? l : `${l}/`));
    assert.ok(linked.has(f) || viaDir, `bağlantısız: ${path.relative(dir, f)}`);
  }
});

test('mermaid akışı yeni diyagramın düğümlerini içerir', () => {
  const m = skillMd.match(/```mermaid\n([\s\S]*?)```/)[1];
  for (const n of ['Kullanıcının isteği', 'Kalıcı kurallar', 'Proje tasarım hafızası', 'Ana ajan', 'Design Director', 'Motion Director', 'Tasarım kararları', 'Animasyon storyboard', 'Kodlama ve entegrasyon', 'Gerçek tarayıcı testleri', 'Kalite kontrolü', 'Düzeltme', 'Teslim ve hafıza güncelleme']) {
    assert.ok(m.includes(n), n);
  }
});

test('scope-rules spec örnek cümlelerini içerir', () => {
  const t = readFileSync(path.join(dir, 'references', 'scope-rules.md'), 'utf8');
  for (const s of ['Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.', 'Sadece tasarımı değerlendir', 'Mobil menüdeki taşmayı düzelt', 'SMTP ayarını düzelt', 'animasyon ekleme', 'Tek ajanla çalış']) {
    assert.ok(t.includes(s), s);
  }
});

test('SKILL.md iki ajanı aynı turda, tekil çift ve üçüncü ajan yasağını söyler', () => {
  for (const s of ['aynı mesajda', 'yalnızca bir', 'design-director', 'motion-director', 'Üçüncü bir ajan açma', 'En fazla 3 döngü']) assert.ok(skillMd.includes(s), s);
});
