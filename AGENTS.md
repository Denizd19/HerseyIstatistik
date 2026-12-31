# AGENTS.md — AI Web Aracı Kuralları

## Amaç
Tek bir çekirdek işlevi olan, hızlı açılan ve hatasız çalışan bir AI web aracı üretmek. Kapsamı büyütme; önce çalışan MVP çıkar.

## Teknoloji ve Mimari
- Arayüz: Sade, hızlı, karanlık tema (yüksek kontrast, cam/minimal yüzeyler, ağır animasyon yok).
- API Güvenliği: AI API anahtarı ASLA istemci (frontend) koduna yazılmaz; tüm çağrılar sunucu/serverless endpoint üzerinden geçer.
- Bağımlılıklar: İhtiyaç kanıtlanmadan yeni kütüphane veya çerçeve ekleme.

## Çalışma Disiplini
- `PLAN.md` içindeki maddeleri sırayla ve tek tek uygula.
- Her adımda dokunduğun dosyaları kısa özetle ve nedenini belirt.
- Yükleme (`loading`), boş durum (`empty`) ve hata (`error`) mesajlarını atlama.
- Gizli anahtar, `.env` içeriği veya ham logları çıktıya basma.

## Doğrulama
- Değişiklikten sonra derleme/lint/tip kontrolünü çalıştır.
- Girdi doğrulama, rate-limit/timeout ve kopyala-indir akışının kırılmadığını kontrol et.
- Emin olmadığın davranışta uydurma veri koyma; açıkça belirt.
