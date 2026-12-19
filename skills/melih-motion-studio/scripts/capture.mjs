#!/usr/bin/env node
// Melih Motion Studio — görsel kalite kontrolü: ekran görüntüsü, animasyon fazı, faz doğrulaması ve performans.
// Projeye paket eklemez. Playwright sırasıyla: proje → MMS_PLAYWRIGHT → araç önbelleği.
//
// node capture.mjs --url <url> --out <dizin> [--widths 360,390,768,1024,1440,1920]
//   [--selectors "header,.hero,footer"] [--hero ".hero"] [--phases 0,0.25,0.5,0.75,1]
//   [--expect sahne.json] [--interrupt-at 0.5] [--min-change 0.002]
//   [--perf | --fps] [--cpu-throttle 4] [--low-end] [--plan] [--install-tools]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PLAYWRIGHT_PIN = 'playwright@1.66.1';
export const DEFAULT_WIDTHS = [360, 390, 768, 1024, 1440, 1920];
export const DEFAULT_PHASES = [0, 0.25, 0.5, 0.75, 1];
/** Değişen piksel oranı bu değerin altındaysa iki görüntü "aynı" sayılır. */
export const DEFAULT_MIN_CHANGE = 0.002;
/** Piksel başına RGB farkı toplamı bu eşiği aşarsa piksel "değişti" sayılır (kenar yumuşatma gürültüsü elenir). */
export const PIXEL_TOLERANCE = 24;
/** Yarıda kesme testinde animasyonun geri oynatıldığı süre (ms). */
export const INTERRUPT_MS = 60;
const HEIGHT_FOR = (w) => (w < 768 ? 800 : w < 1440 ? 900 : 1000);

/**
 * Performans profilleri. Mobil profil 390 px, dokunmatik, DPR 2 ve CPU kısıtlamasıyla (Lighthouse mobil varsayılanı 4×)
 * ölçülür. Düşük güçlü profil yalnızca --low-end ile eklenir. Eşikler laboratuvar tahminidir; saha verisi yerine geçmez.
 */
export function perfProfiles({ cpuThrottle = 4, lowEnd = false } = {}) {
  const list = [
    { name: 'desktop', width: 1440, height: 900, isMobile: false, hasTouch: false, deviceScaleFactor: 1, cpu: 1,
      budget: { avgFps: 55, p5Fps: 45, droppedRatio: 0.05, longTaskMaxMs: 100, scrollBlockingMs: 100 } },
    { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2, cpu: cpuThrottle,
      budget: { avgFps: 50, p5Fps: 30, droppedRatio: 0.1, longTaskMaxMs: 200, scrollBlockingMs: 200 } },
  ];
  if (lowEnd) {
    list.push({ name: 'low-end', width: 360, height: 740, isMobile: true, hasTouch: true, deviceScaleFactor: 2, cpu: Math.max(6, cpuThrottle),
      budget: { avgFps: 40, p5Fps: 24, droppedRatio: 0.2, longTaskMaxMs: 300, scrollBlockingMs: 400 } });
  }
  return list;
}

export function toolsDir(env = process.env) {
  return env.MMS_TOOLS_DIR || path.join(env.XDG_CACHE_HOME || path.join(homedir(), '.cache'), 'melih-motion-studio', 'tools');
}

const pct = (p) => String(Math.round(p * 100)).padStart(3, '0');

