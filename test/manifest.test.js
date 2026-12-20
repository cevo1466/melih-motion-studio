import test from 'node:test';
import assert from 'node:assert/strict';
import { loadManifest, validateManifest, selectSkills, REQUIRED_SKILLS, TOOLS } from '../src/manifest.js';
import { parseFrontmatter, validateSkillFrontmatter } from '../src/frontmatter.js';

const SPEC_21 = ['find-skills', 'ui-ux-pro-max', 'design-taste-frontend', 'unslop', 'using-superpowers', 'impeccable',
  'gsap-core', 'gsap-scrolltrigger', 'gsap-timeline', 'gsap-performance', 'gsap-plugins', 'gsap-utils', 'gsap-frameworks',
  'gsap-framer-scroll-animation', 'hallmark', 'emil-design-eng', 'animate', 'choreograph', 'animation-performance',
  'interrupt-ui', 'review-animations'];

test('gerçek manifest geçerli', () => {
  assert.deepEqual(validateManifest(loadManifest()), []);
});

test('zorunlu 21 skill, react ile 22', () => {
  const m = loadManifest();
  const base = selectSkills(m, { withReact: false });
  assert.equal(base.length, 21);
  assert.deepEqual(new Set(base.map((s) => s.name)), new Set(SPEC_21));
  assert.deepEqual(new Set(REQUIRED_SKILLS), new Set(SPEC_21));
  const react = selectSkills(m, { withReact: true });
  assert.equal(react.length, 22);
  assert.ok(react.some((s) => s.name === 'gsap-react'));
});

test('her ref 40 karakterlik SHA ve her varyantın özeti var', () => {
  assert.deepEqual(TOOLS, ['claude', 'codex', 'antigravity']);
  for (const s of selectSkills(loadManifest(), { withReact: true })) {
    assert.match(s.ref, /^[0-9a-f]{40}$/);
    assert.match(s.variants.claude.contentSha256, /^[0-9a-f]{64}$/);
    assert.match(s.variants.codex.contentSha256, /^[0-9a-f]{64}$/);
    assert.match(s.variants.antigravity.contentSha256, /^[0-9a-f]{64}$/);
  }
});

test('eksik zorunlu skill hata verir', () => {
  const m = loadManifest();
  const copy = structuredClone(m);
  copy.sources = copy.sources.filter((s) => s.repo !== 'cursor/plugins');
  assert.ok(validateManifest(copy).some((e) => e.includes('unslop')));
});

test('parseFrontmatter basit', () => {
  const { data, body } = parseFrontmatter('---\nname: x\ndescription: y\n---\nbody');
  assert.equal(data.name, 'x');
  assert.equal(body, 'body');
});

test('parseFrontmatter gerçek YAML yapıları', () => {
  const text = [
    '---',
    'name: design-taste-frontend',
    'description: >-',
    '  Birinci satır',
    '  ikinci satır',
    'notes: |',
    '  a',
    '  b',
    'tags:',
    '  - x',
    '  - y',
    'metadata:',
    '  version: 4.13.16',
    'quoted: "a: b"',
    '---',
    '',
  ].join('\r\n');
  const { data } = parseFrontmatter(text);
  assert.equal(data.description, 'Birinci satır ikinci satır');
  assert.equal(data.notes, 'a\nb\n');
  assert.deepEqual(data.tags, ['x', 'y']);
  assert.equal(data.metadata.version, '4.13.16');
  assert.equal(data.quoted, 'a: b');
});

test('frontmatter yoksa hata', () => {
  assert.throws(() => parseFrontmatter('# başlık'), /Frontmatter/);
});

test('validateSkillFrontmatter kuralları', () => {
  assert.deepEqual(validateSkillFrontmatter({ name: 'abc-d', description: 'x' }, 'abc-d'), []);
  assert.ok(validateSkillFrontmatter({ name: 'ABC', description: 'x' }).length > 0);
  assert.ok(validateSkillFrontmatter({ name: 'a', description: 'x'.repeat(1025) }).length > 0);
  assert.ok(validateSkillFrontmatter({ name: 'a', description: 'x' }, 'b').length > 0);
});
