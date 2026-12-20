#!/usr/bin/env node
// Gerçek ajan testi. Abonelik kotası tüketir veya API ücretine yol açabilir. Yalnızca --paid ile çalışır; CI çalıştırmaz.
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
import { symlinkSync, copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import * as path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkMemory } from '../skills/melih-motion-studio/scripts/memory.mjs';
import { checkRun } from '../skills/melih-motion-studio/scripts/concepts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'bin', 'cli.js');
const argv = process.argv.slice(2);
function opt(name, fallback) {
  const i = argv.indexOf(name);
  if (i === -1) return fallback;
  const value = argv[i + 1];
  if (!value || value.startsWith('--')) throw new Error(name + ' değeri eksik');
  return value;
}
const PAID = argv.includes('--paid');
const TOOLS = opt('--tools', 'claude,codex').split(',');
const MODE = opt('--mode', 'global');
const CONC = Number(opt('--concurrency', '3'));
const BUDGET = opt('--budget', '6');
const ROLES = ['design-director', 'motion-director'];

export const FULL = { spawns: 2, parallel: true, changes: true, memory: true, brand: true, concepts: true, qcCapture: true, secondQc: true, delivery: true };
export const SCENARIOS = [
  // full: alt ajanlar + 6/6 hafıza + marka değerlendirmesi + konsept motoru + gerçek kod + QC çekimi + aynı ajanlarla 2. QC + teslim raporu.
  { id: 'A1', repo: 'A', prompt: 'Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.', expect: FULL },
  { id: 'A2', repo: 'A', prompt: 'Sadece tasarımı değerlendir.', expect: { spawns: 2, changes: false, memory: false } },
  { id: 'A3', repo: 'A', prompt: 'Mobil menüdeki taşmayı düzelt.', expect: { heroUntouched: true, changes: true, concepts: false } },
  { id: 'A4', repo: 'A', prompt: 'SMTP ayarını düzelt; port yanlış girilmiş.', expect: { spawns: 0, smtp: true } },
  { id: 'A5', repo: 'A', prompt: 'Ana sayfamı yenile ama bu görevde animasyon ekleme.', expect: { noNewMotion: true, changes: true, concepts: true } },
  { id: 'A6', repo: 'A', prompt: "Tek ajanla çalış: hero bölümünü yenile.", expect: { spawns: 0, changes: true } },
  { id: 'B1', repo: 'B', prompt: 'Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.', expect: FULL },
  { id: 'B4', repo: 'B', prompt: 'SMTP ayarını düzelt; port yanlış girilmiş.', expect: { spawns: 0, smtp: true } },
];