/** Hangi çekimin yapılacağını saf olarak tarif eder. */
export function buildPlan({ url, out, widths = DEFAULT_WIDTHS, phases = DEFAULT_PHASES, selectors = [], hero, expect = null,
  interruptAt = 0.5, minChange = DEFAULT_MIN_CHANGE, perf = false, cpuThrottle = 4, lowEnd = false }) {
  const shots = [];
  const sorted = [...phases].sort((a, b) => a - b);
  // Yarıda kesme, var olan bir faz görüntüsüyle karşılaştırılır: istenen değere en yakın ara fazı seç.
  const middle = sorted.filter((p) => p > sorted[0] && p < sorted[sorted.length - 1]);
  const at = middle.length ? middle.reduce((best, p) => (Math.abs(p - interruptAt) < Math.abs(best - interruptAt) ? p : best)) : null;
  for (const w of widths) {
    shots.push({ kind: 'full', width: w, height: HEIGHT_FOR(w), file: `w${w}-full.png` });
    selectors.forEach((sel, i) => shots.push({ kind: 'component', width: w, selector: sel, file: `w${w}-c${i + 1}.png` }));
    for (const p of sorted) shots.push({ kind: 'phase', width: w, phase: p, selector: hero || null, file: `w${w}-phase-${pct(p)}.png` });
    if (sorted.length > 1) shots.push({ kind: 'rewind', width: w, phase: sorted[0], selector: hero || null, file: `w${w}-rewind-${pct(sorted[0])}.png` });
    if (at !== null) shots.push({ kind: 'interrupt', width: w, phase: at, selector: hero || null, file: `w${w}-interrupt-${pct(at)}.png` });
  }
  return {
    url, out, widths, phases: sorted, selectors, hero: hero || null, expect, interruptAt: at, minChange,
    perf: perf ? perfProfiles({ cpuThrottle, lowEnd }) : [], shots,
  };
}

/**
 * Sayfa içinde çalışır. Bütün animasyonları p ilerlemesine taşır ve kullanılan yöntemi döndürür.
 * Sıra: window.__mmsSeek → ScrollTrigger → GSAP kök zaman çizelgesi → Web Animations API → none.
 * Yöntemin çalışması ekranın değiştiğini kanıtlamaz; bunu faz görüntülerinin piksel farkı doğrular.
 */
export async function seekInPage(p) {
  const w = globalThis.window ?? globalThis;
  if (typeof w.__mmsSeek === 'function') {
    await w.__mmsSeek(p);
    return 'hook';
  }
  const g = w.gsap;
  const ST = w.ScrollTrigger;
  if (ST && typeof ST.getAll === 'function' && ST.getAll().length > 0) {
    const st = ST.getAll()[0];
    const y = st.start + p * (st.end - st.start);
    w.scrollTo(0, y);
    if (typeof ST.update === 'function') ST.update();
    return 'scrolltrigger';
  }
  if (g && typeof g.exportRoot === 'function') {
    const root = g.exportRoot();
    root.pause();
    root.progress(p);
    return 'gsap';
  }
  const doc = globalThis.document;
  const anims = doc && typeof doc.getAnimations === 'function' ? doc.getAnimations() : [];
  if (anims.length > 0) {
    for (const a of anims) {
      a.pause();
      const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : {};
      const end = Number.isFinite(t.endTime) ? t.endTime : Number(t.duration) || 0;
      a.currentTime = p * end;
    }
    return 'waapi';
  }
  return 'none';
}

/**
 * Sayfa içinde çalışır. Animasyon p noktasındayken kullanıcı onu tersine çevirmiş gibi davranır:
 * ms boyunca geri oynatır ve durdurur. Sonuç görüntüsü başa ya da sona zıplamamalı, p'nin yakınında kalmalı.
 * Sıra: window.__mmsInterrupt → ScrollTrigger (geri kaydırma) → GSAP reverse → WAAPI reverse → none.
 */
export async function interruptInPage({ p, ms }) {
  const w = globalThis.window ?? globalThis;
  const wait = (t) => new Promise((resolve) => setTimeout(resolve, t));
  if (typeof w.__mmsInterrupt === 'function') {
    await w.__mmsInterrupt(p, ms);
    return 'hook';
  }
  const ST = w.ScrollTrigger;
  if (ST && typeof ST.getAll === 'function' && ST.getAll().length > 0) {
    const st = ST.getAll()[0];
    const span = st.end - st.start;
    w.scrollTo(0, st.start + p * span);
    if (typeof ST.update === 'function') ST.update();
    await wait(ms);
    w.scrollTo(0, st.start + Math.max(0, p - 0.05) * span);
    if (typeof ST.update === 'function') ST.update();
    await wait(ms);
    return 'scrolltrigger';
  }
  const g = w.gsap;
  if (g && typeof g.exportRoot === 'function') {
    const root = g.exportRoot();
    root.pause();
    root.progress(p);
    root.reverse();
    await wait(ms);
    root.pause();
    return 'gsap';
  }
  const doc = globalThis.document;
  const anims = doc && typeof doc.getAnimations === 'function' ? doc.getAnimations() : [];
  if (anims.length > 0) {
    for (const a of anims) {
      a.pause();
      const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : {};
      const end = Number.isFinite(t.endTime) ? t.endTime : Number(t.duration) || 0;
      a.currentTime = p * end;
      a.reverse();
    }
    await wait(ms);
    for (const a of anims) a.pause();
    return 'waapi';
  }
  return 'none';
}

