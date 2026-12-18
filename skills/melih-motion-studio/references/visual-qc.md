# Görsel kalite kontrolü

Kodlama bittikten sonra, teslimden önce ana ajan bu döngüyü yürütür.

## 1. Çekim

```bash
node <skill-dizini>/scripts/capture.mjs --url http://localhost:3000 \
  --out .melih-motion-studio/screens/qc-1 \
  --selectors "header,.hero,main section:nth-of-type(2),footer" --fps
```

- Genişlikler: **360, 390, 768, 1024, 1440, 1920 px**. Her genişlikte tam sayfa ve önemli bileşenler çekilir.
- Animasyon fazları: **%0, %25, %50, %75, %100**. Script `window.__mmsSeek(p)`, ardından GSAP, ardından Web Animations API yöntemini dener. Hiçbiri yoksa görüntü `seek: none` olarak işaretlenir ve hareket "doğrulanmadı" sayılır.
- Kendi animasyonunu yazarken geliştirme ortamında `window.__mmsSeek = (p) => tl.progress(p)` gibi bir kanca eklemek ölçümü güvenilir yapar.
- Playwright yoksa script projeye paket eklemez. Çalıştırılacak `npx --yes -p playwright@… node …` komutunu yazdırır. Tarayıcı indirmesi kullanıcıya bildirilir.
- `audit` modunda çıktı dizini olarak proje dışında geçici bir dizin kullan.

## 2. İkinci değerlendirme (aynı iki ajan)

- İlk aşamadaki **aynı** iki alt ajana devam et:
  - Claude Code'da ajan kimliğiyle SendMessage ya da resume.
  - Codex'te aynı ajan thread'ine yeni mesaj.
- **Yeni bir üçüncü ajan oluşturma.** Aynı oturuma devam edilemiyorsa aynı iki rolü (design-director, motion-director) yeniden başlat ve bunu raporla.
- Mesaja `manifest.json` yolunu ve "Mod: C" bilgisini ekle.
- design-director 10 başlık değerlendirir: Typography, Composition, Spacing, Visual hierarchy, Color harmony, Brand consistency, Responsive design, Accessibility, Originality, AI-generated design patterns.
- motion-director 10 başlık değerlendirir: Animation timing, Easing consistency, Scroll synchronization, Storytelling, Interaction responsiveness, Mobile behavior, Reduced motion, Performance, Layout stability, Animation cleanup.

## 3. Düzeltme döngüsü

- Önce `kritik`, sonra `önemli` sorunları düzelt. `küçük` olanları rapora yaz.
- Her düzeltmeden sonra **yeniden çek** ve yalnızca değişen görüntüleri tekrar değerlendirt.
- **En fazla 3 döngü** yap. Sorun devam ederse durdur ve açıkça raporla: sorun, denenen çözümler, kanıt görüntüleri.

## 4. Dürüstlük kuralları

- Görmediğin bir ekran görüntüsünü incelemiş gibi davranma. Raporda yalnızca `manifest.json` içinde bulunan ve gerçekten açılan dosyaları an.
- Çekim yapılamadıysa (tarayıcı yok, sunucu açılmadı) bunu "yapılamadı" diye yaz. Görsel QC'yi geçti sayma.
- QC sonucunu `.melih-motion-studio/audit-report.md` dosyasına yaz (`audit` modunda yalnızca izin verilirse).
