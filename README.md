# Melih Motion Studio

Claude Code, Codex CLI ve Antigravity (Gemini CLI) için tek yetkili orkestratörlü **Ajans Tasarım İşletim Sistemi**. Bir kez kullanıcı düzeyinde kurulur; 21 üçüncü parti tasarım/animasyon skill'ini çakışmasız, özel bir **vendor uzmanlık kütüphanesinde** merkezi olarak yönetir.

Bir web sitesi tasarımı, yeniden tasarlama, hero, animasyon ya da görsel denetim istediğinizde skill adını yazmanız gerekmez:

1. Orkestratör sektörü, hedef kitleyi, dönüşüm hedefini ve mevcut varlıkları analiz eder (`strategy.mjs` + `analyze-tools.mjs`).
2. Göreve uygun **en çok 2–3 uzmanlık skill'i** seçerek iki salt-okunur direktörü (**design-director** ve **motion-director**) paralel başlatır.
3. Kapsamlı tasarım/yenilemede konseptleri oluşturur ve **kodlamadan önce kullanıcı/müşteri onayını** alır (`concepts.mjs approve`).
4. Kodu yalnızca ana ajan yazar; çok sayfalı gerçek Chromium tarayıcıda responsive, erişilebilirlik, `prefers-reduced-motion`, ağ/konsol hataları ve (gerektiğinde) animasyon fazlarını doğrular.

Backend, sunucu, DNS, SMTP, veritabanı, native mobil/CLI ve görsel olmayan frontend (API/auth/tip/test/build) işlerinde akış devreye girmez.

```mermaid
flowchart TD
  U[Kullanıcının isteği] --> K[İnce yönlendirme kuralı]
  K --> M[Melih Motion Studio Orkestratör]
  M --> S[Sektör stratejisi + Ön-analiz]
  S --> H[Proje tasarım hafızası]
  H --> A[Ana ajan]
  A --> DD[Design Director ≤3 vendor skill]
  A --> MD[Motion Director ≤3 vendor skill]
  DD --> O{Konsept Onayı}
  MD --> O
  O -->|Onaylandı| KE[Kodlama ve entegrasyon]
  KE --> GT[Çok sayfalı gerçek tarayıcı + A11y + Perf]
  GT --> QC{Sektör uyumlu Kalite Kapısı}
  QC -->|Başarılı| T[Teslim ve hafıza güncelleme]
  QC -->|Sorun bulundu| D[Düzeltme]
  D --> GT
```

## Kurulum

Tek komut. Üst skill dizinine **yalnızca `melih-motion-studio`** kurulur; 21 bağımlılık tek kopya olarak özel `vendor/` uzmanlık kütüphanesine iner (sıfır tetikleme çakışması, ~%65+ daha az context yükü):

```bash
npx --yes github:cevo1466/melih-motion-studio#main install --global --agent auto
# veya açık hedef seçimiyle:
npx --yes github:cevo1466/melih-motion-studio#main install --global --agent both
npx --yes github:cevo1466/melih-motion-studio#main install --global --agent all
```

Node.js 20 veya üzeri ve Git gerekir. `#main` güncel dalı kullanır. Aynı sürümü tekrar kurmak için `#main` yerine `#` ve tam commit kimliğini yazın.

| İstek | Komut |
| --- | --- |
| Kurulu araçları otomatik algıla (varsayılan) | `… install --global --agent auto` |
| Claude Code + Codex + Antigravity | `… install --global --agent all` |
| Yalnızca Claude Code | `… install --global --agent claude` |
| Yalnızca Codex | `… install --global --agent codex` |
| Yalnızca Antigravity / Gemini CLI | `… install --global --agent antigravity` |
| Yalnızca bu proje (temiz repo, vendor dışarıda) | `… install --project --agent both` |
| React / Next.js projeleri için `gsap-react` ekle | `… install --global --agent both --with-react` |
| Kalıcı kural olmadan, yalnızca skill ve roller | `… install --global --agent both --no-rules` |
| Önce ne yapılacağını gör | `… install --global --agent both --dry-run` |

Kurulumdan sonra Claude Code, Codex veya Antigravity'de **yeni bir oturum açın**. Açık oturumlar eski talimatları kullanmaya devam eder.

### Kurulumun yaptıkları

