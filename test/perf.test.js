import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { evaluateBudget, formatReport, FORM_FACTORS, lighthouseArgs } from '../skills/melih-motion-studio/scripts/perf.mjs';

const script = fileURLToPath(new URL('../skills/melih-motion-studio/scripts/perf.mjs', import.meta.url));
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

test('formFactor (mobile|desktop), pass alanı ve CLI doğrulaması', () => {
  assert.deepEqual(FORM_FACTORS, ['mobile', 'desktop']);
  const desk = evaluateBudget(lhr, null, { formFactor: 'desktop' });
  assert.equal(desk.formFactor, 'desktop');
  assert.equal(desk.pass, false); // Best Practices fail in fixture
  assert.ok(formatReport(desk).includes('desktop'));

  assert.ok(lighthouseArgs('http://x', '/tmp/a.json', 'desktop').includes('--preset=desktop'));
  assert.ok(lighthouseArgs('http://x', '/tmp/a.json', 'mobile').includes('--form-factor=mobile'));

  const help = spawnSync('node', [script, '--help'], { encoding: 'utf8' });
  assert.equal(help.status, 0);
  const bad = spawnSync('node', [script, '--lhr', fileURLToPath(new URL('./fixtures/lhr-sample.json', import.meta.url)), '--form-factor', 'tablet'], { encoding: 'utf8' });
  assert.equal(bad.status, 64);

  const okJson = spawnSync('node', [script, '--lhr', fileURLToPath(new URL('./fixtures/lhr-sample.json', import.meta.url)), '--form-factor', 'desktop', '--json'], { encoding: 'utf8' });
  assert.equal(okJson.status, 2); // fixture has Best Practices fail
  const parsed = JSON.parse(okJson.stdout);
  assert.equal(parsed.formFactor, 'desktop');
  assert.equal(parsed.pass, false);
});
