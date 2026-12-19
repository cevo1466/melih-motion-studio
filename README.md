# Melih Motion Studio

Claude Code ve Codex CLI için bir tasarım ve animasyon skill paketi. Bir kez kullanıcı düzeyinde kurulur. Sonrasında bir web sitesi tasarımı, ana sayfa yenileme, hero, animasyon ya da görsel denetim istediğinizde skill adını yazmanız gerekmez:

1. Ana ajan iki alt ajanı aynı anda başlatır: **design-director** ve **motion-director**.
2. İki sonucu birleştirir, kodu kendisi yazar.
3. Sonucu gerçek tarayıcıda test eder.

Backend, sunucu, DNS ve SMTP işlerinde akış devreye girmez.

```mermaid
flowchart TD
  U[Kullanıcının isteği] --> K[Kalıcı kurallar]
  K --> M[Melih Motion Studio]
  M --> H[Proje tasarım hafızası]
  H --> A[Ana ajan]
  A --> DD[Design Director]
  A --> MD[Motion Director]
  DD --> TK[Tasarım kararları]
  MD --> SB[Animasyon storyboard]
  TK --> KE[Kodlama ve entegrasyon]
  SB --> KE
  KE --> GT[Gerçek tarayıcı testleri]
  GT --> QC{Kalite kontrolü}
  QC -->|Başarılı| T[Teslim ve hafıza güncelleme]
  QC -->|Sorun bulundu| D[Düzeltme]
  D --> GT
```

## Kurulum

Tek komut. Ana skill'i, 21 bağımlılığı, iki rolü ve kalıcı kuralı birlikte kurar:

```bash
npx --yes github:cevo1466/melih-motion-studio#main install --global --agent both
```

Node.js 20 veya üzeri ve Git gerekir. `#main` güncel dalı kullanır. Aynı sürümü tekrar kurmak için `#main` yerine `#` ve tam commit kimliğini yazın.

| İstek | Komut |
| --- | --- |
| Yalnızca Claude Code | `… install --global --agent claude` |
| Yalnızca Codex | `… install --global --agent codex` |
| Yalnızca bu proje (repo içine, paylaşılabilir) | `… install --project --agent both` |
| React / Next.js projeleri için `gsap-react` ekle | `… install --global --agent both --with-react` |
| Kalıcı kural olmadan, yalnızca skill ve roller | `… install --global --agent both --no-rules` |
| Önce ne yapılacağını gör | `… install --global --agent both --dry-run` |

Kurulumdan sonra Claude Code veya Codex'te **yeni bir oturum açın**. Açık oturumlar eski talimatları kullanmaya devam eder.

### Kurulumun yaptıkları

| | Claude Code | Codex |
| --- | --- | --- |
| Ana skill + 21 bağımlılık | `~/.claude/skills/` | `~/.agents/skills/` |
| İki rol | `~/.claude/agents/design-director.md`, `motion-director.md` | `~/.codex/agents/design-director.toml`, `motion-director.toml` |
| Kalıcı kural | `~/.claude/CLAUDE.md` | `~/.codex/AGENTS.md` (dolu bir `AGENTS.override.md` varsa o) |
| Kurulum kaydı | `~/.claude/melih-motion-studio.state.json` | `~/.codex/melih-motion-studio.state.json` |

- `CLAUDE_CONFIG_DIR` ve `CODEX_HOME` tanımlıysa bu dizinler esas alınır.
- `--project` seçildiğinde aynı yapı proje kökünde kurulur (`.claude/`, `.codex/`, `.agents/skills/`, `CLAUDE.md`, `AGENTS.md`) ve yollar köke göre yazılır.

### Kurulumun yapmadıkları

- Projelerinize GSAP, Motion veya Three.js **eklemez**. Skill kurmak ile bir web projesine npm paketi eklemek ayrı işlerdir. Kütüphaneyi, ana ajan bir görev sırasında gerekirse ve en az sayıda ekler.
- Kurulum sırasında ajan çalıştırmaz. `postinstall` veya sürekli çalışan bir servis yoktur.
- Var olan dosyaları ezmez:
  - Aynı adlı bir skill'i başka kaynaktan kurduysanız ve içeriği sabitlenen sürümle birebir aynıysa doğrulanmış sayılır.
  - İçerik farklıysa sizin dosyanız korunur. Sabitlenen sürüm `~/.claude/melih-motion-studio/pinned/` altına konur ve roller o kopyayı kullanır.
