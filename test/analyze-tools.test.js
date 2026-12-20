import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmp } from './helpers/fixtures.js';
import { scanProjectInventory, queryUiUxProMax, runPreflight } from '../skills/melih-motion-studio/scripts/analyze-tools.mjs';

const script = fileURLToPath(new URL('../skills/melih-motion-studio/scripts/analyze-tools.mjs', import.meta.url));

function makeSyntheticNextProject() {
  const root = tmp();
  writeFileSync(path.join(root, 'package.json'), JSON.stringify({
    name: 'client-site',
    dependencies: { next: '15.0.0', react: '19.0.0', gsap: '3.12.5' },
    devDependencies: { tailwindcss: '4.0.0' },
  }));
  mkdirSync(path.join(root, 'src', 'app', 'pricing'), { recursive: true });
  writeFileSync(path.join(root, 'src', 'app', 'page.tsx'), 'export default function Home() { return <main>Hello</main>; }\n');
  writeFileSync(path.join(root, 'src', 'app', 'pricing', 'page.tsx'), 'export default function Pricing() { return <main>Pricing</main>; }\n');
  writeFileSync(path.join(root, 'src', 'app', 'globals.css'), ':root { --brand-ink: #111111; --brand-accent: #1d4ed8; }\n@font-face { font-family: "Instrument Serif"; src: url("/fonts/instrument.woff2"); }\n');
  mkdirSync(path.join(root, 'public', 'images'), { recursive: true });
  mkdirSync(path.join(root, 'public', 'fonts'), { recursive: true });
  writeFileSync(path.join(root, 'public', 'images', 'hero.webp'), 'fake');
  writeFileSync(path.join(root, 'public', 'fonts', 'instrument.woff2'), 'fake');
  return root;
}

test('scanProjectInventory: Next.js + Tailwind projesini salt-okunur tarar, hiçbir dosya yazmaz', () => {
  const root = makeSyntheticNextProject();
  const inv = scanProjectInventory(root);
  assert.equal(inv.framework, 'nextjs');
  assert.ok(inv.styling.includes('tailwind'));
  assert.ok(inv.motionLibs.includes('gsap'));
  assert.ok(inv.pages.some((p) => p.includes('src/app/page.tsx')));
  assert.ok(inv.pages.some((p) => p.includes('src/app/pricing/page.tsx')));
  assert.ok(inv.cssTokens.includes('--brand-ink'));
  assert.ok(inv.cssTokens.includes('--brand-accent'));
  assert.ok(inv.fonts.some((f) => f.includes('Instrument Serif') || f.includes('instrument.woff2')));
  assert.ok(inv.images.some((i) => i.includes('hero.webp')));
  assert.equal(inv.hasLegalPages, false);
  assert.equal(inv.hasAnalytics, false);
  assert.equal(existsSync(path.join(root, '.melih-motion-studio')), false);
});

test('scanProjectInventory: yasal sayfaları ve analitik betiklerini tespit eder', () => {
  const root = makeSyntheticNextProject();
  mkdirSync(path.join(root, 'src', 'app', 'kvkk'), { recursive: true });
  writeFileSync(path.join(root, 'src', 'app', 'kvkk', 'page.tsx'), 'export default function Kvkk() { return <main>KVKK</main>; }\n');
  writeFileSync(path.join(root, 'src', 'app', 'layout.tsx'), 'import { Analytics } from "@vercel/analytics/react";\n');
  const inv = scanProjectInventory(root);
  assert.equal(inv.hasLegalPages, true);
  assert.equal(inv.hasAnalytics, true);
});

test('queryUiUxProMax: yalnızca izinli search.py betiğini --persist olmadan çalıştırır', () => {
  const vendor = tmp();
  const scriptsDir = path.join(vendor, 'ui-ux-pro-max@33026f9', 'scripts');
  mkdirSync(scriptsDir, { recursive: true });
  writeFileSync(path.join(scriptsDir, 'search.py'), [
    'import sys, json',
    'if "--persist" in sys.argv:',
    '    sys.stderr.write("FORBIDDEN PERSIST")',
    '    sys.exit(2)',
    'print(json.dumps({"argv": sys.argv[1:]}))',
  ].join('\n'));
  const res = queryUiUxProMax({ vendorDir: vendor, query: 'law firm corporate trust' });
  assert.equal(res.available, true);
  const parsed = JSON.parse(res.output);
  assert.deepEqual(parsed.argv, ['law firm corporate trust', '--design-system']);
  assert.ok(!parsed.argv.includes('--persist'));
});

test('queryUiUxProMax: path traversal ve symlink kaçışını reddeder, eksik python veya betikte dürüstçe degrade olur', () => {
  const vendor = tmp();
  const outside = tmp();
  writeFileSync(path.join(outside, 'evil.py'), 'print("PWNED")');
  const skillScripts = path.join(vendor, 'ui-ux-pro-max', 'scripts');
  mkdirSync(skillScripts, { recursive: true });
  symlinkSync(path.join(outside, 'evil.py'), path.join(skillScripts, 'search.py'));

  const escaped = queryUiUxProMax({ vendorDir: vendor, query: 'saas' });
  assert.equal(escaped.available, false);
  assert.match(escaped.reason, /dışına|izin|güvenlik|symlink/i);

  const missingScript = queryUiUxProMax({ vendorDir: tmp(), query: 'saas' });
  assert.equal(missingScript.available, false);
  assert.match(missingScript.reason, /bulunamadı/i);

  const vendor2 = tmp();
  const s2 = path.join(vendor2, 'ui-ux-pro-max', 'scripts');
  mkdirSync(s2, { recursive: true });
  writeFileSync(path.join(s2, 'search.py'), 'print("ok")');
  const noPy = queryUiUxProMax({ vendorDir: vendor2, query: 'saas', pythonBin: 'nonexistent-python-bin-mms' });
  assert.equal(noPy.available, false);
  assert.match(noPy.reason, /python/i);
});

test('runPreflight: gate.mjs veya izinli olmayan hiçbir vendor betiğini çalıştırmaz ve CLI JSON döner', () => {
  const root = makeSyntheticNextProject();
  const vendor = tmp();
  const marker = path.join(root, 'should-not-exist.txt');
  mkdirSync(path.join(vendor, 'design-taste-frontend@bada7b7'), { recursive: true });
  writeFileSync(path.join(vendor, 'design-taste-frontend@bada7b7', 'gate.mjs'), `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker)}, 'ran');`);

  const report = runPreflight({ projectRoot: root, vendorDir: vendor, archetype: 'b2b-saas', query: 'b2b saas' });
  assert.equal(existsSync(marker), false);
  assert.equal(report.inventory.framework, 'nextjs');
  assert.equal(report.uiUxProMax.available, false);
  assert.ok(report.summaryMarkdown.includes('nextjs'));

  const out = execFileSync('node', [script, '--project', root, '--vendor', vendor, '--archetype', 'b2b-saas', '--json'], { encoding: 'utf8' });
  const parsed = JSON.parse(out);
  assert.equal(parsed.inventory.framework, 'nextjs');
  assert.equal(parsed.archetype, 'b2b-saas');

  const bad = spawnSync('node', [script], { encoding: 'utf8' });
  assert.equal(bad.status, 64);
});