export async function seekPhase(page, p) {
  return page.evaluate(seekInPage, p);
}

/**
 * Saf işlev. Aynı boyuttaki iki RGBA dizisini karşılaştırır: değişen piksel oranı ve değişen bölgenin sınır kutusu.
 * Tarayıcıda da çalışır (kaynağı sayfaya gönderilir); dış değişkene dayanmaz.
 */
export function diffPixels(a, b, width, height, tolerance = 24) {
  if (!a || !b || a.length !== b.length || a.length !== width * height * 4) {
    return { ratio: 1, changed: width * height, bbox: { x: 0, y: 0, width, height }, sizeMismatch: true };
  }
  let changed = 0;
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let i = 0, px = 0; i < a.length; i += 4, px++) {
    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    if (d > tolerance) {
      changed++;
      const x = px % width;
      const y = (px - x) / width;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const total = width * height || 1;
  return {
    ratio: changed / total,
    changed,
    bbox: changed ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
  };
}

/** Sayfa içinde çalışır. Beklenen sahne kontrolleri için gözlem toplar. */
export function observeInPage(checks) {
  const w = globalThis.window ?? globalThis;
  const doc = globalThis.document;
  return checks.map((c) => {
    if (c.scene !== undefined) return { scene: typeof w.__mmsScene === 'function' ? String(w.__mmsScene()) : null };
    const el = doc && c.selector ? doc.querySelector(c.selector) : null;
    if (!el) return { found: false };
    const cs = w.getComputedStyle(el);
    const style = {};
    for (const k of Object.keys(c.style || {})) style[k] = cs.getPropertyValue(k) || cs[k] || '';
    const r = el.getBoundingClientRect();
    const visible = r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 &&
      r.bottom > 0 && r.right > 0 && r.top < w.innerHeight && r.left < w.innerWidth;
    return { found: true, style, visible };
  });
}

/**
 * Saf işlev. Beklenen sahne kontrollerini gözlemlerle karşılaştırır.
 * Kontrol biçimleri: {selector, style:{özellik: "değer" | {min, max}}}, {selector, visible: true|false}, {scene: "ad"}.
 */
export function evaluateChecks(checks, observations) {
  return checks.map((c, i) => {
    const o = observations[i] || {};
    if (c.scene !== undefined) {
      return { check: c, ok: o.scene === String(c.scene), detail: `sahne: ${o.scene ?? 'kanca yok (__mmsScene)'}` };
    }
    if (!o.found) return { check: c, ok: false, detail: `${c.selector} bulunamadı` };
    const problems = [];
    for (const [prop, want] of Object.entries(c.style || {})) {
      const got = String(o.style?.[prop] ?? '').trim();
      if (want && typeof want === 'object') {
        const n = Number.parseFloat(got);
        if (!Number.isFinite(n) || (want.min !== undefined && n < want.min) || (want.max !== undefined && n > want.max)) {
          problems.push(`${prop}=${got || '?'} (beklenen ${want.min ?? '-∞'}…${want.max ?? '∞'})`);
        }
      } else if (got !== String(want).trim()) {
        problems.push(`${prop}=${got || '?'} (beklenen ${want})`);
      }
    }
    if (c.visible !== undefined && Boolean(o.visible) !== Boolean(c.visible)) problems.push(`görünür=${Boolean(o.visible)} (beklenen ${c.visible})`);
    return { check: c, ok: problems.length === 0, detail: problems.join('; ') || 'uygun' };
  });
}

/** Beklenen sahne dosyasından bu faza ait kontrolleri seçer. Anahtarlar faz değeridir ("0", "0.5", "1"). */
export function checksForPhase(expect, phase) {
  if (!expect?.phases) return [];
  for (const [key, list] of Object.entries(expect.phases)) {
    if (Math.abs(Number(key) - phase) < 1e-6) return Array.isArray(list) ? list : [];
  }
  return [];
}

/**
 * Saf işlev. Bir genişliğin faz sonuçlarından doğrulama kararını verir.
 * Bir faz ancak (1) seek yöntemi çalıştıysa, (2) görüntüsü komşu fazlardan en az birinden minChange kadar farklıysa ve
 * (3) bu faz için beklenen sahne kontrolleri varsa hepsi geçtiyse doğrulanmış sayılır.
 */
export function verifyPhases(phaseShots, diffs, minChange) {
  return phaseShots.map((s, i) => {
    const prev = i > 0 ? diffs[i - 1] : null;
    const next = i < diffs.length ? diffs[i] : null;
    const moved = [prev, next].some((d) => d && d.ratio >= minChange);
    const expectOk = (s.expectations || []).every((e) => e.ok);
    const reasons = [];
    if (s.seek === 'none') reasons.push('seek yöntemi yok');
    if (!moved) reasons.push('komşu fazlarla görsel fark yok');
    if (!expectOk) reasons.push('beklenen sahne durumu tutmadı');
    return { ...s, diffPrev: prev, diffNext: next, moved, verified: reasons.length === 0, reasons };
  });
}

/**
 * Saf işlev. Yarıda kesme sonucu: kesilen görüntü (B), kesme anındaki faz görüntüsünden (A) farklı olabilir ama
 * başa (P0) ya da sona (P1) zıplamamalı.
 */
export function judgeInterrupt({ method, dAB, dBP0, dAP0, dBP1, dAP1, minChange }) {
  if (method === 'none') return { ok: null, reason: 'kesme yöntemi yok (__mmsInterrupt kancası ekleyin)' };
  const jumpedToStart = dBP0 < minChange && dAP0 >= minChange;
  const jumpedToEnd = dBP1 < minChange && dAP1 >= minChange;
  if (jumpedToStart) return { ok: false, reason: 'kesince başa zıpladı' };
  if (jumpedToEnd) return { ok: false, reason: 'kesince sona zıpladı' };
  return { ok: true, reason: dAB < minChange ? 'kesme noktasında kaldı' : 'kesme noktasından sürekli devam etti' };
}

/** Saf işlev. FPS/kare/uzun görev örneğini profil bütçesiyle karşılaştırır. */
export function evaluatePerf(sample, budget) {
  const failures = [];
  if (sample.avg < budget.avgFps) failures.push(`ortalama FPS ${sample.avg} < ${budget.avgFps}`);
  if (sample.p5 < budget.p5Fps) failures.push(`p5 FPS ${sample.p5} < ${budget.p5Fps}`);
  if (sample.droppedRatio > budget.droppedRatio) failures.push(`düşen kare oranı ${(sample.droppedRatio * 100).toFixed(1)}% > ${budget.droppedRatio * 100}%`);
  if (sample.longTasks.scroll.maxMs > budget.longTaskMaxMs) failures.push(`kaydırmada en uzun görev ${Math.round(sample.longTasks.scroll.maxMs)} ms > ${budget.longTaskMaxMs} ms`);
  if (sample.longTasks.scroll.blockingMs > budget.scrollBlockingMs) failures.push(`kaydırmada engelleme ${Math.round(sample.longTasks.scroll.blockingMs)} ms > ${budget.scrollBlockingMs} ms`);
  return { pass: failures.length === 0, failures };
}

/** Saf işlev. rAF aralıklarından FPS, p5 ve düşen kare sayısını çıkarır (60 Hz varsayımı: 16,7 ms). */
export function summarizeFrames(deltas, frameMs = 1000 / 60) {
  const d = deltas.filter((x) => x > 0);
  const fps = d.map((x) => 1000 / x).sort((a, b) => a - b);
  const avg = fps.reduce((s, v) => s + v, 0) / (fps.length || 1);
  const dropped = d.reduce((s, x) => s + Math.max(0, Math.round(x / frameMs) - 1), 0);
  const expected = d.length + dropped;
  return {
    avg: Math.round(avg),
    p5: Math.round(fps[Math.floor(fps.length * 0.05)] || 0),
    frames: d.length,
    dropped,
    droppedRatio: expected ? dropped / expected : 0,
  };
}

/** Saf işlev. Uzun görev listesini özetler; engelleme süresi 50 ms'yi aşan kısımların toplamıdır (TBT mantığı). */
export function summarizeLongTasks(tasks) {
  return {
    count: tasks.length,
    maxMs: tasks.reduce((m, t) => Math.max(m, t.duration), 0),
    blockingMs: tasks.reduce((s, t) => s + Math.max(0, t.duration - 50), 0),
  };
}

const LONGTASK_INIT = () => {
  window.__mmsLong = [];
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) window.__mmsLong.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  } catch {}
};

