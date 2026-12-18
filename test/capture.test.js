import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import { tmp } from './helpers/fixtures.js';
import { buildPlan, seekInPage, resolvePlaywright, capture, DEFAULT_WIDTHS } from '../skills/melih-motion-studio/scripts/capture.mjs';

const script = fileURLToPath(new URL('../skills/melih-motion-studio/scripts/capture.mjs', import.meta.url));

test('--plan 6 genişlik × 5 faz matrisi üretir', () => {
  const out = execFileSync('node', [script, '--url', 'http://x', '--out', tmp(), '--plan', '--selectors', 'header,footer']).toString();
  const plan = JSON.parse(out);
  assert.deepEqual(plan.widths, [360, 390, 768, 1024, 1440, 1920]);
  assert.equal(plan.shots.filter((s) => s.kind === 'phase').length, 30);
  assert.equal(plan.shots.filter((s) => s.kind === 'full').length, 6);
  assert.equal(plan.shots.filter((s) => s.kind === 'component').length, 12);
});

function withGlobals(g, fn) {
  const saved = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, g);
  return fn().finally(() => Object.assign(globalThis, saved));
}

test('seekInPage strateji sırası: hook > scrolltrigger > gsap > waapi > none', async () => {
  let got = null;
  assert.equal(await withGlobals({ window: { __mmsSeek: (p) => (got = p), gsap: {} } }, () => seekInPage(0.5)), 'hook');
  assert.equal(got, 0.5);
  let y = null;
  const st = { getAll: () => [{ start: 100, end: 300 }], update() {} };
  assert.equal(await withGlobals({ window: { ScrollTrigger: st, gsap: { exportRoot() {} }, scrollTo: (_, v) => (y = v) } }, () => seekInPage(0.25)), 'scrolltrigger');
  assert.equal(y, 150);
  let prog = null;
  const root = { pause() {}, progress: (p) => (prog = p) };
  assert.equal(await withGlobals({ window: { gsap: { exportRoot: () => root } } }, () => seekInPage(0.75)), 'gsap');
  assert.equal(prog, 0.75);
  const anim = { pause() {}, effect: { getComputedTiming: () => ({ endTime: 2000 }) }, currentTime: 0 };
  assert.equal(await withGlobals({ window: {}, document: { getAnimations: () => [anim] } }, () => seekInPage(0.5)), 'waapi');
  assert.equal(anim.currentTime, 1000);
  assert.equal(await withGlobals({ window: {}, document: { getAnimations: () => [] } }, () => seekInPage(1)), 'none');
});

const hasPw = !!resolvePlaywright();
test('gerçek tarayıcı: faz 0 ve 1 farklı piksel üretir', { skip: hasPw ? false : 'Playwright erişilemez (MMS_PLAYWRIGHT veya araç önbelleği yok) — atlandı' }, async () => {
  const out = tmp();
  const url = pathToFileURL(fileURLToPath(new URL('./fixtures/anim-page.html', import.meta.url))).href;
  const m = await capture(buildPlan({ url, out, widths: [390], phases: [0, 1], selectors: ['header'], hero: '.hero' }));
  const phases = m.shots.filter((s) => s.kind === 'phase');
  assert.equal(phases.length, 2);
  assert.ok(phases.every((s) => s.seek === 'waapi' && s.verified));
  const h = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
  assert.notEqual(h(phases[0].file), h(phases[1].file));
  assert.ok(existsSync(path.join(out, 'manifest.json')));
  assert.equal(m.pages[390].overflowX, false);
});

test('visual-qc.md 6 genişlik, 3 döngü ve aynı iki ajan kuralı', () => {
  const t = readFileSync(new URL('../skills/melih-motion-studio/references/visual-qc.md', import.meta.url), 'utf8');
  for (const w of DEFAULT_WIDTHS) assert.ok(t.includes(String(w)), w);
  for (const s of ['%0, %25, %50, %75', 'En fazla 3 döngü', 'Yeni bir üçüncü ajan oluşturma', 'Görmediğin bir ekran görüntüsünü']) assert.ok(t.includes(s), s);
});
