# Implementation Plan: AOI Target Hit Test (Validasi Berbasis Kotak 2×2)

## 1. Latar Belakang & Dasar Metodologi
Berbeda dengan *Center-Dot Test* yang hanya menguji titik tengah layar, **AOI Target Hit Test** (seperti digunakan pada studi eye-tracking webcam berbasis pilihan/AOI, misal *Yang & Krajbich, 2021*) menguji akurasi tatapan di **4 kuadran layar sekaligus**.

Metode ini sangat relevan dengan **Viat-map** karena analisis Viat-map berbasis **Area of Interest (AOI)** (*Passage, Claim, Ground, Warrant*). Dengan menguji apakah tatapan siswa benar-benar jatuh di dalam kotak target pada 4 kuadran layar, peneliti dapat memastikan akurasi kalibrasi di seluruh area kerja soal.

---

## 2. Alur Pengguna (*User Flow*)

```
[Tahap 1: Setup & Cek Wajah]
        │
        ▼
[Tahap 2: Kalibrasi Sekuensial 9 Titik]
        │ (titik ke-9 selesai)
        ▼
[Tahap 3: AOI Target Hit Test (4 Kotak × 2 Detik)]
  - Layar gelap menampilkan 4 kotak besar (Grid 2×2): Kotak 1, 2, 3, 4
  - Instruksi singkat di atas: "Tatap kotak yang menyala tanpa mengklik mouse"
  - Urutan 4 ronde (1 ronde per kotak):
      1. Kotak target menyala (border terang + animasi pulse)
      2. Jeda adaptasi mata 500 ms (settle time — belum direkam)
      3. Perekaman gaze aktif selama 2.000 ms (countdown bar/angka)
        │ (4 kotak selesai — total ~10 detik)
        ▼
[Hasil Validasi AOI]
  - Tampilkan Overall AOI Hit Rate (%) + rincian per kuadran (Q1–Q4) + Mean Error (px)
  ├── Hit Rate >= 70% (Lolos) ──► Tombol "Mulai Latihan Viat-map"
  └── Hit Rate < 70% (Kurang Akurat) ──► Tombol "Kalibrasi Ulang" (utama)
                                          & opsi "Tetap Lanjut" (sekunder)
```

> **Catatan Penting:**
> - Selama validasi **tidak ada klik mouse** agar WebGazer tidak otomatis menambah data training baru yang mencemari pengukuran akurasi.
> - Shortcut peneliti **`Ctrl + Shift + L`** tetap bisa langsung melompat ke halaman soal tanpa melalui kalibrasi maupun validasi.

---

## 3. Metrik & Rumus Perhitungan (Data Asli)

Untuk setiap ronde $k \in \{1, 2, 3, 4\}$ dengan kotak target $B_k = [x_{\min}, x_{\max}] \times [y_{\min}, y_{\max}]$ (diambil langsung dari `getBoundingClientRect()`) dan sampel gaze $\{(x_i, y_i)\}_{i=1}^{N_k}$ selama 2.000 ms:

1. **Hit Status per sampel:**
   $$h_i = \begin{cases} 1 & \text{jika } x_{\min} \le x_i \le x_{\max} \text{ dan } y_{\min} \le y_i \le y_{\max} \\ 0 & \text{selainnya} \end{cases}$$

2. **AOI Hit Rate per Kotak (%):**
   $$\text{HitRate}_k = \frac{1}{N_k} \sum_{i=1}^{N_k} h_i \times 100\%$$

3. **Mean Error ke Pusat Kotak Target (px):**
   Dengan pusat kotak $(c_{x,k}, c_{y,k}) = \left(\frac{x_{\min}+x_{\max}}{2},\; \frac{y_{\min}+y_{\max}}{2}\right)$:
   $$\text{MeanError}_k = \frac{1}{N_k} \sum_{i=1}^{N_k} \sqrt{(x_i - c_{x,k})^2 + (y_i - c_{y,k})^2}$$

4. **Metrik Gabungan & Ambang Batas Lolos:**
   - **Overall AOI Hit Rate (%):** Rata-rata $\text{HitRate}_k$ dari 4 kotak.
   - **Overall Mean Error (px):** Rata-rata $\text{MeanError}_k$ dari 4 kotak.
   - **Ambang Batas Lolos (*Threshold*):** `Overall AOI Hit Rate >= 70%` dan total sampel valid memadai (`>= 40` sampel).

---

## 4. Rencana Perubahan File