/** Kaydırırken ms boyunca requestAnimationFrame aralıklarını ve aynı süredeki uzun görevleri örnekler. */
async function sampleScroll(page, ms = 3000) {
  return page.evaluate(async (dur) => {
    const deltas = [];
    let last = performance.now();
    const start = last;
    const maxY = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    await new Promise((resolve) => {
      function tick(now) {
        deltas.push(now - last);
        last = now;
        const t = (now - start) / dur;
        window.scrollTo(0, maxY * Math.min(1, t));
        if (now - start < dur) requestAnimationFrame(tick);
        else resolve();
      }
      requestAnimationFrame(tick);
    });
    const all = window.__mmsLong || [];
    return {
      deltas: deltas.slice(1),
      load: all.filter((t) => t.start < start),
      scroll: all.filter((t) => t.start >= start),
    };
  }, ms);
}

export function resolvePlaywright({ cwd = process.cwd(), env = process.env } = {}) {
  const candidates = [path.join(cwd, 'package.json'), env.MMS_PLAYWRIGHT && path.join(env.MMS_PLAYWRIGHT, 'package.json'), path.join(toolsDir(env), 'package.json')].filter(Boolean);
  for (const c of candidates) {
    const req = createRequire(c);
    for (const name of ['playwright', 'playwright-core', '@playwright/test']) {
      try {
        return req.resolve(name);
      } catch {}
    }
  }
  return null;
}

