# Doğrulanan sürümler ve belgeler

Doğrulama tarihi: **2026-12-20** (v2.0 Ajans Tasarım İşletim Sistemi güncellemesi).

## Yerel araç sürümleri (geliştirme ve test makinesi)

| Araç | Sürüm |
| --- | --- |
| Node.js | v24.22.3 |
| npm | 11.19.1 |
| git | 2.43.0 |
| Claude Code | 2.1.352 |
| Codex CLI | 0.177.4 (geçici npm kurulumu). İlk denenen 0.166.0 kurulumunda yardımcı ikili dosya eksikti. |
| vercel-labs/skills CLI (`skills` npm) | 1.11.0. Yalnızca referans: kurucu kendi git çekicisini kullanır, çünkü SHA sabitleme, içerik özeti, sahiplik takibi ve `--dry-run` gerekiyor. |
| yaml (çalışma zamanı) | 2.9.1 |
| Playwright (görev aracı) | 1.66.1 |
| Lighthouse (görev aracı) | 13.9.0 |

## Doğrulanan kurallar ve kaynakları

| Konu | Karar | Kaynak |
| --- | --- | --- |
| Agent Skills biçimi | Dizin + `SKILL.md`. YAML frontmatter'da `name` (en fazla 64 karakter; küçük harf, rakam, tire) ve `description` (en fazla 1024 karakter) zorunlu. | https://agentskills.io/specification |
| Claude Code skill yolları | `~/.claude/skills/<ad>/SKILL.md` (veya `$CLAUDE_CONFIG_DIR/skills`). Proje: `.claude/skills/`. | https://code.claude.com/docs/en/skills |
| Claude Code alt ajanları | `~/.claude/agents/*.md`. Proje: `.claude/agents/`. Frontmatter: `name`, `description`, `tools` (virgüllü liste). Alt ajanlar başka alt ajan başlatamaz. | https://code.claude.com/docs/en/sub-agents |
| Claude Code talimat dosyası | `~/.claude/CLAUDE.md`. Proje: `CLAUDE.md` veya `.claude/CLAUDE.md`. AGENTS.md için `@AGENTS.md` içe aktarması önerilir. | https://code.claude.com/docs/en/memory |
| Codex skill yolları | Kullanıcı: `$HOME/.agents/skills`. Repo: `.agents/skills`. Bazı sayfalarda geçen `~/.codex/skills` eski yol olarak not edildi. | https://developers.openai.com/codex/skills |
| Codex özel alt ajanları | `~/.codex/agents/*.toml` (veya `$CODEX_HOME/agents`). Proje: `.codex/agents/`. Zorunlu alanlar: `name`, `description`, `developer_instructions`. İsteğe bağlı: `sandbox_mode`. Codex alt ajanları yalnızca açıkça istenince başlatır. | https://developers.openai.com/codex/subagents |
| Codex talimat dosyası | `$CODEX_HOME/AGENTS.md`. Aynı dizinde dolu bir `AGENTS.override.md` varsa öncelik ondadır. | https://developers.openai.com/codex/guides/agents-md |
| Antigravity (Gemini CLI) | Global kural: `~/.gemini/GEMINI.md` (`GEMINI_HOME` destekli); proje kuralı: `./GEMINI.md`. Ortak skill dizini: `~/.agents/skills/` (proje: `.agents/skills/`). Statik `.claude/agents/*.md` veya `.codex/agents/*.toml` rol dosyalarını otomatik yüklemez (`nativeRoleFiles: false`); çalışma zamanında `invoke_subagent(TypeName: "research")` ile paralel alt ajan başlatır (`runtimeSubagents: true`). | Yerel `agy` ortamı + `antigravity-guide` |
| Özel Vendor Kütüphanesi | 21 (+1) üçüncü parti skill üst skill dizinine değil `~/.local/share/melih-motion-studio/vendor/` (veya `MMS_VENDOR_DIR`) altına tek kopya olarak kurulur. Üst dizinde yalnızca `melih-motion-studio` görünür; üçüncü parti `hooks:` blokları izole kalır. | `src/targets.js`, `src/install.js` |
| Codex non-interactive | `codex exec --json -s workspace-write -C <dizin> "<istek>"`. `-s` değerleri: `read-only`, `workspace-write`, `danger-full-access`. `--full-auto` kullanılmaz. | Yerel `codex exec --help` (0.166.0) |
| GitHub'dan npx | `npx --yes github:OWNER/REPO#etiket <komut>`. Tek `bin` girişi varsayılan komuttur. Lifecycle script kullanılmaz. | https://docs.npmjs.com/cli/commands/npx |

## Kaynak skill'lerin konumları (sabit commit'lerde)

| Skill | Yol |
| --- | --- |
| design-taste-frontend | `leonxlnx/taste-skill`: `skills/taste-skill` (dizin adı farklı; kurulan ad `design-taste-frontend`, boyut yaklaşık 122 MB) |
| unslop | `cursor/plugins`: `pstack/skills/unslop` |
| ui-ux-pro-max | `nextlevelbuilder/ui-ux-pro-max-skill`: `.claude/skills/ui-ux-pro-max` |
| impeccable | Claude için `.claude/skills/impeccable`, Codex için `.agents/skills/impeccable` (araca özgü varyantlar) |
| hallmark | `Nutlope/hallmark`: `skills/hallmark` (yaklaşık 7 MB; açıklaması gereği mevcut bir tasarıma yalnızca adıyla istenince uygulanır) |
| emil-design-eng, animate, choreograph, animation-performance, interrupt-ui, review-animations | `emilkowalski/skills`: `skills/<ad>`. Depodaki 23 skill'den web tasarımı ve hareketle doğrudan ilgili olan 6'sı seçildi; Swift, Expo ve Sonner'a özgü olanlar alınmadı. |

Diğer skill'ler `skills/<ad>` yolundadır. Tam liste: `skills.manifest.json`.
