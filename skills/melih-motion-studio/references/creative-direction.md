# Yaratıcı yön

**Ne zaman:** `build` (yeni site), `redesign` (kapsamlı yenileme) ve hero tasarımı işlerinde, kodlamadan önce. `narrow` ve `audit` işlerinde kullanılmaz. Kullanıcı "direkt uygula" derse atlanır.

Bu aşama [Creative Concept Engine](creative-concept-engine.md) ve [sector-archetypes.md](sector-archetypes.md) ile yürütülür, `scripts/concepts.mjs` ile denetlenir.

## En az üç konsept

Ana ajan önce markayı, hedef kitleyi, rakipleri, sektör arketipini ve değer önerisini analiz eder. Ardından markanın içeriğinden birbirinden gerçekten farklı en az **üç konsept tezi** (A, B, C) yazar. Her tez tek cümledir ve bir metafor taşır.

Her konseptin görsel kimliği, tipografisi, renk paleti, kompozisyonu, metaforu, hikâye anlatımı ve `Motion Tier` seviyesine uygun hareket yaklaşımı belirlenir. Kart şu 8 alanla doldurulur (şablon: `templates/concept-card.md`):

| Alan | Kim doldurur |
| --- | --- |
| Art direction | design-director |
| Typography direction | design-director |
| Color direction | design-director |
| Visual hierarchy | design-director |
| Hero composition | design-director |
| Motion language | motion-director |
| Storytelling | motion-director |
| Interaction design | motion-director |

İki ajan paralel ve bağımsız çalışır. Ana ajan çıktıları birleştirip tam konsept kartları oluşturur ve kullanıcı/müşteri onayına sunar (`concepts.mjs approve`).

## Seçim

İki direktör her konsepti ayrı ayrı 1–5 arası puanlar: **özgünlük, marka uyumu, görsel kalite, hikâye anlatımı, kullanılabilirlik ve performans**. En yüksek toplamı alan konsept gerekçesiyle seçilir; `editorial-reveal` veya `showcase-choreographed` projelerde art direction, storyboard ve animasyon koreografisi yazılır (`none` / `subtle-ui` işlerde storyboard zorunlu değildir). `concepts.mjs commit` onaylı seçimi `design-decisions.md` ve `references.md` dosyasına yazar.

## Tekrar önleme

- Her projede aynı hero düzeni, renk paleti, animasyon tekniği ve kompozisyon tekrar kullanılmaz. `concepts.mjs` bunu projeler arası parmak izi defteri (3/4 engel, 2/4 uyarı) ve kromatik renk uzaklığıyla denetler ([ayrıntı](creative-concept-engine.md#tekrar-önleme-kromatik-δe--34-kuralı)).
- Önce `.melih-motion-studio/references.md`, `design-decisions.md` ve geri bildirim kaydını oku. Bu projede reddedilen yaklaşımları tekrarlama.
- Kaçınılacak hazır kalıplar: ortalanmış başlık + iki buton + üçlü kart dizisi; her bölümde aynı fade-up; anlamsız gradyan blob'ları; "AI" parıltıları; sakin sektörlere (`law-finance`, `corporate-service`) zoraki koyu-mod vitrin şablonu.

## Referans kaynakları ve sektöre göre kalite çıtası

Awwwards, Supahero ve CSS Design Awards düzeyindeki yaratıcı vitrin kalitesi, **her projeye dayatılan zorunlu bir şablon değil, doğru sektör (`portfolio-creative`, `showcase-choreographed` lansman) için erişilebilir bir yetenektir**. Hukuk, finans, e-ticaret ve kurumsal sitelerde çıta güven, tipografik netlik, erişilebilirlik ve ölçülebilir dönüşümdür.

- https://supahero.io/ (animasyonlu hero koleksiyonu — özellikle `showcase-choreographed` projeler için)
- https://www.awwwards.com/
- https://www.cssdesignawards.com/
- https://www.siteinspire.com/
- https://www.landingfolio.com/
- https://www.godly.website/
- https://www.hoverstat.es/
- https://tympanus.net/codrops/

**Kurallar:**
- Referanslardan kod, metin, görsel veya kompozisyonu birebir kopyalama.
- Referanstan ilkeyi al, uygulamayı bu markanın içeriğinden üret. Örnek ilke: "odak tek ürün görseline daralıyor".
- Statik bir görselden hareket gördüğünü iddia etme. Hangi referansın canlı açıldığını kaydet (`live: true|false`).