- Talimat dosyalarındaki metninizi, satır sonlarını (CRLF/LF) ve izinleri korur. Yazmadan önce yedek alır (`*.melih-motion-studio.bak-*`). Yazma atomiktir.
- Kurulum yarıda kesilirse yaptığı her şeyi geri alır. Bir sonraki çalıştırmada yarım kalan işlemi temizler.
- Aynı anda iki kurulum çalışamaz; ikincisi kilit hatasıyla (çıkış kodu 75) durur.

## Güncelleme, denetim ve kaldırma

```bash
npx --yes github:cevo1466/melih-motion-studio#main update --global --agent both
npx --yes github:cevo1466/melih-motion-studio#main doctor --global
npx --yes github:cevo1466/melih-motion-studio#main uninstall --global --agent both
```

- **update**: Bağımlılıkları seçilen paket sürümünün sabitlediği commit'lere getirir. Talimat dosyalarında yalnızca yönetilen bloğu yeniler, ikinci bir blok eklemez. Elle değiştirdiğiniz dosya ve bloklara dokunmaz, bunları raporlar. Codex'te sonradan dolu bir `AGENTS.override.md` oluşturduysanız bloğu oraya taşır.
- **doctor**: Her araç için şunları ayrı ayrı denetler: etkin kural dosyası, bloğun tekil ve güncel olup olmadığı, ana skill, 21 bağımlılığın her biri, iki rol. Bu komut yalnızca dosyaları denetler; ajanların gerçek bir oturumda başlatıldığını doğrulamaz.
- **uninstall**: Yalnızca kurucunun eklediği ve sonradan değiştirilmemiş parçaları kaldırır. Önceden var olan skill'leriniz, sonradan eklediğiniz kurallar ve değiştirdiğiniz dosyalar yerinde kalır. Kural dosyası kurulumdan önceki haline bayt düzeyinde döner.

## Kalıcı kural

Kurucu talimat dosyasına aşağıdaki işaretçiler arasında kısa bir blok ekler. Ayrıntılı kurallar skill'in `references/` dizinindedir ve gerektiğinde okunur.

```markdown
<!-- melih-motion-studio:begin -->
## Melih Motion Studio
Bu kural yalnızca ana ajan için geçerlidir. Bir web sitesi veya arayüz oluşturma, yeniden tasarlama, görsel denetim, hero, etkileşim ya da animasyon talebi aldığında kullanıcı adını yazmasa bile melih-motion-studio skill'ini kullan. …
<!-- melih-motion-studio:end -->
```

Tam metin: [`templates/default-workflow.md`](templates/default-workflow.md). Bloğu kaldırmak için `uninstall` çalıştırın ya da işaretçiler dahil bloğu elle silin.

### Geçici istisnalar

İsteğinize şu ifadelerden birini eklediğinizde kural o görev için buna göre davranır:

| İfade | Etki |
| --- | --- |
| "bu görevde animasyon ekleme" | Hareket eklenmez |
| "tek ajanla çalış" | Alt ajan başlatılmaz |
| "sadece incele" / "sadece tasarımı değerlendir" | Hiçbir dosya değişmez, proje hafızası da yazılmaz |
| "konsept istemiyorum, direkt uygula" | Üç konsept adımı atlanır |
| "hafıza tutma" | `.melih-motion-studio/` yazılmaz |

Dar kapsamlı istekler (örneğin "mobil menüdeki taşmayı düzelt") yalnızca o alanı değiştirir. Yeni hero üretilmez.

## Çağrı örnekleri

Skill adını yazmanıza gerek yok. Aşağıdakiler Claude Code'da da Codex'te de aynı şekilde çalışır.

**Mevcut bir sitenin denetimi:**

```text
Sadece tasarımı değerlendir. Ana sayfayı header'dan footer'a kadar incele; en önemli üç sorunu ve mobil karşılıklarını yaz. Dosyalara dokunma.
```

**Sıfırdan animasyonlu hero:**

```text
Bu proje için yeni bir ana sayfa yap. Ürünümüz tek cümlelik bir hikâyeyi animasyonlu storyboard'a çeviriyor. İlk ekranda ürünün ne işe yaradığı anlaşılsın ve "Örneği izle" düğmesi hemen görünsün.
```

