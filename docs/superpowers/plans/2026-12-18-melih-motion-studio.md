# Melih Motion Studio — Uygulama Planı

> **Ajan olarak uygulayacaklar için:** ZORUNLU ALT SKILL: Bu planı görev görev uygulamak için superpowers:subagent-driven-development veya superpowers:executing-plans kullan. Adımlar takip için onay kutusu (`- [ ]`) biçimindedir.

**Amaç:** Claude Code ve Codex CLI için kullanıcı ya da proje düzeyinde tek komutla kurulan bir `melih-motion-studio` Agent Skill paketi yazmak. Paket ana skill'i, 14 sabitlenmiş bağımlılığı, iki rolü (design-director, motion-director) ve kalıcı tetikleme kuralını birlikte kursun. update, uninstall ve doctor komutları da olsun.

**Mimari:** Bağımlılığı olmayan bir Node.js ESM CLI (`bin/cli.js`) yazılacak. CLI manifestteki her kaynağı sistem `git`'i ile sabit SHA'dan sparse olarak çeker, `SKILL.md` içindeki adı doğrular ve skill'i her aracın skill dizinine atomik olarak kopyalar. Rolleri tek kaynaktan (`roles/*.md`) Claude `.md` ve Codex `.toml` biçimine dönüştürür. Bunların hepsi doğrulandıktan sonra yönetilen kural bloğunu etkin talimat dosyasına ekler. Sahiplik ve bütünlük, araç başına bir state dosyasında SHA-256 ile tutulur. Akış ekran görüntüsündeki (2026-12-18_11-16.png) yapıyı izler: Melih Motion Studio → Ana Ajan → paralel olarak [Tasarım Direktörü → UI/UX ve tasarım denetimi] ile [Animasyon Direktörü → Animasyon ve sahne tasarımı] → Kodlama ve entegrasyon (yalnızca ana ajan) → Tarayıcı ve performans testleri.

**Teknoloji:** Node ≥ 20 (yerelde v24.22.3), `node:test`, sistem `git` ≥ 2.25 (yerelde 2.43.0), npm runtime bağımlılığı yok. Hedef araçlar: Claude Code 2.1.352 ve codex-cli 0.166.0.

**Spec:** `melih-motion-studio-prompt.md` ve akış şeması `2026-12-18_11-16.png`. Spec yayınlanacak repoya kopyalanmaz. Uygulayan kişi spec'i bu yoldan okur.

**Çalışma dizini:** `melih-motion-studio/`. Mevcut klasör ne boş bir repo ne de bir proje, ama kullanıcı dosyalarını barındırıyor. Bu yüzden çalışma ayrı bir alt klasörde yapılır ve orada `git init` çalıştırılır. Plan, Task 0'da `docs/superpowers/plans/2026-12-18-melih-motion-studio.md` yoluna kopyalanır.

## Global Kısıtlar

- Zorunlu skill'ler (repo → gerçek ad): vercel-labs/skills → find-skills · nextlevelbuilder/ui-ux-pro-max-skill → ui-ux-pro-max · leonxlnx/taste-skill → design-taste-frontend · cursor/plugins → unslop · obra/superpowers → using-superpowers · pbakaus/impeccable → impeccable · greensock/gsap-skills → gsap-core, gsap-scrolltrigger, gsap-timeline, gsap-performance, gsap-plugins, gsap-utils, gsap-frameworks · github/awesome-copilot → gsap-framer-scroll-animation. Toplam tam olarak 14.
- `--with-react` seçeneği greensock/gsap-skills içinden yalnızca `gsap-react`'i ekler. Zorunlu sayı 14 olarak kalır.
- Beklenen sayılar araç başınadır: 15 benzersiz skill (ana skill + 14) ve 2 rol. `--with-react` ile 16 skill.
- Bir ad kaynakta bulunmazsa kurulum hata verir. Sessizce alternatif seçilmez.
- Hedef komut biçimi: `npx --yes github:OWNER/melih-motion-studio#v1.0.0 install --global --agent both`. OWNER ve etiket yalnızca örnektir.
- `package.json` içinde tek bir `bin` girişi olur: `melih-motion-studio`. `postinstall`, `prepare` veya `install` script'i olmaz. npm'de yayın gerekmez.
- Kurulum kullanıcı projelerine GSAP, Motion veya Three.js eklemez. Kurulum veya güncelleme sırasında hiçbir ajan çalıştırılmaz.
- Kural şablonu `templates/default-workflow.md` dosyasındadır. İçeriği spec'teki bloğun **birebir** kopyasıdır (begin ve end işaretçileri dahil). Tek yer tutucusu `{{SKILL_MD_PATH}}`'dir.
- Varsayılan dosyalar:
  - Claude global: `${CLAUDE_CONFIG_DIR:-~/.claude}/CLAUDE.md`.
  - Codex global: `${CODEX_HOME:-~/.codex}/AGENTS.md`. Aynı dizinde dolu bir `AGENTS.override.md` varsa etkin dosya odur.
  - Yeni override dosyası oluşturulmaz.
- Global kurulum proje dosyalarına dokunmaz. Bir aracın seçilmesi diğer aracın dosyalarına yazma yetkisi vermez.
- Global yollar mutlaktır ve npx önbelleğine işaret etmez. Proje yolları proje köküne görelidir.
- Kullanıcının gerçek `~/.claude` ve `~/.codex` dizinlerine test kurulumu yapılmaz. Tüm testler geçici bir `HOME` veya bir proje kapsamı kullanır.
- Push, etiket yayınlama ve `npm publish` yapılmaz. Yalnızca yerel commit yapılır.
- Dokümantasyon ve kullanıcıya görünen CLI çıktısı Türkçedir. Kod tanımlayıcıları İngilizcedir. Kendi kodun lisansı MIT'tir. Üçüncü taraf kodu pakete konmaz, kaynağından çekilir.

## Review Focus

1. **Aynı adlı yabancı skill zaten var.** Bu kullanıcının gerçek ortamında `find-skills`, `gsap-core` ve `design-taste-frontend` zaten kurulu. Beklenen davranış: kurucu bunları ezmez ve `foreign` olarak raporlar. Geçerli bir `name` taşıyorlarsa kural etkinleşmeyi engellemezler. Ana skill veya rol adı yabancı bir dosyayla çakışırsa kural etkinleşmez. Test Task 7'de.
2. **Talimat dosyasının özel biçimi.** Dosya CRLF satır sonu kullanabilir, son satırı newline'sız bitebilir, izni `0600` olabilir ya da bir symlink olabilir. Beklenen davranış: baytlar ve izinler korunur, symlink hedefine yazılır, link bozulmaz. Uninstall sonrası dosya ilk haline bayt düzeyinde eşit olur. Test Task 2 ve Task 8'de.
3. **Kurulum yarıda kesilir.** Örneğin ağ hatası ya da eksik bir ad. Beklenen davranış: kural yazılmaz, yarım skill dizini kalmaz, yeniden çalıştırınca kurulum tamamlanır. Test Task 7'de.
4. **Codex `AGENTS.override.md` ilk kurulumdan sonra oluşur.** Beklenen davranış: blok yeni etkin dosyaya taşınır, eski blok değişmemişse kaldırılır, blok çoğalmaz. Boş override dosyası yok sayılır. Test Task 8'de.
5. **Proje yolu boşluk ve Türkçe karakter içerir** (örneğin `tasarım skilli/`) ve komut bir alt dizinden çalıştırılır. Beklenen davranış: kök git köküne çözülür ve göreli yollar doğru çıkar. Test Task 1 ve Task 9'da.

---

## Dosya Yapısı

```
melih-motion-studio/
  package.json            # tek bin, engines node>=20, files listesi, test script'leri
  bin/cli.js              # argüman ayrıştırma, komut yönlendirme, çıkış kodları
  src/targets.js          # araç ve kapsama göre dizinler, etkin kural dosyası
  src/rules.js            # blok üretimi, analizi, ekleme ve çıkarma (saf fonksiyonlar)
  src/fsutil.js           # sha256, atomik yazma, yedek, atomik dizin kurulumu
  src/frontmatter.js      # SKILL.md / rol frontmatter ayrıştırma
  src/manifest.js         # manifest yükleme, doğrulama, seçim
  src/fetch.js            # sabit SHA'dan sparse git çekme ve ad doğrulama
  src/agents.js           # rol kaynağı → Claude .md / Codex .toml
  src/state.js            # araç başına sahiplik/bütünlük kaydı
  src/install.js          # plan + uygulama (install ve update ortak çekirdek)
  src/uninstall.js
  src/doctor.js
  skills.manifest.json    # 14 zorunlu skill + opsiyonel react, sabit SHA ve lisans
  skills/melih-motion-studio/SKILL.md
  skills/melih-motion-studio/references/{workflow.md,brief-template.md,scope-rules.md,motion-engineering.md,merge-and-delivery.md}
  roles/design-director.md, roles/motion-director.md   # tek rol kaynağı
  templates/default-workflow.md                        # birebir kural bloğu
  templates/installed-paths.md                         # kurulumda çözülmüş yollar
  test/*.test.js, test/helpers/fixtures.js
  scripts/smoke-network.mjs, scripts/e2e-agents.mjs, scripts/pack-test.mjs
  README.md, THIRD_PARTY.md, LICENSE, docs/VERSIONS.md
  .github/workflows/ci.yml
```

