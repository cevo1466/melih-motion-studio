# Creative Concept Engine

Kodlamadan önce yürütülen yaratıcı konsept değerlendirme ve müşteri onay aşaması. Mevcut iki ajanlı yapıyı kullanır; yeni ajan eklemez. Her adım `scripts/concepts.mjs` ve `scripts/strategy.mjs` ile denetlenir; böylece "üç konsept yaptım" demek yetmez, kanıtı dosyada durur.

## Ne zaman çalışır

| İş | Konsept motoru |
| --- | --- |
| `build` (yeni site veya sayfa) | **Evet**, `--kind build --archetype … --motion-tier …` |
| `redesign` (kapsamlı yenileme) | **Evet**, `--kind redesign --archetype … --motion-tier …` |
| Hero tasarımı veya yeniden tasarımı ("hero bölümünü yenile") | **Evet**, `--kind hero`. Yalnızca hero değişir. |
| `narrow` (tek hata, tek bileşen, hero içindeki bir düzeltme dahil) | **Hayır**. Betik `narrow` turunu reddeder; QC için `gate --technical-only` kullanılır. |
| `audit` | **Hayır**. Hiçbir dosya yazılmaz. |
| Kullanıcı "konsept istemiyorum, direkt uygula" dedi | Atlanır (veya `approve --waive`) ve teslim raporunda belirtilir. |

## Akış

```text
analyze-tools.mjs → strategy.mjs → memory.mjs init → brand-context.md "Marka değerlendirmesi" → memory.mjs check
→ concepts.mjs init --kind … --archetype … --motion-tier … [--force] → ana ajan analiz + en az 3 tez
→ iki direktör aynı turda, bağımsız: konsept alanları + 6 kriterli puan (Mod B, yalnız seçili ≤3 skill)
→ ana ajan seçer → art direction (+ gerekiyorsa storyboard ve koreografi) → concepts.mjs check
→ MÜŞTERİ / KULLANICI ONAYI (concepts.mjs approve --by …) → concepts.mjs commit
→ uygulama → capture.mjs --urls … → perf.mjs → aynı iki direktörle Mod C → concepts.mjs gate --record
```

### 1. Analiz (ana ajan)

`concepts.draft.json` içindeki `analysis` alanını doldur. Kaynağı belli olmayan bilgiyi uydurma; `"doğrulanmalı"` yaz.

| Alan | İçerik |
| --- | --- |
| `brand` | Marka karakteri, ses tonu, kaçınılacaklar |
| `audience` | Birincil kitle ve ilk ekranda aradığı şey |
| `competitors` | En az 2 rakip: `name`, `pattern` (sitelerinde gördüğün kalıp), `differentiation` (bizi ayıran) |
| `valueProposition` | Ürün vaadi, tek cümle |
| `proof` | Somut kanıt ve kaynağı (puan, müşteri, ölçüm). Yoksa `"doğrulanmalı"`. |
| `conversionGoal` | Ana dönüşüm hedefi ve ölçütü (ör. deneme başlatma, randevu, sepet, CTA tıklama oranı) |

Aynı bilgiler `brand-context.md` içindeki **Marka değerlendirmesi** bölümüne de yazılır. `memory.mjs check` boş veya çöp değerleri (`-`, `TBD`, `N/A`) reddeder.

### 2. Konseptler (en az 3, gerçekten farklı)

Her konsept şu alanları taşır:

