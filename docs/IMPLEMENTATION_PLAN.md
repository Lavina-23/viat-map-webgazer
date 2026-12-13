# Implementation Plan: Integrasi Eye Tracking (WebGazer.js) pada Viat-map (Toulmin Argument Reconstruction)

Dokumen ini merinci rencana implementasi teknis (*Implementation Plan*) dari awal hingga akhir untuk projek **`viat-map-webgazer`**, yang menggabungkan latihan pemahaman bacaan berbasis argumen **Toulmin (Viat-map)** dengan pelacakan tatapan mata berbasis webcam (**WebGazer.js**).

---

## 1. Tujuan & Ruang Lingkup Projek

1. **Tujuan Utama**: Merekam, memetakan, dan memvisualisasikan perhatian visual (*visual attention*) serta perilaku belajar siswa saat menyusun argumen Toulmin (*Passage*, *Claim*, *Ground*, dan *Warrant*) menggunakan webcam standar tanpa perangkat keras khusus.
2. **Target Output**:
   * Aplikasi web interaktif Viat-map dengan kalibrasi 9 titik.
   * Perekaman koordinat tatapan mata `(x, y)` dan deteksi *Area of Interest* (AOI) secara *real-time*.
   * Tangkapan layar (*screenshot*) otomatis per soal dan per langkah percobaan (*attempt*).
   * Server backend penyimpanan log JSON dan gambar JPEG.
   * Skrip analisis ekstraksi pola belajar (*Ideal*, *Struggling*, *Gaming the System*), prediksi *Mind Wandering* (TUT), serta visualisasi *Heatmap* dan *Scanpath*.

---

## 2. Tahapan Implementasi (Phase-by-Phase Plan)

```mermaid
flowchart LR
    P1["Fase 1: Persiapan & Lingkungan"] --> P2["Fase 2: Frontend & Kalibrasi WebGazer"]
    P2 --> P3["Fase 3: Workspace Viat-map & AOI Engine"]
    P3 --> P4["Fase 4: Backend FastAPI & Storage"]
    P4 --> P5["Fase 5: Analisis Fitur & Visualisasi Heatmap"]
    P5 --> P6["Fase 6: Pengujian End-to-End"]
```

---

### Fase 1: Persiapan Struktur Direktori & Lingkungan Kerja
**Target:** Menyusun arsitektur direktori yang memisahkan *Client (Frontend)*, *Server (Backend)*, *Data*, dan *Analysis*.

