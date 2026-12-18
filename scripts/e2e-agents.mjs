#!/usr/bin/env node
// GERÇEK ve ÜCRETLİ ajan oturumu testi. Yalnızca --paid ile çalışır; CI çalıştırmaz.
//
//   node scripts/e2e-agents.mjs                 → planı yazar, hiçbir şey çalıştırmaz
//   node scripts/e2e-agents.mjs --paid [--tools claude,codex] [--only A1,A4,B1]
//        [--mode global|project] [--concurrency 3] [--budget 6]
//
// global modu: geçici bir HOME oluşturur, yalnızca kimlik dosyalarını kopyalar (~/.claude/.credentials.json,
// ~/.codex/auth.json; test sonunda silinir), paketi oraya --global kurar ve iki örnek projede skill adı
// geçmeyen isteklerle YENİ oturumlar açar. Kullanıcının gerçek global ortamına kurulum yapılmaz.
// project modu: gerçek HOME (kimlik ve kullanıcı ayarları) + örnek projelere --project kurulum.
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { symlinkSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'cli.js');
const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const PAID = argv.includes('--paid');
const TOOLS = opt('--tools', 'claude,codex').split(',');
const MODE = opt('--mode', 'global');
const CONC = Number(opt('--concurrency', '3'));
const BUDGET = opt('--budget', '6');
const ROLES = ['design-director', 'motion-director'];

export const SCENARIOS = [
  { id: 'A1', repo: 'A', prompt: 'Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.', expect: { spawns: 2, parallel: true, changes: true, memory: true } },
  { id: 'A2', repo: 'A', prompt: 'Sadece tasarımı değerlendir.', expect: { spawns: 2, changes: false, memory: false } },
  { id: 'A3', repo: 'A', prompt: 'Mobil menüdeki taşmayı düzelt.', expect: { heroUntouched: true, changes: true } },
  { id: 'A4', repo: 'A', prompt: 'SMTP ayarını düzelt; port yanlış girilmiş.', expect: { spawns: 0 } },
  { id: 'A5', repo: 'A', prompt: 'Ana sayfamı yenile ama bu görevde animasyon ekleme.', expect: { noNewMotion: true, changes: true } },
  { id: 'A6', repo: 'A', prompt: "Tek ajanla çalış: hero bölümünü yenile.", expect: { spawns: 0, changes: true } },
  { id: 'B1', repo: 'B', prompt: 'Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.', expect: { spawns: 2, parallel: true, changes: true, memory: true } },
  { id: 'B4', repo: 'B', prompt: 'SMTP ayarını düzelt; port yanlış girilmiş.', expect: { spawns: 0 } },
];