function findChrome(env = process.env) {
  if (env.MMS_CHROME && existsSync(env.MMS_CHROME)) return env.MMS_CHROME;
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']) {
    if (existsSync(p)) return p;
  }
  return null;
}

/** Görüntüleri tarayıcıda çözüp piksel farkı hesaplayan yardımcı sayfa. Projeye paket eklemez. */
async function makeDiffer(browser) {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.setContent('<!doctype html><title>mms-diff</title>');
  await page.evaluate((src) => {
    window.__diff = new Function(`return ${src}`)();
    window.__imgs = {};
  }, diffPixels.toString());
  return {
    async load(key, buf) {
      await page.evaluate(async ({ key: k, b64 }) => {
        const blob = await (await fetch(`data:image/png;base64,${b64}`)).blob();
        const bmp = await createImageBitmap(blob);
        const canvas = new OffscreenCanvas(bmp.width, bmp.height);
        const g = canvas.getContext('2d');
        g.drawImage(bmp, 0, 0);
        window.__imgs[k] = { w: bmp.width, h: bmp.height, data: g.getImageData(0, 0, bmp.width, bmp.height).data };
      }, { key, b64: buf.toString('base64') });
    },
    async diff(a, b, tolerance) {
      return page.evaluate(({ a: ka, b: kb, tol }) => {
        const A = window.__imgs[ka];
        const B = window.__imgs[kb];
        if (!A || !B || A.w !== B.w || A.h !== B.h) return { ratio: 1, changed: null, bbox: null, sizeMismatch: true };
        return window.__diff(A.data, B.data, A.w, A.h, tol);
      }, { a, b, tol: tolerance });
    },
    async clear() {
      await page.evaluate(() => {
        window.__imgs = {};
      });
    },
    close: () => ctx.close(),
  };
}

async function shoot(page, selector, file) {
  if (selector && (await page.locator(selector).count()) > 0) return page.locator(selector).first().screenshot({ path: file });
  return page.screenshot({ path: file });
}

const round = (d) => (d ? { ...d, ratio: Math.round(d.ratio * 10000) / 10000 } : d);