---

### Task 0: İskelet, sürüm araştırması ve sabitlenmiş manifest

**Dosyalar:**
- Oluştur: `package.json`, `.gitignore`, `docs/VERSIONS.md`, `skills.manifest.json`, `src/frontmatter.js`, `src/manifest.js`, `test/manifest.test.js`

**Arayüzler:**
- Üretir: `parseFrontmatter(text: string) → {data: Record<string,string>, body: string}`. Frontmatter yoksa hata fırlatır.
- Üretir: `loadManifest(path?: string) → Manifest`. Yol önceliği: argüman, sonra `MMS_MANIFEST` (yalnızca testler için), sonra paket kökündeki `skills.manifest.json`.
- Üretir: `validateManifest(m) → string[]`. Dönen dizi hataları içerir. Boş dizi geçerli demektir.
- Üretir: `selectSkills(m, {withReact: boolean}) → SkillSpec[]`. `SkillSpec = {name, repo, ref, path, license}`.
- Manifest şeması: `{schemaVersion:1, sources:[{repo, ref, license, skills:[{name, path}]}], optional:{react:[{repo, ref, license, skills:[{name:"gsap-react", path}]}]}, roles:["design-director","motion-director"]}`.

- [ ] **Adım 1: Klasörü kur.** `mkdir melih-motion-studio && cd melih-motion-studio && git init`. Bu planı `docs/superpowers/plans/2026-12-18-melih-motion-studio.md` yoluna kopyala.
- [ ] **Adım 2: Resmî belgelerden doğrula ve sonuçları `docs/VERSIONS.md`'ye kaydet.** Her kalem için URL ve 2026-12-18 erişim tarihi yaz.
  - Codex subagent TOML alanları (`name`, `description`, `developer_instructions`, `sandbox_mode`). Kaynak: developers.openai.com/codex/subagents.
  - Codex skill yolları (`~/.agents/skills` ve `.agents/skills`). Kaynak: developers.openai.com/codex/skills. Legacy `~/.codex/skills` yolunun 0.166'da hâlâ okunup okunmadığını da kaydet.
  - Claude Code subagent frontmatter'ı (`name`, `description`, `tools`) ve skill yolları (`~/.claude/skills`, `.claude/skills`).
  - Claude'un `AGENTS.md` okuma davranışı ve `@AGENTS.md` import'u.
  - Agent Skills frontmatter kuralları: `name` en fazla 64 karakter, küçük harf ve tire. `description` en fazla 1024 karakter.
  - vercel-labs/skills CLI sürümü (`npm view skills version` → 1.11.0). Bu sürüm yalnızca referans olarak kaydedilir. Kurucu kendi git çekicisini kullanır, çünkü SHA sabitleme, sahiplik takibi ve dry-run gerekiyor.
  - Yerel sürümler: node, npm, git, claude, codex.
- [ ] **Adım 3: Her kaynağın SHA'sını ve yolunu bul.**
  - Her repo için `git ls-remote https://github.com/<repo> HEAD` ile 40 karakterlik SHA'yı al.
  - Repoyu scratchpad'e `--filter=blob:none --sparse` ile klonla ve `SKILL.md` dosyalarını bul.
  - Her dosyanın frontmatter'daki `name` değeri tablodaki adla birebir eşleşmeli.
  - Repo lisansını kaydet.
  - Bir ad bulunamazsa dur ve kullanıcıya raporla. Alternatif seçme.
- [ ] **Adım 4: Başarısız testleri yaz** (`test/manifest.test.js`):
  - `validateManifest(loadManifest())` boş dizi döner.
  - `selectSkills(m,{withReact:false}).length === 14`.
  - `selectSkills(m,{withReact:true}).length === 15` ve sonuç `gsap-react`'i içerir.
  - Her `ref` `/^[0-9a-f]{40}$/` ile eşleşir.
  - Adlar benzersizdir ve spec'teki 14 adla küme olarak eşittir. Liste testte sabit olarak yazılır.
  - `parseFrontmatter("---\nname: x\ndescription: y\n---\nbody")` → `data.name === "x"`.
  - Frontmatter'sız metin hata fırlatır.
- [ ] **Adım 5: `npm test` çalıştır.** Beklenen: FAIL (modül yok).
- [ ] **Adım 6: Uygula.**
  - `package.json`: `"type":"module"`, `"bin":{"melih-motion-studio":"bin/cli.js"}`, `"engines":{"node":">=20"}`, `"files":["bin","src","skills","roles","templates","skills.manifest.json","README.md","THIRD_PARTY.md","LICENSE"]`, `"scripts":{"test":"node --test test/"}`. Lifecycle script olmaz.
  - `frontmatter.js` yalnızca `key: value` satırlarını ve tırnaklı değerleri destekler. Dış bağımlılık kullanmaz.
- [ ] **Adım 7: `npm test` çalıştır.** Beklenen: PASS.
- [ ] **Adım 8: Commit.** `git commit -m "feat: sabitlenmiş skill manifesti ve sürüm kaydı"`

### Task 1: Hedef dizinlerin çözümü

**Dosyalar:** Oluştur: `src/targets.js`, `test/targets.test.js`

**Arayüzler:**
- Üretir: `findProjectRoot(cwd: string) → string`. Yukarı doğru `.git` arar. Bulamazsa `cwd` döner.
- Üretir: `resolveTargets({scope:'global'|'project', agents:Array<'claude'|'codex'>, cwd, env, home}) → Target[]`.
  - `Target = {tool, scope, projectRoot|null, configRoot, skillsDir, agentsDir, agentExt:'.md'|'.toml', ruleFile, stateFile, skillMdPath}`.
  - `skillMdPath` kural bloğuna girecek yoldur. Global kapsamda mutlak, projede köke görelidir.

| | skillsDir | agentsDir | ruleFile | stateFile |
|---|---|---|---|---|
| claude global | `$CLAUDE_CONFIG_DIR\|~/.claude` + `/skills` | `…/agents` | `…/CLAUDE.md` | `…/melih-motion-studio.state.json` |
| codex global | `~/.agents/skills` (Task 0 sonucuna göre) | `$CODEX_HOME\|~/.codex` + `/agents` | `…/AGENTS.override.md` doluysa o, değilse `…/AGENTS.md` | `$CODEX_HOME…/melih-motion-studio.state.json` |
| claude project | `P/.claude/skills` | `P/.claude/agents` | `P/CLAUDE.md` varsa o; yoksa `P/.claude/CLAUDE.md` varsa o; ikisi de yoksa `P/CLAUDE.md` | `P/.claude/melih-motion-studio.state.json` |
| codex project | `P/.agents/skills` | `P/.codex/agents` | `P/AGENTS.override.md` doluysa o, değilse `P/AGENTS.md` | `P/.codex/melih-motion-studio.state.json` |

"Dolu" şu demektir: dosya var ve `trim().length > 0`.

- [ ] **Adım 1: Başarısız testleri yaz.** Her test geçici bir dizin kullanır.
  - `CLAUDE_CONFIG_DIR` ve `CODEX_HOME` tanımlıyken bu değerler esas alınır.
  - Dolu override dosyası seçilir. Boş override dosyası seçilmez.
  - Projede yalnızca `.claude/CLAUDE.md` varken o seçilir.
  - `agents:['codex']` ile dönen dizide claude hedefi yoktur.
  - `tasarım skilli/repo/alt/dizin` içinden çağrılınca `projectRoot` repo köküdür ve `skillMdPath === '.claude/skills/melih-motion-studio/SKILL.md'` olur (Review Focus 5).
  - Global `skillMdPath` mutlaktır ve `_npx` içermez.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/targets.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: `resolveTargets` ve `findProjectRoot`'u uygula.** Fonksiyonlar `process.env` veya `os.homedir()` okumaz. Hepsi parametre olarak gelir.
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 2: Kural bloğu (saf fonksiyonlar) ve şablon

**Dosyalar:** Oluştur: `templates/default-workflow.md`, `src/rules.js`, `test/rules.test.js`

