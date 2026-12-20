import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, statSync, symlinkSync, lstatSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { atomicWriteFile, backupFile, installDirAtomic, cleanupStaleTemps, hashTree, treeDigest, UnsafePathError } from '../src/fsutil.js';
import { readState, writeState } from '../src/state.js';
import { acquireLock, LockedError, LOCK_FILE } from '../src/lock.js';
import { Transaction, recoverJournal } from '../src/journal.js';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'mms-f-'));

test('atomik yazım 0600 modunu korur', async () => {
  const d = tmp();
  const f = path.join(d, 'CLAUDE.md');
  writeFileSync(f, 'eski', { mode: 0o600 });
  await atomicWriteFile(f, 'yeni');
  assert.equal(readFileSync(f, 'utf8'), 'yeni');
  assert.equal(statSync(f).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(d), ['CLAUDE.md']);
});

test('symlink izinli kök içindeyse hedefe yazılır, link korunur', async () => {
  const d = tmp();
  mkdirSync(path.join(d, 'dotfiles'));
  writeFileSync(path.join(d, 'dotfiles', 'CLAUDE.md'), 'a');
  symlinkSync(path.join(d, 'dotfiles', 'CLAUDE.md'), path.join(d, 'link.md'));
  await atomicWriteFile(path.join(d, 'link.md'), 'b', { allowedRoots: [d] });
  assert.ok(lstatSync(path.join(d, 'link.md')).isSymbolicLink());
  assert.equal(readFileSync(path.join(d, 'dotfiles', 'CLAUDE.md'), 'utf8'), 'b');
});

test('izinli kökün dışını gösteren symlink reddedilir', async () => {
  const home = tmp();
  const outside = tmp();
  writeFileSync(path.join(outside, 'x.md'), 'dokunma');
  symlinkSync(path.join(outside, 'x.md'), path.join(home, 'CLAUDE.md'));
  await assert.rejects(atomicWriteFile(path.join(home, 'CLAUDE.md'), 'kötü', { allowedRoots: [home] }), UnsafePathError);
  assert.equal(readFileSync(path.join(outside, 'x.md'), 'utf8'), 'dokunma');
});

test('dışarıyı gösteren üst dizin symlinki reddedilir', async () => {
  const home = tmp();
  const outside = tmp();
  symlinkSync(outside, path.join(home, 'skills'));
  const src = tmp();
  writeFileSync(path.join(src, 'SKILL.md'), 'x');
  await assert.rejects(installDirAtomic(src, path.join(home, 'skills', 'a'), { allowedRoots: [home] }), UnsafePathError);
  assert.deepEqual(readdirSync(outside), []);
});

test('installDirAtomic iç içe dosyaları, modları ve iç symlinkleri korur', async () => {
  const src = tmp();
  mkdirSync(path.join(src, 'references'));
  writeFileSync(path.join(src, 'references', 'a.md'), 'A');
  writeFileSync(path.join(src, 'run.sh'), '#!/bin/sh', { mode: 0o755 });
  symlinkSync('references/a.md', path.join(src, 'alias.md'));
  const dest = path.join(tmp(), 'skills', 'x');
  await installDirAtomic(src, dest);
  assert.equal(readFileSync(path.join(dest, 'references', 'a.md'), 'utf8'), 'A');
  assert.equal(statSync(path.join(dest, 'run.sh')).mode & 0o777, 0o755);
  assert.ok(lstatSync(path.join(dest, 'alias.md')).isSymbolicLink());
  assert.equal(await treeDigest(src), await treeDigest(dest));
  await assert.rejects(installDirAtomic(src, dest), /zaten var/);
});

test('kaynakta dışarıyı gösteren symlink reddedilir ve tmp kalmaz', async () => {
  const src = tmp();
  symlinkSync('/etc/passwd', path.join(src, 'kötü'));
  const parent = tmp();
  await assert.rejects(installDirAtomic(src, path.join(parent, 'x')), UnsafePathError);
  assert.deepEqual(readdirSync(parent), []);
});

