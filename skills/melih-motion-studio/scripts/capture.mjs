#!/usr/bin/env node
// Melih Motion Studio — görsel kalite kontrolü: çoklu URL, HMR güvenli yükleme, ekran görüntüsü,
// animasyon faz doğrulaması, erişilebilirlik (a11y), reduced-motion, etkileşim ve performans.
// Projeye paket eklemez. Playwright sırasıyla: proje → MMS_PLAYWRIGHT → araç önbelleği.
//
// node capture.mjs --url <url> | --urls <u1,u2> --out <dizin> [--widths 360,390,768,1024,1440,1920]
//   [--selectors "header,.hero,footer"] [--hero ".hero"] [--phases 0,0.25,0.5,0.75,1 | none]
//   [--wait-until load|domcontentloaded|networkidle] [--settle-ms 350]
//   [--reduced-motion] [--a11y | --no-a11y] [--interact "button.menu,.faq"]
//   [--expect sahne.json] [--interrupt-at 0.5] [--min-change 0.002]
//   [--perf | --fps] [--cpu-throttle 4] [--low-end] [--plan] [--install-tools]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

export const PLAYWRIGHT_PIN = 'playwright@1.66.1';
export const DEFAULT_WIDTHS = [360, 390, 768, 1024, 1440, 1920];
export const DEFAULT_PHASES = [0, 0.25, 0.5, 0.75, 1];
export const WAIT_UNTIL_OPTIONS = ['load', 'domcontentloaded', 'networkidle'];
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

function slugForUrl(u, index, used) {
  let raw = 'home';
  try {
    const parsed = new URL(u);
    const p = parsed.pathname.replace(/^\/+|\/+$/g, '');
    raw = p ? p.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() : 'home';
  } catch {
    raw = index === 0 ? 'home' : `route-${index + 1}`;
  }
  if (!raw) raw = index === 0 ? 'home' : `route-${index + 1}`;
  let slug = raw;
  let n = 2;
  while (used.has(slug)) {
    slug = `${raw}-${n++}`;
  }
  used.add(slug);
  return slug;
}

function buildShots({ widths, sortedPhases, selectors, hero, interruptAt }) {
  const shots = [];
  const middle = sortedPhases.filter((p) => p > sortedPhases[0] && p < sortedPhases[sortedPhases.length - 1]);
  const at = middle.length ? middle.reduce((best, p) => (Math.abs(p - interruptAt) < Math.abs(best - interruptAt) ? p : best)) : null;
  for (const w of widths) {
    shots.push({ kind: 'full', width: w, height: HEIGHT_FOR(w), file: `w${w}-full.png` });
    selectors.forEach((sel, i) => shots.push({ kind: 'component', width: w, selector: sel, file: `w${w}-c${i + 1}.png` }));
    for (const p of sortedPhases) shots.push({ kind: 'phase', width: w, phase: p, selector: hero || null, file: `w${w}-phase-${pct(p)}.png` });
    if (sortedPhases.length > 1) shots.push({ kind: 'rewind', width: w, phase: sortedPhases[0], selector: hero || null, file: `w${w}-rewind-${pct(sortedPhases[0])}.png` });
    if (at !== null) shots.push({ kind: 'interrupt', width: w, phase: at, selector: hero || null, file: `w${w}-interrupt-${pct(at)}.png` });
  }
  return { shots, at };
}

