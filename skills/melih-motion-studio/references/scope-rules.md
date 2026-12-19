# Kapsam kuralları

İsteği akışa başlamadan önce tek bir türe yerleştir. Kullanıcının o görev için yazdığı istisnalar her zaman önce gelir.

| Tür | Ne zaman | Ajanlar | Dosya yazma | Hero / konsept |
| --- | --- | --- | --- | --- |
| `audit` | "değerlendir", "incele", "denetle", "sadece bak", "rapor ver" | 2 (paralel) | **Hayır**, hafıza dahil | Hayır |
| `build` | Sıfırdan site veya sayfa | 2 | Evet | Creative Concept Engine (≥3 konsept) + özgün animasyonlu hero |
| `redesign` | "ana sayfamı yenile", "baştan tasarla", tam sayfa yenileme; "hero'yu yeniden tasarla" (yalnızca hero) | 2 | Evet | Creative Concept Engine (≥3 konsept) + hero |
| `narrow` | Tek bileşen, tek hata, tek bölüm; hero içindeki bir düzeltme ("hero'daki buton taşıyor") | 2 (yalnızca o alan için) | Yalnızca o alan | **Hayır**, konsept motoru çalışmaz |
| `non-trigger` | Backend, sunucu, DNS, SMTP, veritabanı, CI, dokümantasyon, tasarımla ilgisiz bakım | 0 | Normal görev | — |

## Karar örnekleri

- "Ana sayfamı yenile. İlk ekranda ürünün ne işe yaradığı anlaşılsın." → `redesign`. İki ajan aynı turda başlar, üç konsept üretilir, hero yeniden tasarlanır, kod yazılır.
- "Sadece tasarımı değerlendir" → `audit`. İki ajan başlar ama hiçbir dosya değişmez, `.melih-motion-studio/` de oluşturulmaz. Rapor sohbette verilir ve kaydetme teklif edilir.
- "Mobil menüdeki taşmayı düzelt" → `narrow`. Yalnızca mobil menü incelenir ve düzeltilir. Yeni hero üretilmez, başka bölüm yeniden tasarlanmaz, Creative Concept Engine çalışmaz.
- "Hero bölümünü yeniden tasarla" → `redesign`, kapsam yalnızca hero. Konsept motoru `--kind hero` ile çalışır; hero dışı bölümlere dokunulmaz.
- "SMTP ayarını düzelt" → `non-trigger`. Bu skill ve ajanlar kullanılmaz.
- "Ana sayfamı yenile ama animasyon ekleme" → `redesign` + hareket yasağı. motion-director yalnızca mevcut hareketin erişilebilirlik ve performans risklerini raporlar. Yeni hareket, GSAP veya keyframe eklenmez.
- "Tek ajanla çalış: hero'yu yenile" → ajan dağıtılmaz. İki rolün kontrol listelerini sırayla kendin uygularsın ve bunu raporda belirtirsin.

## Geçici istisna ifadeleri

| Kullanıcı der ki | Davranış |
| --- | --- |
| "animasyon ekleme", "hareket istemiyorum" | Hareket eklenmez |
| "tek ajanla çalış", "alt ajan kullanma" | Görev dağıtılmaz |
| "sadece incele", "dosyalara dokunma" | `audit` |
| "konsept istemiyorum", "direkt uygula" | 3 konsept adımı atlanır |
| "hafıza tutma" | `.melih-motion-studio/` yazılmaz |

## Belirsizlik

Tür belirsizse en dar yorumu seç (`narrow` ya da `audit`). Varsayımını tek cümleyle yaz. Dar bir isteği tam redesign'a büyütme.
