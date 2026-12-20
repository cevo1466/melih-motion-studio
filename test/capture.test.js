import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as path from 'node:path';
import { createHash } from 'node:crypto';
import * as http from 'node:http';
import { tmp } from './helpers/fixtures.js';
import { buildPlan, seekInPage, interruptInPage, auditA11yInPage, resolvePlaywright, capture, DEFAULT_WIDTHS, diffPixels, evaluateChecks, checksForPhase,
  verifyPhases, judgeInterrupt, evaluatePerf, summarizeFrames, summarizeLongTasks, perfProfiles } from '../skills/melih-motion-studio/scripts/capture.mjs';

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
const skipPw = hasPw ? false : 'Playwright erişilemez (MMS_PLAYWRIGHT veya araç önbelleği yok) — atlandı';
const fixture = (name) => pathToFileURL(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url))).href;

test('gerçek tarayıcı: hareketli fazlar piksel farkıyla doğrulanır, geri sarma ve yarıda kesme tutarlı', { skip: skipPw }, async () => {
  const out = tmp();
  const m = await capture(buildPlan({ url: fixture('anim-page.html'), out, widths: [390], phases: [0, 0.5, 1], selectors: ['header'], hero: '.hero' }));
  const phases = m.shots.filter((s) => s.kind === 'phase');
  assert.equal(phases.length, 3);
  assert.ok(phases.every((s) => s.seek === 'waapi' && s.moved && s.verified), JSON.stringify(phases.map((s) => s.reasons)));
  const h = (f) => createHash('sha256').update(readFileSync(f)).digest('hex');
  assert.notEqual(h(phases[0].file), h(phases[2].file));
  const mo = m.motion[390];
  assert.equal(mo.static, false);
  assert.ok(mo.pairs.every((p) => p.ratio > 0 && p.bbox && p.bbox.width > 0));
  assert.equal(mo.rewind.ok, true);
  assert.equal(mo.interrupt.ok, true);
  assert.equal(mo.interrupt.method, 'waapi');
  assert.ok(existsSync(path.join(out, 'manifest.json')));
  assert.equal(m.pages[390].overflowX, false);
});

test('gerçek tarayıcı: seek çalışsa da ekran değişmiyorsa faz doğrulanmış sayılmaz', { skip: skipPw }, async () => {
  const m = await capture(buildPlan({ url: fixture('static-anim.html'), out: tmp(), widths: [390], phases: [0, 0.5, 1], hero: '.hero' }));
  const phases = m.shots.filter((s) => s.kind === 'phase');
  assert.ok(phases.every((s) => s.seek === 'waapi'));
  assert.ok(phases.every((s) => !s.verified && s.reasons.includes('komşu fazlarla görsel fark yok')));
  assert.equal(m.motion[390].static, true);
  assert.equal(m.motion[390].verifiedPhases, 0);
});

test('gerçek tarayıcı: kesilince başa zıplama yakalanır, beklenen sahne durumu denetlenir', { skip: skipPw }, async () => {
  const expect = { phases: {
    0: [{ scene: 'intro' }, { selector: '.box', style: { transform: 'matrix(1, 0, 0, 1, 0, 0)' } }],
    1: [{ scene: 'reveal' }, { selector: '.box', visible: true }],
    0.5: [{ scene: 'yanlis-sahne' }],
  } };
  const m = await capture(buildPlan({ url: fixture('jump-anim.html'), out: tmp(), widths: [390], phases: [0, 0.5, 1], hero: '.hero', expect }));
  const byPhase = Object.fromEntries(m.shots.filter((s) => s.kind === 'phase').map((s) => [s.phase, s]));
  assert.equal(byPhase[0].verified, true);
  assert.equal(byPhase[1].verified, true);
  assert.equal(byPhase[0.5].verified, false);
  assert.ok(byPhase[0.5].reasons.includes('beklenen sahne durumu tutmadı'));
  assert.equal(m.motion[390].interrupt.method, 'hook');
  assert.equal(m.motion[390].interrupt.ok, false);
  assert.match(m.motion[390].interrupt.reason, /başa zıpladı/);
});