/** Hangi çekimin yapılacağını saf olarak tarif eder. Tek --url ve çoklu --urls destekler. */
export function buildPlan({
  url, urls = null, out, widths = DEFAULT_WIDTHS, phases = DEFAULT_PHASES, selectors = [], hero, expect = null,
  interruptAt = 0.5, minChange = DEFAULT_MIN_CHANGE, perf = false, cpuThrottle = 4, lowEnd = false,
  waitUntil = 'load', settleMs = 350, reducedMotion = false, a11y = true, interact = [],
}) {
  if (!WAIT_UNTIL_OPTIONS.includes(waitUntil)) {
    throw new Error(`Geçersiz --wait-until: ${waitUntil} (beklenen: ${WAIT_UNTIL_OPTIONS.join(', ')})`);
  }
  const urlList = Array.isArray(urls) && urls.length ? urls : (url ? [url] : []);
  const primaryUrl = url || urlList[0];
  const sortedPhases = Array.isArray(phases) ? [...phases].sort((a, b) => a - b) : [];
  const { shots, at } = buildShots({ widths, sortedPhases, selectors, hero, interruptAt });
  const usedSlugs = new Set();
  const routes = urlList.map((u, i) => {
    const slug = slugForUrl(u, i, usedSlugs);
    return {
      slug,
      url: u,
      out: urlList.length > 1 ? path.join(out, 'routes', slug) : out,
      shots: buildShots({ widths, sortedPhases, selectors, hero, interruptAt }).shots,
    };
  });
  return {
    url: primaryUrl,
    urls: urlList,
    routes,
    out,
    widths,
    phases: sortedPhases,
    selectors,
    hero: hero || null,
    expect,
    interruptAt: at,
    minChange,
    waitUntil,
    settleMs,
    reducedMotion: Boolean(reducedMotion),
    a11y: a11y !== false,
    interact: Array.isArray(interact) ? interact : [],
    perf: perf ? perfProfiles({ cpuThrottle, lowEnd }) : [],
    shots,
  };
}

/**
 * Sayfa içinde çalışır. Bütün animasyonları p ilerlemesine taşır ve kullanılan yöntemi döndürür.
 * Sıra: window.__mmsSeek → hedefe odaklı ScrollTrigger → GSAP kök zaman çizelgesi → Web Animations API → none.
 * Yöntemin çalışması ekranın değiştiğini kanıtlamaz; bunu faz görüntülerinin piksel farkı doğrular.
 */
