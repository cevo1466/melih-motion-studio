import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as path from 'node:path';
import { TECHNIQUES } from '../skills/melih-motion-studio/scripts/concepts.mjs';

const base = fileURLToPath(new URL('../skills/melih-motion-studio/references/motion/', import.meta.url));
const CORE_SLUGS = ['scroll-driven-storytelling', 'cinematic-hero-sequences', 'text-reveal', 'image-masking', 'clip-path-transitions', 'svg-path-animation',
  'image-sequence-animation', 'horizontal-scrolling-sections', 'interactive-3d-objects', 'cursor-interactions', 'magnetic-buttons', 'page-transitions',
  'webgl-distortion', 'particle-effects', 'sticky-storytelling-sections', 'parallax-depth', 'morphing-transitions'];
const CALM_SLUGS = ['subtle-ui-polish', 'editorial-image-reveal', 'modal-drawer-sheet', 'interactive-filter-transition'];
const ALL_SLUGS = [...CORE_SLUGS, ...CALM_SLUGS];
const SECTIONS = ['Amaç', 'Ne zaman', 'Ne zaman değil', 'Önerilen teknoloji', 'Uygulama iskeleti', 'Mobil', 'Azaltılmış hareket', 'Performans', 'Temizlik', 'Erişilebilirlik'];
const TECH = ['GSAP', 'ScrollTrigger', 'SplitText', 'Flip', 'Motion', 'Three.js', 'React Three Fiber', 'Lenis', 'Rive', 'Lottie', 'PixiJS', 'GLSL Shaders', 'Web Animations API', 'View Transitions API'];

test('21 teknik kartı (17 vitrin + 4 sakin ajans kartı), her birinde 10 bölüm ve kod', () => {
  const files = readdirSync(path.join(base, 'techniques')).sort();
  assert.deepEqual(files, ALL_SLUGS.map((s) => `${s}.md`).sort());
  for (const f of files) {
    const t = readFileSync(path.join(base, 'techniques', f), 'utf8');
    for (const s of SECTIONS) assert.ok(t.includes(`\n## ${s}\n`), `${f}: ${s}`);
    assert.ok(t.includes('```'), f);
  }
  for (const s of CALM_SLUGS) {
    assert.ok(TECHNIQUES.includes(s), `concepts.mjs TECHNIQUES eksik: ${s}`);
  }
});

test('magnetic-buttons.md: quickTo kullanır ve getBoundingClientRect yalnız pointerenter içinde okunur', () => {
  const t = readFileSync(path.join(base, 'techniques', 'magnetic-buttons.md'), 'utf8');
  assert.ok(t.includes('gsap.quickTo'), 'gsap.quickTo kullanmalı');
  assert.ok(t.includes('pointerenter'), 'pointerenter içinde rect önbelleklenmeli');
  assert.ok(t.includes("addEventListener('pointermove'"), 'pointermove dinleyicisi bulunmalı');
  const codeBlock = t.match(/```js\n([\s\S]*?)```/)?.[1] || '';
  assert.ok(/onEnter[\s\S]*?getBoundingClientRect/.test(codeBlock), 'onEnter içinde getBoundingClientRect okunmalı');
  const onMoveBody = codeBlock.match(/const onMove[\s\S]*?\};/)?.[0] || '';
  assert.ok(onMoveBody.length > 0, 'onMove işlevi bulunmalı');
  assert.ok(!onMoveBody.includes('getBoundingClientRect'), 'getBoundingClientRect pointermove/onMove içinde çağrılmamalı');
});

test('cinematic-hero-sequences.md: LCP başlık ve CTA autoAlpha: 0 ile gizlenmez', () => {
  const t = readFileSync(path.join(base, 'techniques', 'cinematic-hero-sequences.md'), 'utf8');
  assert.ok(!/\.hero-title[\s\S]{0,120}autoAlpha:\s*0/.test(t), '.hero-title autoAlpha: 0 ile gizlenmemeli');
  assert.ok(!/\.hero-cta[\s\S]{0,120}autoAlpha:\s*0/.test(t), '.hero-cta autoAlpha: 0 ile gizlenmemeli');
});

test('tech-selection 14 teknolojiyi tabloda içerir ve tüm 17 çekirdek karta bağlanır; 4 sakin kart sector-archetypes.md içinde bağlıdır', () => {
  const t = readFileSync(path.join(base, 'tech-selection.md'), 'utf8');
  for (const n of TECH) assert.ok(t.includes(`| ${n} |`), n);
  for (const s of CORE_SLUGS) assert.ok(t.includes(`(techniques/${s}.md)`), s);
  assert.ok(t.includes('En az bağımlılık'));
  const arch = readFileSync(path.join(base, '..', 'sector-archetypes.md'), 'utf8');
  for (const s of CALM_SLUGS) assert.ok(arch.includes(`(motion/techniques/${s}.md)`), `sector-archetypes.md eksik bağ: ${s}`);
});

test('storyboard şablonu dört aşama ve alanları içerir', () => {
  const t = readFileSync(path.join(base, 'storyboard-template.md'), 'utf8');
  for (const s of ['Başlangıç', 'Gelişme', 'Sonuç', 'İkinci bölüme']) assert.ok(t.includes(s), s);
  for (const c of ['Öğe', 'Amaç', 'Başlangıç → bitiş', 'Süre / scroll aralığı', 'Easing', 'Tetikleyici', 'Mobil', 'Reduced-motion']) assert.ok(t.includes(c), c);
});