test('gerçek tarayıcı: masaüstü ve CPU kısıtlı 390 px mobil profilde performans ölçülür', { skip: skipPw }, async () => {
  const m = await capture(buildPlan({ url: fixture('anim-page.html'), out: tmp(), widths: [390], phases: [0, 1], perf: true }));
  const perf = m.pages.perf;
  assert.deepEqual(perf.map((p) => p.profile), ['desktop', 'mobile']);
  const mobile = perf.find((p) => p.profile === 'mobile');
  assert.equal(mobile.width, 390);
  assert.equal(mobile.cpuThrottle, 4);
  assert.equal(mobile.throttled, true);
  for (const p of perf) {
    assert.ok(p.frames > 0 && Number.isFinite(p.avg) && Number.isFinite(p.droppedRatio));
    assert.ok(p.longTasks && p.longTasks.scroll && typeof p.pass === 'boolean');
  }
});

test('visual-qc.md 6 genişlik, 3 döngü ve aynı iki ajan kuralı', () => {
  const t = readFileSync(new URL('../skills/melih-motion-studio/references/visual-qc.md', import.meta.url), 'utf8');
  for (const w of DEFAULT_WIDTHS) assert.ok(t.includes(String(w)), w);
  for (const s of ['%0, %25, %50, %75', 'En fazla 3 döngü', 'Yeni bir üçüncü ajan oluşturma', 'Görmediğin bir ekran görüntüsünü']) assert.ok(t.includes(s), s);
});

test('diffPixels değişen oranı ve sınır kutusunu verir; boyut farkı tam değişim sayılır', () => {
  const a = new Uint8ClampedArray(4 * 4 * 4).fill(255);
  const b = Uint8ClampedArray.from(a);
  assert.deepEqual(diffPixels(a, b, 4, 4), { ratio: 0, changed: 0, bbox: null });
  for (const px of [5, 6, 9, 10]) b[px * 4] = 0; // 2×2 kare (1,1)–(2,2)
  const d = diffPixels(a, b, 4, 4);
  assert.equal(d.changed, 4);
  assert.equal(d.ratio, 0.25);
  assert.deepEqual(d.bbox, { x: 1, y: 1, width: 2, height: 2 });
  const noise = Uint8ClampedArray.from(a);
  noise[0] = 250; // eşik altı kenar yumuşatma gürültüsü
  assert.equal(diffPixels(a, noise, 4, 4).changed, 0);
  assert.equal(diffPixels(a, new Uint8ClampedArray(8), 4, 4).sizeMismatch, true);
});

test('verifyPhases: seek, görsel fark ve beklenen sahne birlikte gerekir', () => {
  const shots = [{ phase: 0, seek: 'waapi' }, { phase: 0.5, seek: 'waapi' }, { phase: 1, seek: 'waapi', expectations: [{ ok: false }] }];
  const r = verifyPhases(shots, [{ ratio: 0.1 }, { ratio: 0.0001 }], 0.002);
  assert.deepEqual(r.map((s) => s.verified), [true, true, false]);
  assert.deepEqual(r[2].reasons, ['komşu fazlarla görsel fark yok', 'beklenen sahne durumu tutmadı']);
  const none = verifyPhases([{ phase: 0, seek: 'none' }, { phase: 1, seek: 'none' }], [{ ratio: 0.5 }], 0.002);
  assert.ok(none.every((s) => !s.verified && s.reasons.includes('seek yöntemi yok')));
});

test('evaluateChecks ve checksForPhase: stil, aralık, görünürlük ve sahne', () => {
  const expect = { phases: { '0.5': [{ selector: 'h1', style: { opacity: { min: 0.4, max: 0.6 } } }] } };
  assert.equal(checksForPhase(expect, 0.5).length, 1);
  assert.deepEqual(checksForPhase(expect, 1), []);
  const checks = [
    { selector: 'h1', style: { opacity: { min: 0.4, max: 0.6 }, color: 'rgb(0, 0, 0)' } },
    { selector: '.cta', visible: true },
    { scene: 'reveal' },
    { selector: '.yok', visible: true },
  ];
  const r = evaluateChecks(checks, [
    { found: true, style: { opacity: '0.5', color: 'rgb(0, 0, 0)' } },
    { found: true, visible: false },
    { scene: 'reveal' },
    { found: false },
  ]);
  assert.deepEqual(r.map((x) => x.ok), [true, false, true, false]);
  assert.match(r[1].detail, /görünür=false/);
});

