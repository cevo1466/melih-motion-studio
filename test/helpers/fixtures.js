import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { loadManifest } from '../../src/manifest.js';
import { treeDigest } from '../../src/fsutil.js';

const git = (args, cwd) =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'init.defaultBranch=main', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'pipe' });

export const tmp = (prefix = 'mms-') => mkdtempSync(path.join(tmpdir(), prefix));

/**
 * Build local bare git repos mirroring the real manifest layout, then return a manifest
 * pinned to their commits. Options:
 *  - omit: skill name whose files are left out (simulates a missing skill)
 *  - wrongName: skill name whose SKILL.md declares a different name
 *  - version: string mixed into contents (to simulate upstream changes)
 */
export async function makeFixtureSources(dir, { omit, wrongName, version = 'v1' } = {}) {
  const real = loadManifest();
  const manifest = structuredClone(real);
  const groups = [...manifest.sources, ...manifest.optional.react];
  const reposDir = path.join(dir, 'repos');
  const byRepo = new Map();
  for (const g of groups) {
    if (!byRepo.has(g.repo)) byRepo.set(g.repo, []);
    byRepo.get(g.repo).push(g);
  }
  for (const [repo, gs] of byRepo) {
    const work = path.join(dir, 'work', repo.replace('/', '__'));
    rmSync(work, { recursive: true, force: true });
    mkdirSync(work, { recursive: true });
    git(['init', '-q'], work);
    const written = [];
    for (const g of gs) {
      for (const s of g.skills) {
        const variants = s.variants ?? { claude: { path: s.path }, codex: { path: s.path } };
        for (const [tool, v] of Object.entries(variants)) {
          if (s.name === omit) continue;
          const sd = path.join(work, v.path);
          mkdirSync(path.join(sd, 'references'), { recursive: true });
          const name = s.name === wrongName ? `${s.name}-baska` : s.name;
          writeFileSync(
            path.join(sd, 'SKILL.md'),
            `---\nname: ${name}\ndescription: >-\n  ${s.name} fixture (${s.variants ? tool : 'ortak'}) ${version}\n---\n# ${s.name}\nBkz. references/helper.md\n`,
          );
          writeFileSync(path.join(sd, 'references', 'helper.md'), `yardımcı ${s.name} ${version}\n`);
          written.push({ s, v });
        }
      }
    }
    writeFileSync(path.join(work, 'README.md'), repo);
    git(['add', '-A'], work);
    git(['commit', '-q', '-m', 'fixture'], work);
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: work }).toString().trim();
    const bare = path.join(reposDir, `${repo}.git`);
    mkdirSync(path.dirname(bare), { recursive: true });
    rmSync(bare, { recursive: true, force: true });
    git(['clone', '-q', '--bare', work, bare], dir);
    git(['config', 'uploadpack.allowAnySHA1InWant', 'true'], bare);
    git(['config', 'uploadpack.allowFilter', 'true'], bare);
    for (const g of gs) g.ref = sha;
    for (const { v } of written) v.contentSha256 = await treeDigest(path.join(work, v.path));
  }
  // single-path skills keep path/contentSha256 at top level
  for (const g of groups) for (const s of g.skills) if (!s.variants && s.name !== omit) {
    s.contentSha256 = await treeDigest(path.join(dir, 'work', g.repo.replace('/', '__'), s.path));
  }
  const manifestPath = path.join(dir, 'manifest.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return { gitBase: `file://${reposDir}/`, manifest, manifestPath };
}