| Alan | Anlamı | Kim doldurur |
| --- | --- | --- |
| `thesis`, `metaphor` | Tek cümlelik tez ve görsel metafor | ana ajan |
| `visualIdentity` | Görsel kimlik: doku, imge, ikon dili | design-director |
| `typography` | Font ailesi, ölçek karakteri | design-director |
| `palette` | En az 3 hex renk (sabit marka paleti varsa `fixedBrandPalette: true` ile çeşitlilik düzen/kompozisyondan sağlanır) | design-director |
| `composition` | Sözlükten: `symmetric`, `asymmetric`, `diagonal`, `layered-depth`, `grid-break`, `single-focus`, `horizontal-narrative`, `radial`, `modular-grid` ya da `other:<ad>` | design-director |
| `heroLayout` | Sözlükten: `centered-stack`, `split-media`, `full-bleed-media`, `editorial-asymmetric`, `typographic-poster`, `product-stage`, `scroll-scene`, `grid-mosaic`, `layered-collage`, `interactive-canvas` ya da `other:<ad>` | design-director |
| `storytelling` | İlk kareden sonraki bölüme kadar hikâye | motion-director |
| `motion.approach`, `motion.technique` | Animasyon yaklaşımı ve ana teknik: [teknik kartlarından](motion/tech-selection.md) biri, sakin ajans kartları (`subtle-ui-polish`, `editorial-image-reveal`, `modal-drawer-sheet`, `interactive-filter-transition`) ya da `Motion Tier: none` için `static` | motion-director |

İki konsept hero düzeni, kompozisyon, hareket tekniği ve palet boyutlarından **ikisinde** aynıysa betik onları `"gerçekten farklı değil"` diye reddeder (`fixedBrandPalette: true` iken palet hariç tutulur).

### 3. Bağımsız değerlendirme

İki direktör aynı turda, birbirinin çıktısını görmeden her konsepti 1–5 arası puanlar ve her konsept için gerekçe (`note`) yazar:

| Kriter (`evaluations.<rol>.<id>`) | Soru |
| --- | --- |
| `originality` (Özgünlük) | Bu projenin önceki konseptlerinden ve yaygın şablonlardan farklı mı? |
| `brandFit` (Marka uyumu) | Marka karakterine, sektör arketipine ve kitleye uyuyor mu? |
| `visualQuality` (Görsel kalite) | Sektörüne uygun yüksek zanaat çıtasına (vitrin/portföyde Awwwards, Supahero, CSS Design Awards düzeyi) ulaşabilir mi? |
| `storytelling` (Hikâye anlatımı) | Ürünün/hizmetin faydasını ilk kareden itibaren anlatıyor mu? |
| `usability` (Kullanılabilirlik) | Ana mesaj, dönüşüm akışı ve eylem ilk karede net ve erişilebilir mi? |
| `performance` (Performans) | Mobilde bütçe içinde kalabilir mi? |

İki direktörün puanları birebir aynıysa betik bağımsızlık uyarısı verir.

### 4. Seçim

Toplam puan, iki direktörün kriter toplamlarının ortalamasıdır (en çok 30). En yüksek puanlı konsepti seç ve `selection.rationale` alanına en az 40 karakterlik bir gerekçe yaz. Başka bir konsept seçeceksen `selection.override` alanına nedenini yaz; yoksa betik reddeder.

### 5. Seçilen konsept için üretim planı (Motion Tier uyumlu)

- `artDirection`: `summary`, `typeScale`, `colorTokens`, `layout`, `imagery`, `doNot` ve en az bir kalite referansı (`references[]`: `url`, `principle`, `live`). Canlı açılamadıysa `live: false`.
- `storyboard` ve `choreography`:
  - **`editorial-reveal` ve `showcase-choreographed`**: en az 3 sahneli `storyboard` (`scene`, `element`, `purpose`, `from`, `to`, `timing`, `easing`, `trigger`, `mobile`, `reducedMotion`) ve en az 2 öğeli `choreography` (`element`, `role`: `lead`/`follow`/`still`, `startMs`, `durationMs`) **zorunludur**.
  - **`none` ve `subtle-ui`**: `storyboard` ve `choreography` **zorunlu değildir**; sakin/statik sitelerde gereksiz seremoni üretilmez.

### 6. Denetim, zorunlu onay kapısı ve kayıt

```bash
node <skill-dizini>/scripts/concepts.mjs check   --project <kök>
node <skill-dizini>/scripts/concepts.mjs approve --project <kök> --by "<onaylayan>" --note "Konsept A onaylandı"
node <skill-dizini>/scripts/concepts.mjs commit  --project <kök>
```

