import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateBudget, formatReport } from '../skills/melih-motion-studio/scripts/perf.mjs';

const lhr = JSON.parse(readFileSync(new URL('./fixtures/lhr-sample.json', import.meta.url), 'utf8'));
const by = (r, m) => r.checks.find((c) => c.metric === m);

test('lab puanları ve geçti/kaldı', () => {
  const r = evaluateBudget(lhr);
  assert.equal(by(r, 'Lighthouse Performance').status, 'pass');
  assert.equal(by(r, 'Lighthouse Accessibility').value, 96);
  assert.equal(by(r, 'Lighthouse Best Practices').status, 'fail');
  assert.equal(by(r, 'LCP (lab)').status, 'pass');
  assert.equal(by(r, 'CLS (lab)').status, 'pass');
});

test('INP saha verisi olmadan ölçülmedi; varsa değerlendirilir', () => {
  assert.equal(by(evaluateBudget(lhr), 'INP (saha)').status, 'not-measured');
  assert.equal(by(evaluateBudget(lhr, { inp_ms: 250 }), 'INP (saha)').status, 'fail');
  assert.equal(by(evaluateBudget(lhr, { inp_ms: 150 }), 'INP (saha)').status, 'pass');
});

test('eksik metrik asla geçti sayılmaz', () => {
  const r = evaluateBudget({ categories: {}, audits: {} });
  for (const c of r.checks) assert.equal(c.status, 'not-measured');
  assert.ok(!formatReport(r).includes('GEÇTİ'));
  assert.ok(formatReport(evaluateBudget(null)).includes('ölçülmedi'));
});

test('performance-budget.md hedefleri ve lab/saha ayrımı', () => {
  const t = readFileSync(new URL('../skills/melih-motion-studio/references/performance-budget.md', import.meta.url), 'utf8');
  for (const s of ['≥ 90', '≥ 95', '≤ 2.5 s', '≤ 0.1', '≤ 200 ms', '60 FPS', 'Lab ve saha verisini ayrı raporla', 'Memory leak', 'Layout thrashing', 'Gereksiz WebGL']) assert.ok(t.includes(s), s);
});