test('judgeInterrupt: başa veya sona zıplama hatadır; yöntem yoksa ölçülemedi', () => {
  const base = { method: 'waapi', minChange: 0.002, dAP0: 0.1, dAP1: 0.1 };
  assert.equal(judgeInterrupt({ ...base, dAB: 0.01, dBP0: 0.09, dBP1: 0.11 }).ok, true);
  assert.match(judgeInterrupt({ ...base, dAB: 0.1, dBP0: 0, dBP1: 0.2 }).reason, /başa/);
  assert.match(judgeInterrupt({ ...base, dAB: 0.1, dBP0: 0.2, dBP1: 0 }).reason, /sona/);
  assert.equal(judgeInterrupt({ ...base, method: 'none' }).ok, null);
});

test('interruptInPage: WAAPI kesme noktasından geri oynatılır', async () => {
  const anim = { currentTime: 0, rate: 1, pause() {}, reverse() { this.rate = -1; }, effect: { getComputedTiming: () => ({ endTime: 1000 }) } };
  const method = await withGlobals({ window: {}, document: { getAnimations: () => [anim] } }, () => interruptInPage({ p: 0.5, ms: 1 }));
  assert.equal(method, 'waapi');
  assert.equal(anim.currentTime, 500);
  assert.equal(anim.rate, -1);
  assert.equal(await withGlobals({ window: {}, document: { getAnimations: () => [] } }, () => interruptInPage({ p: 0.5, ms: 1 })), 'none');
});

test('performans: kare özeti, uzun görev özeti ve profil bütçesi', () => {
  const f = summarizeFrames([16.7, 16.7, 50, 16.7]);
  assert.equal(f.frames, 4);
  assert.equal(f.dropped, 2);
  assert.ok(f.droppedRatio > 0.3 && f.droppedRatio < 0.34);
  assert.deepEqual(summarizeLongTasks([{ duration: 80 }, { duration: 260 }]), { count: 2, maxMs: 260, blockingMs: 240 });
  const [desktop, mobile] = perfProfiles();
  assert.equal(mobile.width, 390);
  assert.equal(mobile.cpu, 4);
  assert.ok(mobile.isMobile && mobile.hasTouch);
  assert.equal(perfProfiles({ lowEnd: true, cpuThrottle: 4 })[2].cpu, 6);
  const good = { avg: 60, p5: 55, droppedRatio: 0, longTasks: { scroll: { maxMs: 0, blockingMs: 0 } } };
  assert.equal(evaluatePerf(good, desktop.budget).pass, true);
  const bad = { avg: 30, p5: 12, droppedRatio: 0.4, longTasks: { scroll: { maxMs: 320, blockingMs: 500 } } };
  assert.equal(evaluatePerf(bad, mobile.budget).failures.length, 5);
});

test('--plan geri sarma ve yarıda kesme çekimlerini, --perf iki profili ekler', () => {
  const out = execFileSync('node', [script, '--url', 'http://x', '--out', tmp(), '--plan', '--perf', '--widths', '390']).toString();
  const plan = JSON.parse(out);
  assert.equal(plan.shots.filter((s) => s.kind === 'rewind').length, 1);
  assert.deepEqual(plan.shots.filter((s) => s.kind === 'interrupt').map((s) => s.phase), [0.5]);
  assert.deepEqual(plan.perf.map((p) => p.name), ['desktop', 'mobile']);
});

test('--urls çoklu rota planı ve --phases none statik plan üretir', () => {
  const out = execFileSync('node', [script, '--urls', 'http://localhost:3000/,http://localhost:3000/pricing', '--out', tmp(), '--plan', '--widths', '390', '--phases', 'none', '--reduced-motion']).toString();
  const plan = JSON.parse(out);
  assert.equal(plan.routes.length, 2);
  assert.deepEqual(plan.routes.map((r) => r.slug), ['home', 'pricing']);
  assert.deepEqual(plan.phases, []);
  assert.equal(plan.shots.filter((s) => s.kind === 'phase' || s.kind === 'rewind' || s.kind === 'interrupt').length, 0);
  assert.equal(plan.waitUntil, 'load');
  assert.equal(plan.reducedMotion, true);
});

