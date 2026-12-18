# Kurulu skill yolları

Bu dosya kurucu (`melih-motion-studio install`) tarafından araç ve kapsam için yeniden üretilir. Bu metni görüyorsan kurucu bu kopyayı üretmemiştir. Yolları şu sırayla ara:

| Araç | Proje | Kullanıcı |
| --- | --- | --- |
| Claude Code | `.claude/skills/<ad>/SKILL.md` | `~/.claude/skills/<ad>/SKILL.md` (veya `$CLAUDE_CONFIG_DIR/skills`) |
| Codex | `.agents/skills/<ad>/SKILL.md` | `~/.agents/skills/<ad>/SKILL.md` |

Sabitlenmiş kopyalar: `<config>/melih-motion-studio/pinned/<ad>@<ref>/SKILL.md`
