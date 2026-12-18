#!/usr/bin/env node
// Gerçek GitHub kaynakları ve sabit SHA'larla geçici HOME'a kurulum → doctor → --with-react → uninstall.
// Kullanıcının gerçek ~/.claude ve ~/.codex dizinlerine dokunmaz.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashTree } from '../src/fsutil.js';

const cli = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'cli.js');
const base = process.env.MMS_SMOKE_DIR || mkdtempSync(path.join(tmpdir(), 'mms-smoke-'));
mkdirSync(base, { recursive: true });
const home = path.join(base, 'home');
const env = { PATH: process.env.PATH, HOME: home, MMS_CACHE_DIR: path.join(base, 'git-cache') };
const t0 = Date.now();
const run = (args) => {
  const r = spawnSync('node', [cli, ...args, '--json'], { env, cwd: base, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {}
  return { status: r.status, json, stderr: r.stderr };
};
const fail = (m) => {
  console.error(`network-smoke BAŞARISIZ: ${m}`);
  process.exit(1);
};
const counts = (j) => j.targets.map((t) => `${t.tool} ${t.counts.skills}/${t.counts.agents}`).join(', ');

const a = run(['install', '--global', '--agent', 'both']);
if (a.status !== 0) fail(`install ${a.status} ${a.stderr}`);
console.log(`install: ${counts(a.json)} (${Math.round((Date.now() - t0) / 1000)} s)`);
if (a.json.targets.some((t) => t.counts.skills !== 15 || t.counts.agents !== 2)) fail('15/2 beklendi');

const d = run(['doctor']);
if (d.status !== 0 || !d.json.ok) fail(`doctor: ${JSON.stringify(d.json?.targets?.map((t) => t.problems))}`);
console.log(`doctor: ok (${counts(d.json)})`);

const b = run(['install', '--global', '--agent', 'both', '--with-react']);
if (b.status !== 0) fail(`--with-react ${b.status}`);
console.log(`--with-react: ${counts(b.json)}`);
if (b.json.targets.some((t) => t.counts.skills !== 16)) fail('16 beklendi');

const again = run(['install', '--global', '--agent', 'both', '--with-react']);
if (again.json.plannedOps.length !== 0) fail(`ikinci kurulum değişiklik yaptı: ${again.json.plannedOps.join(', ')}`);
console.log('ikinci kurulum: değişiklik yok');

const u = run(['uninstall', '--global', '--agent', 'both']);
if (u.status !== 0) fail(`uninstall ${u.status} ${JSON.stringify(u.json)}`);
const left = Object.keys(await hashTree(home));
if (left.length) fail(`kaldırma sonrası HOME'da dosya kaldı: ${left.slice(0, 5).join(', ')}`);
console.log(`uninstall: HOME temiz. network-smoke OK (${Math.round((Date.now() - t0) / 1000)} s)`);
if (!process.env.MMS_SMOKE_DIR) rmSync(base, { recursive: true, force: true });
