#!/usr/bin/env node
// Melih Motion Studio — izinli, salt-okunur ana-ajan ön-analiz çalıştırıcısı. Bağımlılıksız.
//
//   node analyze-tools.mjs --project <kök> [--vendor <dizin>] [--archetype <id>] [--query "…"] [--json]
//
// Alt ajanlar (design-director, motion-director) Bash yetkisine sahip değildir.
// Ana ajan bu betiği çalıştırıp çıktıyı direktör brifine ekler. Müşteri reposuna asla dosya yazmaz.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';

const IGNORE_DIRS = new Set([
  'node_modules', '.git', '.next', '.nuxt', '.svelte-kit', '.astro', 'dist', 'build', 'out',
  '.cache', '.turbo', '.vercel', '.melih-motion-studio', 'coverage', '.venv', 'venv', '__pycache__',
]);
const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.svg']);
const FONT_EXTS = new Set(['.woff2', '.woff', '.ttf', '.otf']);
const SOURCE_EXTS = new Set(['.js', '.jsx', '.ts', '.tsx', '.mjs', '.vue', '.svelte', '.astro', '.html', '.htm']);
const LEGAL_RE = /(?:^|[/\-_.])(kvkk|privacy|gizlilik|terms|kullanim|cerez|cookie|legal|yasal|impressum|baro|mesafeli|iade)(?:[/\-_.]|$)/i;
const ANALYTICS_RE = /googletagmanager|gtag\(|plausible\.io|posthog|umami|@vercel\/analytics|mixpanel|amplitude|clarity\.ms|matomo/i;

function safeWalk(root, maxFiles = 1500) {
  const files = [];
  const stack = [root];
  while (stack.length && files.length < maxFiles) {
    const dir = stack.pop();
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (files.length >= maxFiles) break;
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        if (!IGNORE_DIRS.has(e.name)) stack.push(path.join(dir, e.name));
      } else if (e.isFile()) {
        files.push(path.join(dir, e.name));
      }
    }
  }
  return files;
}

