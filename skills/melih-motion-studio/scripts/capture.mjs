#!/usr/bin/env node
// Melih Motion Studio — görsel kalite kontrolü için ekran görüntüsü ve animasyon fazı çekimi.
// Projeye paket eklemez. Playwright sırasıyla: proje → MMS_PLAYWRIGHT → araç önbelleği.
//
// node capture.mjs --url <url> --out <dizin> [--widths 360,390,768,1024,1440,1920]
//   [--selectors "header,.hero,footer"] [--hero ".hero"] [--phases 0,0.25,0.5,0.75,1]
//   [--fps] [--plan] [--install-tools]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PLAYWRIGHT_PIN = 'playwright@1.66.1';
export const DEFAULT_WIDTHS = [360, 390, 768, 1024, 1440, 1920];
export const DEFAULT_PHASES = [0, 0.25, 0.5, 0.75, 1];
const HEIGHT_FOR = (w) => (w < 768 ? 800 : w < 1440 ? 900 : 1000);

export function toolsDir(env = process.env) {
  return env.MMS_TOOLS_DIR || path.join(env.XDG_CACHE_HOME || path.join(homedir(), '.cache'), 'melih-motion-studio', 'tools');
}

/** Pure description of every shot that will be taken. */
export function buildPlan({ url, out, widths = DEFAULT_WIDTHS, phases = DEFAULT_PHASES, selectors = [], hero }) {
  const shots = [];
  for (const w of widths) {
    shots.push({ kind: 'full', width: w, height: HEIGHT_FOR(w), file: `w${w}-full.png` });
    selectors.forEach((sel, i) => shots.push({ kind: 'component', width: w, selector: sel, file: `w${w}-c${i + 1}.png` }));
    for (const p of phases) {
      shots.push({ kind: 'phase', width: w, phase: p, selector: hero || null, file: `w${w}-phase-${String(Math.round(p * 100)).padStart(3, '0')}.png` });
    }
  }
  return { url, out, widths, phases, selectors, hero: hero || null, shots };
}

/**
 * Runs inside the page. Moves every animation to progress p and returns the method used.
 * Order: window.__mmsSeek → ScrollTrigger → GSAP root timeline → Web Animations API → none.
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

export async function seekPhase(page, p) {
  return page.evaluate(seekInPage, p);
}

/** Sample requestAnimationFrame for ms while scrolling; returns avg and p5 FPS. */
async function sampleFps(page, ms = 3000) {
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
    const fps = deltas.slice(1).map((d) => 1000 / d).sort((a, b) => a - b);
    const avg = fps.reduce((s, v) => s + v, 0) / (fps.length || 1);
    return { avg: Math.round(avg), p5: Math.round(fps[Math.floor(fps.length * 0.05)] || 0), frames: fps.length };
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
  const results = [];
  const pages = {};
  try {
    for (const w of plan.widths) {
      const ctx = await browser.newContext({ viewport: { width: w, height: HEIGHT_FOR(w) }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      const consoleErrors = [];
      page.on('pageerror', (e) => consoleErrors.push(String(e.message || e)));
      await page.goto(plan.url, { waitUntil: 'networkidle' });
      const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      pages[w] = { overflowX, consoleErrors };
      for (const s of plan.shots.filter((x) => x.width === w)) {
        const file = path.join(plan.out, s.file);
        if (s.kind === 'full') {
          await page.screenshot({ path: file, fullPage: true });
          results.push({ ...s, file });
        } else if (s.kind === 'component') {
          const loc = page.locator(s.selector).first();
          if ((await loc.count()) === 0) {
            results.push({ ...s, file: null, missing: true });
            continue;
          }
          await loc.screenshot({ path: file });
          results.push({ ...s, file });
        } else {
          await page.evaluate(() => window.scrollTo(0, 0));
          const seek = await seekPhase(page, s.phase);
          await page.waitForTimeout(150);
          if (s.selector && (await page.locator(s.selector).count()) > 0) await page.locator(s.selector).first().screenshot({ path: file });
          else await page.screenshot({ path: file });
          results.push({ ...s, file, seek, verified: seek !== 'none' });
        }
      }
      if (fps && w === 1440) pages[w].fps = await sampleFps(page);
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  const manifest = { url: plan.url, takenAt: new Date().toISOString(), browser: exe || 'playwright-chromium', pages, shots: results };
  writeFileSync(path.join(plan.out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}
const list = (s, f = (x) => x) => (s ? s.split(',').map((x) => f(x.trim())).filter((x) => x !== '') : undefined);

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
    console.error('Kullanım: capture.mjs --url <url> --out <dizin> [--widths …] [--selectors …] [--hero …] [--phases …] [--fps] [--plan] [--install-tools]');
    process.exit(64);
  }
  const plan = buildPlan({
    url,
    out: path.resolve(out),
    widths: list(arg('--widths', argv), Number) || DEFAULT_WIDTHS,
    phases: list(arg('--phases', argv), Number) || DEFAULT_PHASES,
    selectors: list(arg('--selectors', argv)) || [],
    hero: arg('--hero', argv),
  });
  if (argv.includes('--plan')) {
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }
  try {
    const m = await capture(plan, { fps: argv.includes('--fps') });
    const unverified = m.shots.filter((s) => s.kind === 'phase' && !s.verified).length;
    console.log(`${m.shots.filter((s) => s.file).length} görüntü → ${path.join(plan.out, 'manifest.json')}`);
    for (const [w, p] of Object.entries(m.pages)) console.log(`  ${w}px: yatay taşma ${p.overflowX ? 'VAR' : 'yok'}, sayfa hatası ${p.consoleErrors.length}${p.fps ? `, FPS ort ${p.fps.avg} / p5 ${p.fps.p5}` : ''}`);
    if (unverified) console.log(`  Uyarı: ${unverified} faz görüntüsünde animasyon konumu ayarlanamadı (seek: none) — hareket doğrulanmadı.`);
  } catch (err) {
    if (err.code === 'NO_PLAYWRIGHT') {
      console.error(`Playwright bulunamadı. Projeye paket eklemeden kurmak için:\n  node ${process.argv[1]} --install-tools\n(araç önbelleği: ${toolsDir()}). Çekim yapılmadı; görsel QC "yapılamadı" olarak raporlanmalı.`);
      process.exit(3);
    }
    console.error(`Çekim başarısız: ${err.message}`);
    process.exit(1);
  }
}