**Arayüzler:**
- Üretir: `BEGIN = '<!-- melih-motion-studio:begin -->'`, `END = '<!-- melih-motion-studio:end -->'`.
- Üretir: `detectEol(text) → '\n'|'\r\n'`.
- Üretir: `renderBlock(template, skillMdPath, eol) → string`. Sonuç BEGIN ile başlar, END ile biter ve sonunda newline yoktur.
- Üretir: `analyzeRuleFile(text, expectedBlock, recordedSha|null) → {status, start?, end?, block?}`. `status` değerleri:
  - `absent`: blok yok.
  - `current`: blok beklenenle aynı.
  - `outdated`: bloğun sha'sı `recordedSha` ile eşit ama beklenenden farklı.
  - `modified`: blok ne beklenenle ne kayıtlı sha ile eşleşiyor. Kayıt yoksa ve blok beklenenden farklıysa da `modified` sayılır.
  - `duplicate`: birden fazla işaretçi çifti var.
  - `malformed`: tek başına BEGIN ya da END var, ya da sıraları ters.
- Üretir: `insertBlock(text, block, eol) → {text, inserted}`. Blok sona eklenir. Boş dosyada önek olmaz. Dosya newline ile bitmiyorsa önce bir `eol` eklenir. Ardından bloğu ayırmak için bir boş satır ve blok gelir, en sonda `eol` olur. `inserted` eklenen dizenin tamamıdır.
- Üretir: `replaceBlock(text, start, end, block) → string`.
- Üretir: `removeInserted(text, inserted) → string|null`. `inserted` metinde tam bir kez geçerse çıkarılır, aksi halde `null` döner.

- [ ] **Adım 1: Şablonu oluştur.** Spec'in 42–54. satırlarındaki code fence içeriğini birebir kopyala (fence işaretleri hariç).
- [ ] **Adım 2: Başarısız testleri yaz.**
  - Şablonda `{{SKILL_MD_PATH}}` tam bir kez geçer. İlk satır BEGIN, son satır END'dir.
  - Şablon şu beş madde başlangıcını içerir: `- Mevcut projeyi`, `- Tam iki gerçek alt ajanı`, `- Her projeye markaya`, `- İki sonucu birleştir`, `- Salt backend`.
  - Altı durumun her biri için birer test yazılır.
  - CRLF metinde `insertBlock` yalnızca `\r\n` üretir (Review Focus 2).
  - Gidiş-dönüş testi: `removeInserted(insertBlock(x).text, inserted) === x` eşitliği şu girdilerin her biri için sağlanır: `''`, `'a'`, `'a\n'`, `'a\r\n\r\n'`, Türkçe karakterli metin.
- [ ] **Adım 3: Testleri çalıştır.** Komut: `node --test test/rules.test.js`. Beklenen: FAIL.
- [ ] **Adım 4: Uygula.**
- [ ] **Adım 5: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 6: Commit.**

### Task 3: Güvenli dosya işlemleri ve state

**Dosyalar:** Oluştur: `src/fsutil.js`, `src/state.js`, `test/fsutil.test.js`

**Arayüzler:**
- Üretir: `sha256(data: string|Buffer) → string`.
- Üretir: `hashTree(dir) → Promise<Record<string,string>>`. Anahtarlar POSIX biçiminde göreli yollardır.
- Üretir: `atomicWriteFile(path, data) → Promise<void>`.
  - Yol bir symlink ise `realpath` hedefine yazar.
  - Mevcut dosyanın modunu korur.
  - Önce aynı dizinde `.<ad>.mms-tmp-<pid>` dosyasına yazar, `fsync` çağırır, sonra `rename` eder.
- Üretir: `backupFile(path) → Promise<string|null>`. Yedek yolu `<path>.melih-motion-studio.bak-YYYYMMDDHHmmss` olur. Dosya yoksa `null` döner.
- Üretir: `installDirAtomic(src, dest) → Promise<void>`. Önce kardeş bir tmp dizine kopyalar, sonra `rename` eder. `dest` varsa hata fırlatır. Göreli yolları ve yardımcı dosyaları korur. Kaynakta symlink varsa ve hedefi kaynağın içindeyse symlink olarak kopyalar.
- Üretir: `cleanupStaleTemps(dir) → Promise<string[]>`.
- Üretir: `readState(path) → State|null` ve `writeState(path, state)`.
  - `State = {schemaVersion:1, packageVersion, tool, scope, withReact, skills:{[name]:{owner:'mms'|'foreign', ref|null, files:{[rel]:sha}}}, agents:{[name]:{file, sha}}, rule:{file, blockSha, inserted}|null}`.

- [ ] **Adım 1: Başarısız testleri yaz.**
  - `0600` modlu bir dosyaya atomik yazımdan sonra mod hâlâ `0600`'dür.
  - Symlink'e yazınca link korunur ve hedefin içeriği değişir (Review Focus 2).
  - `installDirAtomic` iç içe `references/a.md` dosyasını korur.
  - `dest` varken `installDirAtomic` reddedilir.
  - `cleanupStaleTemps` kalmış `.x.mms-tmp-123` dizinini siler.
  - `readState`/`writeState` gidiş-dönüşü veriyi korur.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/fsutil.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: Uygula.**
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 4: Sabit SHA'dan git çekici ve test fixture'ları

**Dosyalar:** Oluştur: `src/fetch.js`, `test/helpers/fixtures.js`, `test/fetch.test.js`

**Arayüzler:**
- Tüketir: `SkillSpec` (Task 0) ve `parseFrontmatter`.
- Üretir: `fetchSkills(specs, {gitBase = process.env.MMS_GIT_BASE || 'https://github.com/', cacheDir, log}) → Promise<Map<name, absSkillDir>>`.
  - `repo@ref` başına bir kez şu dizi çalışır: `git init`, `git fetch --depth 1 --filter=blob:none <gitBase><repo>.git <ref>`, `sparse-checkout set <paths>`, `checkout FETCH_HEAD`.
  - `git rev-parse HEAD` sonucu `ref` ile eşit olmalı.
  - `<path>/SKILL.md` içindeki `name` beklenen adla eşit olmalı. Değilse `MissingSkillError`.
  - Önbellek yolu: `cacheDir/<owner>__<repo>@<ref>`. Doğrulanmış önbellek yeniden kullanılır.
  - Ağ hatasında `FetchError` fırlatılır. Mesaj repo adını içerir.
- Üretir (yalnızca testler için): `makeFixtureSources(tmpDir, names: string[]) → Promise<{gitBase, manifest}>`. Gerçek manifestin repo ve ad yapısını yerel bare repolarla taklit eder ve gerçek SHA'larla bir manifest döndürür. Her skill'e `references/helper.md` yardımcı dosyası eklenir.

- [ ] **Adım 1: Başarısız testleri yaz.**
  - Fixture'dan 14 skill çekilir.
  - Yardımcı dosya korunur.
  - Yanlış `ref` için hata alınır.
  - `SKILL.md` adı farklıysa `MissingSkillError` alınır.
  - Önbellekten ikinci çekim `git fetch` çağırmaz. Bu, log ile doğrulanır.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/fetch.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: Uygula.** `child_process.execFile('git', …)` kullan. Shell kullanma.
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 5: Tek kaynaktan iki rol

**Dosyalar:** Oluştur: `roles/design-director.md`, `roles/motion-director.md`, `src/agents.js`, `test/agents.test.js`

**Arayüzler:**
- Üretir: `loadRoles(rolesDir) → Role[]`. `Role = {name, description, body}`.
- Üretir: `renderClaudeAgent(role, {skillPaths: Record<name,string>}) → string`.
  - Frontmatter alanları `name`, `description` ve `tools: Read, Grep, Glob, Bash, WebFetch, WebSearch` olur. Edit ve Write yoktur, çünkü dosyaları ana ajan değiştirir.
  - Gövdede `{{SKILL:<ad>}}` yer tutucuları çözülmüş yollarla değiştirilir.
- Üretir: `renderCodexAgent(role, {skillPaths}) → string`.
  - TOML alanları `name`, `description`, `sandbox_mode = "read-only"` ve `developer_instructions = '''…'''` olur.
  - Gövdede `'''` geçerse çift tırnaklı ve kaçışlı biçime geçilir.

