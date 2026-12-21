# Yaşam Radarı — iPhone PWA Uygulaması + Canlı Widget

**Yaşam Radarı**, iPhone'da **süresiz**, **reklamsız** ve **Scriptable açmadan** kullanabileceğin tam ekran kişisel yaşam takip uygulaması (PWA) + sadece canlı veri gösteren hafif bir iOS widget'ından oluşur.

## Dosyalar
- `index.html` — Dynamic Island / çentik uyumlu, tek elle alt menülü tam ekran iPhone uygulaması (`Özet`, `Bütçe`, `+ Hızlı Ekle`, `Görevler`, `Abonelik`).
- `manifest.json`, `sw.js`, `icon-180.png`, `icon-512.png`, `icon.svg` — Ana ekran ikonu ve çevrimdışı çalışma dosyaları.
- `LifeRadarLiveWidget.js` — Private GitHub Gist'ten canlı veri çeken salt-okunur hafif Scriptable widget'ı (Büyük `4×4`, Orta `4×2`, Küçük `2×2`, Kilit Ekranı).
- `test_live_widget.js` — Apple `jsc` ile canlı widget test paketi.

---

## 3 Dakikada Kurulum (Ücretsiz · Süresiz)

### 1. Uygulamayı GitHub Pages ile Yayınla
1. GitHub'da **`yasam-radari`** adında yeni bir repository oluştur (Public seçersen GitHub Pages ücretsiz açılır).
2. Bu klasördeki dosyaları (`index.html`, `manifest.json`, `sw.js`, `icon-180.png`, `icon-512.png`, `icon.svg`) repository'ye yükle / push et.
3. Repository → **Settings → Pages → Build and deployment**: Source = `Deploy from a branch`, Branch = `main` / `/ (root)` → **Save**.
4. 1 dakika içinde uygulaman şu adreste yayına girer:
   `https://<kullanici-adin>.github.io/yasam-radari/`

### 2. iPhone Ana Ekranına Uygulama Olarak Ekle
1. iPhone'da **Safari** ile yukarıdaki linki aç.
2. Alt ortadaki **Paylaş (Share)** → **Add to Home Screen (Ana Ekrana Ekle)** → **Add**.
3. Ana ekranında özel **Radar** ikonuyla tam ekran uygulama gibi açılır — asla süresi dolmaz!

### 3. Canlı Veri Senkronizasyonu (Private GitHub Gist)
1. [gist.github.com](https://gist.github.com) → yeni **Secret Gist** oluştur:
   - Dosya adı: **`life-radar-data.json`**
   - İçerik: **`{}`**
   - **Create secret gist** tıkla ve adres çubuğundaki son kodu (**Gist ID**) kopyala.
2. GitHub → **Settings → Developer settings → Personal access tokens → Tokens (classic)** → **Generate new token (classic)**:
   - Sadece **`gist`** kutucuğunu işaretle → oluştur ve token'ı kopyala.
3. iPhone'daki **Yaşam Radarı** uygulamasını aç → sağ üstteki **`Yerel`** butonuna dokun → **Gist ID**, **GitHub Token** ve **Uygulama Linkini** gir → **Kaydet** → **Şimdi Eşitle**.

### 4. Sadece Canlı Veri Gösteren Widget'ı Ekle
1. Uygulamadaki Ayarlar ekranında **`Widget Ayarlarını Kopyala`** butonuna bas.
2. **`LifeRadarLiveWidget.js`** dosyasını `iCloud Drive → Scriptable` klasörüne at ve en üstteki 3 satırı kopyaladığın ayarlarla değiştir.
3. iPhone ana ekranına **Scriptable** widget'ı ekle → **Edit Widget**:
   - **Script:** `LifeRadarLiveWidget`
   - **When Interacting:** **`Open URL`** → URL olarak uygulama linkini yapıştır!
   - **Parameter (isteğe bağlı):** boş (`Birleşik`), `tasks`, `budget`, `dark`, `light`.

Artık harcama/görevlerini kendi şık tam ekran uygulamandan saniyeler içinde yönetirsin; widget arka planda otomatik canlı güncellenir ve dokunduğunda doğrudan uygulamanı açar.