**Kısa yenileme isteği** (yeni oturumda tek başına yeterli):

```text
Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın.
```

Kuralı kurmadıysanız (`--no-rules`) skill'i doğrudan çağırabilirsiniz:

- Claude Code: `/melih-motion-studio ana sayfamı yenile`
- Codex: `$melih-motion-studio ana sayfamı yenile`

## Skill neler yapar

- **Proje tasarım hafızası** (`.melih-motion-studio/`): Marka, tasarım sistemi, hareket sistemi, kararlar, referanslar ve denetim raporu projeye özel tutulur, sonraki görevlerde okunur. Bilgi projeler arasında taşınmaz.
  - Hero'dan önce zorunlu **marka değerlendirmesi** yapılır: hedef kitle, ürün vaadi, somut kanıt ve ana dönüşüm hedefi. `memory.mjs check` boş alanı reddeder.
  - **Ölçülebilir geri bildirim:** Kabul, ret ve revize kararları nedeni, kanıt ekran görüntüsü ve ölçümüyle kaydedilir (`memory.mjs feedback`). Reddedilen konseptler sonraki turlarda engellenir.
- **Creative Concept Engine** ([ayrıntı](skills/melih-motion-studio/references/creative-concept-engine.md)): Yeni site, kapsamlı redesign ve hero işlerinde kodlamadan önce çalışır. Dar kapsamlı düzeltmelerde çalışmaz.
  - Ana ajan markayı, kitleyi, rakipleri ve değer önerisini analiz eder, en az üç gerçekten farklı konsept yazar.
  - İki direktör konseptleri bağımsız olarak altı kriterde puanlar: özgünlük, marka uyumu, görsel kalite, hikâye anlatımı, kullanılabilirlik, performans.
  - En güçlü konsept gerekçesiyle seçilir; art direction, storyboard ve animasyon koreografisi yazılır.
  - `scripts/concepts.mjs` her adımı denetler. Projeler arası parmak izi defteri aynı hero düzeni, palet, teknik ve kompozisyonun tekrarını engeller. Deftere marka içeriği yazılmaz.