| | Claude Code | Codex | Antigravity (Gemini CLI) |
| --- | --- | --- | --- |
| Tek üst-seviye skill | `~/.claude/skills/melih-motion-studio` | `~/.agents/skills/melih-motion-studio` | `~/.agents/skills/melih-motion-studio` (ortak) |
| 21 (+1) uzmanlık kütüphanesi (vendor) | `~/.local/share/melih-motion-studio/vendor/` (tek kopya) | Aynı ortak `vendor/` | Aynı ortak `vendor/` |
| İki rol | `~/.claude/agents/*.md` (yerel alt ajan) | `~/.codex/agents/*.toml` (yerel alt ajan) | `~/.gemini/melih-motion-studio/roles/*.md` (çalışma zamanı `invoke_subagent` prompt'u) |
| İnce kalıcı kural | `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md` (veya dolu `AGENTS.override.md`) | `~/.gemini/GEMINI.md` |
| Kurulum kaydı | `~/.claude/melih-motion-studio.state.json` | `~/.codex/melih-motion-studio.state.json` | `~/.gemini/melih-motion-studio.state.json` |

- `CLAUDE_CONFIG_DIR`, `CODEX_HOME`, `GEMINI_HOME`, `MMS_VENDOR_DIR` ve `MMS_BACKUP_DIR` tanımlıysa bu dizinler esas alınır.
- `--project` kurulumunda müşteri reposuna **asla** 260 MB üçüncü parti skill, `.bak-*` yedek dosyası veya developer makinesinin mutlak `/home/...` yolu yazılmaz: vendor kütüphanesi kullanıcı düzeyinde paylaşılır, yedekler `~/.local/state/melih-motion-studio/backups/` altında tutulur ve proje `state.json` göreli yollar saklar.

### Kurulumun yapmadıkları

- Projelerinize GSAP, Motion veya Three.js **eklemez**.
- Kurulum sırasında ajan çalıştırmaz. `postinstall` veya sürekli çalışan bir servis yoktur.
- Üçüncü parti skill'lerdeki `hooks:` bloklarını (ör. `design-taste-frontend` `Stop` hook'u) asla üst skill dizinine açmaz; tüm üçüncü parti skill'ler izole `vendor/` alanında tutulur ve SHA-256 `treeDigest` ile doğrulanır.
- v1'den v2'ye `update` sırasında üst dizindeki yalnızca değişmemiş MMS kopyalarını temizler; elle düzenlediğiniz veya başka kaynaktan gelen skill'lere dokunmaz.
- Talimat dosyalarındaki metninizi, satır sonlarını (CRLF/LF) ve izinleri korur. Yazma atomiktir ve journal/rollback ile korunur. Aynı anda iki kurulum çalışamaz (çıkış kodu 75).

## Güncelleme, denetim ve kaldırma

```bash
npx --yes github:cevo1466/melih-motion-studio#main update --global --agent all
npx --yes github:cevo1466/melih-motion-studio#main doctor --global --agent all
npx --yes github:cevo1466/melih-motion-studio#main uninstall --global --agent all
```

- **update**: Vendor kütüphanesini, ana skill'i, rolleri ve ince yönlendirme kuralını sabitlenen SHA sürümlerine yükseltir; eski `<ad>@<eskiRef>` kopyalarını temizler.
- **doctor**: Manifest geçerliliği, etkin kural bloğu, ana skill, her 21 vendor skill'in SHA-256 `treeDigest` bütünlüğü, üst dizinde çakışma/hook sızıntısı, global kural dosyasında müşteri/sunucu talimatı hijyeni, `git`/araç ikilileri ve platform yetenek sınırlarını raporlar.
- **uninstall**: Yalnızca kurucunun eklediği ve değiştirilmemiş parçaları kaldırır; başka bir aracın hâlâ kullandığı ortak vendor/skill dosyalarını korur ve çapraz araç kapsama kopukluğu varsa uyarır.

## Kalıcı kural

Kurucu talimat dosyasına yalnızca ~120 token'lık ince bir **Tek Yetkili Orkestratör Yönlendiricisi** ekler. Tasarım felsefesi veya sektörel önyargı kural dosyasında değil, `SKILL.md` ve `references/` içinde yaşar. Tam metin: [`templates/default-workflow.md`](templates/default-workflow.md).

### Geçici istisnalar

| İfade | Etki |
| --- | --- |
| "bu görevde animasyon ekleme" | `motionTier: none` — hareket eklenmez |
| "tek ajanla çalış" | Alt ajan başlatılmaz |
| "sadece incele" / "sadece tasarımı değerlendir" | `audit` — hiçbir dosya ve hafıza yazılmaz |
| "konsept istemiyorum, direkt uygula" | Konsept motoru ve onay durağı atlanır |
| "hafıza tutma" | `.melih-motion-studio/` yazılmaz |

## Çağrı örnekleri

Skill adını yazmanıza gerek yok. Claude Code, Codex ve Antigravity'de aynı şekilde çalışır.

**Mevcut bir sitenin denetimi:**

```text
Sadece tasarımı değerlendir. Ana sayfayı header'dan footer'a kadar incele; en önemli üç sorunu ve mobil karşılıklarını yaz. Dosyalara dokunma.
```

**Sektöre özel sıfırdan site (ör. hukuk bürosu — statik/güven odaklı):**

```text
Ticaret hukuku büromuz için sade, güven veren ve KVKK uyumlu çok sayfalı kurumsal site tasarla. Önce konsept seçeneklerini göster, onaylayınca koda geç.
```

**Kısa yenileme isteği:**

```text
Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.
```

Kuralı kurmadıysanız (`--no-rules`) skill'i doğrudan çağırabilirsiniz: `/melih-motion-studio ...` (Claude/Antigravity) veya `$melih-motion-studio ...` (Codex).

