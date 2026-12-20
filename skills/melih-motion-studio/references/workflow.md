# Ana ajanın çalışma düzeni (13 aşamalı ajans akışı)

## Ön-analiz ve keşif

1. **Kod tabanı ön-analizi (salt-okunur).** `scripts/analyze-tools.mjs --project <kök> [--vendor <dizin>] --json` ile framework, stil sistemi, sayfalar, CSS token'ları, fontlar, görseller, yasal sayfalar ve varsa salt-okunur `ui-ux-pro-max` çıktısını topla. Alt ajanlara `Bash` açma.
2. **Müşteri keşfi (Ask-Once) ve varlık envanteri.** `build`/`redesign` işlerinde eksik iş hedefleri, marka varlıkları ve yasal kısıtları tek mesajda sor ([discovery-and-ia.md](discovery-and-ia.md)); sonuçları `.melih-motion-studio/asset-inventory.md` ve `brand-context.md` dosyalarına işle.
3. **Sektör stratejisi ve Motion Tier.** `scripts/strategy.mjs --sector "…" --scope <tür> --json` ile arketipi, `Motion Tier` seviyesini, sektör ağırlıklarını ve her direktör için **en çok 3 (`≤ 3`) vendor skill'ini** belirle ([sector-archetypes.md](sector-archetypes.md)).
4. **Marka değerlendirmesi.** Hedef kitle, ürün vaadi, somut kanıt (kaynağıyla), ana dönüşüm hedefi (ölçütüyle) ve en az iki rakip + farkımız. Bilinmeyeni `"doğrulanmalı"` işaretle; `memory.mjs check` ile doğrula.
5. **Bilgi mimarisi ve sitemap.** Çok sayfalı rota haritasını `information-architecture.md` dosyasına yaz.
6. **Başlangıç görüntüleri.** Mevcut sitede `scripts/capture.mjs --urls … --out .melih-motion-studio/screens/baseline` (audit modunda geçici dizin) ile başlangıç çekimi al. Sıfırdan projede gerçek içerikten taslak çıkar; lorem ipsum veya uydurma istatistik yazma.

## Ajan başlatma

- İki ajanı aynı mesajda başlat ve aynı brifi ver ([brief-template.md](brief-template.md)).
- Brife yalnızca `strategy.mjs` ile seçilen **≤ 3 vendor skill'inin** çözümlenmiş yollarını koy ([installed-paths.md](installed-paths.md), [skill-registry.md](skill-registry.md)).
- Ajanlar bağımsız çalışır. Birinin çıktısını diğerine ilk turda verme.
- Ajanlar dosya yazmaz ve `Bash` çalıştırmaz. Uygulama yalnızca ana ajanın işidir.

## Araç farkları (dürüst yetenek matrisi)

| Araç | Rol dosyaları | Paralel başlatma | İkinci değerlendirme (aynı ajan) |
| --- | --- | --- | --- |
| Claude Code | Statik yerel ajanlar (`~/.claude/agents/*.md`) | Tek yanıtta iki Agent/Task çağrısı (`subagent_type: design-director` / `motion-director`) | Ajan kimliğiyle `SendMessage` ya da `resume` |
| Codex CLI | Statik özel ajanlar (`~/.codex/agents/*.toml`, `sandbox_mode: read-only`) | Adlandırılmış iki özel ajanı aynı turda başlat | Aynı ajan thread'ine yeni mesaj |
| Antigravity / Gemini CLI | Statik ajan kaydı yoktur; çalışma-zamanı prompt dosyaları (`~/.gemini/melih-motion-studio/roles/*.md`) | İki rol dosyasını okuyup aynı turda iki salt-okunur `invoke_subagent(TypeName: "research")` çağrısı yap | `send_message` ile aynı `conversationId`'ye Mod C brifini gönder |

Destek yoksa durumu açıkça bildir ve incelemeleri sırayla kendin yap. Bunu asla "paralel" diye raporlama.
