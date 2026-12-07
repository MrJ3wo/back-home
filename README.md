<p align="center">
  <img src="public/backhome-logo.webp" alt="Back Home" width="520">
</p>

<p align="center"><b>Kayıp bir gemi, yarım kalmış bir yolculuk.</b></p>

<p align="center">
  <a href="https://backhome-game.vercel.app"><b>▶ Tarayıcıda oyna</b></a>
</p>

<p align="center">
  <a href="https://github.com/MrJ3wo/back-home/actions/workflows/ci.yml"><img src="https://github.com/MrJ3wo/back-home/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Three.js-0.187-black?logo=threedotjs" alt="Three.js">
  <img src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" alt="Vite">
  <a href="LICENSE"><img src="https://img.shields.io/badge/lisans-MIT-green" alt="MIT lisansı"></a>
</p>

https://github.com/user-attachments/assets/745af99d-4112-443c-9db9-ddde8df437d9

Rutin bir Mars görevi, bir karadelikle yarıda kalır. Astronot, Dünya'dan çok uzakta, tanımadığı bir galaksinin gezegeninde, kendi gemisinin enkazı yanında uyanır. Keşfe çıktığında yıllar önce kaybolmuş başka bir astronotun gemisini ve geride bıraktığı veda notunu bulur. O gemiden topladığı parçalarla kendi gemisini onarır ve hem kendisinin hem de onun yarım kalan yolculuğunu tamamlamak için eve doğru yola çıkar.

**Back Home**, tarayıcıda çalışan, şiddet içermeyen, karton / low-poly görünümlü bir keşif ve uzay uçuşu oyunudur.

| | |
|---|---|
| ![Ana menü](.github/screenshots/menu.jpg) | ![Gezegende keşif](.github/screenshots/gezegen.jpg) |
| ![Kayıp astronotun notu](.github/screenshots/not.jpg) | ![Uzay uçuşu](.github/screenshots/ucus.jpg) |

## Özellikler

- **İki farklı oyun hissi:** önce gezegende yürüyerek keşif ve onarım, sonra beş evreli bir uzay uçuşu
- **Hikâye ile ilerleyen uçuş:** asteroit kuşağı, kristal bulutu, fener izi, gaz bulutu ve karadelik kapısı; yol boyunca kayıp astronotun notları
- **Hız yarışı modu:** dört zorluk seviyesi, süre ve tarayıcıda saklanan rekor
- **Şiddet yok:** düşman ya da silah yok; canlar bitince oyun bitmez, uçuş geriden devam eder
- **Gerçek zamanlı sinematikler:** giriş ve final sahneleri oyunun kendi motoruyla oynar
- **Kodla üretilen ses:** müzik ve efektler ses dosyası değil, Web Audio ile anlık üretilir

## Nasıl oynanır

1. **Gezegen:** Turuncu gemi parçalarını ve kaynakları topla, kayıp astronotun enkazını ve notunu bul, parçaları gemine takıp kalkış yap.
2. **Uçuş:** Taşlardan ve meteorlardan kaç, halkalardan geç, kristal toplayarak yakıt kazan; karadelik kapısından geçip eve dön.

| Gezegende | | Uçuşta | |
|---|---|---|---|
| `W A S D` | Yürü | `W A S D` / yön tuşları | Yönlendir |
| Fare | Kamerayı çevir | `Boşluk` | İtme (yakıt harcar, motoru ısıtır) |
| `Shift` | Koş | `Shift` | Yana atıl (kısa süre dokunulmaz) |
| `Boşluk` | Zıpla | | |
| `E` | Etkileşim (topla, oku, tak) | | |

Her yerde: `Esc` duraklat · `M` sesi aç/kapat · `Boşluk` sinematiği atla

## Kurulum

Gerekenler: [Node.js](https://nodejs.org) 20.19+ ya da 22.12+.

```bash
npm install
npm run dev      # geliştirme sunucusu: http://localhost:5173
npm test         # birim testleri (Vitest)
npm run build    # yayın sürümü → dist/
npm run preview  # yayın sürümünü yerelde dene
```

## Proje yapısı

Three.js + TypeScript + Vite ile yazıldı; ayrı bir oyun motoru ya da fizik kütüphanesi kullanılmadı.

```
src/
  core/        oyun döngüsü, girdi, ses, kamera sarsıntısı
  world/       arazi, gök, seviye kurulumu, toon malzemeler
  entities/    oyuncu, gemiler, toplanabilirler
  flight/      uzay uçuşu: evreler, engeller, yakıt/ısı, atılma (testleriyle)
  cinematic/   giriş ve final sinematikleri, kapanış kartları
  ui/          menüler, HUD, rehber
public/        logo ve ikonlar
brand-src/     logo ve ikonun yüksek çözünürlüklü kaynakları
.github/       CI ve README ekran görüntüleri
```

## Ekip

- **Geliştirme:** Cemal Ertuğrul Atabey
- **Fikir ve tasarım:** Gürkan Parlak

Anadolu Üniversitesi Bilişim Teknolojileri Meslek Yüksekokulu, Ön-Yüz Yazılım Geliştirme öğrencileri tarafından geliştirildi. Fikir, tasarım ve kod aşamalarında yapay zekâ araçlarından (Gemini, ChatGPT, Claude) yararlanıldı.

## Lisans

[MIT](LICENSE)