## Ajans Tasarım İşletim Sistemi Neler Yapar?

- **Projeye özel sektör zekâsı (`scripts/strategy.mjs`, `references/sector-archetypes.md`)**: 7 sektör profili (`law-finance`, `hospitality-place`, `ecommerce-product`, `b2b-saas`, `corporate-service`, `portfolio-creative`, `editorial-content`) ve 4 hareket seviyesi (`none`, `subtle-ui`, `editorial-reveal`, `showcase-choreographed`). Awwwards/Supahero bir yetenektir, her müşteriye dayatılan zorunluluk değildir; animasyon gerekmeyen hukuk/kurumsal projeler statik olarak QC'den geçer.
- **Merkezi skill orkestrasyonu (`references/skill-registry.md`)**: 4 seviyeli öncelik hiyerarşisi ve çatışma matrisiyle 21 (+1) vendor skill'ini yönetir; her direktöre görev başına en çok 2–3 ilgili skill verir (context/token tüketimini ≥ %60 azaltır).
- **Güvenli ön-analiz (`scripts/analyze-tools.mjs`)**: Salt-okunur direktörlere `Bash` açmadan, ana ajan proje envanterini ve izinli salt-okunur tasarım sorgularını (`ui-ux-pro-max` `--persist` olmadan) çalıştırıp brife ekler.
- **13 aşamalı ajans iş akışı & Konsept Onay Kapısı**: Keşif, görsel varlık envanteri (`asset-inventory.md`), çok sayfalı sitemap/IA (`information-architecture.md`), konsept üretimi, **zorunlu onay (`concepts.mjs approve`)**, kodlama, çok sayfalı tarayıcı testi ve teslim raporu. `narrow` düzeltmeler gereksiz seremoni olmadan hızlı yoldan yürür.
- **Akıllı Creative Concept Engine (`scripts/concepts.mjs`)**: Sektöre göre değişen dönüşüm ağırlıklı puanlama, kromatik ΔE palet karşılaştırması (nötr beyaz/siyah zeminden etkilenmez), projeler arası 3/4 engel / 2/4 uyarı defteri (sıfır müşteri PII) ve `narrow` işler için `--technical-only` QC kapısı.
- **Çok sayfalı gerçek tarayıcı QC (`scripts/capture.mjs`, `scripts/perf.mjs`)**: Çoklu `--urls`, Vite/Next.js HMR dostu yükleme, `console.error` + HTTP ≥ 400 + kırık görsel tespiti, `--reduced-motion`, sıfır bağımlılıklı DOM erişilebilirlik denetimi, `--interact`, piksel-farkı faz doğrulaması, 4× CPU kısıtlı mobil FPS ve `--form-factor` destekli Lighthouse bütçesi.

## Bilinen kısıtlar

- **Antigravity (Gemini CLI):** Statik `.claude/agents/*.md` veya `.codex/agents/*.toml` rol dosyalarını otomatik kaydetmez. Kurucu dürüstçe çalışma zamanı rol prompt'larını `~/.gemini/melih-motion-studio/roles/` altına yazar; ana ajan bunları `invoke_subagent(TypeName: "research")` ile paralel çalıştırır.
- **Codex alt ajanları** yalnızca açıkça istenince başlatır; ince kural bu yetkiyi yazılı olarak verir.
- Claude Code proje düzeyinde `@AGENTS.md` içe aktarması kullanıyorsa (kod blokları hariç), kurucu ikinci bir kural bloğu yazmaz; yalnızca `AGENTS.md` üzerinden kapsama sağlar.
- **İzinler:** Claude Code, proje dışındaki vendor/skill dosyalarını okumak veya yerel sunucu/Chrome açmak için onay isteyebilir.
- `CODEX_HOME` kurulumdan sonra değiştirilirse yeni yolla önce `uninstall`, sonra `install` çalıştırın.

## Yerel deneme

```bash
npm ci
npm test                        # tüm birim, entegrasyon, gerçek Chromium ve 6 sektör ajans testleri
npm run test:pack               # npm pack → tarball'dan geçici HOME'a claude+codex+antigravity kurulumu
npm run test:network            # gerçek GitHub kaynaklarıyla geçici HOME'a kurulum ve kaldırma
node scripts/e2e-agents.mjs     # oturum açmadan senaryoları listele
npm run test:e2e:paid -- --only A1,B1 --tools claude
```

[Doğrulama sonuçları ve tarayıcı kontrolleri](docs/TEST-RESULTS.md) ayrı raporlanır.

## GitHub'a yayınlama

```bash
npx --yes github:cevo1466/melih-motion-studio#main install --global --agent auto --dry-run
```

## Kaynaklar ve lisans

- Bu paket MIT lisanslıdır ([LICENSE](LICENSE)).
- Üçüncü parti skill listesi ve sabit SHA'lar: [THIRD_PARTY.md](THIRD_PARTY.md).
- Doğrulanan sürümler ve platform belgeleri: [docs/VERSIONS.md](docs/VERSIONS.md).
