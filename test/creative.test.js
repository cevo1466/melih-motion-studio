import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../skills/melih-motion-studio/${p}`, import.meta.url), 'utf8');
const FIELDS = ['Art direction', 'Typography direction', 'Color direction', 'Visual hierarchy', 'Hero composition', 'Motion language', 'Storytelling', 'Interaction design'];
const URLS = ['https://supahero.io/', 'https://www.awwwards.com/', 'https://www.siteinspire.com/', 'https://www.landingfolio.com/', 'https://www.godly.website/', 'https://www.hoverstat.es/', 'https://tympanus.net/codrops/'];

test('creative-direction 8 alan, 7 kaynak, üç konsept ve kopyalama yasağı', () => {
  const t = read('references/creative-direction.md');
  for (const f of FIELDS) assert.ok(t.includes(f), f);
  for (const u of URLS) assert.ok(t.includes(u), u);
  assert.ok(t.includes('üç konsept tezi'));
  assert.ok(t.includes('birebir kopyalama'));
});

test('konsept kartı 8 alanı içerir', () => {
  const t = read('templates/concept-card.md');
  for (const f of FIELDS) assert.ok(t.includes(`| ${f} |`), f);
});
