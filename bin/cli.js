#!/usr/bin/env node
import { homedir } from 'node:os';
import { parseArgs } from 'node:util';
import { formatDoctor, runDoctor } from '../src/doctor.js';
import { packageVersion, runInstall } from '../src/install.js';
import { LockedError } from '../src/lock.js';
import { runUninstall } from '../src/uninstall.js';

const HELP = `melih-motion-studio — Claude Code ve Codex için tasarım + animasyon skill paketi

Kullanım:
  melih-motion-studio <komut> [seçenekler]

Komutlar:
  install     Ana skill, 21 bağımlılık, iki rol ve kalıcı kuralı kurar
  update      Kurulu parçaları bu paket sürümünün sabitlenmiş sürümlerine getirir
  uninstall   Yalnızca kurucunun eklediği ve değiştirilmemiş parçaları kaldırır
  doctor      Her araç için kural, skill ve rolleri ayrı ayrı denetler

Seçenekler:
  --global                Kullanıcı düzeyi (varsayılan): ~/.claude, ~/.codex, ~/.agents/skills
  --project               Bulunulan projenin kökü (en yakın .git): .claude/, .codex/, .agents/skills
  --agent <claude|codex|both>   Hedef araç (varsayılan: both)
  --dry-run               Hedef dosyaları ve değişiklikleri gösterir, hiçbir şey yazmaz
  --no-rules              Kalıcı kuralı yazmaz (yalnızca skill + roller)
  --with-react            React/Next.js için gsap-react'i de kurar (23 skill)
  --json                  Makine tarafından okunabilir çıktı
  -h, --help              Bu yardım
  -v, --version           Sürüm

Örnek:
  npx --yes github:OWNER/melih-motion-studio#v1.0.0 install --global --agent both

Çıkış kodları: 0 başarılı, 1 hata/eksik, 2 çakışma (kural yazılmadı), 64 kullanım hatası, 75 başka işlem sürüyor.`;

function usage(msg) {
  process.stderr.write(`${msg}\n\n${HELP}\n`);
  process.exit(64);
}

function parse(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        global: { type: 'boolean' },
        project: { type: 'boolean' },
        agent: { type: 'string', default: 'both' },
        'dry-run': { type: 'boolean' },
        'no-rules': { type: 'boolean' },
        'with-react': { type: 'boolean' },
        json: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        version: { type: 'boolean', short: 'v' },
      },
    });
  } catch (err) {
    usage(err.message);
  }
  return parsed;
}

function agentsOf(v) {
  if (v === 'both') return ['claude', 'codex'];
  if (v === 'claude' || v === 'codex') return [v];
  usage(`--agent claude, codex veya both olmalı (verilen: ${v})`);
}

function printInstall(r, cmd) {
  const L = [];
  if (r.recovered.length) L.push(`Yarım kalmış önceki işlem geri alındı: ${r.recovered.join(', ')}`);
  if (r.dryRun) {
    L.push('Kuru çalıştırma (--dry-run): hiçbir dosya yazılmadı. Planlanan işlemler:');
    for (const o of r.plannedOps) L.push(`  - ${o}`);
    if (!r.plannedOps.length) L.push('  (değişiklik yok)');
  }
  for (const t of r.targets) {
    const name = t.tool === 'claude' ? 'Claude Code' : 'Codex';
    L.push(`\n[${name}] ${t.scope === 'global' ? 'kullanıcı düzeyi' : 'proje'}`);
    L.push(`  Skill: ${t.counts.skills} (kurulan ${t.skills.installed.length}, güncellenen ${t.skills.upgraded.length}, değişmeyen ${t.skills.unchanged.length}, mevcut-doğrulanmış ${t.skills.foreignIdentical.length}, sabitlenmiş kopya ${t.skills.pinned.length})`);
    L.push(`  Rol: ${t.counts.agents} → ${t.agentsDir}`);
    L.push(`  Kural: ${t.rule.action}${t.rule.file ? ` → ${t.rule.file}` : ''}${t.rule.reason ? ` (${t.rule.reason})` : ''}`);
    for (const b of t.backups) L.push(`  Yedek: ${b}`);
    for (const w of t.warnings) L.push(`  ! ${w}`);
    if (t.skills.missing.length) L.push(`  ! Eksik: ${t.skills.missing.join(', ')}`);
  }
  if (!r.dryRun) {
    L.push(`\n${r.ok ? `${cmd === 'update' ? 'Güncelleme' : 'Kurulum'} tamamlandı.` : 'Kurulum tamamlandı ancak bazı parçalar çakıştı; kural bu araçlar için etkinleştirilmedi.'}`);
    L.push("Kuralın etkinleşmesi için Claude Code / Codex'te yeni bir oturum açın. Açık oturumlar eski talimatları kullanmaya devam eder.");
    L.push('Denetim: melih-motion-studio doctor');
  }
  return L.join('\n');
}