test('seekInPage: heroSelector verildiğinde ilgili ScrollTrigger örneğini tercih eder', async () => {
  const heroEl = { id: 'hero', contains: () => false };
  const otherEl = { id: 'other', contains: () => false };
  let y = null;
  const st = {
    getAll: () => [
      { trigger: otherEl, start: 0, end: 100 },
      { trigger: heroEl, start: 500, end: 900 },
    ],
    update() {},
  };
  const method = await withGlobals(
    {
      window: { ScrollTrigger: st, scrollTo: (_, v) => (y = v) },
      document: { querySelector: (sel) => (sel === '.hero' ? heroEl : null) },
    },
    () => seekInPage(0.5, '.hero'),
  );
  assert.equal(method, 'scrolltrigger');
  assert.equal(y, 700);
});

test('Review Focus #5 (gerçek tarayıcı): açık SSE/HMR soketi, 404 kırık görsel, console.error, a11y, reduced-motion, çoklu URL ve eksik --hero', { skip: skipPw }, async () => {
  const openSockets = new Set();
  const server = http.createServer((req, res) => {
    if (req.url === '/hmr') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
      res.write(': connected\n\n');
      openSockets.add(res);
      req.on('close', () => openSockets.delete(res));
      return;
    }
    if (req.url === '/missing.png') {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
      return;
    }
    if (req.url === '/about') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html lang="tr"><head><title>Hakkında</title></head><body><main><h1>Hakkımızda</h1><p style="color:#111;background:#fff">Güvenilir içerik</p></main></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html>
      <html>
        <head>
          <title>HMR & QC Test</title>
          <style>
            body { margin: 0; background: #ffffff; color: #111111; }
            .low-contrast { color: #dddddd; background: #ffffff; }
            @media (prefers-reduced-motion: reduce) {
              h1 { opacity: 0; }
            }
          </style>
        </head>
        <body>
          <h1>Ana Başlık</h1>
          <p class="low-contrast">Düşük kontrastlı metin</p>
          <img src="/missing.png">
          <button class="empty-btn"></button>
          <button id="toggle" aria-expanded="false" onclick="this.setAttribute('aria-expanded','true')">Menü</button>
          <script>
            new EventSource('/hmr');
            console.error('boom-runtime-error');
          </script>
        </body>
      </html>`);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const t0 = Date.now();
    const out = tmp();
    const plan = buildPlan({
      urls: [`${base}/`, `${base}/about`],
      out,
      widths: [390],
      phases: [0, 1],
      hero: '.nonexistent-hero',
      reducedMotion: true,
      a11y: true,
      interact: ['#toggle'],
      settleMs: 150,
    });
    const m = await capture(plan);
    const elapsed = Date.now() - t0;
    assert.ok(elapsed < 10000, `HMR soketinde takılmamalıydı (${elapsed} ms)`);
    assert.ok(m.routes && m.routes.home && m.routes.about, 'iki rota da yakalanmalı');

    const homePage = m.routes.home.pages[390];
    assert.equal(homePage.brokenImages.length, 1, JSON.stringify(homePage.brokenImages));
    assert.ok(homePage.consoleErrors.some((e) => e.includes('boom-runtime-error')), JSON.stringify(homePage.consoleErrors));
    assert.ok(homePage.networkErrors.some((e) => e.status === 404 && e.url.includes('/missing.png')), JSON.stringify(homePage.networkErrors));

    const rules = (homePage.a11yViolations || []).map((v) => v.rule);
    for (const r of ['html-lang', 'main-landmark', 'img-alt', 'button-name', 'color-contrast']) {
      assert.ok(rules.includes(r), `a11y kuralı eksik: ${r} -> ${JSON.stringify(rules)}`);
    }
    assert.equal(m.routes.about.pages[390].a11yViolations.filter((v) => v.severity === 'critical').length, 0);

    assert.ok(m.routes.home.reducedMotion.hiddenElements.length >= 1, JSON.stringify(m.routes.home.reducedMotion));
    assert.equal(m.routes.home.reducedMotion.ok, false);
    assert.equal(m.routes.about.reducedMotion.ok, true);

    const heroShots = m.routes.home.shots.filter((s) => s.kind === 'phase');
    assert.ok(heroShots.every((s) => s.missing === true), JSON.stringify(heroShots));

    assert.equal(m.routes.home.interactions[0].selector, '#toggle');
    assert.equal(m.routes.home.interactions[0].clicked, true);
    assert.equal(m.routes.home.interactions[0].stateChanged, true);
    assert.equal(typeof auditA11yInPage, 'function');
  } finally {
    for (const res of openSockets) res.end();
    await new Promise((resolve) => server.close(resolve));
  }
});