* **Langkah Kerja:**
  1. Membuat struktur folder utama:
     * `client/` (HTML, CSS, JS, pustaka `webgazer.js`, `html2canvas.min.js`, dan model `mediapipe/face_mesh`).
     * `server/` (Backend FastAPI `app.py`).
     * `analysis/` (Skrip pengolahan data Python & generator visualisasi).
     * `data/raw_logs/`, `data/processed/`, dan `data/visualizations/`.
  2. Menyiapkan *virtual environment* Python (`venv`) dan menginstal dependensi di [`requirements.txt`](file:///d:/PROJEK/viat-map-webgazer/requirements.txt):
     * `fastapi`, `uvicorn`, `pydantic` (untuk server API).
     * `numpy`, `pandas`, `scipy`, `matplotlib` (untuk pemrosesan sinyal gaze dan visualisasi).
     * `scikit-learn`, `imbalanced-learn`, `xgboost`, `shap` (untuk pemodelan Machine Learning).

---

### Fase 2: Implementasi Frontend & Modul Kalibrasi 9 Titik
**Target:** Memastikan WebGazer.js berjalan stabil di browser dengan akurasi pemetaan layar yang terukur sebelum pengguna mulai mengerjakan soal.

* **File Terkait:**
  * [`client/index.html`](file:///d:/PROJEK/viat-map-webgazer/client/index.html)
  * [`client/css/style.css`](file:///d:/PROJEK/viat-map-webgazer/client/css/style.css)
  * [`client/js/app.js`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js)
* **Langkah Kerja:**
  1. Menginisialisasi WebGazer dengan model regresi `ridge` (`webgazer.setRegression('ridge')`) dan mengaktifkan penghalus sinyal `applyKalmanFilter(true)` pada [`window.onload`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L30-L56).
  2. Merancang sistem **Kalibrasi 9 Titik (`Pt1`–`Pt9`)** yang tersebar merata di sudut, tepi, dan tengah layar.
  3. Mengimplementasikan fungsi [`onCalPointClick`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L61-L82) yang mewajibkan **5 klik per titik** untuk melatih matriks regresi WebGazer.
  4. Mengunci tombol mulai eksperimen hingga minimal 5–9 titik terkalibrasi, lalu menyembunyikan *preview* kamera saat soal dimulai ([`startExperiment`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L87-L113)) agar tidak mengganggu konsentrasi membaca.

---

### Fase 3: Implementasi Ruang Kerja Viat-map, Deteksi AOI Dinamis & Tangkapan Layar
**Target:** Menyajikan soal argumen Toulmin dalam satu layar penuh (*non-scrolling viewport*) serta merekam interaksi dan titik tatapan mata secara sinkron.

* **File Terkait:**
  * [`client/js/viat_map_data.js`](file:///d:/PROJEK/viat-map-webgazer/client/js/viat_map_data.js)
  * [`client/js/app.js`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js)
* **Langkah Kerja:**
  1. Menyusun struktur bank soal Toulmin di [`VIAT_MAP_QUESTIONS`](file:///d:/PROJEK/viat-map-webgazer/client/js/viat_map_data.js#L4-L53) (`Q1`, `Q2`, `Q3`) yang berisi *Passage*, *Claim*, 3 opsi *Ground*, dan 3 opsi *Warrant*.
  2. Mengimplementasikan fungsi [`captureScreen`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L185-L211) menggunakan `html2canvas` untuk memotret halaman soal secara otomatis pada skala `1:1` (format JPEG Base64 kualitas `0.75`).
  3. Mengimplementasikan fungsi [`recordGazePoint`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L243-L292) yang memetakan setiap koordinat `(x, y)` secara *real-time* ke kotak elemen DOM (`getBoundingClientRect()`):
     * `passage` (`#passage-box`)
     * `claim` (`#claim-box`)
     * `ground:G1..G3` (`#ground-options-container .option-item`)
     * `warrant:W1..W3` (`#warrant-options-container .option-item`)
     * `background` (di luar area komponen).
  4. Mengimplementasikan fungsi [`extractAoiBoundingBoxes`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L297-L344) untuk menyimpan koordinat batas piksel `(x, y, w, h)` setiap elemen sebagai metadata cadangan visualisasi.
  5. Mengimplementasikan mekanisme verifikasi bertahap pada [`verifyToulminAnswer`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L349-L420): siswa tidak dapat lanjut ke soal berikutnya sebelum memilih pasangan *Ground* dan *Warrant* yang benar, dan setiap kesalahan dicatat sebagai tambahan langkah (*attempt*).

---

### Fase 4: Implementasi Server Backend Penyimpan Log & Gambar
**Target:** Menerima payload sesi dari browser dan menyimpannya secara terstruktur di penyimpanan lokal.

* **File Terkait:**
  * [`server/app.py`](file:///d:/PROJEK/viat-map-webgazer/server/app.py)
* **Langkah Kerja:**
  1. Membuat layanan FastAPI dengan dukungan CORS penuh agar dapat diakses dari `localhost` maupun IP jaringan lokal.
  2. Mendefinisikan skema validasi data `ViatMapSessionPayload` dan `ScreenshotItem` menggunakan Pydantic.
  3. Mengimplementasikan endpoint `POST /api/save-trial` ([`save_trial`](file:///d:/PROJEK/viat-map-webgazer/server/app.py#L40-L85)):
     * Mendekode string Base64 gambar tangkapan layar dan menyimpannya sebagai file `.jpg` di `data/raw_logs/{participant_id}/screenshots/`.
     * Menghapus string Base64 dari objek JSON agar ukuran file log tetap ringan, lalu menyimpan log sesi ke `data/raw_logs/{participant_id}/{participant_id}_session.json`.

---

### Fase 5: Implementasi Pipeline Analisis Fitur, ML & Visualisasi
**Target:** Mengolah data mentah koordinat mata menjadi metrik perilaku belajar, model klasifikasi kognitif, dan grafik visual *Heatmap/Scanpath*.

* **File Terkait:**
  * [`analysis/01_extract_features.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/01_extract_features.py)
  * [`analysis/02_train_models.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/02_train_models.py)
  * [`analysis/03_plot_heatmap.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/03_plot_heatmap.py)
* **Langkah Kerja:**
  1. **Ekstraksi Fitur & Klasifikasi Pola Belajar ([`01_extract_features.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/01_extract_features.py))**:
     * Menghitung *dwell count* (total sampel tatapan) di setiap AOI (*Passage*, *Claim*, *Ground*, *Warrant*, *Background*).
     * Menghitung dispersi RMS (*Root Mean Square Dispersion*) dan frekuensi transisi tatapan bolak-balik (`Claim ↔ Ground` dan `Ground ↔ Warrant`).
     * Mengklasifikasikan pola belajar siswa menjadi **Ideal**, **Struggling**, atau **Gaming the System**, lalu mengekspor hasilnya ke `data/processed/viatmap_learning_metrics.csv`.
  2. **Visualisasi Heatmap & Scanpath ([`03_plot_heatmap.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/03_plot_heatmap.py))**:
     * Memuat gambar screenshot asli sebagai latar belakang (`imshow`).
     * Menghitung kepadatan tatapan 2D (`np.histogram2d`) dan menghaluskannya dengan `gaussian_filter(sigma=8)` untuk membuat **Heatmap**.
     * Menggambar panah urutan perpindahan fokus mata beserta nomor urut fiksasi kunci untuk membuat **Scanpath**, lalu menyimpan gambar ke `data/visualizations/`.
  3. **Pemodelan Machine Learning Mind Wandering ([`02_train_models.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/02_train_models.py))**:
     * Menerapkan validasi silang `GroupKFold` berbasis ID partisipan, normalisasi `StandardScaler`, penyeimbangan kelas `SMOTE`, dan klasifikasi `XGBClassifier`.

---

### Fase 6: Pengujian Terintegrasi (Testing & Verification)
**Target:** Memastikan seluruh alur berjalan tanpa kendala baik dengan data simulasi maupun partisipan nyata.

* **File Terkait:**
  * [`analysis/test_simulated_session.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/test_simulated_session.py)
  * [`DOKUMEN_HASIL_IMPLEMENTASI_DAN_TESTING.md`](file:///d:/PROJEK/viat-map-webgazer/DOKUMEN_HASIL_IMPLEMENTASI_DAN_TESTING.md)
* **Langkah Kerja:**
  1. Menjalankan [`test_simulated_session.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/test_simulated_session.py) untuk menguji pengiriman payload tiruan (`P_SIMULASI_01`) ke server dan memvalidasi output visualisasi.
  2. Melakukan pengujian sesi pengguna nyata (`P_17103` pada latihan Viat-map `Q1`–`Q3`) serta mendokumentasikan seluruh hasil metrik dan visualisasi ke dalam [`DOKUMEN_HASIL_IMPLEMENTASI_DAN_TESTING.md`](file:///d:/PROJEK/viat-map-webgazer/DOKUMEN_HASIL_IMPLEMENTASI_DAN_TESTING.md).

---

## 3. Panduan Singkat Menjalankan Projek (Quick Run Guide)

1. **Jalankan Server Backend (Terminal 1):**
   ```powershell
   .\venv\Scripts\python.exe server\app.py
   ```
2. **Jalankan Server Web Client (Terminal 2):**
   ```powershell
   .\venv\Scripts\python.exe -m http.server 3000 --directory client
   ```
   Buka browser di `http://localhost:3000`, selesaikan kalibrasi 9 titik, dan kerjakan 3 soal Viat-map.
3. **Jalankan Analisis & Buat Heatmap (Terminal 3):**
   ```powershell
   .\venv\Scripts\python.exe analysis\01_extract_features.py
   .\venv\Scripts\python.exe analysis\03_plot_heatmap.py
   ```