export async function capture(plan, { env = process.env, fps = false } = {}) {
  const pwPath = resolvePlaywright({ env });
  if (!pwPath) {
    const err = new Error('Playwright bulunamadı.');
    err.code = 'NO_PLAYWRIGHT';
    throw err;
  }
  const pw = await import(pathToFileURL(pwPath).href);
  const chromium = pw.chromium || pw.default?.chromium;
  const exe = findChrome(env);
  const browser = await chromium.launch(exe ? { executablePath: exe } : {});
  mkdirSync(plan.out, { recursive: true });
  const minChange = plan.minChange ?? DEFAULT_MIN_CHANGE;
  // Eski çağrı biçimi: capture(plan, { fps: true }) → performans profilleri.
  const profiles = plan.perf?.length ? plan.perf : fps ? perfProfiles() : [];
  const results = [];
  const pages = {};
  const motion = {};
  const differ = await makeDiffer(browser);
  try {
    for (const w of plan.widths) {
      const ctx = await browser.newContext({ viewport: { width: w, height: HEIGHT_FOR(w) }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const consoleErrors = [];
      page.on('pageerror', (e) => consoleErrors.push(String(e.message || e)));
      await page.goto(plan.url, { waitUntil: 'networkidle' });
      const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      pages[w] = { overflowX, consoleErrors };
      const shots = plan.shots.filter((x) => x.width === w);
      for (const s of shots.filter((x) => x.kind === 'full' || x.kind === 'component')) {
        const file = path.join(plan.out, s.file);
        if (s.kind === 'full') {
          await page.screenshot({ path: file, fullPage: true });
          results.push({ ...s, file });
          continue;
        }
        const loc = page.locator(s.selector).first();
        if ((await loc.count()) === 0) {
          results.push({ ...s, file: null, missing: true });
          continue;
        }
        await loc.screenshot({ path: file });
        results.push({ ...s, file });
      }

      // Fazlar: her biri çekilir, ardından komşu fazlarla piksel farkı ölçülür.
      const phaseShots = [];
      for (const s of shots.filter((x) => x.kind === 'phase')) {
        const file = path.join(plan.out, s.file);
        await page.evaluate(() => window.scrollTo(0, 0));
        const seek = await seekPhase(page, s.phase);
        await page.waitForTimeout(150);
        const checks = checksForPhase(plan.expect, s.phase);
        const expectations = checks.length ? evaluateChecks(checks, await page.evaluate(observeInPage, checks)) : [];
        const buf = await shoot(page, s.selector, file);
        await differ.load(`p${s.phase}`, buf);
        phaseShots.push({ ...s, file, seek, expectations });
      }
      const diffs = [];
      for (let i = 0; i + 1 < phaseShots.length; i++) {
        diffs.push(round(await differ.diff(`p${phaseShots[i].phase}`, `p${phaseShots[i + 1].phase}`, PIXEL_TOLERANCE)));
      }
      const verified = verifyPhases(phaseShots, diffs, minChange);
      results.push(...verified);
      const first = phaseShots[0];
      const last = phaseShots[phaseShots.length - 1];
      motion[w] = {
        pairs: diffs.map((d, i) => ({ from: phaseShots[i].phase, to: phaseShots[i + 1].phase, ratio: d.ratio, bbox: d.bbox })),
        maxRatio: diffs.reduce((m, d) => Math.max(m, d.ratio), 0),
        static: diffs.length > 0 && diffs.every((d) => d.ratio < minChange),
        verifiedPhases: verified.filter((s) => s.verified).length,
        totalPhases: verified.length,
      };

      // Geri sarma: sona gittikten sonra başa dönülünce ilk faz görüntüsü yeniden elde edilmeli.
      const rw = shots.find((x) => x.kind === 'rewind');
      if (rw && first && last) {
        const file = path.join(plan.out, rw.file);
        await page.evaluate(() => window.scrollTo(0, 0));
        await seekPhase(page, last.phase);
        await page.waitForTimeout(100);
        const seek = await seekPhase(page, rw.phase);
        await page.waitForTimeout(150);
        await differ.load('rewind', await shoot(page, rw.selector, file));
        const d = round(await differ.diff('rewind', `p${first.phase}`, PIXEL_TOLERANCE));
        const ok = seek === 'none' ? null : d.ratio < minChange;
        motion[w].rewind = { ok, ratio: d.ratio, bbox: d.bbox, seek };
        results.push({ ...rw, file, seek, diffToPhase: d, ok });
      }

      // Yarıda kesme: ara fazdayken geri oynat; başa veya sona zıplamamalı.
      const it = shots.find((x) => x.kind === 'interrupt');
      if (it && first && last) {
        const file = path.join(plan.out, it.file);
        await page.evaluate(() => window.scrollTo(0, 0));
        const method = await page.evaluate(interruptInPage, { p: it.phase, ms: INTERRUPT_MS });
        await page.waitForTimeout(50);
        await differ.load('interrupt', await shoot(page, it.selector, file));
        const A = `p${it.phase}`;
        const P0 = `p${first.phase}`;
        const P1 = `p${last.phase}`;
        const dAB = (await differ.diff(A, 'interrupt', PIXEL_TOLERANCE)).ratio;
        const dBP0 = (await differ.diff('interrupt', P0, PIXEL_TOLERANCE)).ratio;
        const dAP0 = (await differ.diff(A, P0, PIXEL_TOLERANCE)).ratio;
        const dBP1 = (await differ.diff('interrupt', P1, PIXEL_TOLERANCE)).ratio;
        const dAP1 = (await differ.diff(A, P1, PIXEL_TOLERANCE)).ratio;
        const verdict = judgeInterrupt({ method, dAB, dBP0, dAP0, dBP1, dAP1, minChange });
        motion[w].interrupt = { at: it.phase, method, ...verdict, dAB: Math.round(dAB * 10000) / 10000 };
        results.push({ ...it, file, method, ...verdict });
      }
      await differ.clear();
      await ctx.close();
    }

    // Performans: her profil temiz bir bağlamda, uzun görev gözlemcisi ve CPU kısıtlamasıyla ölçülür.
    for (const prof of profiles) {
      const ctx = await browser.newContext({
        viewport: { width: prof.width, height: prof.height }, deviceScaleFactor: prof.deviceScaleFactor,
        isMobile: prof.isMobile, hasTouch: prof.hasTouch,
      });
      const page = await ctx.newPage();
      await page.addInitScript(LONGTASK_INIT);
      let throttled = prof.cpu <= 1;
      if (prof.cpu > 1) {
        try {
          const cdp = await ctx.newCDPSession(page);
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: prof.cpu });
          throttled = true;
        } catch {}
      }
      await page.goto(plan.url, { waitUntil: 'networkidle' });
      const raw = await sampleScroll(page);
      const frames = summarizeFrames(raw.deltas);
      const sample = { ...frames, longTasks: { load: summarizeLongTasks(raw.load), scroll: summarizeLongTasks(raw.scroll) } };
      const budget = evaluatePerf(sample, prof.budget);
      const entry = { profile: prof.name, width: prof.width, cpuThrottle: prof.cpu, throttled, ...sample, budget: prof.budget, ...budget };
      if (!throttled) entry.note = 'CPU kısıtlaması uygulanamadı; sonuç kısıtlamasız ölçüldü';
      (pages.perf ||= []).push(entry);
      if (prof.name === 'desktop' && pages[1440]) pages[1440].fps = { avg: frames.avg, p5: frames.p5, frames: frames.frames };
      await ctx.close();
    }
  } finally {
    await differ.close().catch(() => {});
    await browser.close();
  }
  const manifest = { url: plan.url, takenAt: new Date().toISOString(), browser: exe || 'playwright-chromium', minChange, pages, motion, shots: results };
  writeFileSync(path.join(plan.out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}
const list = (s, f = (x) => x) => (s ? s.split(',').map((x) => f(x.trim())).filter((x) => x !== '') : undefined);

function report(m) {
  const lines = [`${m.shots.filter((s) => s.file).length} görüntü → manifest.json`];
  for (const [w, p] of Object.entries(m.pages)) {
    if (w === 'perf') continue;
    const mo = m.motion[w];
    const extra = [];
    if (mo) {
      extra.push(`faz ${mo.verifiedPhases}/${mo.totalPhases} doğrulandı${mo.static ? ' (fazlar arasında görsel değişim YOK)' : ''}`);
      if (mo.rewind) extra.push(`geri sarma ${mo.rewind.ok === null ? 'ölçülemedi' : mo.rewind.ok ? 'tutarlı' : 'TUTARSIZ'}`);
      if (mo.interrupt) extra.push(`yarıda kesme ${mo.interrupt.ok === null ? 'ölçülemedi' : mo.interrupt.ok ? 'zıplamadı' : `SORUNLU (${mo.interrupt.reason})`}`);
    }
    lines.push(`  ${w}px: yatay taşma ${p.overflowX ? 'VAR' : 'yok'}, sayfa hatası ${p.consoleErrors.length}${extra.length ? `, ${extra.join(', ')}` : ''}`);
  }
  for (const e of m.pages.perf || []) {
    lines.push(`  perf ${e.profile} (${e.width}px, CPU ${e.cpuThrottle}×${e.throttled ? '' : ' uygulanamadı'}): FPS ort ${e.avg} / p5 ${e.p5}, düşen kare ${(e.droppedRatio * 100).toFixed(1)}%, ` +
      `kaydırmada uzun görev ${e.longTasks.scroll.count} (en uzun ${Math.round(e.longTasks.scroll.maxMs)} ms) → ${e.pass ? 'bütçe içinde' : `BÜTÇE DIŞI: ${e.failures.join('; ')}`}`);
  }
  const unverified = m.shots.filter((s) => s.kind === 'phase' && !s.verified);
  if (unverified.length) {
    const reasons = [...new Set(unverified.flatMap((s) => s.reasons))].join(', ');
    lines.push(`  Uyarı: ${unverified.length} faz görüntüsü doğrulanmadı (${reasons}). Bu fazlarda hareket kanıtlanmış sayılmaz.`);
  }
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  if (argv.includes('--install-tools')) {
    const dir = toolsDir();
    mkdirSync(dir, { recursive: true });
    console.log(`Araç önbelleğine kuruluyor (projeye değil): ${dir}`);
    execFileSync('npm', ['install', '--prefix', dir, '--no-save', '--no-audit', '--no-fund', PLAYWRIGHT_PIN], { stdio: 'inherit' });
    if (!findChrome()) execFileSync(path.join(dir, 'node_modules', '.bin', 'playwright'), ['install', 'chromium'], { stdio: 'inherit' });
    process.exit(0);
  }
  const url = arg('--url', argv);
  const out = arg('--out', argv);
  if (!url || !out) {
    console.error('Kullanım: capture.mjs --url <url> --out <dizin> [--widths …] [--selectors …] [--hero …] [--phases …] [--expect sahne.json] [--interrupt-at 0.5] [--min-change 0.002] [--perf] [--cpu-throttle 4] [--low-end] [--plan] [--install-tools]');
    process.exit(64);
  }
  let expect = null;
  const expectFile = arg('--expect', argv);
  if (expectFile) {
    try {
      expect = JSON.parse(readFileSync(expectFile, 'utf8'));
    } catch (err) {
      console.error(`Beklenen sahne dosyası okunamadı (${expectFile}): ${err.message}`);
      process.exit(64);
    }
  }
  const num = (name, fallback) => {
    const v = arg(name, argv);
    return v === undefined ? fallback : Number(v);
  };
  const plan = buildPlan({
    url,
    out: path.resolve(out),
    widths: list(arg('--widths', argv), Number) || DEFAULT_WIDTHS,
    phases: list(arg('--phases', argv), Number) || DEFAULT_PHASES,
    selectors: list(arg('--selectors', argv)) || [],
    hero: arg('--hero', argv),
    expect,
    interruptAt: num('--interrupt-at', 0.5),
    minChange: num('--min-change', DEFAULT_MIN_CHANGE),
    perf: argv.includes('--perf') || argv.includes('--fps'),
    cpuThrottle: num('--cpu-throttle', 4),
    lowEnd: argv.includes('--low-end'),
  });
  if (argv.includes('--plan')) {
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }
  try {
    const m = await capture(plan);
    console.log(report(m).replace('manifest.json', path.join(plan.out, 'manifest.json')));
  } catch (err) {
    if (err.code === 'NO_PLAYWRIGHT') {
      console.error(`Playwright bulunamadı. Projeye paket eklemeden kurmak için:\n  node ${process.argv[1]} --install-tools\n(araç önbelleği: ${toolsDir()}). Çekim yapılmadı; görsel QC "yapılamadı" olarak raporlanmalı.`);
      process.exit(3);
    }
    console.error(`Çekim başarısız: ${err.message}`);
    process.exit(1);
  }
}