- **Gelişmiş hareket sistemi**: 14 teknoloji için seçim rehberi ve 17 teknik kartı vardır (scroll storytelling, text reveal, clip-path, WebGL distortion ve diğerleri). En az bağımlılık ilkesi uygulanır.
- **Tasarım ve hareket ölçütleri**: design-director unslop, design-taste-frontend, impeccable, ui-ux-pro-max ve [hallmark](https://github.com/Nutlope/hallmark) ile çalışır. motion-director GSAP skill'lerinin yanında [Emil Kowalski'nin skill'lerinden](https://github.com/emilkowalski/skills) altısını kullanır: emil-design-eng, animate, choreograph, animation-performance, interrupt-ui, review-animations. Tam liste ve sabit commit'ler: [`THIRD_PARTY.md`](THIRD_PARTY.md).
- **Görsel kalite kontrolü**:
  - 360, 390, 768, 1024, 1440 ve 1920 px genişliklerde, animasyonun %0, %25, %50, %75 ve %100 fazlarında ekran görüntüsü alınır.
  - Bir faz ancak komşu fazlarla piksel farkı varsa doğrulanmış sayılır. Değişen bölge, beklenen sahne durumu (`--expect`), geri sarma ve yarıda kesme otomatik denetlenir.
  - Performans masaüstünde ve 390 px, CPU 4× kısıtlı mobil profilde ölçülür: FPS, düşen kare, uzun görevler (`--perf`, isteğe bağlı `--low-end`).
  - Aynı iki ajandan ikinci değerlendirme istenir. Teknik testlerin geçmesi yetmez: kalite kapısı (`concepts.mjs gate`) Awwwards ölçütleriyle yaratıcı puan ve konsepte sadakat de ister.
  - En fazla üç düzeltme döngüsü yapılır.
- **Performans bütçesi**: Lighthouse hedefleri ≥ 90/95/95/95, LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms (yalnızca saha verisinden). Laboratuvar ve saha ölçümleri ayrı raporlanır. Ölçülmeyen değer başarılı sayılmaz.

Görev sırasında Playwright gerekirse projeye değil `~/.cache/melih-motion-studio/tools` dizinine kurulur. Komutu ve indirmeyi ana ajan size bildirir.

## Bilinen kısıtlar

- **Codex alt ajanları** yalnızca açıkça istenince başlatır. Kalıcı kural bu isteği yazılı olarak sağlar. Yine de yerel talimatlarınız, izin modunuz veya ortam kısıtlarınız ajanların başlatılmasını engelleyebilir. Bu durumda ana ajan incelemeleri sırayla yapar ve bunu açıkça söyler.
- Claude Code proje düzeyinde `AGENTS.md` dosyasını yalnızca `@AGENTS.md` ile içe aktarırsanız okur. Bu durumda kurucu bloğu yalnızca `AGENTS.md` dosyasına yazar, böylece bir istek için tek ajan çifti çalışır.
- **İzinler:** Claude Code, proje dışındaki skill dosyalarını (`~/.claude/skills/...`) okumak, yerel sunucu açmak ya da Chrome'u başlatmak için onay isteyebilir. Kurucu izin ayarlarınızı değiştirmez. Onay verebilir ya da kendi `settings.json` dosyanızda `permissions.additionalDirectories` içine `~/.claude/skills` ekleyebilirsiniz. Onay verilmeyen adımları (ör. tarayıcı testi) ana ajan "yapılamadı" olarak raporlar.
- `design-taste-frontend` yaklaşık 122 MB'dir ve her araç için ayrı kopyalanır.
- `CODEX_HOME` değerini kurulumdan sonra değiştirirseniz Codex skill'leri (`~/.agents/skills`) önceki kurulum kaydıyla eşleşmeyebilir. Bu durumda `doctor` çakışmayı raporlar. Yeni `CODEX_HOME` ile önce `uninstall`, sonra `install` çalıştırın.

## Yerel deneme

```bash
npm ci
npm test                        # çevrimdışı birim + entegrasyon testleri
npm run test:pack               # npm pack → tarball'dan geçici HOME'a kurulum
npm run test:network            # gerçek GitHub kaynaklarıyla geçici HOME'a kurulum ve kaldırma
node scripts/e2e-agents.mjs     # oturum açmadan senaryoları listele
npm run test:e2e:paid -- --only A1,B1 --tools claude
npm run test:e2e:paid -- --tools codex

# Tarball'dan elle deneme (geçici HOME ile)
npm pack
HOME=$(mktemp -d) npx --yes --package ./melih-motion-studio-1.0.0.tgz melih-motion-studio install --global --agent both
```

Gerçek oturumlar abonelik kotanızı tüketebilir veya hesabınızın API ücretlendirmesine tabi olabilir. `test:e2e:paid` komutu bu oturumları başlatır. Claude için varsayılan oturum bütçesi 6 USD'dir. Test sonuçları ve ham günlükler yerel önbellekte kalır. Günlükler özel bilgiler içerebilir, paylaşmadan önce inceleyin.

[Gerçek oturumların sonuçları ve tarayıcı kontrolleri](docs/TEST-RESULTS.md) ayrı raporlanır. Codex testinde `codex --version` ile çalışan sürümü kontrol edin. 0.177.4 ile test edildi. Alt ajan doğrulaması için yerel oturum kayıtları gerekir.

Yalnızca testlerde kullanılan ortam değişkenleri: `MMS_GIT_BASE` (git kaynak tabanı), `MMS_MANIFEST` (manifest yolu), `MMS_CACHE_DIR` (git önbelleği), `MMS_FAULT_INJECTION` (kesinti benzetimi).

## GitHub'a yayınlama

`main` dalına gönderilen paketi kurmadan kontrol etmek için aşağıdaki komutu kullanın.

```bash
npx --yes github:cevo1466/melih-motion-studio#main install --global --agent both --dry-run
```

npm'de yayın gerekmez. Bir sürüm etiketi yayınlandığında kurulum komutunda `#main` yerine o etiketi kullanabilirsiniz.

## Kaynaklar ve lisans

- Bu paket MIT lisanslıdır ([LICENSE](LICENSE)).
- Bağımlı skill'ler pakete dahil edilmez. Kurulumda her biri kendi kaynağından, sabitlenen commit'ten çekilir. Liste ve lisanslar: [THIRD_PARTY.md](THIRD_PARTY.md).
- Doğrulanan sürümler ve belgeler: [docs/VERSIONS.md](docs/VERSIONS.md).
