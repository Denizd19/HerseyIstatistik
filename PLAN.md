# PLAN.md — 24-48 Saatlik MVP Planı

## Faz 1: İskelet ve Arayüz
- [x] Tek ekranlı yerleşim (`/ai`): 1 giriş alanı, 1 tetikleyici buton, 1 sonuç kutusu, kopyala/indir butonları.
- [x] Yerel/mock yanıt ile uçtan uca akışı doğrula.

## Faz 2: Güvenli AI Entegrasyonu
- [x] Sunucu tarafında (`/api/ai/analyze`) API çağrısı (`GEMINI_API_KEY` / `OPENAI_API_KEY`) ve zaman aşımı (timeout) katmanı kur.
- [x] Hata kodlarını kullanıcı dostu mesajlara çevir; boş/aşırı uzun girdileri engelle.

## Faz 3: Dayanıklılık ve UX
- [x] Basit rate limit (IP bazlı 10 istek / 60 sn) ekle.
- [x] Mobil görünüm, klavye kısayolu (`Ctrl+Enter` / `Cmd+Enter`) ve iptal/yeniden dene akışını tamamla.

## Faz 4: Yayın
- [ ] Ortam değişkenlerini (`GEMINI_API_KEY` veya `OPENAI_API_KEY`) hedef platformda tanımla.
- [ ] Canlı ortamda duman testi yap, kısa demo kaydı al ve `git tag` ile işaretle.
