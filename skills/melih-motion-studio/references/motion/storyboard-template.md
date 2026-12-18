# Hero storyboard şablonu

Her hero animasyonu için başlangıç, gelişme ve sonuç aşamalarını, ayrıca ikinci bölüme geçişi tanımla. Her hareketin bir amacı olmalı.

```markdown
## Storyboard — <proje> — <konsept adı>
Ana fikir (tek cümle): <hareket ürünün hangi faydasını anlatıyor?>
Tetikleyici türü: yükleme | scroll (scrub) | etkileşim
Ana eylem ilk karede görünür mü? evet (zorunlu)

### Aşama 1 — Başlangıç (ilk kare, 0 ms)
| Öğe | Amaç | Başlangıç → bitiş | Süre / scroll aralığı | Easing | Tetikleyici | Mobil | Reduced-motion |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Başlık | Ana mesaj hemen okunur | opacity 1 (hareketsiz) | — | — | — | aynı | aynı |

### Aşama 2 — Gelişme
| … | … | … | … | … | … | … | … |

### Aşama 3 — Sonuç
| … | … | … | … | … | … | … | … |

### Geçiş — İkinci bölüme
| … | … | … | … | … | … | … | … |

Teknoloji: <tech-selection.md karar ağacından seçim + gerekçe>
Temizlik: <ne, nerede kill/revert edilecek>
QC kancası: window.__mmsSeek = (p) => <timeline>.progress(p)
```

## Kontrol soruları

- İlk kare tek başına (JS olmadan, hareket olmadan) anlamlı mı?
- Her hareket ya odağı yönlendiriyor, ya bir ilişkiyi gösteriyor, ya bir durumu bildiriyor, ya da hikâyeyi ilerletiyor. Hiçbirini yapmıyorsa kaldır.
- Ters kaydırma doğal mı?
- Mobilde pin süresi kısaltıldı mı? Dokunma karşılıkları var mı?
- `prefers-reduced-motion` altında son hal gösteriliyor mu?
