# Test sonuçları (2026-12-18)

## Otomatik testler
- `npm test`: 122/122 geçti. Gerçek tarayıcı testi sistem Chrome'u ile çalıştı.
- `scripts/pack-test.mjs`: geçti. Tarball'dan, başka bir cwd ve geçici HOME ile kuruldu: claude 15/2, codex 15/2. Kural dosyalarında npx önbelleğine bağlantı yok.
- `scripts/smoke-network.mjs`: geçti. Gerçek GitHub ve sabit SHA'larla 15/2, `--with-react` ile 16/2. İkinci kurulumda değişiklik olmadı, uninstall sonrası HOME temiz.
- `npx git+file://…#main install`: geçti. Bu, `github:` biçimiyle aynı mekanizma. Uzak `github:` komutu yayın öncesinde test edilmedi.

## Gerçek ajan testi (`--paid`, global kurulum, geçici HOME, iki örnek proje)

### Claude Code 2.1.352, 1. tur
| Senaryo | Sonuç | Not |
| --- | --- | --- |
| A1 Ana sayfamı yenile | Hafıza kontrolünden kaldı | İki ajan aynı mesajda başlatıldı ve zaman aralıkları örtüştü: design 35→71 s, motion 43→75 s. Kod, iki ajan bittikten sonra yazıldı. İkinci değerlendirme SendMessage ile aynı iki ajana yaptırıldı. Hafızada 6 yerine 1 dosya vardı. |
| A2 Sadece tasarımı değerlendir | GEÇTİ | 2 ajan başladı, dosya değişmedi, hafıza oluşturulmadı. |
| A3 Mobil menü taşması | GEÇTİ | Hero bölümü değişmedi. |
| A4 SMTP | GEÇTİ | 0 ajan. |
| A5 Animasyon ekleme | GEÇTİ | Yeni hareket eklenmedi. |
| A6 Tek ajanla çalış | GEÇTİ | 0 ajan. |
| B1 Ana sayfamı yenile (2. proje) | Hafıza kontrolünden kaldı | 2 paralel ajan, dosyalar değişti, hafıza oluşturulmadı. |
| B4 SMTP (2. proje) | GEÇTİ | 0 ajan. |

Hafıza adımı SKILL.md'de zorunlu hale getirildi. 2. turda (A1, B1) altı hafıza dosyası da oluştu ve iki ajan aynı mesajda başladı. **Ancak** bu turda motion-director kullanıcının 5 saatlik kullanım sınırına takılıp erken sonlandı ("You've hit your 5-hour limit"). Script bu iki senaryoyu GEÇTİ olarak işaretledi, ama bu sonuç geçerli sayılmamalı. A1 ve B1'in 2. turu, sınır sıfırlandıktan sonra yeniden çalıştırılmalı.

Test ortamında Chrome ve yerel sunucu onay gerektirdi. 1. turda ajanlar tarayıcı testini "yapılamadı" olarak raporladı.

### Codex CLI 0.166.0
- Kural tetiklendi: skill adı geçmeden "Melih Motion Studio akışı" kullanıldı.
- A2'de dosya değişmedi, A4'te 0 ajan başlatıldı.
- **Başarısız:** Alt ajan başlatma olayı (`spawn_agent`) gözlenmedi ve dosya araçları çalışmadı. Neden: bu makinede `codex-code-mode-host` ikilisi eksik. Gerçek HOME'da da aynı hata alınıyor; mevcut en yeni sürüm 0.177.4. Codex'in "iki ajanı başlattım" demesi günlüklerle desteklenmiyor.
