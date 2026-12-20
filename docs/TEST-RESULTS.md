# Test sonuçları

## 2026-12-20 — v2.0 Ajans Tasarım İşletim Sistemi (Merkezi Orkestrasyon, Vendor İzolasyonu, 7 Sektör, Antigravity, Onay Kapısı)

- `npm test` (sistem Chrome'u + araç önbelleğindeki Playwright 1.66.1 ile): **230/230 geçti, 0 hata, 0 atlandı (~24 s).**
  - **Gerçek tarayıcı (Chromium) testleri (6/6 geçti):** `test/capture.test.js` (5 test: hareketli faz piksel farkı, statik sahte animasyon reddi, yarıda kesme zıplaması + beklenen sahne, masaüstü + 4× CPU kısıtlı 390 px mobil profil, Review Focus #5 açık SSE/HMR soketi + 404 kırık görsel + `console.error` + DOM a11y + `prefers-reduced-motion` + çoklu URL + eksik `--hero`) + `test/agency-scenarios.test.js` (statik çok sayfalı Hukuk Bürosu animasyonsuz QC geçişi).
  - **6 Sektörlü Ajans Strateji & Token Ölçümü (`test/agency-scenarios.test.js` + `test/strategy.test.js`):**

| Sektör | Arketip | Motion Tier | Hero Faz Zorunluluğu | Ağırlıklar (T/K/D/İ/Y) | Design Director (≤3) | Motion Director (≤3) | Skill Yükü Azalması |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Hukuk Bürosu | `law-finance` | `none` | Hayır | 0.25 / 0.35 / 0.20 / 0.15 / 0.05 | `impeccable`, `unslop`, `ui-ux-pro-max` | `review-animations` | **%81** |
| Butik Otel | `hospitality-place` | `editorial-reveal` | Evet | 0.30 / 0.20 / 0.25 / 0.15 / 0.10 | `hallmark`, `impeccable`, `unslop` | `choreograph`, `gsap-scrolltrigger`, `gsap-react` | **%71** |
| E-Ticaret (Özel Kahve) | `ecommerce-product` | `subtle-ui` | Hayır | 0.20 / 0.25 / 0.35 / 0.10 / 0.10 | `impeccable`, `emil-design-eng`, `unslop` | `emil-design-eng`, `interrupt-ui`, `animate` | **%76** |
| AI B2B SaaS | `b2b-saas` | `editorial-reveal` | Evet | 0.25 / 0.25 / 0.25 / 0.15 / 0.10 | `design-taste-frontend`, `impeccable`, `unslop` | `choreograph`, `gsap-scrolltrigger`, `gsap-react` | **%71** |
| Restoran | `hospitality-place` | `editorial-reveal` | Evet | 0.30 / 0.20 / 0.25 / 0.15 / 0.10 | `hallmark`, `impeccable`, `unslop` | `choreograph`, `gsap-scrolltrigger`, `animation-performance` | **%71** |
| Kişisel Portföy | `portfolio-creative` | `showcase-choreographed` | Evet | 0.35 / 0.15 / 0.10 / 0.15 / 0.25 | `hallmark`, `design-taste-frontend`, `emil-design-eng` | `choreograph`, `gsap-timeline`, `gsap-scrolltrigger` | **%71** |

  - **İzolasyon, Güvenlik ve Hijyen Doğrulamaları:** Üst dizinde yalnızca `1` skill (`melih-motion-studio`, v1'deki 22 üst-seviye skill'den ~%95 tetikleme yüzeyi azalması), ince kural şablonu (`≤ 900` karakter), `design-taste-frontend` `Stop` hook izolasyonu, `allowedRoots` daraltması (`~/.bashrc` kaçış reddi), v1→v2 temiz geçiş, `--project` kurulum/kaldırma sonrası müşteri reposunda 0 `.bak-*` / 0 üçüncü parti skill / 0 mutlak yol sızıntısı, global defterde 0 müşteri PII sızıntısı, onay kapısı (`concepts.mjs approve`) ve kromatik ΔE (`> 25` farklı marka vurgusu vs `< 12` yakın ton).
- `npm run test:pack`: **GEÇTİ** — `claude 22/2, codex 22/2, antigravity 22/2 (tarball 76 dosya)`, üst skill dizinlerinde yalnızca `melih-motion-studio`, `doctor --agent all` çıkış `0`.
- **Gerçek canlı API / abonelik oturum testi (`npm run test:e2e:paid`)** abonelik kotası ve maliyet gerektirdiği için bu koşuda otomatik çalıştırılmadı; yeni çok sektörlü `SECTOR_SCENARIOS` (`S1`–`S3`) `scripts/e2e-agents.mjs` içine eklendi ve açık onayla çalıştırılabilir.

## 2026-12-19 — Creative Concept Engine, faz doğrulaması, mobil performans, geri bildirim

- `npm test` (sistem Chrome'u + araç önbelleğindeki Playwright 1.66.1 ile): **173/173 geçti, 0 atlandı.** Yeni testler:
  - `test/capture.test.js`: Gerçek tarayıcıda dört senaryo çalıştı. (1) Hareketli fazlar piksel farkıyla doğrulanıyor; geri sarma ve yarıda kesme tutarlı. (2) Seek çalıştığı halde ekranı değiştirmeyen animasyon (`static-anim.html`) artık **doğrulanmamış** sayılıyor. (3) Kesilince başa zıplayan animasyon (`jump-anim.html`) yakalanıyor; beklenen sahne durumu denetleniyor. (4) Masaüstü ve CPU 4× kısıtlı 390 px mobil profil ölçülüyor. Piksel farkı, kare/uzun görev özeti, bütçe ve kesme kararı için saf işlev testleri de eklendi.
  - `test/concepts.test.js` (18 test): analiz alanları, en az üç konsept, gerçekten farklı konseptler, sözlük değerleri, iki direktörün bağımsız altı kriterli puanları, seçim-puan tutarlılığı, art direction/storyboard/koreografi, hareket yasağında `static`, projeler arası defter ve proje içi reddedilen konsept engeli, `commit` sonrası hafıza yazımı. Kalite kapısı, teknik testler geçse de yaratıcı puan düşükse kalıyor. `narrow` ve `audit` işleri reddediliyor.
  - `test/memory.test.js`: marka değerlendirmesi denetimi; kabul/ret/revize geri bildirimi (neden, kanıt, ölçüm, konsept parmak izi); geçersiz ve proje dışı kanıtın reddi.
  - `test/e2e-agents.test.js`: ikinci QC'nin aynı iki rolle "Mod: C" olarak yapıldığının tespiti (Claude SendMessage veya yeniden başlatma, Codex send_input). Ayrıca QC çekimi, konsept motoru, QC kapısı kaydı ve teslim raporu denetimleri; A3'te (dar kapsam) konsept motorunun çalışmadığının denetimi.
  - `test/creative.test.js`: SKILL.md, roller, kapsam, QC, hafıza ve performans belgelerinin yeni davranışları içerdiği.
- Örnek projede komut satırı akışı (init → check → commit → capture → gate) baştan sona çalıştırıldı. Teknik koşulların hepsi geçtiği halde motion-director'ın yaratıcı puanı 6,7 olduğu için kapı **KALDI** dedi ve kayıt `concepts.json` dosyasına yazıldı.
- `npm run test:pack`: **geçti** (`claude 22/2`, `codex 22/2`; tarball yeni betikleri ve belgeyi içeriyor).
- **Gerçek ajan testi (`--paid`) bu değişikliklerle henüz çalıştırılmadı.** `scripts/e2e-agents.mjs` A1 ve B1 için artık tam akışı tek koşuda denetliyor: paralel alt ajanlar, 6/6 hafıza, marka değerlendirmesi, konsept motoru, gerçek kod değişikliği, QC çekimi, aynı iki rolle ikinci QC, kalite kapısı kaydı ve teslim raporu. Çalıştırmak abonelik kotası tüketir: `node scripts/e2e-agents.mjs --paid --tools claude --only A1,B1,A3`.

## 2026-12-18

## Otomatik testler
- `npm test` (sistem Chrome'u + Playwright ile): **129/129 geçti** (`test/e2e-agents.test.js` içindeki 7 yeni değerlendirme testi ve gerçek tarayıcı faz çekimi testi dahil).
- `npm run test:pack` (`scripts/pack-test.mjs`): **geçti**. Tarball'dan, başka bir cwd ve geçici HOME ile kuruldu: `claude 15/2`, `codex 15/2`. Kural dosyalarında npx önbelleğine bağlantı yok.
- `npm run test:network` (`scripts/smoke-network.mjs`): **geçti**. Gerçek GitHub kaynakları ve sabit SHA'larla `15/2`, `--with-react` ile `16/2`. İkinci kurulumda değişiklik olmadı, kaldırma sonrası geçici HOME temiz.

## Gerçek ajan testi (`--paid`, global kurulum, geçici HOME, iki örnek proje)

`scripts/e2e-agents.mjs` betiği sıkılaştırıldı: Claude'da yalnızca tamamlanan görev bildirimleri geçerli sayılıyor, kullanım sınırı/erken sonlanma mesajları başarılı oturum olarak kabul edilmiyor, Codex'te ise alt oturum kayıtları (`parent_thread_id`, `agent_role`, `task_started`/`task_complete` ve zaman örtüşmesi) üzerinden doğrulama yapılıyor. Ayrıca yalnızca `.melih-motion-studio/` oluşması site değişikliği sayılmıyor.

### Codex CLI 0.177.4 (geçici npm kurulumu) — 8/8 GEÇTİ
| Senaryo | Sonuç | Not |
| --- | --- | --- |
| A1 Ana sayfamı yenile | GEÇTİ | İki ajan paralel çalıştı (`design-director` 0→30,8 s, `motion-director` 4,4→21,6 s), site değişti (`index.html`, `styles.css`, `menu.js`), 6/6 hafıza dosyası oluştu. |
| A2 Sadece tasarımı değerlendir | GEÇTİ | İki ajan tamamlandı, dosya değişmedi, hafıza oluşmadı. |
| A3 Mobil menü taşması | GEÇTİ | İki ajan tamamlandı, `menu.js` ve `styles.css` güncellendi, hero bölümü değişmedi. |
| A4 SMTP | GEÇTİ | 0 ajan, yalnızca `config/smtp.json` (`port: 465`) düzeltildi. |
| A5 Animasyon ekleme | GEÇTİ | İki ajan tamamlandı, site değişti, yeni hareket eklenmedi. |
| A6 Tek ajanla çalış | GEÇTİ | 0 ajan, site değişti. |
| B1 Ana sayfamı yenile (2. proje) | GEÇTİ | İki ajan paralel çalıştı (`design-director` 0→28,7 s, `motion-director` 5,8→31,0 s), site değişti, 6/6 hafıza dosyası oluştu. |
| B4 SMTP (2. proje) | GEÇTİ | 0 ajan, yalnızca `config/smtp.json` (`port: 465`) düzeltildi. |

- **Not (A3 izole yeniden çalıştırma — kota engeli):** A3 için örnek projedeki ilgisiz 3 sütunlu kart taşmasını ayırmak üzere `scripts/e2e-agents.mjs` güncellendi; bu senaryonun tekil yeniden çalıştırması (`e2e-final-menu`) iki direktörü başarıyla tamamladıktan sonra Codex kullanım sınırına takıldı (sıfırlanma: İstanbul saatiyle 16.12). Bu bir ürün hatası değil, abonelik kota engelidir.

### Codex CLI 0.166.0 (önceki yerel kurulum — ortam engeli)
- Kural tetiklendi (`Melih Motion Studio akışı`), A2'de dosya değişmedi, A4'te 0 ajan başlatıldı.
- **Ortam engeli:** Bu kurulumda `codex-code-mode-host` yardımcı ikili dosyası eksik olduğu için `spawn_agent` ve dosya araçları çalışmadı. `0.177.4` sürümünde bu eksiklik yok ve 8/8 senaryo geçti.

### Claude Code 2.1.352
| Senaryo | Sonuç | Not |
| --- | --- | --- |
| A2 Sadece tasarımı değerlendir | GEÇTİ | 2 ajan tamamlandı, dosya değişmedi, hafıza oluşturulmadı. |
| A3 Mobil menü taşması | GEÇTİ | 2 ajan tamamlandı, site değişti, hero bölümü değişmedi. |
| A4 SMTP | GEÇTİ | 0 ajan, yalnızca `config/smtp.json` (`port: 465`) düzeltildi. |
| A5 Animasyon ekleme | GEÇTİ | Site değişti, yeni hareket eklenmedi. |
| A6 Tek ajanla çalış | GEÇTİ | 0 ajan, site değişti. |
| B4 SMTP (2. proje) | GEÇTİ | 0 ajan, yalnızca `config/smtp.json` (`port: 465`) düzeltildi. |
| A1 Ana sayfamı yenile | 1. turda hafıza eksik; 2. ve 3. denemeler **kota engeli** | 1. turda iki ajan paralel çalıştı (`design` 35,3→71,0 s, `motion` 42,6→75,0 s), site değişti; hafızada 6 yerine 1 dosya oluştu. |
| B1 Ana sayfamı yenile (2. proje) | 1. turda hafıza eksik; 2. ve 3. denemeler **kota engeli** | 1. turda iki ajan paralel çalıştı (`design` 18,9→47,2 s, `motion` 22,9→50,9 s), site değişti; hafıza oluşmadı. |

- **Ürün hatası vs. kota engeli ayrımı:** 1. turdaki hafıza eksikliği üzerine `SKILL.md`'de 6 hafıza dosyası zorunlu hale getirildi. 2. turda iki ajan paralel başlatıldı ve 6/6 hafıza dosyası oluştu; ancak `motion-director` 5 saatlik Claude Pro kullanım sınırına takılıp erken sonlandı (`You've hit your 5-hour limit`) ve site dosyaları yazılamadı. 3. doğrulama denemesinde ise iki istek de doğrudan kota reddi (`rate_limit_info.status = rejected`) aldı. Düzeltilen değerlendirme betiği bu iki kota denemesini artık **KALDI** olarak işaretliyor. Claude Pro A1/B1 yeniden testi, kota İstanbul saatiyle 16.10'da yenilendikten sonra tekrarlanmalıdır.

### Antigravity (Gemini 4 Neon) — Kalan 3 senaryo iş akışı doğrulaması (A1, B1, A3)

Claude Pro ve Codex CLI kotalarının yenilenmesini beklemeden, `melih-motion-studio` iş akışını, rol talimatlarını (`roles/design-director.md`, `roles/motion-director.md`), 6 dosyalık proje hafızasını ve Chrome görsel QC döngüsünü uçtan uca doğrulamak için kalan üç senaryo (`A1`, `B1`, `A3` izole kartlarla) doğrudan Antigravity üzerinde gerçek paralel salt-okunur alt ajan çiftleriyle çalıştırıldı. (Not: Bu koşu skill/rol/QC akışını doğrular; Claude Code veya Codex CLI ikili dosyasının kendi yerine geçmez.)

| Senaryo | Sonuç | Paralel direktörler & QC | Chrome (6 genişlik × 5 faz) |
| --- | --- | --- | --- |
| A1 Ana sayfamı yenile (Tarifçi) | GEÇTİ | 2 paralel salt-okunur alt ajan + aynı çiftle 2. görsel QC (Design 4.55/5, Motion 4.8/5) + 1 düzeltme döngüsü; 6/6 hafıza dosyası. | 54 görüntü, 30/30 faz doğrulandı (`seek: hook`), 5/5 benzersiz faz, 0 yatay taşma, 0 sayfa hatası. |
| B1 Ana sayfamı yenile (Atlas Lojistik) | GEÇTİ | 2 paralel salt-okunur alt ajan + aynı çiftle 2. görsel QC (Design 4.7/5, Motion 4.4/5) + 1 düzeltme döngüsü (`.alert-strip` 5 faz boyunca sabit 469 px); 6/6 hafıza dosyası. | 54 görüntü, 30/30 faz doğrulandı (`seek: hook`), 5/5 benzersiz faz, 0 yatay taşma, 0 sayfa hatası. |
| A3 Mobil menü taşması (izole kartlarla) | GEÇTİ | 2 paralel salt-okunur alt ajan + aynı çiftle 2. görsel QC (her iki direktörden 0 kritik / 0 önemli ile **ONAYLANDI**); `heroUntouched: true`; 6/6 hafıza dosyası. | 54 görüntü, 6 genişlikte 0 yatay taşma, 0 sayfa hatası; 360/390/768 px'te aç/kapa (`aria-expanded`, `inert`), `Escape` ve odak dönüşü doğrulandı. |

## Üretilen sitelerin gerçek Chrome doğrulaması

Sistem Chrome'u ile `skills/melih-motion-studio/scripts/capture.mjs` üzerinden 6 genişlikte (`360, 390, 768, 1024, 1440, 1920 px`) ve 5 animasyon fazında kontrol edildi:

| Çıktı | Görüntü | Yatay taşma | Sayfa hatası | Not |
| --- | --- | --- | --- | --- |
| Claude 1. tur — A1 (Tarifçi) | 54 | Yok | 0 | Tüm genişliklerde temiz. |
| Claude 1. tur — B1 (Atlas Lojistik) | 54 | Yok | 0 | Tüm genişliklerde temiz. |
| Codex 0.177.4 — A1 (Tarifçi) | 54 | Yok | 0 | Tüm genişliklerde temiz. |
| Codex 0.177.4 — B1 (Atlas Lojistik) | 54 | Yok | 0 | Tüm genişliklerde temiz. |
| Codex 0.177.4 — A5 (Tarifçi, animasyonsuz) | 54 | Yok | 0 | Tüm genişliklerde temiz. |
| Codex 0.177.4 — A3 (Tarifçi, mobil menü) | 54 | Yalnızca ilgisiz `.features` kartları (360, 390 px) | 0 | Menü 360 ve 390 px'te `aria-expanded` ile açılıp kapanıyor; başlık (`headerRight ≤ viewport`) ve tüm menü bağlantıları ekrana sığıyor. |
| Codex 0.177.4 — A6 (Tarifçi, yalnız hero) | 54 | 360, 390, 768 px (kapsam dışı eski menü/kartlar) | 0 | İstek yalnızca hero bölümünü kapsadığı için eski menü ve kartlara dokunulmadı. |
