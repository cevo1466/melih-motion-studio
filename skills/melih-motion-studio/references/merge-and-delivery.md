# Birleştirme ve ajans teslim raporu

## Birleştirme

1. İki direktörün sonucunu da bekle. Biri hata verdiyse bunu raporla. Sonucu kendin uydurma.
2. Çelişen önerilerde öncelik sırası ([skill-registry.md](skill-registry.md)):
   `kullanıcı istisnası > müşteri brifi & hafıza > erişilebilirlik & okunabilirlik > performans > sektör dönüşüm hedefi > vendor skill / estetik tercih`.
   Her seçimi tek cümleyle gerekçelendir.
3. Kararları `design-decisions.md` dosyasına tarih, karar, gerekçe ve reddedilen alternatif olarak yaz (`audit` hariç).

## Uygulama (yalnızca build, redesign ve narrow)

- Kodu yalnızca ana ajan yazar. Mevcut bileşenleri ve token'ları yeniden kullan.
- `build` ve `redesign` işlerinde `concepts.mjs approve` + `commit` tamamlanmadan kodlama başlamaz.
- Bağımlılık eklemeden önce [motion/tech-selection.md](motion/tech-selection.md) ve `Motion Tier` kararına bak (`none` → sıfır hareket kütüphanesi; `subtle-ui` → CSS/WAAPI).
- `narrow` işinde diff yalnızca istenen alanı kapsar.

## Doğrulama listesi

- Çok sayfalı sitemap rotalarının tamamı (`capture.mjs --urls …`) — 360, 390, 768, 1024, 1440, 1920 px taşma ve örtüşme ([visual-qc.md](visual-qc.md)).
- `console.error`, `pageerror`, HTTP ≥ 400 ağ hatası ve kırık görsel (`brokenImages`) kontrolü.
- DOM erişilebilirlik (`--a11y`), klavye gezinmesi, odak görünürlüğü ve `prefers-reduced-motion` (`--reduced-motion`).
- `editorial-reveal` / `showcase-choreographed` ise 5 faz doğrulaması, geri sarma ve yarıda kesme sonuçları.
- Varsa lint, tip kontrolü, test ve üretim derlemesi.
- Performans bütçesi ([performance-budget.md](performance-budget.md)): masaüstü + CPU 4× mobil profil + varsa `perf.mjs --form-factor mobile|desktop`.

## Ajans teslim raporu

1. **Sektör stratejisi ve skill seçimi:** Arketip, `Motion Tier`, seçilen `≤ 3` vendor skill (direktör başına) ve gerekçe.
2. **Ne değişti:** Değiştirilen dosyalar, kapsanan rotalar (sitemap) ve kısa gerekçe.
3. **Konsept ve onay durumu:** Seçilen konsept, puan tablosu, müşteri/kullanıcı onay kaydı (`approved` / `auto-waived`) ve gerekiyorsa storyboard özeti (`narrow`/`audit` ise atlanma nedeni).
4. **Çalıştırılan doğrulamalar:** Gerçek tarayıcı çekimi (hangi rotalar ve genişlikler), erişilebilirlik, reduced-motion, lint/test/build sonuçları. Çalıştırılamayanlar ve dürüst nedenleri.
5. **Ölçülen performans değerleri:** Lab (`capture.mjs --perf`, `perf.mjs --form-factor`) ve saha verisi ayrı ayrı. Ölçülmeyenler `"ölçülmedi"` olarak yazılır.
6. **QC döngü sayısı ve kalite kapısı:** Teknik ve sektör-ağırlıklı yaratıcı kalite (dönüşüm dahil) sonuçları ayrı ayrı; açık kalan `küçük` maddeler. Teknik geçiş görsel kalite yerine sunulmaz.
7. **Paralel çalışma ve platform notu:** İki ajan aynı turda başladı mı? (Claude Code / Codex statik ajan vs Antigravity `invoke_subagent` çalışma-zamanı dağıtımı). Desteklenmediyse açıkça yaz.
8. **Hafıza ve geri bildirim:** Güncellenen `.melih-motion-studio/` dosyaları ve varsa `memory.mjs feedback` kaydı.