- Onay durumu `pending` iken `concepts.mjs commit` işlemi **reddeder** (açık kullanıcı istisnası varsa `--waive` kullanılır).
- `commit` turu `.melih-motion-studio/concepts.json` dosyasına ekler, konseptleri ve referansları `references.md`, seçimi `design-decisions.md` dosyasına yazar ve parmak izini projeler arası deftere kaydeder.

## Tekrar önleme (Kromatik ΔE + 3/4 kuralı)

Parmak izi dört boyuttan oluşur: hero düzeni, kompozisyon, hareket tekniği, renk paleti.
- **Kromatik renk uzaklığı (`paletteDistance`):** Her iki palette de kromatik vurgu (`C* ≥ 8`) varsa nötr tuval/metin renkleri (`#ffffff`, `#111111`) elenir ve yalnızca marka vurguları CIE76 ΔE (`< 12` benzer) ile karşılaştırılır.
- **Projeler arası:** Seçilen konsept başka bir projedeki kayıtla **3/4 boyutta** aynıysa **hata** (engellenir); **2/4** veya **1/4** ortaklık **uyarıdır** (aynı sektördeki iki farklı müşteriyi yanlış bloklamaz). Aynı projenin önceki turları bu kontrole girmez.
- **Proje içi:** Daha önce elenen ya da `memory.mjs feedback --outcome ret --concept <id>` ile reddedilen konsepte **3 boyutta** benzeyen yaklaşım seçilemez.
- **Defter:** `~/.local/state/melih-motion-studio/concept-ledger.json` (`$XDG_STATE_HOME`, `MMS_LEDGER`). Yalnızca proje yolunun 16 karakterlik özeti, tarih, iş türü, arketip ve soyut parmak izi yazılır; marka adı veya müşteri PII yazılmaz. `MMS_NO_LEDGER=1` ya da "hafıza tutma" defteri kapatır.

## Kalite kapısı: teknik geçiş görsel kalite değildir

Uygulamadan sonra `capture.mjs` çekimi, opsiyonel `perf.mjs --json` raporu ve aynı iki direktörle Mod C değerlendirmesi yapılır. Her direktör 1–10 arası puan verir (`conversion` dahil):

```json
{
  "design-director": { "design": 8, "usability": 8, "conversion": 8, "content": 8, "creativity": 7, "fidelity": true, "templateLook": false, "note": "…" },
  "motion-director": { "design": 8, "usability": 8, "conversion": 8, "content": 7, "creativity": 7, "fidelity": true, "templateLook": false, "note": "…" }
}
```

```bash
node <skill-dizini>/scripts/concepts.mjs gate --project <kök> \
  --manifest <qc>/manifest.json --scores puan.json [--perf-report perf.json] --record
```

- `narrow` işlerinde yaratıcı konsept puanı istenmez: `concepts.mjs gate --project <kök> --manifest <qc>/manifest.json --technical-only --motion-tier subtle-ui`.
- Tam işlerde kapı ancak **iki koşul birlikte** sağlanınca geçer:
  1. **Teknik:** tüm rotalarda taşma, `console.error`, HTTP ≥ 400 ağ hatası, kırık görsel, kritik erişilebilirlik ihlali ve `prefers-reduced-motion` gizli içerik yok; `editorial-reveal`/`showcase-choreographed` ise faz doğrulaması, geri sarma ve yarıda kesme geçti; performans ve varsa Lighthouse lab raporu bütçe içinde.
  2. **Yaratıcı:** sektör ağırlıklı puan ([sector-archetypes.md](sector-archetypes.md)) tabanın üstünde (varsayılan ≥ 7), her ölçüt sektör tabanını geçiyor, `fidelity: true` ve `templateLook: false`.
- Kapı kalırsa kritik sorunları düzelt ve yeniden çek (**en fazla 3 döngü**). Üç döngüden sonra hâlâ kalıyorsa teslim raporunda açıkça yaz; "geçti" diye raporlama.