async function main() {
  const { values: v, positionals } = parse(process.argv.slice(2));
  if (v.version) {
    console.log(packageVersion());
    return 0;
  }
  if (v.help || positionals.length === 0) {
    console.log(HELP);
    return positionals.length === 0 && !v.help ? 64 : 0;
  }
  const [cmd, ...extra] = positionals;
  if (extra.length) usage(`Beklenmeyen argüman: ${extra.join(' ')}`);
  if (v.global && v.project) usage('--global ve --project birlikte kullanılamaz');
  const base = {
    scope: v.project ? 'project' : 'global',
    agents: agentsOf(v.agent),
    cwd: process.cwd(),
    env: process.env,
    home: process.env.HOME || homedir(),
  };
  const log = v.json ? () => {} : (m) => process.stderr.write(`  · ${m}\n`);
  if (cmd === 'install' || cmd === 'update') {
    const r = await runInstall({ ...base, mode: cmd, dryRun: !!v['dry-run'], rules: !v['no-rules'], withReact: !!v['with-react'], log });
    console.log(v.json ? JSON.stringify(r, null, 2) : printInstall(r, cmd));
    if (r.dryRun || r.ok) return 0;
    return r.targets.some((t) => t.skills.missing.length) ? 1 : 2;
  }
  if (cmd === 'uninstall') {
    const r = await runUninstall({ ...base, dryRun: !!v['dry-run'] });
    if (v.json) console.log(JSON.stringify(r, null, 2));
    else {
      for (const t of r.targets) {
        console.log(`[${t.tool}] ${t.notInstalled ? 'kurulum kaydı yok, dokunulmadı' : `kaldırılan ${t.removed.length}, korunan ${t.kept.length}, kural: ${t.rule.action}`}`);
        for (const k of t.kept) console.log(`  korundu: ${k}`);
      }
      if (r.dryRun) for (const o of r.plannedOps) console.log(`  - ${o}`);
    }
    return r.ok ? 0 : 2;
  }
  if (cmd === 'doctor') {
    const r = await runDoctor(base);
    console.log(v.json ? JSON.stringify(r, null, 2) : formatDoctor(r));
    return r.ok ? 0 : 1;
  }
  usage(`Bilinmeyen komut: ${cmd}`);
}

// macOS'ta pipe'a yazım asenkrondur; process.exit() bekleyen çıktıyı keser.
// Çıkmadan önce stdout ve stderr'in boşalmasını bekle.
const flush = (stream) => new Promise((resolve) => stream.write('', resolve));
const exitAfterFlush = async (code) => {
  process.exitCode = code;
  await Promise.all([flush(process.stdout), flush(process.stderr)]);
  process.exit(code);
};

main().then(
  (code) => exitAfterFlush(code ?? 0),
  (err) => {
    if (err instanceof LockedError) {
      console.error(err.message);
      return exitAfterFlush(75);
    }
    console.error(`Hata: ${err.message}`);
    return exitAfterFlush(1);
  },
);
