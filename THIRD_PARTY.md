# Üçüncü taraf kaynaklar ve lisanslar

Aşağıdaki skill'ler **bu pakete dahil değildir** ve yeniden dağıtılmaz. Kurucu, kurulum sırasında her birini kendi GitHub kaynağından, aşağıdaki sabit commit SHA'sından çeker. Ardından `SKILL.md` adını ve içerik özetini (`contentSha256`) doğrular. Her skill'in kullanım koşulları kendi lisansına tabidir.

| Kaynak | Skill'ler | Sabit commit | Lisans |
| --- | --- | --- | --- |
| [vercel-labs/skills](https://github.com/vercel-labs/skills) | find-skills | `97dc068369c333513f644050f39315cb745d73d4` | MIT |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | ui-ux-pro-max | `33026f90ac8b5f9953d8e4c8c33c7c695b072d1e` | MIT |
| [leonxlnx/taste-skill](https://github.com/leonxlnx/taste-skill) | design-taste-frontend | `bada7b70eb0c0f0d59ebfeac5c3022d54646b0eb` | MIT |
| [cursor/plugins](https://github.com/cursor/plugins) | unslop | `6ddd43568b1b1629fa4a51a7e834324e8fae88eb` | MIT (pstack/plugin.json) |
| [obra/superpowers](https://github.com/obra/superpowers) | using-superpowers | `522986dabe61efd8bee711a6ffe30df679cf6195` | MIT |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | impeccable | `e27f603ee6259fd7a7bc1429b9006a1bb3f16bca` | Apache-2.0 |
| [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | gsap-core, gsap-scrolltrigger, gsap-timeline, gsap-performance, gsap-plugins, gsap-utils, gsap-frameworks | `aed9cfd3277740755f6bfc1155c7aa645403b760` | MIT |
| [github/awesome-copilot](https://github.com/github/awesome-copilot) | gsap-framer-scroll-animation | `b90a917abab5938d6769ccc57ac4d4ef5dfc1172` | MIT |
| [Nutlope/hallmark](https://github.com/Nutlope/hallmark) | hallmark | `04977e15f3dfd6ee4b74c887dac3eb52665d6c92` | MIT |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | emil-design-eng, animate, choreograph, animation-performance, interrupt-ui, review-animations | `82d613b20ae1ef6e8c1951232d8f8edabf784f95` | MIT |
| [greensock/gsap-skills](https://github.com/greensock/gsap-skills) | gsap-react | `aed9cfd3277740755f6bfc1155c7aa645403b760` | MIT |

`gsap-react` yalnızca `--with-react` ile kurulur.

## Çalışma zamanı bağımlılıkları

| Paket | Sürüm | Lisans | Kullanım |
| --- | --- | --- | --- |
| [yaml](https://github.com/eemeli/yaml) | 2.9.1 | ISC | SKILL.md ve rol frontmatter ayrıştırma |

## Görev sırasında isteğe bağlı araçlar

Bu araçlar kurulumda yüklenmez. Ana ajan bir görev sırasında gerekirse kullanır ve kullanıcının projesine paket eklemez.

| Araç | Sabitlenmiş sürüm | Lisans | Nerede |
| --- | --- | --- | --- |
| [Playwright](https://github.com/microsoft/playwright) | 1.66.1 | Apache-2.0 | `scripts/capture.mjs --install-tools` → `~/.cache/melih-motion-studio/tools` |
| [Lighthouse](https://github.com/GoogleChrome/lighthouse) | 13.9.0 | Apache-2.0 | `scripts/perf.mjs` → `npx` |
