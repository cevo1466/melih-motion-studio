# Yaratıcı yön

**Ne zaman:** Yalnızca `build` (yeni site) ve `redesign` (kapsamlı yenileme) işlerinde, kodlamadan önce. `narrow` ve `audit` işlerinde kullanılmaz. Kullanıcı "direkt uygula" derse atlanır.

## Üç konsept

Ana ajan, markanın içeriğinden birbirinden gerçekten farklı **üç konsept tezi** (A, B, C) yazar. Her tez tek cümledir. Örnek: "Ürün bir atölye tezgâhı gibi: parçalar birleşerek sonucu oluşturur."

Her konsept şu 8 alanla doldurulur (şablon: `templates/concept-card.md`):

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

İki ajan paralel çalışır. Ana ajan çıktıları birleştirip üç tam konsept kartı oluşturur.

## Seçim

Her konsepti 1–5 arası puanla:

1. Marka uyumu
2. Ana mesajın ilk karede netliği
3. Erişilebilirlik ve okunabilirlik
4. Uygulama maliyeti ve performans riski
5. Özgünlük (bu projenin önceki konseptleriyle ve yaygın şablonlarla karşılaştırarak)

En yüksek toplamı alan konsepti seç. Eşitlikte 2 numaralı kritere bak. Seçimi ve elenen iki konsepti tek paragrafla `design-decisions.md` dosyasına, konsept kartını `references.md` dosyasına yaz.

## Tekrar önleme

- Önce `.melih-motion-studio/references.md` ve `design-decisions.md` dosyalarını oku. Bu projede reddedilen ya da daha önce kullanılan kompozisyonları tekrarlama.
- Kaçınılacak hazır kalıplar: ortalanmış başlık, altında iki buton ve üçlü kart dizisi; her bölümde aynı fade-up; anlamsız gradyan blob'ları; "AI" parıltıları. Gerekçesi yoksa bunları kullanma.

## Referans kaynakları

Bu kaynakları gerektiğinde gerçek tarayıcıda incele. Erişemediğini açıkça yaz.

- https://supahero.io/ (animasyonlu hero koleksiyonu)
- https://www.awwwards.com/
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