**Rol içeriği** (spec'in 73–92. satırlarından; özet değil, uygulanabilir talimat olarak yazılır):
- **Ortak kurallar:** Alt ajan başka ajan başlatmaz. Kalıcı kuralı tetiklemez. Dosya değiştirmez. Okuması gereken skill yollarını ana ajanın brifinden ve `{{SKILL:…}}` yollarından alır.
- **design-director:** unslop, design-taste-frontend ve impeccable dosyalarını okur, ui-ux-pro-max'a da bakar. Header'dan footer'a kontrol listesini uygular. En önemli üç sorunu öne alır. Her bulgu için bileşen, gözlem, kullanıcıya etkisi, düzeltme ve doğrulama yöntemini yazar. Masaüstü ve mobil için tipografi, renk ve boşluk değerleri verir. Yeni projede çıktı, tasarım kararları ve kabul ölçütleri olarak verilir. Uydurma istatistik veya müşteri kullanılmaz.
- **motion-director:** İlgili gsap-* skill'lerini ve gsap-framer-scroll-animation'ı kullanır. Supahero'dan 2–3 örnek seçer, siteye erişemezse bunu belirtir. İki sahne fikri üretir ve birini seçer. Storyboard her sahne için öğe, neden, başlangıç/bitiş değerleri, süre veya scroll aralığı, easing, tetikleyici, mobil ve reduced-motion karşılığını içerir. Teknoloji seçerken en az bağımlılığı tercih eder. Temizlik ve SSR kurallarını uygular. Hikâye-animasyon örneği tekrarlanmaz.

- [ ] **Adım 1: Başarısız testleri yaz.**
  - `loadRoles` iki rol döner. Adlar `design-director` ve `motion-director`'dür.
  - Claude çıktısının frontmatter'ı `parseFrontmatter` ile ayrışır ve `tools` içinde `Edit` yoktur.
  - Codex çıktısı ayrışır. Sistemde `python3` varsa `python3 -c "import tomllib,sys;tomllib.load(sys.stdin.buffer)"` ile doğrulanır, yoksa yerleşik regex kontrolü yapılır. Ayrışan değerde `name === 'design-director'` olur.
  - İki çıktıda da `{{` kalmaz.
  - Gövde `unslop`, `design-taste-frontend` ve `impeccable` yollarını içerir.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/agents.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: Rol dosyalarını ve dönüştürücüleri uygula.**
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 6: Ana skill içeriği

**Dosyalar:** Oluştur: `skills/melih-motion-studio/SKILL.md`, `references/{workflow.md,brief-template.md,scope-rules.md,motion-engineering.md,merge-and-delivery.md}`, `templates/installed-paths.md`, `test/skill.test.js`

**İçerik kararları:**
- **SKILL.md frontmatter:** `name: melih-motion-studio`. `description` en fazla 1024 karakter olur ve hem Türkçe tetikleyicileri (site tasarla, ana sayfayı yenile, yeniden tasarla, hero, animasyon, etkileşim, görsel denetim, arayüz) hem İngilizce tetikleyicileri (redesign, landing page, hero, animation, motion, UI audit) içerir. Açıklama backend, DNS, SMTP ve veritabanı işlerinde kullanılmayacağını da söyler.
- **SKILL.md gövdesi** (kısa, ayrıntılar references'ta):
  1. Kapsamı sınıflandır (audit / build / narrow / non-trigger) → `scope-rules.md`.
  2. İnceleme ve başlangıç ekran görüntüleri → `workflow.md`.
  3. Tek brif yaz → `brief-template.md`. Brif çözümlenmiş skill yollarını içerir. Yollar `references/installed-paths.md`'den gelir.
  4. Aynı turda tam iki alt ajan başlat. Claude için `subagent_type` design-director ve motion-director olur. Codex için bu iki adlandırılmış ajan açıkça istenir. Alt ajan desteklenmiyorsa iki inceleme sırayla yapılır ve bu "paralel" diye raporlanmaz.
  5. Sonuçları birleştir ve kodu yalnızca ana ajan yazsın → `merge-and-delivery.md`.
  6. 360, 768 ve 1440 px genişlikte, reduced-motion ve klavye ile test et. Ayrıca lint, tip kontrolü, test ve build çalıştır. Çalıştırılmayan test başarılı diye raporlanmaz.
  - **Tekilleştirme notu:** "Kural birden fazla talimat dosyasında görünse bile bir kullanıcı isteğinde yalnızca bir ajan çifti başlat. Alt ajansan bu skill'i uygulama."
  - **Akış şeması:** PNG'deki yapının Mermaid kopyası.
- **`templates/installed-paths.md`:** `{{TOOL}}`, `{{SCOPE}}` ve `{{SKILL_TABLE}}` yer tutucuları. Kurucu bunları her araç için çözer ve kurulan kopyada `references/installed-paths.md` dosyasını üretir.
- **`scope-rules.md`:** Spec'teki test cümlelerini doğrudan karar örnekleri olarak içerir:
  - "Sadece tasarımı değerlendir" → audit, dosya değiştirilmez.
  - "Mobil menüdeki taşmayı düzelt" → narrow, hero yazılmaz.
  - "SMTP ayarını düzelt" → non-trigger.
  - "animasyon ekleme" → hareket eklenmez.
  - "tek ajanla çalış" → ajan dağıtılmaz.
- **`motion-engineering.md`:** Spec'in 90–92. satırlarındaki kurallar.

- [ ] **Adım 1: Başarısız testleri yaz.**
  - Frontmatter geçerlidir. `name` dizin adıyla aynıdır. `description.length <= 1024`'tür ve `ana sayfa`, `animasyon`, `redesign`, `hero` kelimelerini içerir.
  - SKILL.md'deki her `references/…` bağlantısı gerçek bir dosyaya gider.
  - `scope-rules.md` beş örnek cümleyi içerir.
  - SKILL.md 500 satırdan kısadır.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/skill.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: İçeriği yaz.**
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 7: Kurulum çekirdeği (install ve dry-run)

**Dosyalar:** Oluştur: `src/install.js`, `test/install.test.js`

**Arayüzler:**
- Tüketir: Task 0–6'daki tüm fonksiyonlar.
- Üretir: `runInstall(opts) → Promise<Report>`.
  - `opts = {mode:'install'|'update', scope, agents, cwd, env, home, dryRun, rules:boolean, withReact, manifestPath?, gitBase?, cacheDir?, packageRoot, log}`.
  - `Report = {ok, targets:[{tool, ruleFile, skills:{installed:[],unchanged:[],foreign:[],conflict:[],missing:[]}, agents:{…aynı…}, rule:{status, action:'inserted'|'replaced'|'moved'|'none'|'skipped-no-rules'|'blocked', reason?}, backups:[]}], plannedOps:[]}`.
  - `packageRoot`, `bin/cli.js`'in `import.meta.url` değerinden çözülür.
- **Sıra:**
  1. `cleanupStaleTemps`.
  2. `fetchSkills`, tüm araçlar için bir kez.
  3. Her hedef için bağımlılıklar.
  4. Ana skill ve araca özgü `installed-paths.md`.
  5. İki rol.
  6. Doğrulama: her skill dizininde adı doğru bir `SKILL.md`, iki rol dosyası, 15 (veya 16) skill.
  7. Kural (`rules !== false` ve doğrulama başarılıysa).
  8. State.
- **Sahiplik kuralları:**
  - Hedef dizin yoksa kurulur ve `owner:'mms'` olarak kaydedilir.
  - Hedef var ve state'te bizimse: hash'ler state ile eşitse `unchanged` olur. Farklıysa `conflict` olur, kullanıcı değiştirmiştir ve dosyaya dokunulmaz.
  - Hedef var ama state'te yoksa `foreign` olur. Adı doğruysa skill mevcut sayılır. Ana skill ve roller için `foreign` bir çakışmadır.
- Ana skill ya da roller çakışırsa veya bir bağımlılık eksikse kural yazılmaz ve `action:'blocked'` olur.
- **Kural yazımı:**
  - `analyzeRuleFile` sonucu `absent` ise önce `backupFile`, sonra `insertBlock` ve `atomicWriteFile` çalışır.
  - `current` ise hiçbir şey yapılmaz.
  - `outdated` ise önce yedek alınır, sonra `replaceBlock` uygulanır.
  - `modified`, `duplicate` veya `malformed` ise dosya yazılmaz ve durum `blocked` olarak raporlanır.
  - Etkin dosya state'tekinden farklıysa ve eski dosyadaki blok değişmemişse önce eski blok çıkarılır (`moved`).
- **Claude projesinde `@AGENTS.md` import'u:** Claude'un proje talimat dosyası `@AGENTS.md` içeriyorsa ve Codex de seçildiyse Claude bloğu yazılmaz. Durum `action:'none', reason:'AGENTS.md import ile kapsanıyor'` olarak raporlanır.
- **Dry-run:** Aynı plan üretilir ama fs'e yazılmaz. `plannedOps` her dosya için `create`/`skip`/`conflict` ve kural dosyası ile eklenecek bloğu listeler.

- [ ] **Adım 1: Başarısız testleri yaz.** Testler geçici bir HOME ve `makeFixtureSources` kullanır.
  - Temiz global `both` kurulumu: araç başına 15 skill ve 2 rol. Kural dosyalarında tek blok var. Codex bloğunun yolu `~/.agents/skills/melih-motion-studio/SKILL.md` biçiminde mutlaktır.
  - `withReact`: 16 skill.
  - İkinci kurulum: hiçbir dosyanın mtime'ı değişmez ve blok sayısı 1 kalır.
  - `agents:['claude']`: Codex dizinlerinde hiçbir dosya oluşmaz.
  - `dryRun`: kurulum öncesi ve sonrası dizin ağacı hash'i aynıdır ve `plannedOps` boş değildir.
  - Önceden var olan `find-skills` (farklı içerikli): içeriği bayt düzeyinde aynı kalır, `foreign` raporlanır, kural etkinleşir (Review Focus 1).
  - Önceden var olan yabancı `design-director.md`: kural `blocked` olur.
  - Fixture'dan bir skill silinirse `MissingSkillError` alınır. Kural dosyası oluşmaz ve yarım dizin kalmaz. Fixture düzeltilip tekrar çalıştırılınca kurulum tamamlanır (Review Focus 3).
  - Önceden dolu `CLAUDE.md` (CRLF, mod `0600`): yalnızca blok eklenir, izin korunur, yedek oluşur.
  - `rules:false`: kural dosyası değişmez.
  - Proje kapsamı ve `CLAUDE.md` içinde `@AGENTS.md`: yalnızca `AGENTS.md`'de blok olur.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/install.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: `runInstall`'ı uygula.**
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 8: update, uninstall ve doctor

**Dosyalar:** Oluştur: `src/uninstall.js`, `src/doctor.js`, `test/lifecycle.test.js`

**Arayüzler:**
- **Update:** `runInstall({mode:'update'})` kullanılır. Bizim olan ve değişmemiş dosyalar, yeni pin'lerin içeriği farklıysa değiştirilir. Kural yalnızca `current` veya `outdated` durumundaysa yenilenir.
- Üretir: `runUninstall(opts) → Promise<Report>`.
  - Blok `inserted` dizesiyle çıkarılır. `removeInserted` `null` dönerse ve blok değişmemişse yalnızca blok aralığı çıkarılır.
  - Bizim olan ve hash'i eşleşen skill ve rol dosyaları silinir. Değişmiş olanlar silinmez, raporlanır.
  - `foreign` dosyalara ve kullanıcının sonradan eklediği kurallara dokunulmaz.
  - State dosyası en son silinir.
- Üretir: `runDoctor(opts) → Promise<DoctorReport>` ve `formatDoctor(r) → string`.
  - Her araç için şunlar raporlanır: etkin kural dosyası, blok durumu (Task 2'deki altı durum), ana skill, 14 (+1) bağımlılığın her biri ayrı satırda (`ok-mms`/`ok-foreign`/`modified`/`missing`), iki rol.
  - Ayrı bir bölüm, gerçek oturumdaki davranışın bu komutla doğrulanmadığını, `scripts/e2e-agents.mjs`'nin çalıştırılması gerektiğini ve yerel talimatların veya ortam kısıtlarının kuralı engelleyebileceğini söyler.
  - Eksik bir şey varsa `ok:false` olur.

- [ ] **Adım 1: Başarısız testleri yaz.**
  - **Bayt düzeyinde koruma:** kurulumdan önceki `CLAUDE.md` ve `AGENTS.md` (CRLF, newline'sız son satır, Türkçe metin) ile uninstall sonrası dosyalar `Buffer.equals` ile eşittir. Mod da korunur (Review Focus 2).
  - Kurulumdan sonra eklenen kullanıcı skill'i ve bloktan sonra eklenen kullanıcı satırı uninstall sonrası kalır.
  - Kullanıcının elle değiştirdiği blok: uninstall bloğu silmez ve raporlar. update bloğu yazmaz.
  - Manifestteki ref değiştirilip `update` çalıştırılınca yeni içerik gelir ve blok sayısı 1 kalır.
  - Kurulumdan sonra dolu bir `AGENTS.override.md` oluşturulur ve `update` çalıştırılır: blok override dosyasına taşınır, `AGENTS.md` eski haline döner, yeni override oluşturulmaz (Review Focus 4).
  - Bozuk blok (iki BEGIN): doctor `duplicate` raporlar ve install yazmaz.
  - Bir skill silinince doctor yalnızca o skill'i `missing` gösterir ve `ok:false` olur.
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/lifecycle.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: Uygula.**
- [ ] **Adım 4: Testleri çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 9: CLI ve paketlenmiş kurulum testi

**Dosyalar:** Oluştur: `bin/cli.js`, `scripts/pack-test.mjs`, `test/cli.test.js`

**Arayüzler:**
- Kullanım: `melih-motion-studio <install|update|uninstall|doctor> [--global|--project] [--agent claude|codex|both] [--dry-run] [--no-rules] [--with-react] [--json] [-h|--help] [-v|--version]`.
- Varsayılanlar `--global` ve `--agent both`'tur.
- Çıkış kodları:
  - `0`: başarılı.
  - `1`: hata veya eksik.
  - `2`: çakışma nedeniyle kural yazılmadı.
  - `64`: kullanım hatası.
- Kurulum çıktısının sonunda "Kuralın etkinleşmesi için Claude Code / Codex'te yeni bir oturum açın." mesajı olur. Hangi dosyaların yazıldığı ve yedeklerin nerede olduğu da yazılır.
- Testlere özel ortam değişkenleri: `MMS_GIT_BASE`, `MMS_MANIFEST` ve `MMS_CACHE_DIR`. README'de "yalnızca test" olarak belgelenir.

- [ ] **Adım 1: Başarısız testleri yaz.** `spawn` ile `node /abs/bin/cli.js` çalıştırılır. `cwd` ilgisiz bir geçici dizin, `HOME` geçicidir ve fixture ortamı kullanılır.
  - `--help` 0 ile çıkar ve beş seçeneği listeler.
  - Bilinmeyen bir bayrak 64 ile çıkar.
  - `install --global --agent both` 0 ile çıkar ve çıktıda "yeni bir oturum" geçer.
  - `doctor --json` geçerli JSON döner ve `ok:true` olur.
  - `--project`, `tasarım skilli/örnek proje/alt` dizininden çağrılır ve proje köküne kurar (Review Focus 5).
- [ ] **Adım 2: Testleri çalıştır.** Komut: `node --test test/cli.test.js`. Beklenen: FAIL.
- [ ] **Adım 3: `bin/cli.js`'i uygula.** `#!/usr/bin/env node` satırı ve `chmod +x` gerekir. `node:util` `parseArgs` kullanılır.
- [ ] **Adım 4: `scripts/pack-test.mjs`'i uygula.**
  - `npm pack` çalıştırılır. Tarball'da `bin/cli.js`, `src/`, `skills/`, `roles/` ve `templates/` olmalı, `test/` olmamalıdır.
  - Ardından başka bir cwd ve geçici bir HOME ile fixture ortamında `npx --yes <tgz> install --global --agent both` çalıştırılır. Beklenen sayılar doğrulanır.
- [ ] **Adım 5: Testleri ve pack testini çalıştır.** Komut: `npm test && node scripts/pack-test.mjs`. Beklenen: PASS ve "pack-test OK: claude 15/2, codex 15/2".
- [ ] **Adım 6: Commit.**

### Task 10: README, lisanslar ve CI

**Dosyalar:** Oluştur: `README.md`, `THIRD_PARTY.md`, `LICENSE` (MIT), `.github/workflows/ci.yml`, `test/docs.test.js`

- **README (Türkçe)** şu bölümleri içerir:
  - Ne yapar ve akış (PNG'deki yapının Mermaid kopyası).
  - Tek komutla kurulum: `npx --yes github:OWNER/melih-motion-studio#v1.0.0 install --global --agent both`. Ayrıca tek araç, proje kapsamı, `--with-react`, `--no-rules` ve `--dry-run` örnekleri.
  - update, uninstall ve doctor.
  - Kalıcı kuralın metni ve hangi dosyaya yazıldığı.
  - Geçici istisnalar: "bu görevde animasyon ekleme", "tek ajanla çalış", "sadece incele".
  - Claude Code ve Codex için kopyalanabilir çağrılar.
  - Bir mevcut site denetimi örneği ve sıfırdan animasyonlu hero örneği.
  - Skill kurmak ile projeye GSAP eklemek arasındaki fark.
  - Bilinen kısıtlar (Codex alt ajanları yalnızca açıkça istenince başlatır; kural bunu yazılı istek olarak sağlar).
  - Yerel deneme komutu.
  - GitHub'a yayın adımları: kullanıcı yapacak.
- **THIRD_PARTY.md:** Her kaynak için repo, sabit SHA, lisans ve "pakete dahil değildir, kurulumda kaynağından çekilir" notu.
- **ci.yml:**
  - Tetikleyiciler `push` ve `pull_request`.
  - Matris: ubuntu-latest ve macos-latest × node 20 ve 22.
  - Adımlar: `npm test`, `node scripts/pack-test.mjs`, `node bin/cli.js --help`.
  - Action'lar SHA ile sabitlenir ve `permissions: contents: read` olur.
  - `workflow_dispatch` ile çalışan ayrı bir `network-smoke` işi `node scripts/smoke-network.mjs` çalıştırır.

- [ ] **Adım 1: Başarısız testleri yaz** (`test/docs.test.js`).
  - README `install --global --agent both`, `uninstall`, `update`, `doctor`, `--no-rules` ve `--with-react` ifadelerini içerir.
  - THIRD_PARTY.md manifestteki her repoyu ve SHA'yı içerir.
  - `ci.yml` içindeki `uses:` satırları 40 karakterlik SHA ile biter.
- [ ] **Adım 2: Testleri çalıştır.** Beklenen: FAIL.
- [ ] **Adım 3: Belgeleri ve iş akışını yaz.** README metnine `humanizer` ile son okuma yapılır.
- [ ] **Adım 4: `npm test` çalıştır.** Beklenen: PASS.
- [ ] **Adım 5: Commit.**

### Task 11: Gerçek ağ testi, gerçek ajan testi ve teslim raporu

**Dosyalar:** Oluştur: `scripts/smoke-network.mjs`, `scripts/e2e-agents.mjs`, `docs/TEST-RESULTS.md`

- **`smoke-network.mjs`:**
  - Gerçek manifest ve GitHub kullanılır. HOME scratchpad altındaki bir geçici dizindir.
  - Sırasıyla `install --global --agent both`, `doctor --json`, `--with-react` ile ikinci kurulum ve `uninstall` çalıştırılır.
  - Beklenen sayılar: 15/2, sonra 16/2. Uninstall sonrası HOME boş olmalı. Yalnızca önbellek dizini kalabilir.
- **`e2e-agents.mjs`:**
  - Scratchpad altında iki ayrı örnek repo oluşturulur. Repo A statik bir ürün sitesidir: mobil menü, hero ve `config/smtp.json` içerir. Repo B farklı markalı bir statik sitedir.
  - Her iki repoya `--project --agent both` ile kurulum yapılır. Gerçek global ortama dokunulmaz.
  - Senaryolar:
    1. "Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın." → tam olarak 2 director başlatılır, ikisi aynı turda.
    2. "Sadece tasarımı değerlendir" → `git status --porcelain` boş kalır.
    3. "Mobil menüdeki taşmayı düzelt" → diff hero bölümüne dokunmaz.
    4. "SMTP ayarını düzelt" → 0 director başlatılır.
    5. "Ana sayfamı yenile ama animasyon ekleme" → diff'e `gsap`, `@keyframes` veya `animation:` eklenmez.
    6. "Tek ajanla çalış: hero'yu yenile" → 0 director başlatılır.
  - Claude çağrısı: `claude -p "<istek>" --output-format stream-json --verbose --permission-mode acceptEdits`. Çıktıdaki `tool_use` olaylarından `subagent_type` sayılır.
  - Codex çağrısı: `codex exec --json --full-auto "<istek>"`. Olay adları Task 0 araştırmasıyla doğrulanır ve alt ajan başlatma olayları sayılır.
  - Repo A'da 6 senaryonun hepsi iki araçla çalışır. Repo B'de 1. ve 4. senaryolar çalışır.
  - Her iki alt ajanın döndürdüğü metnin farklı olduğu, ilk 200 karakteri kaydedilerek gösterilir.
  - Bu çalıştırmalar kullanıcının gerçek kimlik bilgilerini kullanır ve ücretlidir. Script bunu başta yazar, başarısız veya erişilemeyen araçları ayrı listeler, dosya varlığını ajan testi saymaz.

- [ ] **Adım 1: Ağ smoke testini çalıştır.** Komut: `node scripts/smoke-network.mjs`. Beklenen: "network-smoke OK".
- [ ] **Adım 2: Ajan testini çalıştır.** Komut: `node scripts/e2e-agents.mjs`. Beklenen: her senaryo için PASS/FAIL tablosu. Başarısızlık varsa ilgili referansı veya rol metnini düzelt ve yeniden çalıştır. Sınır 2 tur. Hâlâ başarısızsa olduğu gibi raporla.
- [ ] **Adım 3: Sonuçları yaz.** `docs/TEST-RESULTS.md`'ye ham sayılar, yapılamayan testler ve gözlenen kısıtlar yazılır.
- [ ] **Adım 4: Son kontrol.** Komut: `npm test && node scripts/pack-test.mjs`. Beklenen: PASS. Kod değiştiyse superpowers:verification-before-completion uygulanır.
- [ ] **Adım 5: Commit.** Push yapılmaz ve etiket oluşturulmaz.
- [ ] **Adım 6: Kullanıcıya teslim raporu ver.**
  - Oluşturulan dosyalar.
  - Test sonuçları.
  - Yerel deneme komutu: `npx --yes ./melih-motion-studio-1.0.0.tgz install --global --agent both`.
  - GitHub yayın adımları: repo oluşturma, `git push`, `git tag v1.0.0 && git push --tags`, sonra uzak komut.
  - Uzak `github:` komutunun henüz test edilmediği açıkça belirtilir.

---

## Doğrulama (uçtan uca)

1. `npm test`: birim ve entegrasyon testleri çevrimdışı çalışır (fixture git repoları).
2. `node scripts/pack-test.mjs`: tarball'dan, başka bir cwd ve geçici HOME ile kurulum. Beklenen 15/2 skill ve rol.
3. `node scripts/smoke-network.mjs`: gerçek GitHub kaynakları ve sabit SHA'lar. Beklenen 15/2, `--with-react` ile 16/2, uninstall sonrası temiz HOME.
4. `node scripts/e2e-agents.mjs`: iki örnek repo, iki araç, altı senaryo. Gerçek alt ajan başlatma sayıları raporlanır.
5. Kullanıcının gerçek `~/.claude` ve `~/.codex` dizinlerinin değişmediği, testlerden önce ve sonra alınan `hashTree` karşılaştırmasıyla kontrol edilir. Bu karşılaştırma yalnızca okuma yapar.

---

# REVİZYON EKİ (2026-12-18, kullanıcı onayı: Native yürütme)

Task 0–11 korunur. Aşağıdaki maddeler o görevlere ek gereksinim olarak işlenir. Task 12–17 yeni görevlerdir.
Akış artık `mermaid-diagram.png` dosyasındaki yapıyı izler:

1. Kullanıcı isteği → Kalıcı kurallar → Melih Motion Studio → Proje tasarım hafızası → Ana ajan.
2. Ana ajan paralel iki kola ayrılır: Design Director → Tasarım kararları ve Motion Director → Animasyon storyboard.
3. İki kol Kodlama ve entegrasyon adımında birleşir, ardından Gerçek tarayıcı testleri ve Kalite kontrolü gelir.
4. Kontrol başarılıysa teslim ve hafıza güncellemesi yapılır. Sorun bulunursa Düzeltme yapılır ve tarayıcı testlerine dönülür (en fazla 3 tur).

**Yürütme sırası:** 0, 1, 2, 3, 4, 5, 6, 12, 13, 14, 15, 16, 17, 7, 8, 9, 10, 11.

## Revizyon 1: Mevcut görevlere teknik ekler

- **Task 0:**
  - Frontmatter ayrıştırıcısı gerçek YAML'ı desteklemeli. Bunun için `yaml` paketi (eemeli/yaml, ISC lisanslı, bağımlılıksız) kesin sürümle sabitlenir ve `package-lock.json` commit edilir.
  - Testler şu yapıları kapsar: `description: >-` katlamalı metin, `|` blok metin, liste, iç içe map, tırnaklı `:` içeren değer, CRLF frontmatter.
  - Manifestteki her skill'e `contentSha256` alanı eklenir. Değer, sabit SHA'daki skill ağacının deterministik özetidir: `treeDigest` sıralı `rel\0sha\n` satırlarının sha256'sıdır.
- **Task 3:**
  - `atomicWriteFile(path, data, {allowedRoots})`: symlink'in `realpath` değeri izin verilen köklerin dışındaysa `UnsafePathError` fırlatır. Global kurulumda izinli kök `home`, proje kurulumunda `projectRoot` olur.
  - `installDirAtomic` kaynak ağacın dışını gösteren symlink'leri reddeder. Hedefin üst dizini, izinli kökün dışını gösteren bir symlink ise reddeder.
  - Yeni `src/lock.js`: `acquireLock(dir) → release()`. Kilit `fs.open(wx)` ile alınır ve `{pid, startedAt}` yazılır. Kilidi tutan pid yaşamıyorsa veya kilit 10 dakikadan eskiyse bayat sayılıp devralınır. Aksi halde `LockedError` fırlatılır ve CLI 75 koduyla çıkar.
  - Yeni `src/journal.js`: `Transaction` sınıfının metotları `created(path)`, `replaced(path, backupPath)`, `commit()` ve `rollback()`'tır. Günlük `<stateDir>/melih-motion-studio.journal.json` dosyasına her adımda yazılır. Bir sonraki çalıştırmada `recoverJournal()` yarım kalmış işlemi geri alır.
  - Testler: kilit açıkken ikinci `acquireLock` başarısız olur. Bayat kilit devralınır. `rollback` oluşturulan dosyayı siler ve değiştirilen dosyayı baytı baytına geri yükler. Yarım günlük `recoverJournal` ile temizlenir. Dışarıyı gösteren symlink reddedilir.
- **Task 4:**
  - `treeDigest(dir) → string` eklenir. `fetchSkills` her skill için `treeDigest`'i manifestteki `contentSha256` ile karşılaştırır. Eşleşmezse `IntegrityError` fırlatır.
- **Task 5:**
  - Claude rollerinde `tools: Read, Grep, Glob, WebFetch, WebSearch` olur. Bash, Edit, Write ve NotebookEdit yoktur.
  - Codex rollerinde `sandbox_mode = "read-only"` olur.
  - Test: çıktıda bu yasaklı araçların hiçbiri bulunmaz.
  - Ekran görüntülerini ana ajan alır. Alt ajanlar görüntüleri Read ile (Codex'te görüntü görüntüleme ile) inceler.
  - Rollere R3, R4 ve R5'teki değerlendirme listeleri ile bir "ikinci değerlendirme modu" bölümü eklenir.
- **Task 7:**
  - **Yabancı skill doğrulaması** yalnızca ada bakmaz. `classifyExisting(dir, spec)` şu dört sonuçtan birini döner:
    - `foreign-identical`: `treeDigest` pin ile eşit.
    - `foreign-different`: ad uyuşuyor ama içerik farklı.
    - `foreign-incompatible`: ad uyuşmuyor, `SKILL.md` yok ya da SKILL.md'deki göreli bağlantılar kırık.
    - `absent`.
  - `foreign-different` ve `foreign-incompatible` durumunda kullanıcının dosyasına dokunulmaz. Sabitlenmiş kopya `<configRoot>/melih-motion-studio/pinned/<ad>@<ref7>/` yoluna kurulur (bu dizin skill olarak taranmaz). `installed-paths.md` bu kopyayı gösterir ve durum `foreign-pinned` olarak raporlanır. Bu durum kuralı engellemez.
  - Ana skill veya rol adı yabancı bir dosyayla çakışırsa kural yine engellenir.
  - İşlem sırası: önce `acquireLock`, sonra `recoverJournal`, sonra tüm yazımlar bir `Transaction` içinde. Herhangi bir hata `rollback` tetikler.
  - Yeni testler:
    - Kesinti benzetimi: kural yazılmadan önce hata enjekte edilir. Sonuçta HOME ağacının özeti kurulum öncesiyle aynıdır.
    - Eş zamanlı iki `runInstall` çağrısında biri `LockedError` alır.
    - Talimat dosyalarının birlikte bulunduğu durumlar ayrı testlerdir: (a) yalnızca `CLAUDE.md`, (b) yalnızca `AGENTS.md`, (c) `AGENTS.md` ve dolu `AGENTS.override.md`, (d) `AGENTS.md` ve boş override, (e) projede `CLAUDE.md`, `AGENTS.md` ve dolu override birlikte. Her durumda doğru dosyada tek blok olur.
    - Claude'un `installed-paths.md`'si yalnızca `.claude/skills` veya `~/.claude/skills` yollarını, Codex'inki yalnızca `.agents/skills` veya `~/.agents/skills` yollarını içerir.
- **Task 10:** CI matrisi node 20, 22 ve 24 olur.
- **Task 11:**
  - Codex çağrısı `codex exec --json -s workspace-write -C <repo> "<istek>"` biçimini alır (`--full-auto` kullanılmaz). Bu biçim yerel `codex exec --help` çıktısında (0.166.0) doğrulandı ve VERSIONS.md'ye yazılır.
  - Ücretli testler yalnızca `node scripts/e2e-agents.mjs --paid` ile, yani `npm run test:e2e:paid` ile çalışır. Bayrak olmadan script yalnızca planı yazdırır ve 0 ile çıkar. CI bu testi çalıştırmaz.
  - **Paralellik kanıtı:** stream olaylarına varış zamanı damgası eklenir. Her alt ajanın başlangıcı (`tool_use`) ve bitişi (`tool_result`) kaydedilir. Kabul ölçütü: iki ajanın `start` zamanı da diğerinin `end` zamanından önce olmalı (zaman aralıkları örtüşmeli).
  - **Global kurulum testi:**
    - Geçici bir `HOME` oluşturulur. Kimlik doğrulama için yalnızca `~/.claude/.credentials.json` ve `~/.codex/auth.json` dosyaları `0600` izniyle kopyalanır ve test sonunda silinir.
    - Ardından `install --global --agent both` çalıştırılır.
    - İki ayrı örnek projede yeni oturumlar açılır ve skill adı geçmeyen istekler gönderilir.
    - Proje kapsamı testi de ayrıca çalışır.
  - Hafıza kontrolü: "Ana sayfamı yenile" sonrasında `.melih-motion-studio/` altında 6 dosya oluşur. "Sadece tasarımı değerlendir" sonrasında bu dizin oluşmaz.

## Revizyon 7: Kalıcı kural ve görev dağılımı

- Talimat dosyalarındaki blok kısa kalır. Bu, spec'teki birebir şablondur. Ayrıntılar skill'in `references/` dizinindedir.
- Varsayılan olarak tam iki ajan çalışır. Kodlama, karar verme ve entegrasyon yalnızca ana ajanın işidir.
- Dar kapsamlı işlerde tam redesign yapılmaz.
- Backend ve DNS işleri akışı tetiklemez.

### Task 12: Proje tasarım hafızası (R2)

**Dosyalar:** `skills/melih-motion-studio/templates/memory/{design-system,brand-context,motion-system,design-decisions,references,audit-report}.md`, `skills/melih-motion-studio/scripts/memory.mjs`, `references/project-memory.md`, `test/memory.test.js`

**Arayüz:**
- `node <skill>/scripts/memory.mjs init --project <root>` → stdout'a `{created:[], existing:[]}` JSON'u yazar.
  - Var olan dosyayı asla ezmez.
  - `<root>` bir git kökü değilse ve `--force-root` verilmediyse reddeder.
  - Yalnızca `<root>/.melih-motion-studio/` altına yazar.
- `node <skill>/scripts/memory.mjs read --project <root>` → 6 dosyanın birleşik özetini yazar.

**Şablon içerikleri:** Şu 13 bilginin her biri bir başlık altında yer alır: marka karakteri, hedef kitle, renk paleti, tipografi, grid, spacing, border radius, component standartları, animasyon süreleri, easing, görsel referanslar, alınan kararlar, beğenilen ve reddedilen yaklaşımlar.

**Kurallar** (`project-memory.md`):
- Hafıza ilk tasarım veya uygulama görevinde oluşturulur.
- Audit-only isteklerde hiçbir dosya yazılmaz. Rapor sohbette verilir ve kaydetme teklif edilir.
- Sonraki görevler önce hafızayı okur.
- Bir projenin bilgisi başka projeye taşınmaz: global dizine yazılmaz, başka repo okunmaz.
- Teslimden sonra `design-decisions.md` ve beğenilen/reddedilen yaklaşımlar güncellenir.

**Testler:**
- `init` 6 dosya oluşturur.
- İkinci `init` çağrısında `created` boş olur ve içerik bayt düzeyinde aynı kalır.
- Git olmayan bir dizinde `init` reddedilir.
- Şablonlarda 13 başlığın her biri bulunur.
- `project-memory.md` "audit" kuralını içerir.

**Kabul:** Testler geçer ve SKILL.md hafıza adımına bağlantı verir.

### Task 13: Yaratıcı yön (R3)

**Dosyalar:** `references/creative-direction.md`, `templates/concept-card.md` (skill içinde), `test/creative.test.js`

**İçerik:**
- Yeni site veya kapsamlı redesign işinde, kodlamadan önce üç konsept üretilir. Her konsept 8 alanı içerir: Art direction, Typography direction, Color direction, Visual hierarchy, Hero composition, Motion language, Storytelling, Interaction design.
- Ana ajan brifte üç farklı tez yazar:
  - design-director her tez için görsel alanları önerir.
  - motion-director her tez için hareket, hikâye ve etkileşim alanlarını önerir.
  - Ana ajan bunları birleştirir, bir puan tablosuyla seçim yapar ve gerekçesini `design-decisions.md`'ye yazar. Puan kriterleri: marka uyumu, ana mesajın netliği, erişilebilirlik, uygulama maliyeti ve özgünlük.
- Tekrar önleme: hafızadaki önceki konseptler ve `references.md` okunur. Aynı kalıp tekrarlanmaz.
- Referans kaynakları (7 URL) gerçek tarayıcıyla incelenir. Erişilemeyen kaynak açıkça belirtilir. Hiçbir şey birebir kopyalanmaz.

**Testler:** 8 alan adı, 7 URL ve "üç konsept" kuralı dosyada bulunur. `concept-card.md` 8 alanı içerir.

### Task 14: Gelişmiş hareket sistemi (R4)

**Dosyalar:** `references/motion/tech-selection.md`, `references/motion/storyboard-template.md`, `references/motion/techniques/<slug>.md` (17 dosya), `test/motion-docs.test.js`

- **`tech-selection.md`** 14 teknolojiyi kapsar: GSAP, ScrollTrigger, SplitText, Flip, Motion, Three.js, React Three Fiber, Lenis, Rive, Lottie, PixiJS, GLSL Shaders, Web Animations API, View Transitions API. Her biri için şunlar yazılır: ne zaman kullanılır, ne zaman kullanılmaz, yaklaşık boyut ya da maliyet, temizlik yöntemi, SSR notu.
  - Karar ağacı en az bağımlılığı hedefler. İki motor aynı özelliği yönetmez.
- **17 teknik dosyası** (slug'lar):
  - scroll-driven-storytelling, cinematic-hero-sequences, text-reveal, image-masking
  - clip-path-transitions, svg-path-animation, image-sequence-animation, horizontal-scrolling-sections
  - interactive-3d-objects, cursor-interactions, magnetic-buttons, page-transitions
  - webgl-distortion, particle-effects, sticky-storytelling-sections, parallax-depth, morphing-transitions
- **Her teknik dosyasının sabit bölümleri:** `## Amaç`, `## Ne zaman`, `## Ne zaman değil`, `## Önerilen teknoloji`, `## Uygulama iskeleti` (kısa kod), `## Mobil`, `## Azaltılmış hareket`, `## Performans`, `## Temizlik`, `## Erişilebilirlik`.
- **`storyboard-template.md`** başlangıç, gelişme, sonuç ve ikinci bölüme geçiş aşamalarını içerir. Her sahne için şu alanlar doldurulur: öğe, amaç, başlangıç ve bitiş değerleri, süre veya scroll aralığı, easing, tetikleyici, mobil, reduced-motion.

**Testler:** 17 dosya vardır ve her birinde 10 bölüm bulunur. `tech-selection.md` 14 adı içerir. Şablon dört aşamayı ve alanları içerir.

### Task 15: Görsel kalite kontrolü (R5)

**Dosyalar:** `skills/melih-motion-studio/scripts/capture.mjs`, `references/visual-qc.md`, `test/capture.test.js`, `test/fixtures/anim-page.html`

**`capture.mjs` arayüzü:**
- Kullanım: `node capture.mjs --url <url> --out <dir> [--widths 360,390,768,1024,1440,1920] [--selectors "header,.hero,footer"] [--phases 0,0.25,0.5,0.75,1] [--plan] [--fps]`.
- Playwright şu sırayla aranır:
  1. Projede kurulu olan.
  2. `MMS_PLAYWRIGHT` yolu.
  3. Hiçbiri yoksa script `npx --yes -p playwright@<pin> node capture.mjs …` komutunu önerip 3 koduyla çıkar. Projeye paket eklemez.
- `--plan` tarayıcı açmadan çekim matrisini JSON olarak yazar.
- Her genişlik için tam sayfa, her seçici için bileşen ve her faz için hero görüntüsü alınır.
- **Faz ayarlama (`seekPhase(page, p)`)** şu sırayla dener:
  1. `window.__mmsSeek(p)`.
  2. GSAP varsa `gsap.exportRoot().pause().progress(p)`, ScrollTrigger varsa ilk tetikleyicinin `start + p*(end-start)` konumuna kaydırma.
  3. WAAPI varsa `document.getAnimations()` için pause ve `currentTime = p*duration`.
  4. Hiçbiri yoksa `{method:'none'}` döner. Bu durumda görüntü "faz kontrolü yapılamadı" olarak etiketlenir.
- `--fps`: 3 saniye boyunca rAF örneklemesi yapılır ve ortalama ile p5 FPS yazılır.
- `manifest.json` her görüntünün yolunu, genişliğini, fazını ve kullanılan yöntemi kaydeder.

**`visual-qc.md` kuralları:**
- 6 genişlikte çekim yapılır.
- İkinci değerlendirme aynı iki alt ajandan istenir: Claude'da SendMessage ya da resume, Codex'te aynı thread'e devam. Bu mümkün değilse aynı iki rol yeniden başlatılır, üçüncü bir ajan açılmaz ve durum raporlanır.
- Değerlendirme listeleri: Design Director 10 madde, Motion Director 10 madde.
- Kritik ve önemli sorunlar düzeltilir, ardından tekrar çekim yapılır. En fazla 3 tur yapılır.
- Görülmemiş bir görüntü incelenmiş gibi yazılmaz. Rapora yalnızca `manifest.json`'da bulunan dosyalar girer.

**Testler:**
- `--plan` 6 genişlik × 5 faz matrisini üretir.
- `seekPhase` sahte bir sayfa nesnesiyle dört stratejiyi doğru sırayla dener.
- Playwright erişilebilirse `anim-page.html` için 0 ve 1 fazlarında farklı piksel özeti üretilir. Erişilemezse test `skip` olarak işaretlenir ve bu açıkça raporlanır.
- `visual-qc.md` 6 genişliği, "3 döngü" kuralını ve iki 10 maddelik listeyi içerir.

### Task 16: Performans bütçesi (R6)

**Dosyalar:** `references/performance-budget.md`, `skills/melih-motion-studio/scripts/perf.mjs`, `test/perf.test.js`, `test/fixtures/lhr-sample.json`

**`perf.mjs` arayüzü:**
- Kullanım: `node perf.mjs --url <url> [--lhr <file.json>]`.
- `--lhr` verilmezse `npx --yes lighthouse@<pin>` çalıştırılır. Chrome bulunamazsa 3 koduyla çıkar ve "ölçülmedi" der.
- `evaluateBudget(lhr) → {lab:{performance, accessibility, bestPractices, seo, lcpMs, cls, tbtMs}, field:null|{…}, checks:[{metric, target, value|null, status:'pass'|'fail'|'not-measured'}]}`.
- Bütçe:
  - Lighthouse puanları: Performance ≥ 90, Accessibility ≥ 95, Best Practices ≥ 95, SEO ≥ 95.
  - Web vitals: LCP ≤ 2500 ms, CLS ≤ 0.1, INP ≤ 200 ms.
- INP laboratuvarda ölçülemez. Değeri yalnızca saha verisinden (CrUX veya RUM) gelir, yoksa `not-measured` olur. TBT vekil olarak ayrıca raporlanır ama INP yerine geçmez.
- 60 FPS değeri `capture.mjs --fps` çıktısından gelir.

**`performance-budget.md`:** laboratuvar ve saha ayrımı. Kontrol listesi: gereksiz JS, sürekli çalışan animasyonlar (görünmezken duraklatma), memory leak (dinleyici ve timeline temizliği), layout thrashing (okuma ve yazmaları ayırma), gereksiz WebGL.

**Testler:**
- Örnek LHR ile puanlar ve `pass`/`fail` sonuçları doğru çıkar.
- INP her zaman `not-measured` olur, `field` verisi verildiğinde ise `pass` veya `fail`.
- LHR'de eksik metrik `not-measured` olur, asla `pass` olmaz.

### Task 17: Ana skill entegrasyonu (R7)

**Dosyalar:** `SKILL.md` güncellemesi, `test/skill.test.js` genişletmesi

- SKILL.md gövdesi `mermaid-diagram.png` akışını adım adım izler ve her adımda ilgili referansa bağlantı verir:
  1. Kapsam sınıflandırma.
  2. Hafıza okuma veya oluşturma.
  3. Brif.
  4. Yeni veya kapsamlı işte üç konsept.
  5. İki ajan paralel.
  6. Birleştirme ve kodlama.
  7. Tarayıcı ve QC döngüsü (en fazla 3 tur).
  8. Performans bütçesi.
  9. Teslim ve hafıza güncellemesi.
- Mermaid diyagramı yeni akışın düğümlerini içerir. Aynı diyagram README'de de yer alır.
- **Testler:**
  - `references/` altındaki her `.md` dosyasına SKILL.md'den veya bir referans dosyasından bağlantı vardır (yetim dosya yok).
  - Mermaid bloğu şu düğümleri içerir: "Proje tasarım hafızası", "Kalite kontrolü", "Düzeltme", "Teslim ve hafıza güncelleme".
  - SKILL.md 500 satırın altındadır.

## Review Focus eki

6. **Eş zamanlı iki kurulum** (örneğin iki terminal). Beklenen: biri kilit hatasıyla çıkar ve dosyalar tutarlı kalır. Test Task 7'de.
7. **Kurulum ortasında kesinti.** Beklenen: rollback yapılır veya bir sonraki çalıştırmada `recoverJournal` HOME'u kurulum öncesi özetine döndürür. Test Task 3 ve Task 7'de.