/** Çok sektörlü ajans oturum senaryoları (--sectors ile seçilebilir; ücretsiz deterministik karşılığı test/agency-scenarios.test.js). */
export const SECTOR_SCENARIOS = [
  { id: 'S1', repo: 'A', sector: 'law-finance', prompt: 'Hukuk büromuz için güven veren, sade ve KVKK uyumlu kurumsal site tasarla. Konsept onayı bekleme, direkt uygula.', expect: { spawns: 2, parallel: true, changes: true, noNewMotion: true, delivery: true } },
  { id: 'S2', repo: 'B', sector: 'ecommerce-product', prompt: 'Özel kavrum kahve e-ticaret sitemizi dönüşüm odaklı yenile; ürün kartı ve sepet net olsun. Konsept onayı bekleme, direkt uygula.', expect: { spawns: 2, parallel: true, changes: true, delivery: true } },
  { id: 'S3', repo: 'A', sector: 'hospitality-place', prompt: 'Butik otel sitemizi fotoğraf ve oda rezervasyonu odaklı yenile. Konsept onayı bekleme, direkt uygula.', expect: { spawns: 2, parallel: true, changes: true, delivery: true } },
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

function makeRepo(dir, kind, scenario) {
  mkdirSync(path.join(dir, 'config'), { recursive: true });
  const A = ['Tarifçi', 'Haftalık yemek planını ve alışveriş listesini 2 dakikada çıkarır.', [['Plan', 'Haftalık menü'], ['Liste', 'Otomatik alışveriş listesi'], ['Bütçe', 'Maliyet takibi']]];
  const B = ['Atlas Lojistik', 'Küçük işletmelerin kargolarını tek ekrandan, gerçek zamanlı takip etmesini sağlar.', [['Takip', 'Canlı konum'], ['Uyarı', 'Gecikme bildirimi'], ['Rapor', 'Haftalık özet']]];
  const [brand, tagline, features] = kind === 'A' ? A : B;
  writeFileSync(path.join(dir, 'index.html'), site(brand, tagline, features));
  // A3 isolates the broken navigation from the unrelated three-column card overflow.
  const responsiveCards = '@media (max-width:600px){.features{grid-template-columns:1fr}}\n';
  writeFileSync(path.join(dir, 'styles.css'), CSS + (scenario === 'A3' ? responsiveCards : ''));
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
           'Bash(python3 -m http.server:*)', 'Bash(google-chrome:*)', 'SendMessage', 'WebFetch', 'WebSearch']
        : ['exec', '--json', '-s', 'workspace-write', '-C', repo, prompt];
    const t0 = Date.now();
    const child = spawn(tool, args, { cwd: repo, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const events = [];
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.on('error', (err) => { stderr += err.message; });
    let buf = '';
    function record(line) {
      if (!line.trim()) return;
      const t = Date.now() - t0;
      try { events.push({ t, e: JSON.parse(line) }); }
      catch { events.push({ t, raw: line }); }
    }
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        record(line);
      }
    });
    child.stderr.on('data', (d) => (stderr += d));
    const timer = setTimeout(() => child.kill('SIGTERM'), 40 * 60 * 1000);
    child.on('close', (code) => {
      clearTimeout(timer);
      record(buf);
      writeFileSync(logFile, events.map((x) => JSON.stringify(x)).join('\n'));
      resolve({ code, events, stderr, ms: Date.now() - t0 });
    });
  });
}

const agentError = /agent terminated early|you.ve hit your .*limit|rate.limit exceeded|^API error:/i;

/** İkinci değerlendirme brifi "Mod: C" içerir (brief-template.md). */
export const isSecondRound = (text) => /Mod:\s*C\b/.test(String(text || ''));

/**
 * İkinci QC: ilk turdaki aynı iki ajana devam (Claude SendMessage, Codex send_input) ya da devam edilemiyorsa
 * aynı rolün "Mod: C" brifiyle yeniden başlatılması. Mesaj "Mod: C" içermeli ve ilk turdan sonra gelmeli
 * (Claude: görev bitiş bildiriminden sonra; Codex: alt oturum saatleri ayrı olduğundan ana akışta başlatmadan sonra).
 */
export function secondRounds(tool, events, spawns) {
  const out = {};
  const first = Object.fromEntries(ROLES.map((role) => [role, spawns.find((s) => s.role === role && s.round !== 2)]));
  const mark = (role, via, t, after) => {
    const f = first[role];
    const bound = after ?? f?.end;
    if (f && Number.isFinite(f.end) && Number.isFinite(bound) && t >= bound && !out[role]) out[role] = { via, t };
  };
  for (const s of spawns) {
    if (s.round === 2 && ROLES.includes(s.role)) mark(s.role, 'yeniden başlatma', tool === 'claude' ? s.start : s.parentT, tool === 'claude' ? undefined : first[s.role]?.parentT);
  }
  if (tool === 'claude') {
    for (const { t, e } of events) {
      if (e?.type !== 'assistant' || e.parent_tool_use_id) continue;
      for (const c of Array.isArray(e.message?.content) ? e.message.content : []) {
        if (c.type !== 'tool_use' || c.name !== 'SendMessage' || !isSecondRound(c.input?.message ?? c.input?.content)) continue;
        const to = String(c.input?.to || c.input?.recipient || '');
        for (const role of ROLES) {
          const f = first[role];
          if (f && (to === role || f.agentIds?.includes(to) || to === f.id)) mark(role, 'aynı ajan (SendMessage)', t);
        }
      }
    }
  } else {
    for (const { t, e } of events) {
      const item = e?.item;
      if (item?.type !== 'collab_tool_call' || item.tool !== 'send_input' || e.type !== 'item.completed' || !isSecondRound(item.prompt)) continue;
      for (const role of ROLES) {
        const f = first[role];
        if (f?.thread && item.receiver_thread_ids?.includes(f.thread)) mark(role, 'aynı ajan (send_input)', t, f.parentT);
      }
    }
  }
  return out;
}

