# Creative Concept Engine

Kodlamadan önce yürütülen yaratıcı konsept değerlendirme aşaması. Mevcut iki ajanlı yapıyı kullanır; yeni ajan veya skill eklemez. Her adım `scripts/concepts.mjs` ile denetlenir, böylece "üç konsept yaptım" demek yetmez, kanıtı dosyada durur.

## Ne zaman çalışır

| İş | Konsept motoru |
| --- | --- |
| `build` (yeni site veya sayfa) | **Evet**, `--kind build` |
| `redesign` (kapsamlı yenileme) | **Evet**, `--kind redesign` |
| Hero tasarımı veya yeniden tasarımı ("hero bölümünü yenile") | **Evet**, `--kind hero`. Yalnızca hero değişir. |
| `narrow` (tek hata, tek bileşen, hero içindeki bir düzeltme dahil) | **Hayır**. Betik `narrow` turunu reddeder. |
| `audit` | **Hayır**. Hiçbir dosya yazılmaz. |
| Kullanıcı "konsept istemiyorum, direkt uygula" dedi | Atlanır ve teslim raporunda belirtilir. |

## Akış

```text
memory.mjs init → brand-context.md "Marka değerlendirmesi" → memory.mjs check
→ concepts.mjs init --kind … → ana ajan analiz + en az 3 tez
→ iki direktör aynı turda, bağımsız: konsept alanları + 6 kriterli puan (Mod B)
→ ana ajan seçer → art direction, storyboard, koreografi → concepts.mjs check → concepts.mjs commit
→ uygulama → capture.mjs → aynı iki direktörle Mod C → concepts.mjs gate --record
```

### 1. Analiz (ana ajan)

`concepts.draft.json` içindeki `analysis` alanını doldur. Kaynağı belli olmayan bilgiyi uydurma; "doğrulanmalı" yaz.

| Alan | İçerik |
| --- | --- |
| `brand` | Marka karakteri, ses tonu, kaçınılacaklar |
| `audience` | Birincil kitle ve ilk ekranda aradığı şey |
| `competitors` | En az 2 rakip: `name`, `pattern` (sitelerinde gördüğün kalıp), `differentiation` (bizi ayıran) |
| `valueProposition` | Ürün vaadi, tek cümle |
| `proof` | Somut kanıt ve kaynağı (puan, müşteri, ölçüm). Yoksa "doğrulanmalı". |
| `conversionGoal` | Ana dönüşüm hedefi ve ölçütü (ör. deneme başlatma, CTA tıklama oranı) |

Aynı bilgiler `brand-context.md` içindeki **Marka değerlendirmesi** bölümüne de yazılır. `memory.mjs check` boş alanı reddeder; hero'ya bu bölüm dolmadan geçilmez.

### 2. Konseptler (en az 3, gerçekten farklı)

Her konsept şu alanları taşır:

| Alan | Anlamı | Kim doldurur |
| --- | --- | --- |
| `thesis`, `metaphor` | Tek cümlelik tez ve görsel metafor | ana ajan |
| `visualIdentity` | Görsel kimlik: doku, imge, ikon dili | design-director |
| `typography` | Font ailesi, ölçek karakteri | design-director |
| `palette` | En az 3 hex renk | design-director |
| `composition` | Sözlükten: `symmetric`, `asymmetric`, `diagonal`, `layered-depth`, `grid-break`, `single-focus`, `horizontal-narrative`, `radial`, `modular-grid` ya da `other:<ad>` | design-director |
| `heroLayout` | Sözlükten: `centered-stack`, `split-media`, `full-bleed-media`, `editorial-asymmetric`, `typographic-poster`, `product-stage`, `scroll-scene`, `grid-mosaic`, `layered-collage`, `interactive-canvas` ya da `other:<ad>` | design-director |
| `storytelling` | İlk kareden sonraki bölüme kadar hikâye | motion-director |
| `motion.approach`, `motion.technique` | Animasyon yaklaşımı ve ana teknik: [teknik kartlarından](motion/tech-selection.md) biri (`text-reveal`, `clip-path-transitions` …) ya da hareket yasaksa `static` | motion-director |

İki konsept hero düzeni, kompozisyon, hareket tekniği ve palet boyutlarından **ikisinde** aynıysa betik onları "gerçekten farklı değil" diye reddeder.

### 3. Bağımsız değerlendirme

İki direktör aynı turda, birbirinin çıktısını görmeden her konsepti 1–5 arası puanlar ve her konsept için gerekçe (`note`) yazar:

| Kriter (`evaluations.<rol>.<id>`) | Soru |
| --- | --- |
| `originality` (Özgünlük) | Bu projenin önceki konseptlerinden ve yaygın şablonlardan farklı mı? |
| `brandFit` (Marka uyumu) | Marka karakterine ve kitleye uyuyor mu? |
| `visualQuality` (Görsel kalite) | Awwwards, Supahero, CSS Design Awards düzeyinde bir iş çıkarabilir mi? |
| `storytelling` (Hikâye anlatımı) | Ürünün faydasını ilk kareden itibaren anlatıyor mu? |
| `usability` (Kullanılabilirlik) | Ana mesaj ve eylem ilk karede net mi, erişilebilir mi? |
| `performance` (Performans) | Mobilde bütçe içinde kalabilir mi? |