test('cleanupStaleTemps kalıntıları siler', async () => {
  const d = tmp();
  mkdirSync(path.join(d, '.x.mms-tmp-123-ab'));
  mkdirSync(path.join(d, 'gerçek'));
  assert.deepEqual(await cleanupStaleTemps(d), ['.x.mms-tmp-123-ab']);
  assert.deepEqual(readdirSync(d), ['gerçek']);
});

test('backupFile kopya üretir', async () => {
  const d = tmp();
  writeFileSync(path.join(d, 'f'), 'içerik', { mode: 0o600 });
  const b = await backupFile(path.join(d, 'f'));
  assert.equal(readFileSync(b, 'utf8'), 'içerik');
  assert.equal(statSync(b).mode & 0o777, 0o600);
  assert.equal(await backupFile(path.join(d, 'yok')), null);
});

test('backupFile backupDir verildiğinde kaynak dizini temiz bırakır', async () => {
  const repo = tmp();
  const backups = path.join(tmp(), 'state-backups');
  const rule = path.join(repo, 'CLAUDE.md');
  writeFileSync(rule, '# kurallar\n', { mode: 0o600 });
  const b = await backupFile(rule, { backupDir: backups });
  assert.ok(b.startsWith(backups + path.sep));
  assert.equal(readFileSync(b, 'utf8'), '# kurallar\n');
  assert.equal(statSync(b).mode & 0o777, 0o600);
  assert.deepEqual(readdirSync(repo), ['CLAUDE.md']);
});

test('hashTree göreli POSIX yolları', async () => {
  const d = tmp();
  mkdirSync(path.join(d, 'a'));
  writeFileSync(path.join(d, 'a', 'b.md'), 'x');
  assert.deepEqual(Object.keys(await hashTree(d)), ['a/b.md']);
});

test('state gidiş-dönüş', async () => {
  const f = path.join(tmp(), 's.json');
  assert.equal(await readState(f), null);
  const s = { schemaVersion: 1, skills: { a: { owner: 'mms' } }, rule: null };
  await writeState(f, s);
  assert.deepEqual(await readState(f), s);
});

test('kilit: ikinci alım başarısız, bırakınca alınabilir', async () => {
  const d = tmp();
  const release = await acquireLock(d);
  await assert.rejects(acquireLock(d), LockedError);
  await release();
  const r2 = await acquireLock(d);
  await r2();
});

test('kilit: ölü pid ile bayat kilit devralınır', async () => {
  const d = tmp();
  writeFileSync(path.join(d, LOCK_FILE), JSON.stringify({ pid: 999999999, startedAt: Date.now() }));
  const r = await acquireLock(d);
  await r();
});

test('rollback oluşturulanı siler, değiştirileni baytı baytına geri yükler', async () => {
  const d = tmp();
  const f = path.join(d, 'AGENTS.md');
  const orig = Buffer.from('özgün\r\nmetin');
  writeFileSync(f, orig);
  const tx = new Transaction(path.join(d, 'j.json'));
  const b = await backupFile(f);
  tx.fileReplaced(f, b);
  await atomicWriteFile(f, 'değişti');
  const newDir = path.join(d, 'skills', 'x');
  tx.created(newDir);
  mkdirSync(newDir, { recursive: true });
  const old = path.join(d, 'eski');
  mkdirSync(old);
  writeFileSync(path.join(old, 'k'), '1');
  tx.movedAside(old, path.join(d, '.eski.aside'));
  const { renameSync } = await import('node:fs');
  renameSync(old, path.join(d, '.eski.aside'));
  mkdirSync(old);
  await tx.rollback();
  assert.ok(readFileSync(f).equals(orig));
  assert.ok(!existsSync(newDir));
  assert.equal(readFileSync(path.join(old, 'k'), 'utf8'), '1');
  assert.ok(!existsSync(path.join(d, 'j.json')));
});

test('yarım kalmış günlük recoverJournal ile geri alınır', async () => {
  const d = tmp();
  const j = path.join(d, 'j.json');
  const tx = new Transaction(j);
  const p = path.join(d, 'yarım');
  tx.created(p);
  mkdirSync(p);
  // süreç burada "ölüyor": commit/rollback yok
  assert.equal(await recoverJournal(j), true);
  assert.ok(!existsSync(p));
  assert.equal(await recoverJournal(j), false);
});