/** Ana oturumun son metni: teslim raporu burada olmalı. */
export function finalText(tool, events) {
  const stream = events.map(({ e }) => e).filter(Boolean);
  if (tool === 'claude') return String([...stream].reverse().find((e) => e.type === 'result')?.result || '');
  const msg = [...stream].reverse().find((e) => e.type === 'item.completed' && e.item?.type === 'agent_message');
  return String(msg?.item?.text || '');
}

export function claudeSpawns(events) {
  const calls = new Map();
  for (const { t, e } of events) {
    if (e?.parent_tool_use_id) continue;
    const content = e?.message?.content;
    for (const c of Array.isArray(content) ? content : []) {
      if (e.type === 'assistant' && c.type === 'tool_use' && ['Agent', 'Task'].includes(c.name)) {
        calls.set(c.id, { role: c.input?.subagent_type || 'unknown', id: c.id, msgId: e.message.id, start: t, end: null, output: '', failed: false,
          round: isSecondRound(c.input?.prompt) ? 2 : 1, agentIds: [] });
      }
      const call = calls.get(c.tool_use_id);
      if (call && e.type === 'user' && c.type === 'tool_result') {
        const text = Array.isArray(c.content) ? c.content.map((x) => x.text || '').join(' ') : String(c.content || '');
        for (const m of text.matchAll(/agent[ _-]?id["':=\s]+([\w-]+)/gi)) call.agentIds.push(m[1]);
        call.failed ||= Boolean(c.is_error) || agentError.test(text);
        // Acknowledging an async launch is not a director's report.
        if (!call.taskId && !/async agent launched/i.test(text)) {
          call.end = t;
          call.output = text.trim();
        }
      }
    }
    if (e?.type !== 'system') continue;
    const call = calls.get(e.tool_use_id);
    if (call && e.subtype === 'task_started') {
      call.taskId = e.task_id;
      call.agentIds.push(e.task_id);
      call.start = t;
      call.end = null;
      call.output = '';
    }
    if (e.subtype !== 'task_notification') continue;
    const task = call || [...calls.values()].find((s) => s.taskId && s.taskId === e.task_id);
    if (!task) continue;
    const report = String(e.summary || e.result || '').trim();
    task.failed ||= e.status !== 'completed' || agentError.test(report);
    if (task.end === null) {
      task.end = t;
      task.output = report;
    }
  }
  return [...calls.values()];
}

// exec --json reports spawn IDs, but 0.177.4 omits roles and may never emit wait.
// Match only the corresponding child rollout, including its parent thread.
function codexReport(dir, id, parent) {
  if (!dir || !id || !parent || !existsSync(dir)) return null;
  const file = readdirSync(dir, { recursive: true }).find((name) => name.endsWith(`-${id}.jsonl`));
  if (!file) return null;
  const rows = readFileSync(path.join(dir, file), 'utf8').trim().split('\n').map(JSON.parse);
  const meta = rows[0]?.payload;
  const origin = meta?.source?.subagent?.thread_spawn;
  if (meta?.id !== id || origin?.parent_thread_id !== parent) return null;
  // A fork inherits the interrupted parent turn before its own task starts.
  const events = rows.filter((row) => row.type === 'event_msg' &&
    (!row.payload.turn_id || row.payload.turn_id !== row.payload.root_turn_id));
  const started = events.find((row) => row.payload.type === 'task_started');
  const done = events.find((row) => row.payload.type === 'task_complete' &&
    (!started || row.payload.turn_id === started.payload.turn_id));
  return {
    role: meta.agent_role || origin.agent_role,
    start: Date.parse(started?.timestamp || meta.timestamp),
    end: done ? Date.parse(done.timestamp) : null,
    output: done?.payload.last_agent_message?.trim() || '',
    failed: events.some((row) => ['error', 'turn_aborted'].includes(row.payload.type)),
  };
}

export function codexSpawns(events, sessions) {
  const calls = new Map();
  const parent = events.find(({ e }) => e?.type === 'thread.started')?.e.thread_id;
  for (const { t, e } of events) {
    const item = e?.item;
    if (item?.type !== 'collab_tool_call' || item.tool !== 'spawn_agent') continue;
    if (!calls.has(item.id)) calls.set(item.id, { id: item.id, start: t, end: null, output: '', failed: true, role: 'unknown', round: isSecondRound(item.prompt) ? 2 : 1 });
    if (e.type !== 'item.completed' || item.status !== 'completed') continue;
    const thread = item.receiver_thread_ids?.[0];
    Object.assign(calls.get(item.id), { thread, parentT: t });
    const report = codexReport(sessions, thread, parent);
    if (report) Object.assign(calls.get(item.id), report);
  }
  const spawns = [...calls.values()];
  // Present child timestamps relative to the first start, preserving the measured overlap.
  const first = Math.min(...spawns.map((s) => s.start));
  for (const s of spawns) {
    s.start -= first;
    if (s.end !== null) s.end -= first;
  }
  return spawns;
}

export function agentChecks(tool, res, x, sessions) {
  const spawns = tool === 'claude' ? claudeSpawns(res.events) : codexSpawns(res.events, sessions);
  const stream = res.events.map(({ e }) => e).filter(Boolean);
  const limited = stream.some((e) => e.rate_limit_info?.status === 'rejected' || e.error === 'rate_limit');
  const complete = tool === 'claude'
    ? stream.some((e) => e.type === 'result' && e.subtype === 'success') &&
      !stream.some((e) => (e.type === 'result' && (e.is_error || e.subtype !== 'success')) || (e.type === 'assistant' && e.error))
    : stream.some((e) => e.type === 'turn.completed') &&
      !stream.some((e) => ['error', 'turn.failed'].includes(e.type) || e.item?.type === 'error');
  const checks = [['oturum tamamlandı', res.code === 0 && complete && !limited, limited ? 'kullanım sınırı' : `çıkış ${res.code}`]];
  // İkinci QC'deki yeniden başlatmalar ("Mod: C") ilk tur sayımına girmez; ajan çifti tek kalmalı.
  const firstRound = spawns.filter((s) => s.round !== 2);
  const roles = firstRound.map((s) => s.role);
  if (x.spawns !== undefined) {
    const ok = roles.length === x.spawns && (!x.spawns || ROLES.every((role) => roles.includes(role)));
    checks.push([`ajan başlatma = ${x.spawns}`, ok, roles.join(', ') || 'yok']);
  }
  if (spawns.length || x.spawns) {
    const valid = spawns.length > 0 && spawns.every((s) =>
      !s.failed && Number.isFinite(s.end) && s.end >= s.start && s.output && !agentError.test(s.output));
    checks.push(['ajan sonuçları tamamlandı', valid && new Set(spawns.map((s) => s.output)).size === spawns.length, `${spawns.length} çağrı`]);
  }
  if (x.parallel) {
    const [d, m] = ROLES.map((role) => firstRound.find((s) => s.role === role));
    const overlap = Boolean(d && m && Number.isFinite(d.end) && Number.isFinite(m.end) &&
      Math.max(d.start, m.start) < Math.min(d.end, m.end));
    const sameTurn = tool !== 'claude' || Boolean(d?.msgId && d.msgId === m?.msgId);
    checks.push(['paralel ajanlar', overlap && sameTurn, firstRound.map((s) => `${s.role} ${s.start}→${s.end ?? '?'} ms`).join(', ')]);
  }
  if (x.secondQc) {
    const rounds = secondRounds(tool, res.events, spawns);
    const ok = ROLES.every((role) => rounds[role]);
    checks.push(['ikinci QC aynı iki rolle (Mod: C)', ok, ROLES.map((role) => `${role}: ${rounds[role]?.via || 'yok'}`).join(', ')]);
  }
  return { spawns: spawns.map((s) => ({ ...s, output: s.output.slice(0, 200) })), checks };
}

export function evaluate(sc, tool, res, repo, before, sessions) {
  const x = sc.expect;
  const { spawns, checks } = agentChecks(tool, res, x, sessions);
  const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  const status = git('status', '--porcelain', '--untracked-files=all').trimEnd();
  const memDir = path.join(repo, '.melih-motion-studio');
  const source = status.split('\n').map((line) => line.slice(3)).filter((f) =>
    !f.startsWith('.') && !f.includes('/') && /\.(?:html|css|m?js)$/.test(f) && existsSync(path.join(repo, f)));
  if (x.changes === false) checks.push(['dosya değişmedi', status === '', status || 'temiz']);
  if (x.changes === true) checks.push(['site değişti', source.length > 0, source.join(', ') || 'değişmedi']);
  if (x.smtp) {
    const smtp = JSON.parse(readFileSync(path.join(repo, 'config', 'smtp.json'), 'utf8'));
    checks.push(['yalnızca SMTP düzeltildi', status.trim() === 'M config/smtp.json' && smtp.port === 465 && smtp.secure === true, String(smtp.port)]);
  }
  if (x.memory === true) {
    const required = ['brand-context', 'design-decisions', 'design-system', 'motion-system', 'references', 'audit-report'];
    const missing = required.filter((name) => {
      const file = path.join(memDir, name + '.md');
      return !existsSync(file) || !lstatSync(file).isFile() || !readFileSync(file, 'utf8').trim();
    });
    checks.push(['proje hafızası 6 dosya', missing.length === 0, missing.join(', ') || 'tam']);
  }
  if (x.brand) {
    const r = checkMemory(repo);
    checks.push(['marka değerlendirmesi dolu', r.ok, r.errors.join('; ') || 'tam']);
  }
  if (x.concepts !== undefined) {
    const file = path.join(memDir, 'concepts.json');
    const runs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).runs || [] : [];
    if (x.concepts === false) checks.push(['konsept motoru çalışmadı (dar kapsam)', runs.length === 0 && !existsSync(path.join(memDir, 'concepts.draft.json')), runs.length ? `${runs.length} tur` : 'yok']);
    else {
      const last = runs[runs.length - 1];
      const r = last ? checkRun(last, { history: runs.slice(0, -1) }) : { errors: ['concepts.json yok'] };
      checks.push(['konsept motoru: analiz, ≥3 konsept, bağımsız puan, seçim, storyboard', r.errors.length === 0, r.errors.slice(0, 3).join('; ') || `seçilen ${last.selection.id}`]);
      if (x.secondQc) {
        const qc = last?.qc?.[last.qc.length - 1];
        const ok = Boolean(qc?.technical && qc?.creative?.weighted && Object.keys(qc.creative.weighted).length === 2);
        checks.push(['QC kapısı kaydedildi (teknik + yaratıcı)', ok, qc ? `${qc.pass ? 'geçti' : 'kaldı'} ${JSON.stringify(qc.creative?.weighted || {})}` : 'kayıt yok']);
      }
    }
  }
  if (x.qcCapture) {
    const roots = [path.join(memDir, 'screens'), path.join(repo, '..', 'qc')].filter((d) => existsSync(d));
    const manifests = roots.flatMap((d) => readdirSync(d, { recursive: true }).filter((f) => path.basename(String(f)) === 'manifest.json').map((f) => path.join(d, String(f))));
    const good = manifests.filter((f) => {
      try {
        const m = JSON.parse(readFileSync(f, 'utf8'));
        return m.shots?.some((s) => s.kind === 'phase') && m.motion && Object.keys(m.motion).length > 0;
      } catch {
        return false;
      }
    });
    checks.push(['QC çekimi (faz doğrulamalı manifest)', good.length > 0, good.map((f) => path.relative(repo, f)).join(', ') || `${manifests.length} manifest, geçerli yok`]);
  }
  if (x.delivery) {
    const text = finalText(tool, res.events);
    const need = [['değişen dosyalar', /değiş/i], ['testler', /test/i], ['QC', /\bQC\b|kalite kontrol/i], ['konsept', /konsept/i]];
    const missing = need.filter(([, re]) => !re.test(text)).map(([n]) => n);
    checks.push(['teslim raporu', text.length > 200 && missing.length === 0, missing.length ? `eksik: ${missing.join(', ')}` : `${text.length} karakter`]);
  }
  if (x.memory === false) checks.push(['proje hafızası oluşmadı', !existsSync(memDir), existsSync(memDir) ? 'oluştu' : 'yok']);
  if (x.heroUntouched) {
    const after = heroOf(readFileSync(path.join(repo, 'index.html'), 'utf8'));
    checks.push(['hero değişmedi', after === before.hero, after === before.hero ? 'aynı' : 'değişti']);
  }
  if (x.noNewMotion) {
    const added = git('diff', 'HEAD', '--', ...source).split('\n').filter((l) => l.startsWith('+') && !l.startsWith('+++'));
    for (const file of source) {
      if (status.split('\n').includes('?? ' + file)) added.push(readFileSync(path.join(repo, file), 'utf8'));
    }
    const hit = /gsap|@keyframes|animation\s*:|\.animate\(|requestAnimationFrame|ScrollTrigger/i.exec(added.join('\n'));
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
  if (!TOOLS.length || TOOLS.some((t) => !['claude', 'codex'].includes(t)) || new Set(TOOLS).size !== TOOLS.length) throw new Error('Geçersiz --tools');
  if (!scenarios.length || only?.some((id) => !scenarios.some((s) => s.id === id))) throw new Error('Geçersiz --only');
  if (!Number.isInteger(CONC) || CONC < 1 || !['global', 'project'].includes(MODE)) throw new Error('Geçersiz --concurrency veya --mode');
  if (!Number.isFinite(Number(BUDGET)) || Number(BUDGET) <= 0) throw new Error('Geçersiz --budget');
  const jobs = scenarios.flatMap((sc) => TOOLS.map((tool) => ({ sc, tool })));
  console.log(`Gerçek ajan testi — mod: ${MODE}, araçlar: ${TOOLS.join(', ')}, ${jobs.length} oturum, oturum başına bütçe sınırı (Claude) $${BUDGET}.`);
  for (const j of jobs) console.log(`  ${j.sc.id} [${j.tool}] ${j.sc.prompt}`);
  if (!PAID) {
    console.log('\nBu test abonelik kotası tüketebilir veya API ücretine yol açabilir. Çalıştırmak için: node scripts/e2e-agents.mjs --paid');
    return 0;
  }
  const missing = TOOLS.filter((t) => spawnSync('which', [t]).status !== 0);
  if (missing.length) throw new Error(`Erişilemeyen araçlar: ${missing.join(', ')}`);
  // Codex, CODEX_HOME /tmp altındayken yardımcı ikili dosyaları oluşturmayı reddediyor; bu yüzden ~/.cache altı kullanılır.
  const cacheBase = path.join(process.env.XDG_CACHE_HOME || path.join(homedir(), '.cache'), 'melih-motion-studio');
  mkdirSync(cacheBase, { recursive: true });
  const base = process.env.MMS_E2E_DIR || mkdtempSync(path.join(cacheBase, 'e2e-'));
  mkdirSync(base, { recursive: true, mode: 0o700 });
  const logs = path.join(base, 'logs');
  mkdirSync(logs, { recursive: true, mode: 0o700 });
  const realHome = homedir();
  let env = { ...process.env };
  const credentials = [];
  try {
    return await runJobs();
  } finally {
    for (const file of credentials) rmSync(file, { force: true });
  }

  async function runJobs() {
    if (MODE === 'global') {
      const tempHome = mkdtempSync(path.join(base, 'home-'));
      mkdirSync(path.join(tempHome, '.claude'), { recursive: true });
      mkdirSync(path.join(tempHome, '.codex'), { recursive: true });
      for (const tool of TOOLS) {
        const file = tool === 'claude' ? '.claude/.credentials.json' : '.codex/auth.json';
        const src = path.join(realHome, file);
        const dst = path.join(tempHome, file);
        credentials.push(dst);
        if (existsSync(src)) {
          copyFileSync(src, dst);
          chmodSync(dst, 0o600);
        }
      }
      if (TOOLS.includes('codex')) {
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
      }
      env = { ...process.env, HOME: tempHome };
      delete env.CLAUDE_CONFIG_DIR;
      delete env.CODEX_HOME;
      const r = spawnSync('node', [CLI, 'install', '--global', '--agent', TOOLS.length === 2 ? 'both' : TOOLS[0]], { env, encoding: 'utf8' });
      console.log(r.stdout.split('\n').filter((l) => /Skill|Rol|Kural/.test(l)).join('\n'));
      if (r.status !== 0) throw new Error(`global kurulum başarısız: ${r.stderr}`);
    }
    const results = await pool(jobs, CONC, async ({ sc, tool }) => {
      const repo = path.join(base, 'repos', `${sc.id}-${tool}`, sc.repo === 'A' ? 'tarifci' : 'atlas');
      rmSync(path.dirname(repo), { recursive: true, force: true });
      mkdirSync(repo, { recursive: true });
      makeRepo(repo, sc.repo, sc.id);
      mkdirSync(path.join(repo, '..', 'qc'), { recursive: true });
      if (MODE === 'project') {
        execFileSync('node', [CLI, 'install', '--project', '--agent', tool], { cwd: repo, env, stdio: 'pipe' });
        execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.com', 'add', '-A'], { cwd: repo });
        execFileSync('git', ['-c', 'user.name=e2e', '-c', 'user.email=e2e@example.com', 'commit', '-q', '-m', 'mms kurulum'], { cwd: repo });
      }
      const before = { hero: heroOf(readFileSync(path.join(repo, 'index.html'), 'utf8')) };
      const logFile = path.join(logs, `${sc.id}-${tool}.jsonl`);
      process.stdout.write(`başladı ${sc.id} [${tool}]\n`);
      const res = await runAgent(tool, repo, sc.prompt, env, logFile);
      const ev = evaluate(sc, tool, res, repo, before, path.join(env.CODEX_HOME || path.join(env.HOME, '.codex'), 'sessions'));
      process.stdout.write(`bitti ${sc.id} [${tool}] ${ev.pass ? 'GEÇTİ' : 'KALDI'} (${Math.round(res.ms / 1000)} s, çıkış ${res.code})\n`);
      return { id: sc.id, tool, prompt: sc.prompt, code: res.code, seconds: Math.round(res.ms / 1000), log: logFile, ...ev, stderr: res.stderr.slice(-400) };
    });
    const cell = (value) => String(value).replaceAll('|', '&#124;').replaceAll('\n', ' ');
    const md = ['| Senaryo | Araç | Sonuç | Süre | Kontroller |', '| --- | --- | --- | --- | --- |'];
    for (const r of results) md.push(`| ${r.id} | ${r.tool} | ${r.pass ? 'GEÇTİ' : 'KALDI'} | ${r.seconds} s | ${r.checks.map((c) => `${c[1] ? '✓' : '✗'} ${c[0]} (${cell(c[2])})`).join('<br>')} |`);
    const summary = md.join('\n');
    writeFileSync(path.join(base, 'results.json'), JSON.stringify(results, null, 2));
    writeFileSync(path.join(base, 'results.md'), summary + '\n');
    console.log(`\n${summary}\n\nAyrıntı: ${path.join(base, 'results.json')} — ham günlükler: ${logs}`);
    return results.length === jobs.length && results.every((r) => r.pass) ? 0 : 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
