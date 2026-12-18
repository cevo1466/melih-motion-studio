import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as path from 'node:path';

const base = fileURLToPath(new URL('../skills/melih-motion-studio/references/motion/', import.meta.url));
const SLUGS = ['scroll-driven-storytelling', 'cinematic-hero-sequences', 'text-reveal', 'image-masking', 'clip-path-transitions', 'svg-path-animation',
  'image-sequence-animation', 'horizontal-scrolling-sections', 'interactive-3d-objects', 'cursor-interactions', 'magnetic-buttons', 'page-transitions',
  'webgl-distortion', 'particle-effects', 'sticky-storytelling-sections', 'parallax-depth', 'morphing-transitions'];
const SECTIONS = ['Amaç', 'Ne zaman', 'Ne zaman değil', 'Önerilen teknoloji', 'Uygulama iskeleti', 'Mobil', 'Azaltılmış hareket', 'Performans', 'Temizlik', 'Erişilebilirlik'];
const TECH = ['GSAP', 'ScrollTrigger', 'SplitText', 'Flip', 'Motion', 'Three.js', 'React Three Fiber', 'Lenis', 'Rive', 'Lottie', 'PixiJS', 'GLSL Shaders', 'Web Animations API', 'View Transitions API'];

test('17 teknik kartı, her birinde 10 bölüm ve kod', () => {
  const files = readdirSync(path.join(base, 'techniques')).sort();
  assert.deepEqual(files, SLUGS.map((s) => `${s}.md`).sort());
  for (const f of files) {
    const t = readFileSync(path.join(base, 'techniques', f), 'utf8');
    for (const s of SECTIONS) assert.ok(t.includes(`\n## ${s}\n`), `${f}: ${s}`);
    assert.ok(t.includes('```'), f);
  }
});

test('tech-selection 14 teknolojiyi tabloda içerir ve tüm kartlara bağlanır', () => {
  const t = readFileSync(path.join(base, 'tech-selection.md'), 'utf8');
  for (const n of TECH) assert.ok(t.includes(`| ${n} |`), n);
  for (const s of SLUGS) assert.ok(t.includes(`(techniques/${s}.md)`), s);
  assert.ok(t.includes('En az bağımlılık'));
});

test('storyboard şablonu dört aşama ve alanları içerir', () => {
  const t = readFileSync(path.join(base, 'storyboard-template.md'), 'utf8');
  for (const s of ['Başlangıç', 'Gelişme', 'Sonuç', 'İkinci bölüme']) assert.ok(t.includes(s), s);
  for (const c of ['Öğe', 'Amaç', 'Başlangıç → bitiş', 'Süre / scroll aralığı', 'Easing', 'Tetikleyici', 'Mobil', 'Reduced-motion']) assert.ok(t.includes(c), c);
});
