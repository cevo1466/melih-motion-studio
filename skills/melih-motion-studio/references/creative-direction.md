# Yaratıcı yön

**Ne zaman:** `build` (yeni site), `redesign` (kapsamlı yenileme) ve hero tasarımı işlerinde, kodlamadan önce. `narrow` ve `audit` işlerinde kullanılmaz. Kullanıcı "direkt uygula" derse atlanır.

Bu aşama [Creative Concept Engine](creative-concept-engine.md) ile yürütülür ve `scripts/concepts.mjs` ile denetlenir. Bu dosya yaratıcı ilkeleri anlatır; adımlar, puan kriterleri ve kalite kapısı o dosyadadır.

## En az üç konsept

Ana ajan önce markayı, hedef kitleyi, rakipleri ve değer önerisini analiz eder. Ardından markanın içeriğinden birbirinden gerçekten farklı en az **üç konsept tezi** (A, B, C) yazar. Her tez tek cümledir ve bir metafor taşır. Örnek: "Ürün bir atölye tezgâhı gibi: parçalar birleşerek sonucu oluşturur."

Her konseptin görsel kimliği, tipografisi, renk paleti, kompozisyonu, metaforu, hikâye anlatımı ve animasyon yaklaşımı belirlenir. Kart şu 8 alanla doldurulur (şablon: `templates/concept-card.md`):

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

İki ajan paralel ve bağımsız çalışır. Ana ajan çıktıları birleştirip tam konsept kartları oluşturur.

## Seçim

İki direktör her konsepti ayrı ayrı 1–5 arası puanlar: **özgünlük, marka uyumu, görsel kalite, hikâye anlatımı, kullanılabilirlik ve performans**. En yüksek toplamı alan konsept gerekçesiyle seçilir; seçilen konsept için art direction, storyboard ve animasyon koreografisi yazılır. `concepts.mjs commit` seçimi `design-decisions.md`, konseptleri `references.md` dosyasına yazar.

## Tekrar önleme

- Her projede aynı hero düzeni, renk paleti, animasyon tekniği ve kompozisyon tekrar kullanılmaz. `concepts.mjs` bunu projeler arası parmak izi defteriyle denetler ([ayrıntı](creative-concept-engine.md#tekrar-önleme)).
- Önce `.melih-motion-studio/references.md`, `design-decisions.md` ve geri bildirim kaydını oku. Bu projede reddedilen yaklaşımları tekrarlama.
- Kaçınılacak hazır kalıplar: ortalanmış başlık, altında iki buton ve üçlü kart dizisi; her bölümde aynı fade-up; anlamsız gradyan blob'ları; "AI" parıltıları. Gerekçesi yoksa bunları kullanma.

## Referans kaynakları ve kalite çıtası

Kalite çıtası Awwwards, Supahero ve CSS Design Awards düzeyindeki yaratıcı işlerdir. Teknik testlerin geçmesi bu çıtaya ulaşıldığı anlamına gelmez; teslimden önce iki direktör yaratıcı kaliteyi ayrıca puanlar. Bu kaynakları gerektiğinde gerçek tarayıcıda incele. Erişemediğini açıkça yaz.

- https://supahero.io/ (animasyonlu hero koleksiyonu)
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
- Statik bir görselden hareket gördüğünü iddia etme. Hangi referansın canlı açıldığını kaydet.

## Kalite ölçütü örneği

Örnek: bir hikâyeyi animasyona dönüştüren ürün.

1. İlk karede tek bir cümle ve yanında bir karakter taslağı var.
2. Kaydırınca cümledeki üç eylem üç storyboard karesine dönüşüyor.
3. Seçili kare genişleyip oynatılabilir önizlemeye bağlanıyor.
4. "Örneği izle" düğmesi ilk andan itibaren tıklanabilir.

Bu fikri başka projede tekrarlama. Her projenin kendi içeriğinden benzer netlikte bir hareket fikri çıkar.
