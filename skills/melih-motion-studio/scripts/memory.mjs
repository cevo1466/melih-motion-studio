#!/usr/bin/env node
// Melih Motion Studio — proje tasarım hafızası. Bağımlılıksız.
// Kullanım: node memory.mjs init --project <kök> [--force-root]
//           node memory.mjs read --project <kök>
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MEMORY_DIR = '.melih-motion-studio';
export const MEMORY_FILES = ['brand-context.md', 'design-system.md', 'motion-system.md', 'design-decisions.md', 'references.md', 'audit-report.md'];
const TEMPLATES = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'templates', 'memory');

export function initMemory(root, { forceRoot = false } = {}) {
  const abs = path.resolve(root);
  if (!existsSync(abs)) throw new Error(`Proje kökü yok: ${abs}`);
  if (!forceRoot && !existsSync(path.join(abs, '.git'))) {
    throw new Error(`${abs} bir git kökü değil. Proje kökünü verin ya da --force-root kullanın.`);
  }
  const dir = path.join(abs, MEMORY_DIR);
  mkdirSync(dir, { recursive: true });
  const created = [];
  const existing = [];
  for (const f of MEMORY_FILES) {
    const dest = path.join(dir, f);
    try {
      writeFileSync(dest, readFileSync(path.join(TEMPLATES, f)), { flag: 'wx' });
      created.push(f);
    } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      existing.push(f);
    }
  }
  return { dir, created, existing };
}

export function readMemory(root) {
  const dir = path.join(path.resolve(root), MEMORY_DIR);
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).sort();
  return files.map((f) => `<!-- ${MEMORY_DIR}/${f} -->\n${readFileSync(path.join(dir, f), 'utf8').trim()}\n`).join('\n');
}

function arg(name, argv) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const [cmd, ...rest] = process.argv.slice(2);
  const project = arg('--project', rest) || process.cwd();
  try {
    if (cmd === 'init') {
      console.log(JSON.stringify(initMemory(project, { forceRoot: rest.includes('--force-root') }), null, 2));
    } else if (cmd === 'read') {
      const out = readMemory(project);
      console.log(out ?? `Hafıza yok: ${path.join(project, MEMORY_DIR)}`);
    } else {
      console.error('Kullanım: memory.mjs <init|read> --project <kök> [--force-root]');
      process.exit(64);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
