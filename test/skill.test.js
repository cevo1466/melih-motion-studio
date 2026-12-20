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

test('skill-registry.md: 21+1 vendor skill envanteri, 4 seviyeli öncelik, çatışma matrisi ve ≤ 3 sınırı', () => {
  const reg = readFileSync(path.join(dir, 'references', 'skill-registry.md'), 'utf8');
  const allSkills = [
    'find-skills', 'ui-ux-pro-max', 'design-taste-frontend', 'unslop', 'using-superpowers',
    'impeccable', 'hallmark', 'emil-design-eng', 'animate', 'choreograph', 'animation-performance',
    'interrupt-ui', 'review-animations', 'gsap-core', 'gsap-scrolltrigger', 'gsap-timeline',
    'gsap-performance', 'gsap-plugins', 'gsap-utils', 'gsap-frameworks', 'gsap-framer-scroll-animation',
    'gsap-react',
  ];
  for (const s of allSkills) assert.ok(reg.includes(`\`${s}\``), `skill-registry eksik: ${s}`);
  for (const req of [
    'Öncelik hiyerarşisi', 'Çatışma çözüm matrisi', '≤ 3', 'manual-only',
    'Rule 9', 'Stop', 'Floor #9', 'Floor #15', 'KVKK', 'choreograph', 'premium-frontend-ui',
  ]) {
    assert.ok(reg.includes(req), `skill-registry eksik ifade: ${req}`);
  }
});

test('SKILL.md: 13 aşamalı ajans iş akışı, zorunlu onay kapısı, Antigravity dispatch ve using-superpowers çelişkisinin kaldırılması', () => {
  const s = readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
  for (const req of [
    '13 aşamalı', 'analyze-tools.mjs', 'strategy.mjs', 'concepts.mjs approve',
    'discovery-and-ia.md', 'skill-registry.md', 'sector-archetypes.md',
    'invoke_subagent', 'Antigravity', 'onay',
  ]) {
    assert.ok(s.includes(req), `SKILL.md eksik: ${req}`);
  }
  assert.ok(!s.includes('using-superpowers ile düzenle'), 'using-superpowers orkestrasyon çelişkisi kaldırılmalı');
});

test('scope-rules.md ve discovery-and-ia.md: zorunlu animasyonlu hero yok, non-visual frontend hariç, Ask-Once ve onay kapısı var', () => {
  const scope = readFileSync(path.join(dir, 'references', 'scope-rules.md'), 'utf8');
  assert.ok(!scope.includes('özgün animasyonlu hero'), 'build için zorunlu animasyonlu hero kaldırılmalı');
  assert.ok(scope.includes('API') || scope.includes('görsel olmayan'), 'non-visual frontend hariç tutulmalı');
  const disc = readFileSync(path.join(dir, 'references', 'discovery-and-ia.md'), 'utf8');
  for (const req of ['Ask-Once', 'asset-inventory.md', 'information-architecture.md', 'concepts.mjs approve']) {
    assert.ok(disc.includes(req), `discovery-and-ia.md eksik: ${req}`);
  }
});