İki direktörün puanları birebir aynıysa betik bağımsızlık uyarısı verir.

### 4. Seçim

Toplam puan, iki direktörün kriter toplamlarının ortalamasıdır (en çok 30). En yüksek puanlı konsepti seç ve `selection.rationale` alanına en az 40 karakterlik bir gerekçe yaz. Başka bir konsept seçeceksen (ör. kullanıcı açıkça istedi) `selection.override` alanına nedenini yaz; yoksa betik reddeder.

### 5. Seçilen konsept için üretim planı

- `artDirection`: `summary`, `typeScale`, `colorTokens`, `layout`, `imagery`, `doNot` ve en az bir kalite referansı (`references[]`: `url`, `principle`, `live`). Referanslar Awwwards, Supahero veya CSS Design Awards düzeyinde olmalı. İlke alınır, kopya yapılmaz. Canlı açılamadıysa `live: false`.
- `storyboard`: en az 3 sahne. Her sahnede `scene`, `element`, `purpose`, `from`, `to`, `timing`, `easing`, `trigger`, `mobile`, `reducedMotion`.
- `choreography`: en az 2 öğe. `element`, `role` (`lead`, `follow`, `still`), `startMs`, `durationMs`. Hareketi başlatan bir `lead` olmalı (choreograph skill'i).
- Kullanıcı hareket istemediyse `motionAllowed: false` yaz; teknikler `static` olur, storyboard durağan son halleri anlatır.

### 6. Denetim ve kayıt

```bash
node <skill-dizini>/scripts/concepts.mjs check  --project <kök>   # hatalar düzelene kadar
node <skill-dizini>/scripts/concepts.mjs commit --project <kök>
```

`commit` şunları yapar: turu `.melih-motion-studio/concepts.json` dosyasına ekler, konseptleri ve referansları `references.md` tablolarına, seçimi `design-decisions.md` dosyasına yazar, seçilen konseptin parmak izini projeler arası deftere ekler.

## Tekrar önleme

Parmak izi dört boyuttan oluşur: hero düzeni, kompozisyon, hareket tekniği, renk paleti (CIE76 ΔE < 12 benzer sayılır).

- **Projeler arası:** Seçilen konsept, başka bir projede seçilmiş bir konseptle **iki boyutta** aynıysa reddedilir. Tek ortak boyut uyarıdır. Aynı projenin önceki turları bu kontrole girmez; markanın kendi paleti korunabilir.
- **Proje içi:** Daha önce elenen ya da kullanıcının `memory.mjs feedback --outcome ret --concept <id>` ile reddettiği bir konsepte **üç boyutta** benzeyen konsept seçilemez.
- **Defter:** `~/.local/state/melih-motion-studio/concept-ledger.json` (`$XDG_STATE_HOME`, `MMS_LEDGER`). Yalnızca proje yolunun 16 karakterlik özeti, tarih, iş türü ve parmak izi yazılır; marka adı, metin, müşteri bilgisi yazılmaz. `MMS_NO_LEDGER=1` ya da kullanıcının "hafıza tutma" demesi defteri kapatır.

## Kalite kapısı: teknik geçiş görsel kalite değildir

Uygulamadan sonra `capture.mjs` çekimi ve aynı iki direktörle Mod C değerlendirmesi yapılır. Her direktör, `puan.json` için Awwwards jüri ölçütleriyle 1–10 puan verir:

```json
{
  "design-director": { "design": 8, "usability": 8, "creativity": 7, "content": 7, "fidelity": true, "templateLook": false, "note": "…" },
  "motion-director": { "design": 8, "usability": 7, "creativity": 8, "content": 7, "fidelity": true, "templateLook": false, "note": "…" }
}
```

```bash
node <skill-dizini>/scripts/concepts.mjs gate --project <kök> --manifest <qc>/manifest.json --scores puan.json --record
```

Kapı ancak **iki koşul birlikte** sağlanırsa geçer:

1. **Teknik:** taşma ve sayfa hatası yok; her genişlikte fazlar doğrulandı; geri sarma tutarlı; yarıda kesme zıplamıyor; ölçüldüyse performans bütçesi içinde.
2. **Yaratıcı:** her direktör için ağırlıklı puan (tasarım %40, kullanılabilirlik %30, yaratıcılık %20, içerik %10) en az 7; hiçbir ölçüt 6'nın altında değil; uygulama seçilen konsepte sadık (`fidelity: true`); sonuç şablon/AI görünümünde değil.

Kapı kalırsa kritik sorunları düzelt ve yeniden çek (en fazla 3 döngü). Üç döngüden sonra hâlâ kalıyorsa teslim raporunda açıkça yaz; "geçti" diye raporlama.
