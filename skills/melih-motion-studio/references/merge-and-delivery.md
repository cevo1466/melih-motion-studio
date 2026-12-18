# Birleştirme ve teslim

## Birleştirme

1. İki sonucu da bekle. Biri hata verdiyse bunu raporla. Sonucu kendin uydurma.
2. Çelişen önerilerde öncelik sırası: kullanıcının hedefi > erişilebilirlik > okunabilirlik > performans > estetik tercih. Her seçimi tek cümleyle gerekçelendir.
3. Kararları `design-decisions.md` dosyasına tarih, karar, gerekçe ve reddedilen alternatif olarak yaz (`audit` hariç).

## Uygulama (yalnızca build, redesign ve narrow)

- Kodu yalnızca sen yazarsın. Mevcut bileşenleri ve token'ları yeniden kullan.
- Bağımlılık eklemeden önce [motion/tech-selection.md](motion/tech-selection.md) dosyasındaki karar ağacına bak. Gerekmeyen kütüphane ekleme.
- `narrow` işinde diff yalnızca istenen alanı kapsar.

## Doğrulama listesi

- Animasyonun başlangıcı, ortası ve sonu. Ters kaydırma.
- Klavye ile gezinme ve odak görünürlüğü. Mobil menü (aç, kapat, Esc, odak tuzağı).
- `prefers-reduced-motion`. Rota değişimi (SPA'da temizlik).
- 360, 390, 768, 1024, 1440, 1920 px genişlikte taşma ve örtüşme ([visual-qc.md](visual-qc.md)).
- Varsa lint, tip kontrolü, test ve üretim derlemesi.
- Performans bütçesi ([performance-budget.md](performance-budget.md)).

## Teslim raporu

1. Ne değişti (dosyalar ve kısa gerekçe).
2. Seçilen konsept ve storyboard özeti.
3. Çalıştırılan testler ve sonuçları. Çalıştırılamayanlar ve nedenleri.
4. Ölçülen performans değerleri (lab/saha ayrı). Ölçülmeyenler "ölçülmedi" olarak yazılır.
5. QC döngü sayısı ve açık kalan sorunlar.
6. Paralel çalışma kanıtı: iki ajan aynı turda başladı mı? Desteklenmediyse açıkça yaz.