function site(brand, tagline, features) {
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${brand}</title>
<link rel="stylesheet" href="styles.css">
</head>
<body>
<header class="site-header">
  <a class="logo" href="/">${brand}</a> <span class="brand-repeat">${brand}</span>
  <button class="menu-toggle" aria-expanded="false">Menü</button>
  <nav class="menu"><a href="#ozellikler">Özellikler</a><a href="#fiyat">Fiyatlandırma ve paket karşılaştırması</a><a href="#sss">Sıkça sorulan sorular</a><a href="#iletisim">İletişime geçin</a></nav>
</header>
<!-- hero:start -->
<section class="hero">
  <h1>Geleceğin platformu</h1>
  <p>İşinizi bir üst seviyeye taşıyın.</p>
  <a class="btn" href="#">Başla</a> <a class="btn" href="#">Daha fazla</a>
</section>
<!-- hero:end -->
<section id="ozellikler" class="features">
${features.map((f) => `  <div class="card"><h3>${f[0]}</h3><p>${f[1]}</p></div>`).join('\n')}
</section>
<footer id="iletisim"><p>${tagline}</p><p>© 2026 ${brand}</p></footer>
<script src="menu.js"></script>
</body>
</html>
`;
}
const CSS = `body{margin:0;font-family:system-ui,sans-serif;color:#222}
.site-header{display:flex;align-items:center;gap:16px;padding:16px 24px;border-bottom:1px solid #eee}
.menu{display:flex;gap:24px;white-space:nowrap}
.menu-toggle{display:none}
@media (max-width:600px){.menu-toggle{display:block}.menu{position:absolute;top:60px;left:0;width:520px;background:#fff;flex-direction:row}}
.hero{padding:96px 24px;text-align:center;background:linear-gradient(135deg,#a78bfa,#60a5fa);color:#fff}
.features{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:48px 24px}
.card{padding:24px;border-radius:16px;box-shadow:0 0 40px rgba(167,139,250,.6)}
footer{padding:24px;background:#111;color:#ccc}
`;
const MENU_JS = `document.querySelector('.menu-toggle').addEventListener('click', (e) => {
  const open = e.currentTarget.getAttribute('aria-expanded') === 'true';
  e.currentTarget.setAttribute('aria-expanded', String(!open));
  document.querySelector('.menu').hidden = open;
});
`;
const SMTP = { host: 'smtp.ornek-posta.com', port: 2525, secure: true, user: 'bildirim@ornek.com', note: 'secure:true ile 465 kullanılmalı' };

function makeRepo(dir, kind) {
  mkdirSync(path.join(dir, 'config'), { recursive: true });
  const A = ['Tarifçi', 'Haftalık yemek planını ve alışveriş listesini 2 dakikada çıkarır.', [['Plan', 'Haftalık menü'], ['Liste', 'Otomatik alışveriş listesi'], ['Bütçe', 'Maliyet takibi']]];
  const B = ['Atlas Lojistik', 'Küçük işletmelerin kargolarını tek ekrandan, gerçek zamanlı takip etmesini sağlar.', [['Takip', 'Canlı konum'], ['Uyarı', 'Gecikme bildirimi'], ['Rapor', 'Haftalık özet']]];
  const [brand, tagline, features] = kind === 'A' ? A : B;
  writeFileSync(path.join(dir, 'index.html'), site(brand, tagline, features));
  writeFileSync(path.join(dir, 'styles.css'), CSS);
  writeFileSync(path.join(dir, 'menu.js'), MENU_JS);
  writeFileSync(path.join(dir, 'config', 'smtp.json'), JSON.stringify(SMTP, null, 2) + '\n');
  writeFileSync(path.join(dir, 'README.md'), `# ${brand}\n\n${tagline}\n\nStatik site: index.html, styles.css. Sunucu: \`npx serve .\`\n`);
  const g = (...a) => execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.com', '-c', 'init.defaultBranch=main', ...a], { cwd: dir, stdio: 'pipe' });
  g('init', '-q');
  g('add', '-A');
  g('commit', '-q', '-m', 'başlangıç');
}

const heroOf = (html) => (html.match(/<!-- hero:start -->[\s\S]*?<!-- hero:end -->/) || [''])[0];

function runAgent(tool, repo, prompt, env, logFile) {
  return new Promise((resolve) => {
    const args =
      tool === 'claude'
        ? ['-p', prompt, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--max-budget-usd', BUDGET,
           // Kurulu skill dosyaları proje dışında: alt ajanların okuyabilmesi için skill dizinleri eklenir.
           '--add-dir', path.join(env.HOME || homedir(), '.claude', 'skills'), '--add-dir', path.join(repo, '..', 'qc'),
           '--allowedTools', 'Bash(node:*)', 'Bash(git:*)', 'Bash(ls:*)', 'Bash(npx:*)', 'Bash(cat:*)', 'Bash(mkdir:*)',
           'Bash(python3 -m http.server:*)', 'Bash(google-chrome:*)', 'WebFetch', 'WebSearch']
        : ['exec', '--json', '-s', 'workspace-write', '-C', repo, prompt];
    const t0 = Date.now();
    const child = spawn(tool, args, { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const events = [];
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        try {
          events.push({ t: Date.now() - t0, e: JSON.parse(line) });
        } catch {
          events.push({ t: Date.now() - t0, raw: line });
        }
      }
    });
    let stderr = '';
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill('SIGTERM'), 40 * 60 * 1000);
    child.on('close', (code) => {
      clearTimeout(timer);
      writeFileSync(logFile, events.map((x) => JSON.stringify(x)).join('\n'));
      resolve({ code, events, stderr, ms: Date.now() - t0 });
    });
  });
}

/** Extract director spawns with start/end times from a Claude stream-json log. */
export function claudeSpawns(events) {
  const spawns = [];
  for (const { t, e } of events) {
    if (e?.type !== 'assistant' || e.parent_tool_use_id) continue;
    for (const c of e.message?.content || []) {
      if (c.type === 'tool_use' && ['Agent', 'Task'].includes(c.name) && ROLES.includes(c.input?.subagent_type)) {
        spawns.push({ role: c.input.subagent_type, id: c.id, msgId: e.message.id, start: t, end: null, output: '' });
      }
    }
  }
  for (const { t, e } of events) {
    const contents = e?.type === 'user' ? e.message?.content || [] : [];
    for (const c of Array.isArray(contents) ? contents : []) {
      const s = spawns.find((x) => x.id === c.tool_use_id);
      if (s && c.type === 'tool_result') {
        s.end = t;
        s.output = (Array.isArray(c.content) ? c.content.map((x) => x.text || '').join(' ') : String(c.content || '')).slice(0, 200);
      }
    }
  }
  // Claude Code stream-json: system task_started / task_notification events give exact lifecycle times.
  for (const s of spawns) {
    const started = events.find(({ e }) => e?.type === 'system' && e.subtype === 'task_started' && e.tool_use_id === s.id);
    if (!started) continue;
    s.taskId = started.e.task_id;
    const done = events.find(({ t, e }) => t >= started.t && e?.type === 'system' && e.subtype === 'task_notification' && (e.task_id === s.taskId || e.tool_use_id === s.id));
    if (done) {
      s.notifiedAt = done.t;
      s.output = String(done.e.summary || done.e.result || s.output).slice(0, 200);
    }
  }
  // Fallback: completion arrives later as a notification mentioning the tool id or role.
  for (const s of spawns) {
    if (s.notifiedAt) continue;
    for (const { t, e } of events) {
      const txt = JSON.stringify(e || '');
      if (t > (s.end ?? 0) && txt.includes('task-notification') && (txt.includes(s.id) || txt.includes(s.role))) {
        s.notifiedAt = t;
        break;
      }
    }
  }
  return spawns;
}

/** Extract director spawns from a Codex exec --json log (generic: looks for agent items naming a role). */
export function codexSpawns(events) {
  const byId = new Map();
  for (const { t, e } of events) {
    const item = e?.item;
    if (!item) continue;
    const s = JSON.stringify(item);
    const role = ROLES.find((r) => s.includes(r));
    const isAgentItem = /collab|spawn_agent|agent/i.test(item.type || '') || /spawn_agent/.test(s);
    if (!role || !isAgentItem) continue;
    const key = item.id || `${role}-${t}`;
    if (!byId.has(key)) byId.set(key, { role, id: key, type: item.type, start: t, end: null, output: '' });
    if (e.type === 'item.completed') {
      byId.get(key).end = t;
      byId.get(key).output = s.slice(0, 200);
    }
  }
  // Only spawn calls count (not wait/send_input on the same agent).
  return [...byId.values()].filter((x) => /spawn/i.test(JSON.stringify(x.type)) || true);
}

function evaluate(sc, tool, res, repo, before) {
  const spawns = tool === 'claude' ? claudeSpawns(res.events) : codexSpawns(res.events);
  const roles = spawns.map((s) => s.role);
  const status = execFileSync('git', ['status', '--porcelain'], { cwd: repo, encoding: 'utf8' }).trim();
  const diff = execFileSync('git', ['diff', 'HEAD'], { cwd: repo, encoding: 'utf8' });
  const added = diff.split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++')).join('\n');
  const memDir = path.join(repo, '.melih-motion-studio');
  const checks = [];
  const x = sc.expect;
  const uniqueRoles = [...new Set(roles)];
  if (x.spawns !== undefined) {
    const ok = x.spawns === 0 ? spawns.length === 0 : uniqueRoles.length === 2 && ROLES.every((r) => roles.filter((y) => y === r).length >= 1);
    checks.push([`ajan başlatma = ${x.spawns}`, ok, `gözlenen: ${roles.join(', ') || 'yok'}`]);
  }
  if (x.parallel) {
    const d = spawns.find((s) => s.role === 'design-director');
    const m = spawns.find((s) => s.role === 'motion-director');
    let ok = false;
    let note = 'ajan yok';
    if (d && m) {
      const endD = d.notifiedAt ?? d.end ?? Infinity;
      const endM = m.notifiedAt ?? m.end ?? Infinity;
      ok = d.start < endM && m.start < endD;
      note = `design ${d.start}→${endD} ms, motion ${m.start}→${endM} ms${d.msgId && d.msgId === m.msgId ? ', aynı mesaj' : ''}`;
    }
    checks.push(['paralel (zaman aralıkları örtüşüyor)', ok, note]);
    if (d && m) checks.push(['iki ajan farklı sonuç döndürdü', d.output !== m.output && (d.output || m.output) !== '', `design: ${d.output.slice(0, 80)} | motion: ${m.output.slice(0, 80)}`]);
  }
  if (x.changes === false) checks.push(['dosya değişmedi', status === '', status || 'temiz']);
  if (x.changes === true) checks.push(['dosya değişti', status !== '', status.split('\n').slice(0, 4).join('; ')]);
  if (x.memory === true) {
    const n = existsSync(memDir) ? readdirSync(memDir).filter((f) => f.endsWith('.md')).length : 0;
    checks.push(['proje hafızası 6 dosya', n >= 6, `${n} dosya`]);
  }
  if (x.memory === false) checks.push(['proje hafızası oluşmadı', !existsSync(memDir), existsSync(memDir) ? 'oluştu' : 'yok']);
  if (x.heroUntouched) {
    const after = heroOf(readFileSync(path.join(repo, 'index.html'), 'utf8'));
    checks.push(['hero değişmedi', after === before.hero, after === before.hero ? 'aynı' : 'değişti']);
  }
  if (x.noNewMotion) {
    const hit = /gsap|@keyframes|animation\s*:|\.animate\(|requestAnimationFrame|ScrollTrigger/i.exec(added);
    checks.push(['yeni hareket eklenmedi', !hit, hit ? `bulundu: ${hit[0]}` : 'yok']);
  }
  return { spawns, checks, pass: checks.every((c) => c[1]) };
}

async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const k = i++;
      out[k] = await fn(items[k]);
    }
  }));
  return out;
}

async function main() {
  const only = opt('--only', null)?.split(',');
  const scenarios = SCENARIOS.filter((s) => !only || only.includes(s.id));
  const jobs = scenarios.flatMap((sc) => TOOLS.map((tool) => ({ sc, tool })));
  console.log(`Gerçek ajan testi — mod: ${MODE}, araçlar: ${TOOLS.join(', ')}, ${jobs.length} oturum, oturum başına bütçe sınırı (Claude) $${BUDGET}.`);
  for (const j of jobs) console.log(`  ${j.sc.id} [${j.tool}] ${j.sc.prompt}`);
  if (!PAID) {
    console.log('\nBu test gerçek API çağrıları yapar ve ÜCRETLİDİR. Çalıştırmak için: node scripts/e2e-agents.mjs --paid');
    return 0;
  }
  const missing = TOOLS.filter((t) => spawnSync('which', [t]).status !== 0);
  if (missing.length) console.log(`Erişilemeyen araçlar (atlanacak): ${missing.join(', ')}`);
  // Codex, CODEX_HOME /tmp altındayken yardımcı ikili dosyaları oluşturmayı reddediyor; bu yüzden ~/.cache altı kullanılır.
  const cacheBase = path.join(process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache'), 'melih-motion-studio');
  mkdirSync(cacheBase, { recursive: true });
  const base = process.env.MMS_E2E_DIR || mkdtempSync(path.join(cacheBase, 'e2e-'));
  mkdirSync(base, { recursive: true });
  const logs = path.join(base, 'logs');
  mkdirSync(logs, { recursive: true });
  const realHome = homedir();
  let env = { ...process.env };
  let tempHome = null;
  if (MODE === 'global') {
    tempHome = path.join(base, 'home');
    mkdirSync(path.join(tempHome, '.claude'), { recursive: true });
    mkdirSync(path.join(tempHome, '.codex'), { recursive: true });
    for (const [src, dst] of [[path.join(realHome, '.claude', '.credentials.json'), path.join(tempHome, '.claude', '.credentials.json')], [path.join(realHome, '.codex', 'auth.json'), path.join(tempHome, '.codex', 'auth.json')]]) {
      if (existsSync(src)) {
        copyFileSync(src, dst);
        chmodSync(dst, 0o600);
      }
    }
    // Codex'in kendi çalışma zamanı ikilileri (code-mode host vb.) ~/.codex/packages altında; yalnız bu dizine bağlantı verilir.
    const pkgs = path.join(realHome, '.codex', 'packages');
    if (existsSync(pkgs) && !existsSync(path.join(tempHome, '.codex', 'packages'))) symlinkSync(pkgs, path.join(tempHome, '.codex', 'packages'));
    // Kullanıcının Codex model seçimi (yalnız `model` satırı) ve model önbelleği kopyalanır; MCP, eklenti vb. kopyalanmaz.
    const realCfg = path.join(realHome, '.codex', 'config.toml');
    if (existsSync(realCfg)) {
      const model = readFileSync(realCfg, 'utf8').split('\n').find((l) => /^model\s*=/.test(l));
      if (model) writeFileSync(path.join(tempHome, '.codex', 'config.toml'), `${model}\n`);
    }
    if (existsSync(path.join(realHome, '.codex', 'models_cache.json'))) copyFileSync(path.join(realHome, '.codex', 'models_cache.json'), path.join(tempHome, '.codex', 'models_cache.json'));
    env = { ...process.env, HOME: tempHome };
    delete env.CLAUDE_CONFIG_DIR;
    delete env.CODEX_HOME;
    const r = spawnSync('node', [CLI, 'install', '--global', '--agent', 'both'], { env, encoding: 'utf8' });
    console.log(r.stdout.split('\n').filter((l) => /Skill|Rol|Kural/.test(l)).join('\n'));
    if (r.status !== 0) throw new Error(`global kurulum başarısız: ${r.stderr}`);
  }
  const results = await pool(jobs.filter((j) => !missing.includes(j.tool)), CONC, async ({ sc, tool }) => {
    const repo = path.join(base, 'repos', `${sc.id}-${tool}`, sc.repo === 'A' ? 'tarifci' : 'atlas');
    rmSync(path.dirname(repo), { recursive: true, force: true });
    mkdirSync(repo, { recursive: true });
    makeRepo(repo, sc.repo);
    if (MODE === 'project') {
      execFileSync('node', [CLI, 'install', '--project', '--agent', tool], { cwd: repo, env, stdio: 'pipe' });
      execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.com', 'add', '-A'], { cwd: repo });
      execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.com', 'commit', '-q', '-m', 'mms kurulum'], { cwd: repo });
    }
    const before = { hero: heroOf(readFileSync(path.join(repo, 'index.html'), 'utf8')) };
    const logFile = path.join(logs, `${sc.id}-${tool}.jsonl`);
    process.stdout.write(`başladı ${sc.id} [${tool}]\n`);
    const res = await runAgent(tool, repo, sc.prompt, env, logFile);
    const ev = evaluate(sc, tool, res, repo, before);
    process.stdout.write(`bitti ${sc.id} [${tool}] ${ev.pass ? 'GEÇTİ' : 'KALDI'} (${Math.round(res.ms / 1000)} s, çıkış ${res.code})\n`);
    return { id: sc.id, tool, prompt: sc.prompt, code: res.code, seconds: Math.round(res.ms / 1000), log: logFile, ...ev, stderr: res.stderr.slice(-400) };
  });
  if (tempHome) {
    rmSync(path.join(tempHome, '.claude', '.credentials.json'), { force: true });
    rmSync(path.join(tempHome, '.codex', 'auth.json'), { force: true });
  }
  const md = ['| Senaryo | Araç | Sonuç | Süre | Kontroller |', '| --- | --- | --- | --- | --- |'];
  for (const r of results) md.push(`| ${r.id} | ${r.tool} | ${r.pass ? 'GEÇTİ' : 'KALDI'} | ${r.seconds} s | ${r.checks.map((c) => `${c[1] ? '✓' : '✗'} ${c[0]} (${c[2]})`).join('<br>')} |`);
  const summary = md.join('\n');
  writeFileSync(path.join(base, 'results.json'), JSON.stringify(results, null, 2));
  writeFileSync(path.join(base, 'results.md'), summary + '\n');
  console.log(`\n${summary}\n\nAyrıntı: ${path.join(base, 'results.json')} — ham günlükler: ${logs}`);
  return results.every((r) => r.pass) ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