### A. `client/index.html`
Tambahkan container `#aoi-validation-screen` (tersembunyi secara default) setelah `#calibration-points`:
- `#aoi-val-header`: Instruksi singkat 1 baris (*"Tatap kotak yang menyala tanpa mengklik mouse — Ronde 1/4"*).
- `.aoi-val-grid`: Grid 2×2 berisi 4 kotak (`#aoi-box-1` Kiri-Atas, `#aoi-box-2` Kanan-Atas, `#aoi-box-3` Kiri-Bawah, `#aoi-box-4` Kanan-Bawah) dengan label angka besar (`1`, `2`, `3`, `4`) dan indikator progress bar tipis di dalam kotak aktif.
- `#aoi-val-result-card`: Kartu hasil validasi (skor Overall Hit Rate %, tabel/badge mini per kotak 1–4, Mean Error px, tombol **Kalibrasi Ulang** dan **Mulai Latihan Viat-map**).

### B. `client/css/style.css`
Tambahkan styling *dark theme* untuk:
- `#aoi-validation-screen`: Fullscreen dark canvas (`#0f172a`) dengan padding proporsional agar 4 kotak menempati area yang mirip dengan distribusi AOI pada halaman soal Viat-map.
- `.aoi-val-grid`: `display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: 1fr 1fr; gap: 32px;`.
- `.aoi-val-box`: Kotak redup secara default (`#1e293b`, border `#334155`), lalu menyala jelas saat aktif (`.aoi-val-box.active`: border `#3b82f6` / `#f59e0b`, background highlight, animasi *pulse* halus).
- `.aoi-val-result-grid`: Ringkasan 4 kotak hasil (hijau jika `>= 70%`, kuning/merah jika `< 70%`) agar peneliti/siswa langsung melihat kuadran mana yang paling akurat atau meleset.

### C. `client/js/app.js`
1. **State baru:**
   - `isValidatingAoi = false`
   - `activeAoiTargetId = null`
   - `aoiValidationSamples = []` (sampel untuk ronde aktif)
   - `aoiValidationResults = []` (hasil per kotak 1–4)
   - `calibrationValidationResult = null`
   - `recalibrationCount = 0`
2. **Update `setGazeListener`:**
   - Jika `isValidatingAoi === true`, dorong `{ x: data.x, y: data.y, t: performance.now() }` ke `aoiValidationSamples`.
3. **Update akhir `onCalPointClick()`:**
   - Setelah titik ke-9 (`Pt5`) selesai, panggil `startAoiValidation()` menggantikan pemanggilan langsung `startExperiment()`.
4. **Fungsi baru:**
   - `startAoiValidation()`: Menampilkan `#aoi-validation-screen`, menjalankan 4 ronde secara berurutan (`['aoi-box-1', 'aoi-box-2', 'aoi-box-3', 'aoi-box-4']` atau urutan acak).
   - `runSingleAoiRound(boxId, roundIndex)`: Menyorot kotak target → tunggu `500 ms` (*settle time*) → aktifkan `isValidatingAoi = true` selama `2.000 ms` → matikan perekaman → hitung Hit Rate & Mean Error terhadap `getBoundingClientRect()` kotak tersebut.
   - `showAoiValidationSummary()`: Menampilkan skor total & per kuadran serta tombol **Kalibrasi Ulang** / **Mulai Latihan Viat-map**.
   - `recalibrateWebGazer()`: Memanggil `webgazer.clearData()`, mereset `calProgress` & `currentCalStep`, menambah `recalibrationCount`, lalu memulai ulang `startCalibration()`.
5. **Integrasi Payload Logging:**
   - Sertakan `calibration_validation: calibrationValidationResult` (berisi `method: "aoi_target_2x2"`, `overall_hit_rate_pct`, `overall_mean_error_px`, `per_box_results`, `passed`, `recalibration_count`) pada payload `POST /api/save-trial`.

### D. `server/app.py`
- Tambahkan field opsional `calibration_validation: Optional[Dict[str, Any]] = None` pada `ViatMapSessionPayload` agar metrik validasi AOI otomatis tersimpan di `{participant_id}_session.json`.

---

## 5. Rencana Verifikasi
1. Selesaikan kalibrasi 9 titik → pastikan sistem otomatis masuk ke **AOI Target Hit Test (4 Kotak 2×2)**.
2. Tatap tiap kotak yang menyala selama 2 detik tanpa mengklik → pastikan tidak ada jeda yang macet dan hasil menampilkan **Overall AOI Hit Rate (%)**, rincian 4 kotak, dan **Mean Error (px)** dari data gaze asli.
3. Uji tombol **Kalibrasi Ulang** → pastikan WebGazer ter-reset dan kalibrasi 9 titik dimulai kembali dari `Pt1`.
4. Selesaikan 3 soal Viat-map → cek `{participant_id}_session.json` di `data/raw_logs/` dan pastikan field `calibration_validation` tersimpan lengkap.
5. Pastikan shortcut **`Ctrl + Shift + L`** tetap bisa langsung melompat ke halaman soal.