export async function seekInPage(p, heroSelector = null) {
  const w = globalThis.window ?? globalThis;
  const doc = globalThis.document;
  if (typeof w.__mmsSeek === 'function') {
    await w.__mmsSeek(p);
    return 'hook';
  }
  const g = w.gsap;
  const ST = w.ScrollTrigger;
  if (ST && typeof ST.getAll === 'function' && ST.getAll().length > 0) {
    const all = ST.getAll();
    let st = all[0];
    if (heroSelector && doc && typeof doc.querySelector === 'function') {
      const target = doc.querySelector(heroSelector);
      if (target) {
        const match = all.find((x) => x.trigger === target
          || (x.trigger && typeof x.trigger.contains === 'function' && x.trigger.contains(target))
          || (typeof target.contains === 'function' && x.trigger && target.contains(x.trigger)));
        if (match) st = match;
      }
    }
    const y = st.start + p * (st.end - st.start);
    w.scrollTo(0, y);
    if (typeof ST.update === 'function') ST.update();
    return 'scrolltrigger';
  }
  if (g && typeof g.exportRoot === 'function') {
    const root = w.__mmsGsapRoot || g.exportRoot();
    w.__mmsGsapRoot = root;
    root.pause();
    root.progress(p);
    return 'gsap';
  }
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
 */
export async function interruptInPage({ p, ms, heroSelector = null }) {
  const w = globalThis.window ?? globalThis;
  const doc = globalThis.document;
  const wait = (t) => new Promise((resolve) => setTimeout(resolve, t));
  if (typeof w.__mmsInterrupt === 'function') {
    await w.__mmsInterrupt(p, ms);
    return 'hook';
  }
  const ST = w.ScrollTrigger;
  if (ST && typeof ST.getAll === 'function' && ST.getAll().length > 0) {
    const all = ST.getAll();
    let st = all[0];
    if (heroSelector && doc && typeof doc.querySelector === 'function') {
      const target = doc.querySelector(heroSelector);
      if (target) {
        const match = all.find((x) => x.trigger === target
          || (x.trigger && typeof x.trigger.contains === 'function' && x.trigger.contains(target))
          || (typeof target.contains === 'function' && x.trigger && target.contains(x.trigger)));
        if (match) st = match;
      }
    }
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
    const root = w.__mmsGsapRoot || g.exportRoot();
    w.__mmsGsapRoot = root;
    root.pause();
    root.progress(p);
    root.reverse();
    await wait(ms);
    root.pause();
    return 'gsap';
  }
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

/**
 * Sayfa içinde çalışır (sıfır bağımlılık). Temel WCAG / DOM erişilebilirlik denetimi:
 * html[lang], <main> landmark, <h1> ve başlık sırası, img[alt], adsız buton/link/input ve WCAG AA renk kontrastı.
 */
export function auditA11yInPage() {
  const doc = globalThis.document;
  const win = globalThis.window ?? globalThis;
  const violations = [];
  const add = (rule, severity, selector, detail) => violations.push({ rule, severity, selector, detail });
  const cssSel = (el) => {
    if (!el || !el.tagName) return 'unknown';
    const tag = el.tagName.toLowerCase();
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim()
      ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
      : '';
    return `${tag}${id}${cls}`;
  };
  const isVisible = (el) => {
    const cs = win.getComputedStyle(el);
    if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const parseRgba = (str) => {
    const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i.exec(str || '');
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  };
  const relLum = ([r, g, b]) => {
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  };
  const contrastRatio = (c1, c2) => {
    const l1 = relLum(c1);
    const l2 = relLum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const effectiveBg = (el) => {
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const c = parseRgba(win.getComputedStyle(cur).backgroundColor);
      if (c && c[3] > 0.1) return c;
      cur = cur.parentElement;
    }
    return [255, 255, 255, 1];
  };

  if (!doc.documentElement?.getAttribute('lang')?.trim()) {
    add('html-lang', 'critical', 'html', '<html> öğesinde lang özniteliği eksik');
  }
  if (!doc.querySelector('main, [role="main"]')) {
    add('main-landmark', 'serious', 'body', 'Sayfada <main> (veya role="main") landmark yok');
  }
  const headings = [...doc.querySelectorAll('h1, h2, h3, h4, h5, h6')];
  if (!doc.querySelector('h1')) {
    add('h1-presence', 'serious', 'body', 'Sayfada birincil <h1> başlığı yok');
  }
  let prevLevel = 0;
  for (const h of headings) {
    const lvl = Number(h.tagName.slice(1));
    if (prevLevel > 0 && lvl > prevLevel + 1) {
      add('heading-order', 'minor', cssSel(h), `Başlık seviyesi atlandı: h${prevLevel} → h${lvl}`);
    }
    prevLevel = lvl;
  }
  for (const img of doc.querySelectorAll('img')) {
    if (!img.hasAttribute('alt')) {
      add('img-alt', 'critical', cssSel(img), `alt özniteliği eksik (${img.getAttribute('src') || 'no-src'})`);
    }
  }
  const hasLabelledBy = (el) => {
    const ids = (el.getAttribute('aria-labelledby') || '').trim().split(/\s+/).filter(Boolean);
    return ids.some((id) => doc.getElementById(id)?.textContent?.trim());
  };
  for (const btn of doc.querySelectorAll('button, [role="button"]')) {
    const name = (btn.innerText || btn.textContent || '').trim()
      || (btn.getAttribute('aria-label') || '').trim()
      || (btn.getAttribute('title') || '').trim()
      || (btn.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
    if (!name && !hasLabelledBy(btn)) {
      add('button-name', 'critical', cssSel(btn), 'Butonun erişilebilir adı (metin veya aria-label) yok');
    }
  }
  for (const a of doc.querySelectorAll('a[href]')) {
    const name = (a.innerText || a.textContent || '').trim()
      || (a.getAttribute('aria-label') || '').trim()
      || (a.getAttribute('title') || '').trim()
      || (a.querySelector('img[alt]')?.getAttribute('alt') || '').trim();
    if (!name && !hasLabelledBy(a)) {
      add('link-name', 'serious', cssSel(a), 'Bağlantının erişilebilir adı yok');
    }
  }
  for (const inp of doc.querySelectorAll('input, select, textarea')) {
    const type = (inp.getAttribute('type') || '').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset'].includes(type)) continue;
    const hasLabel = (inp.id && doc.querySelector(`label[for="${inp.id}"]`))
      || inp.closest('label')
      || (inp.getAttribute('aria-label') || '').trim()
      || hasLabelledBy(inp);
    if (!hasLabel) {
      add('input-label', 'critical', cssSel(inp), 'Form alanının ilişkili <label> veya aria-label etiketi yok');
    }
  }
  let contrastChecked = 0;
  for (const el of doc.querySelectorAll('h1, h2, h3, p, a, button, label, li')) {
    if (contrastChecked >= 60) break;
    const text = (el.innerText || '').trim();
    if (!text || !isVisible(el)) continue;
    const cs = win.getComputedStyle(el);
    const fg = parseRgba(cs.color);
    const bg = effectiveBg(el);
    if (!fg || !bg) continue;
    contrastChecked++;
    const size = parseFloat(cs.fontSize) || 16;
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const isLarge = size >= 24 || (size >= 18.66 && weight >= 700);
    const minRatio = isLarge ? 3.0 : 4.5;
    const ratio = contrastRatio(fg, bg);
    if (ratio < minRatio) {
      add('color-contrast', 'serious', cssSel(el), `Kontrast ${ratio.toFixed(2)}:1 < ${minRatio}:1 ("${text.slice(0, 30)}")`);
    }
  }

  const summary = {
    total: violations.length,
    critical: violations.filter((v) => v.severity === 'critical').length,
    serious: violations.filter((v) => v.severity === 'serious').length,
    minor: violations.filter((v) => v.severity === 'minor').length,
  };
  return { violations, summary };
}

export async function seekPhase(page, p, heroSelector = null) {
  return page.evaluate(([phase, sel]) => seekInPage(phase, sel), [p, heroSelector]);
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

async function navigateSafe(page, url, { waitUntil = 'load', settleMs = 350 } = {}) {
  await page.goto(url, { waitUntil });
  await page.evaluate(() => document.fonts?.ready?.catch(() => {})).catch(() => {});
  if (settleMs > 0) await page.waitForTimeout(settleMs);
}

async function shoot(page, selector, file) {
  if (selector) {
    const count = await page.locator(selector).count();
    if (count === 0) {
      const buf = await page.screenshot({ path: file });
      return { buf, missing: true };
    }
    const buf = await page.locator(selector).first().screenshot({ path: file });
    return { buf, missing: false };
  }
  const buf = await page.screenshot({ path: file });
  return { buf, missing: false };
}

const round = (d) => (d ? { ...d, ratio: Math.round(d.ratio * 10000) / 10000 } : d);

async function captureRoute(browser, differ, route, plan, profiles) {
  mkdirSync(route.out, { recursive: true });
  const minChange = plan.minChange ?? DEFAULT_MIN_CHANGE;
  const waitOpts = { waitUntil: plan.waitUntil || 'load', settleMs: plan.settleMs ?? 350 };
  const results = [];
  const pages = {};
  const motion = {};
  const seekEval = (page, p, heroSel) => page.evaluate(({ src, phase, sel }) => {
    const fn = new Function(`return (${src})`)();
    return fn(phase, sel);
  }, { src: seekInPage.toString(), phase: p, sel: heroSel });

  for (const w of plan.widths) {
    const ctx = await browser.newContext({ viewport: { width: w, height: HEIGHT_FOR(w) }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const networkErrors = [];
    page.on('pageerror', (e) => consoleErrors.push(String(e.message || e)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('response', (res) => {
      if (res.status() >= 400) networkErrors.push({ url: res.url(), status: res.status() });
    });
    page.on('requestfailed', (req) => {
      networkErrors.push({ url: req.url(), error: req.failure()?.errorText || 'requestfailed' });
    });

    await navigateSafe(page, route.url, waitOpts);
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    const brokenImages = await page.evaluate(() => Array.from(document.querySelectorAll('img'))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute('src') || img.src || '(no-src)'));
    const a11yRes = plan.a11y !== false
      ? await page.evaluate(auditA11yInPage)
      : { violations: [], summary: { total: 0, critical: 0, serious: 0, minor: 0 } };
    pages[w] = {
      overflowX,
      consoleErrors,
      networkErrors,
      brokenImages,
      a11yViolations: a11yRes.violations,
      a11ySummary: a11yRes.summary,
    };

    const shots = route.shots.filter((x) => x.width === w);
    for (const s of shots.filter((x) => x.kind === 'full' || x.kind === 'component')) {
      const file = path.join(route.out, s.file);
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

    // Fazlar (phases boşsa — ör. --phases none — faz/rewind/interrupt tamamen atlanır).
    const phaseList = shots.filter((x) => x.kind === 'phase');
    if (phaseList.length > 0) {
      const phaseShots = [];
      for (const s of phaseList) {
        const file = path.join(route.out, s.file);
        await page.evaluate(() => window.scrollTo(0, 0));
        const seek = await seekEval(page, s.phase, s.selector);
        await page.waitForTimeout(150);
        const checks = checksForPhase(plan.expect, s.phase);
        const expectations = checks.length ? evaluateChecks(checks, await page.evaluate(observeInPage, checks)) : [];
        const { buf, missing } = await shoot(page, s.selector, file);
        await differ.load(`p${s.phase}`, buf);
        phaseShots.push({ ...s, file, seek, expectations, ...(missing ? { missing: true } : {}) });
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

      const rw = shots.find((x) => x.kind === 'rewind');
      if (rw && first && last) {
        const file = path.join(route.out, rw.file);
        await page.evaluate(() => window.scrollTo(0, 0));
        await seekEval(page, last.phase, rw.selector);
        await page.waitForTimeout(100);
        const seek = await seekEval(page, rw.phase, rw.selector);
        await page.waitForTimeout(150);
        const { buf, missing } = await shoot(page, rw.selector, file);
        await differ.load('rewind', buf);
        const d = round(await differ.diff('rewind', `p${first.phase}`, PIXEL_TOLERANCE));
        const ok = seek === 'none' ? null : d.ratio < minChange;
        motion[w].rewind = { ok, ratio: d.ratio, bbox: d.bbox, seek };
        results.push({ ...rw, file, seek, diffToPhase: d, ok, ...(missing ? { missing: true } : {}) });
      }

      const it = shots.find((x) => x.kind === 'interrupt');
      if (it && first && last) {
        const file = path.join(route.out, it.file);
        await page.evaluate(() => window.scrollTo(0, 0));
        const method = await page.evaluate(interruptInPage, { p: it.phase, ms: INTERRUPT_MS, heroSelector: it.selector });
        await page.waitForTimeout(50);
        const { buf, missing } = await shoot(page, it.selector, file);
        await differ.load('interrupt', buf);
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
        results.push({ ...it, file, method, ...verdict, ...(missing ? { missing: true } : {}) });
      }
      await differ.clear();
    }
    await ctx.close();
  }

  // prefers-reduced-motion: reduce bağlamında temel içeriğin görünürlüğünü kontrol et.
  let reducedMotionResult = null;
  if (plan.reducedMotion) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await navigateSafe(page, route.url, waitOpts);
    const file = path.join(route.out, 'reduced-motion.png');
    await page.screenshot({ path: file, fullPage: true });
    const hiddenElements = await page.evaluate(() => {
      const hidden = [];
      for (const sel of ['h1', 'main', '[data-hero]', '.hero']) {
        for (const el of document.querySelectorAll(sel)) {
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          if (Number(cs.opacity) === 0 || cs.visibility === 'hidden' || cs.display === 'none' || (r.width === 0 && r.height === 0)) {
            hidden.push(`${sel}${el.id ? `#${el.id}` : ''}`);
          }
        }
      }
      return [...new Set(hidden)];
    });
    reducedMotionResult = { file, hiddenElements, ok: hiddenElements.length === 0 };
    await ctx.close();
  }

  // --interact duman testi: verilen seçicilere tıklar, hata/durum değişimini raporlar.
  const interactions = [];
  if (plan.interact?.length) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    const errBuf = [];
    page.on('pageerror', (e) => errBuf.push(String(e.message || e)));
    page.on('console', (m) => { if (m.type() === 'error') errBuf.push(m.text()); });
    await navigateSafe(page, route.url, waitOpts);
    for (const sel of plan.interact) {
      const loc = page.locator(sel).first();
      const found = (await loc.count()) > 0;
      if (!found) {
        interactions.push({ selector: sel, found: false, clicked: false, stateChanged: false, errors: [] });
        continue;
      }
      const beforeErrs = errBuf.length;
      const beforeSnap = await page.evaluate((s) => {
        const el = document.querySelector(s);
        return el ? `${el.outerHTML.slice(0, 200)}|${document.body.innerHTML.length}` : '';
      }, sel);
      await loc.click({ timeout: 3000 });
      await page.waitForTimeout(100);
      const afterSnap = await page.evaluate((s) => {
        const el = document.querySelector(s);
        return el ? `${el.outerHTML.slice(0, 200)}|${document.body.innerHTML.length}` : '';
      }, sel);
      interactions.push({
        selector: sel,
        found: true,
        clicked: true,
        stateChanged: beforeSnap !== afterSnap,
        errors: errBuf.slice(beforeErrs),
      });
    }
    await ctx.close();
  }

  // Performans profilleri.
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
    await navigateSafe(page, route.url, waitOpts);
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

  return {
    slug: route.slug,
    url: route.url,
    out: route.out,
    pages,
    motion,
    shots: results,
    reducedMotion: reducedMotionResult,
    interactions,
  };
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
  // Linux sandbox ortamlarında ~/.config salt-okunur olabileceğinden crashpad için yazılabilir geçici XDG dizini sağlanır.
  const xdgDir = mkdtempSync(path.join(tmpdir(), 'mms-chrome-xdg-'));
  const xdgConfig = path.join(xdgDir, 'config');
  const xdgCache = path.join(xdgDir, 'cache');
  mkdirSync(xdgConfig, { recursive: true });
  mkdirSync(xdgCache, { recursive: true });
  const launchOpts = {
    ...(exe ? { executablePath: exe } : {}),
    args: ['--disable-crash-reporter', '--no-sandbox'],
    env: { ...process.env, ...env, XDG_CONFIG_HOME: xdgConfig, XDG_CACHE_HOME: xdgCache },
  };
  const browser = await chromium.launch(launchOpts);
  mkdirSync(plan.out, { recursive: true });
  const minChange = plan.minChange ?? DEFAULT_MIN_CHANGE;
  const profiles = plan.perf?.length ? plan.perf : fps ? perfProfiles() : [];
  const routeList = plan.routes?.length ? plan.routes : [{ slug: 'home', url: plan.url, out: plan.out, shots: plan.shots }];
  const differ = await makeDiffer(browser);
  const routeManifests = {};
  try {
    for (const r of routeList) {
      routeManifests[r.slug] = await captureRoute(browser, differ, r, plan, profiles);
    }
  } finally {
    await differ.close().catch(() => {});
    await browser.close().catch(() => {});
    rmSync(xdgDir, { recursive: true, force: true });
  }
  const primary = routeManifests[routeList[0].slug];
  const manifest = {
    url: plan.url,
    urls: routeList.map((r) => r.url),
    takenAt: new Date().toISOString(),
    browser: exe || 'playwright-chromium',
    waitUntil: plan.waitUntil || 'load',
    minChange,
    pages: primary.pages,
    motion: primary.motion,
    shots: primary.shots,
    reducedMotion: primary.reducedMotion,
    interactions: primary.interactions,
    ...(routeList.length > 1 ? { routes: routeManifests } : {}),
  };
  writeFileSync(path.join(plan.out, 'manifest.json'), JSON.stringify(manifest, null, 2));
  return manifest;
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}
const list = (s, f = (x) => x) => (s ? s.split(',').map((x) => f(x.trim())).filter((x) => x !== '') : undefined);

function reportRoute(label, m) {
  const lines = [];
  if (label) lines.push(`Rota [${label}] (${m.url}):`);
  for (const [w, p] of Object.entries(m.pages || {})) {
    if (w === 'perf') continue;
    const mo = m.motion?.[w];
    const extra = [];
    if (p.networkErrors?.length) extra.push(`ağ hatası ${p.networkErrors.length}`);
    if (p.brokenImages?.length) extra.push(`kırık görsel ${p.brokenImages.length}`);
    if (p.a11ySummary?.total) extra.push(`a11y ${p.a11ySummary.critical} kritik/${p.a11ySummary.total} toplam`);
    if (mo) {
      extra.push(`faz ${mo.verifiedPhases}/${mo.totalPhases} doğrulandı${mo.static ? ' (fazlar arasında görsel değişim YOK)' : ''}`);
      if (mo.rewind) extra.push(`geri sarma ${mo.rewind.ok === null ? 'ölçülemedi' : mo.rewind.ok ? 'tutarlı' : 'TUTARSIZ'}`);
      if (mo.interrupt) extra.push(`yarıda kesme ${mo.interrupt.ok === null ? 'ölçülemedi' : mo.interrupt.ok ? 'zıplamadı' : `SORUNLU (${mo.interrupt.reason})`}`);
    }
    lines.push(`  ${w}px: yatay taşma ${p.overflowX ? 'VAR' : 'yok'}, sayfa hatası ${p.consoleErrors.length}${extra.length ? `, ${extra.join(', ')}` : ''}`);
  }
  if (m.reducedMotion) {
    lines.push(`  reduced-motion: ${m.reducedMotion.ok ? 'uygun' : `GİZLİ İÇERİK (${m.reducedMotion.hiddenElements.join(', ')})`}`);
  }
  for (const e of m.pages?.perf || []) {
    lines.push(`  perf ${e.profile} (${e.width}px, CPU ${e.cpuThrottle}×${e.throttled ? '' : ' uygulanamadı'}): FPS ort ${e.avg} / p5 ${e.p5}, düşen kare ${(e.droppedRatio * 100).toFixed(1)}%, ` +
      `kaydırmada uzun görev ${e.longTasks.scroll.count} (en uzun ${Math.round(e.longTasks.scroll.maxMs)} ms) → ${e.pass ? 'bütçe içinde' : `BÜTÇE DIŞI: ${e.failures.join('; ')}`}`);
  }
  return lines;
}

function report(m) {
  const totalShots = m.routes
    ? Object.values(m.routes).reduce((s, r) => s + r.shots.filter((x) => x.file).length, 0)
    : m.shots.filter((s) => s.file).length;
  const lines = [`${totalShots} görüntü → manifest.json`];
  if (m.routes) {
    for (const [slug, rm] of Object.entries(m.routes)) lines.push(...reportRoute(slug, rm));
  } else {
    lines.push(...reportRoute('', m));
  }
  const allShots = m.routes ? Object.values(m.routes).flatMap((r) => r.shots) : m.shots;
  const unverified = allShots.filter((s) => s.kind === 'phase' && !s.verified);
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
  const urls = list(arg('--urls', argv));
  const out = arg('--out', argv);
  if ((!url && !urls?.length) || !out) {
    console.error('Kullanım: capture.mjs (--url <url> | --urls <u1,u2>) --out <dizin> [--widths …] [--selectors …] [--hero …] [--phases …|none] [--wait-until load|domcontentloaded|networkidle] [--settle-ms 350] [--reduced-motion] [--a11y|--no-a11y] [--interact …] [--expect sahne.json] [--interrupt-at 0.5] [--min-change 0.002] [--perf] [--cpu-throttle 4] [--low-end] [--plan] [--install-tools]');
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
  const rawPhases = arg('--phases', argv);
  const phases = rawPhases === 'none' ? [] : (list(rawPhases, Number) || DEFAULT_PHASES);
  const plan = buildPlan({
    url,
    urls,
    out: path.resolve(out),
    widths: list(arg('--widths', argv), Number) || DEFAULT_WIDTHS,
    phases,
    selectors: list(arg('--selectors', argv)) || [],
    hero: arg('--hero', argv),
    expect,
    interruptAt: num('--interrupt-at', 0.5),
    minChange: num('--min-change', DEFAULT_MIN_CHANGE),
    perf: argv.includes('--perf') || argv.includes('--fps'),
    cpuThrottle: num('--cpu-throttle', 4),
    lowEnd: argv.includes('--low-end'),
    waitUntil: arg('--wait-until', argv) || 'load',
    settleMs: num('--settle-ms', 350),
    reducedMotion: argv.includes('--reduced-motion'),
    a11y: !argv.includes('--no-a11y'),
    interact: list(arg('--interact', argv)) || [],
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