function readSmall(file, maxBytes = 128 * 1024) {
  try {
    const st = statSync(file);
    if (st.size > maxBytes) return '';
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

function detectFramework(deps, relFiles) {
  if ('next' in deps) return 'nextjs';
  if ('astro' in deps) return 'astro';
  if ('nuxt' in deps || 'nuxt3' in deps) return 'nuxt';
  if ('@sveltejs/kit' in deps) return 'sveltekit';
  if ('vite' in deps) {
    if ('react' in deps) return 'vite-react';
    if ('vue' in deps) return 'vite-vue';
    if ('svelte' in deps) return 'vite-svelte';
    return 'vite';
  }
  if ('react' in deps) return 'react';
  if ('vue' in deps) return 'vue';
  if ('svelte' in deps) return 'svelte';
  if (relFiles.some((f) => /\.html?$/i.test(f))) return 'static-html';
  return 'unknown';
}

function detectStyling(deps, relFiles) {
  const out = new Set();
  if ('tailwindcss' in deps || '@tailwindcss/vite' in deps || '@tailwindcss/postcss' in deps || relFiles.some((f) => /tailwind\.config\./i.test(f))) {
    out.add('tailwind');
  }
  if (relFiles.some((f) => /\.module\.(css|scss|sass)$/i.test(f))) out.add('css-modules');
  if ('sass' in deps || 'scss' in deps || relFiles.some((f) => /\.(scss|sass)$/i.test(f))) out.add('sass');
  if ('styled-components' in deps) out.add('styled-components');
  if ('@emotion/react' in deps || '@emotion/styled' in deps) out.add('emotion');
  if (relFiles.some((f) => /\.css$/i.test(f))) out.add('css');
  return [...out];
}

function detectMotionLibs(deps) {
  const known = ['gsap', '@gsap/react', 'framer-motion', 'motion', 'lenis', 'three', '@react-three/fiber', 'lottie-web', '@rive-app/react-canvas', 'pixi.js'];
  return known.filter((k) => k in deps);
}

function isPageFile(rel) {
  const p = rel.replaceAll('\\', '/');
  if (/^(?:src\/)?app\/(?:.+\/)?page\.(?:tsx|ts|jsx|js|mdx)$/.test(p)) return true;
  if (/^(?:src\/)?pages\/.+\.(?:tsx|ts|jsx|js|astro|vue|svelte|mdx|html)$/.test(p) && !/\/_(?:app|document|error)\./.test(p)) return true;
  if (/^(?:src\/)?routes\/.+\+page\.svelte$/.test(p)) return true;
  if (/^[^/]+\.html?$/i.test(p)) return true;
  return false;
}

/**
 * Müşteri projesini salt-okunur tarar; teknoloji yığını, sayfalar, CSS token'ları,
 * fontlar, görseller, yasal sayfalar ve analitik varlığını çıkarır. Asla dosya yazmaz.
 */
export function scanProjectInventory(projectRoot) {
  const abs = path.resolve(projectRoot);
  if (!existsSync(abs)) throw new Error(`Proje kökü bulunamadı: ${abs}`);
  const files = safeWalk(abs);
  const relFiles = files.map((f) => path.relative(abs, f).replaceAll('\\', '/')).sort();

  let pkg = {};
  const pkgPath = path.join(abs, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    } catch {
      pkg = {};
    }
  }
  const deps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  const framework = detectFramework(deps, relFiles);
  const styling = detectStyling(deps, relFiles);
  const motionLibs = detectMotionLibs(deps);
  const pages = relFiles.filter(isPageFile);

  const cssTokens = new Set();
  const fonts = new Set();
  const images = [];
  let hasLegalPages = pages.some((p) => LEGAL_RE.test(p)) || relFiles.some((p) => LEGAL_RE.test(p));
  let hasAnalytics = Object.keys(deps).some((k) => ANALYTICS_RE.test(k));

  for (const full of files) {
    const rel = path.relative(abs, full).replaceAll('\\', '/');
    const ext = path.extname(rel).toLowerCase();
    if (IMAGE_EXTS.has(ext) && images.length < 100) images.push(rel);
    if (FONT_EXTS.has(ext)) fonts.add(rel);
    if (ext === '.css' || ext === '.scss') {
      const txt = readSmall(full);
      for (const m of txt.matchAll(/(--[a-zA-Z0-9_-]{2,})\s*:/g)) {
        if (cssTokens.size < 100) cssTokens.add(m[1]);
      }
      for (const m of txt.matchAll(/@font-face[\s\S]{0,400}?font-family\s*:\s*['"]?([^'";}\n]+)/gi)) {
        fonts.add(m[1].trim());
      }
    } else if (SOURCE_EXTS.has(ext)) {
      const txt = readSmall(full);
      if (!hasAnalytics && ANALYTICS_RE.test(txt)) hasAnalytics = true;
      for (const m of txt.matchAll(/fonts\.googleapis\.com\/css2?\?[^"'\s>]*family=([^"'&\s>]+)/gi)) {
        fonts.add(decodeURIComponent(m[1].replace(/\+/g, ' ').split(':')[0]));
      }
      for (const m of txt.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/(?:google|local)['"]/g)) {
        for (const name of m[1].split(',').map((s) => s.trim()).filter(Boolean)) fonts.add(`next/font:${name}`);
      }
    }
  }

  return {
    framework,
    styling,
    motionLibs,
    pages,
    cssTokens: [...cssTokens].sort(),
    fonts: [...fonts].sort(),
    images,
    hasLegalPages,
    hasAnalytics,
  };
}

function findAllowlistedSearchPy(vendorDir) {
  if (!vendorDir || !existsSync(vendorDir)) return { error: `Vendor dizini bulunamadı: ${vendorDir || '(boş)'}` };
  const realVendor = realpathSync(path.resolve(vendorDir));
  const entries = readdirSync(realVendor, { withFileTypes: true })
    .filter((e) => e.isDirectory() && (e.name === 'ui-ux-pro-max' || e.name.startsWith('ui-ux-pro-max@')))
    .map((e) => path.join(realVendor, e.name));

  const candidates = [];
  for (const dir of entries) {
    candidates.push(path.join(dir, 'scripts', 'search.py'));
    try {
      for (const sub of readdirSync(dir, { withFileTypes: true })) {
        if (sub.isDirectory()) candidates.push(path.join(dir, sub.name, 'scripts', 'search.py'));
      }
    } catch {}
  }

  for (const c of candidates) {
    if (!existsSync(c)) continue;
    const realScript = realpathSync(c);
    if (!realScript.startsWith(realVendor + path.sep)) {
      return { error: `Güvenlik reddi: search.py vendor dizini dışına çıkıyor (symlink/traversal): ${c}` };
    }
    if (path.basename(realScript) !== 'search.py') {
      return { error: `Güvenlik reddi: izinli olmayan betik adı: ${realScript}` };
    }
    return { scriptPath: realScript };
  }
  return { error: `ui-ux-pro-max scripts/search.py bulunamadı (${realVendor})` };
}

/**
 * Yalnızca vendorDir içindeki izinli ui-ux-pro-max/scripts/search.py betiğini
 * salt-okunur `--design-system` kipiyle (ASLA `--persist`, ASLA `shell: true`) çalıştırır.
 */
export function queryUiUxProMax({ vendorDir, query, pythonBin = 'python3', timeoutMs = 15000 } = {}) {
  const cleanQuery = String(query || '').replace(/--persist\b/gi, '').trim();
  if (!cleanQuery) return { available: false, output: null, reason: 'Sorgu boş' };
  const found = findAllowlistedSearchPy(vendorDir);
  if (found.error) return { available: false, output: null, reason: found.error };
  try {
    const stdout = execFileSync(pythonBin, [found.scriptPath, cleanQuery, '--design-system'], {
      encoding: 'utf8',
      timeout: timeoutMs,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false,
    });
    return { available: true, output: stdout.trim(), scriptPath: found.scriptPath };
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { available: false, output: null, reason: `Python yürütülemedi (${pythonBin} bulunamadı)` };
    }
    const detail = (err.stderr || err.message || '').toString().trim().slice(0, 300);
    return { available: false, output: null, reason: `ui-ux-pro-max sorgusu başarısız: ${detail}` };
  }
}

function buildSummaryMarkdown({ archetype, inventory, uiUxProMax }) {
  const lines = [
    '### Ön-Analiz Özeti (salt-okunur)',
    `- Framework: ${inventory.framework}`,
    `- Stil sistemi: ${inventory.styling.join(', ') || 'tespit edilmedi'}`,
    `- Mevcut hareket kütüphaneleri: ${inventory.motionLibs.join(', ') || 'yok'}`,
    `- Sayfalar (${inventory.pages.length}): ${inventory.pages.slice(0, 12).join(', ') || 'yok'}`,
    `- CSS token'ları (${inventory.cssTokens.length}): ${inventory.cssTokens.slice(0, 12).join(', ') || 'yok'}`,
    `- Fontlar (${inventory.fonts.length}): ${inventory.fonts.slice(0, 8).join(', ') || 'tespit edilmedi'}`,
    `- Görsel varlıklar: ${inventory.images.length} dosya`,
    `- Yasal sayfalar (KVKK/gizlilik/şartlar): ${inventory.hasLegalPages ? 'var' : 'eksik'}`,
    `- Analitik: ${inventory.hasAnalytics ? 'var' : 'yok'}`,
  ];
  if (archetype) lines.splice(1, 0, `- Sektör arketipi: ${archetype}`);
  if (uiUxProMax?.available && uiUxProMax.output) {
    lines.push('- ui-ux-pro-max (--design-system, salt-okunur): mevcut');
  } else if (uiUxProMax) {
    lines.push(`- ui-ux-pro-max: kullanılmadı (${uiUxProMax.reason})`);
  }
  return lines.join('\n');
}

/**
 * Ana ajanın direktör brifinden önce çalıştırdığı tam ön-analiz.
 * Müşteri koduna asla dokunmaz; yalnızca izinli salt-okunur tarama ve opsiyonel ui-ux-pro-max sorgusu yapar.
 */
export function runPreflight({ projectRoot, vendorDir = null, archetype = null, query = null, pythonBin = 'python3', timeoutMs = 15000 } = {}) {
  const inventory = scanProjectInventory(projectRoot);
  const q = query || (archetype ? `${archetype} ${inventory.framework}` : null);
  const uiUxProMax = vendorDir && q
    ? queryUiUxProMax({ vendorDir, query: q, pythonBin, timeoutMs })
    : { available: false, output: null, reason: vendorDir ? 'Sorgu verilmedi' : 'Vendor dizini verilmedi' };
  const summaryMarkdown = buildSummaryMarkdown({ archetype, inventory, uiUxProMax });
  return {
    projectRoot: path.resolve(projectRoot),
    archetype,
    inventory,
    uiUxProMax,
    summaryMarkdown,
    generatedAt: new Date().toISOString(),
  };
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const argv = process.argv.slice(2);
  const project = arg('--project', argv);
  if (!project || argv.includes('--help') || argv.includes('-h')) {
    console.error('Kullanım: analyze-tools.mjs --project <kök> [--vendor <dizin>] [--archetype <id>] [--query "…"] [--json]');
    process.exit(64);
  }
  try {
    const report = runPreflight({
      projectRoot: project,
      vendorDir: arg('--vendor', argv) || null,
      archetype: arg('--archetype', argv) || null,
      query: arg('--query', argv) || null,
    });
    if (argv.includes('--json')) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(report.summaryMarkdown);
      if (report.uiUxProMax?.available && report.uiUxProMax.output) {
        console.log(`\n${report.uiUxProMax.output}`);
      }
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
