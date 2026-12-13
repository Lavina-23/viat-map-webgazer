# Implementation Plan: Center-Dot Precision Test (Post-Calibration Validation)

## 1. Latar Belakang & Dasar Metodologi
Setelah siswa menyelesaikan kalibrasi 9 titik sekuensial, sistem perlu memvalidasi apakah model regresi WebGazer sudah cukup akurat sebelum masuk ke sesi *reading comprehension* Viat-map.

Metode yang digunakan adalah **Center-Dot Precision Test** (standar bawaan WebGazer — *Papoutsaki et al., 2016*):
- Partisipan diminta menatap **1 titik target di tengah layar selama 5 detik** tanpa menggerakkan atau mengklik mouse (klik mouse dihindari agar tidak menambah data training baru yang mencemari pengukuran validasi).
- Sistem merekam sampel prediksi gaze selama 5 detik tersebut, lalu menghitung **skor presisi (%)** dan **rata-rata error jarak (px)** terhadap titik pusat layar.

---

## 2. Alur Pengguna (*User Flow*)

```
[Tahap 1: Setup & Cek Wajah]
        │
        ▼
[Tahap 2: Kalibrasi Sekuensial 9 Titik]
        │ (titik ke-9 selesai)
        ▼
[Tahap 3: Center-Dot Precision Test (5 Detik)]
  - Layar gelap bersih + 1 titik target di tengah
  - Instruksi singkat di atas titik: "Tatap titik di tengah selama 5 detik tanpa mengklik"
  - Countdown 5 → 4 → 3 → 2 → 1 (otomatis merekam gaze)
        │
        ▼
[Hasil Validasi]
  ├── Skor >= 70% (Lolos) ──► Tampilkan skor + tombol "Mulai Latihan Viat-map"
  └── Skor < 70% (Kurang Akurat) ──► Tampilkan skor + tombol "Kalibrasi Ulang" (utama)
                                      & opsi "Tetap Lanjut" (sekunder)
```

> **Catatan:** Shortcut peneliti **`Ctrl + Shift + L`** tetap bisa digunakan untuk langsung melompat ke halaman soal tanpa melalui kalibrasi maupun validasi.

---

## 3. Rumus Perhitungan Akurasi & Presisi (Data Asli)

Misalkan pusat layar adalah $(c_x, c_y) = (\text{innerWidth} / 2,\; \text{innerHeight} / 2)$ dan sampel gaze yang terkumpul selama 5 detik adalah $\{(x_i, y_i)\}_{i=1}^{N}$:

1. **Jarak Euclidean per sampel:**
   $$d_i = \sqrt{(x_i - c_x)^2 + (y_i - c_y)^2}$$

2. **Skor Presisi per sampel (standar WebGazer):**
   $$p_i = \begin{cases} 1 - \dfrac{d_i}{H / 2} & \text{jika } d_i \le H / 2 \\ 0 & \text{jika } d_i > H / 2 \end{cases}$$
   dengan $H = \text{window.innerHeight}$.

3. **Metrik Akhir:**
   - **Precision Score (%):** $\text{Precision} = \text{round}\left(\frac{1}{N} \sum_{i=1}^{N} p_i \times 100\right)$
   - **Mean Error (px):** $\text{MeanError} = \text{round}\left(\frac{1}{N} \sum_{i=1}^{N} d_i,\; 1\right)$
   - **Ambang Batas Lolos (*Threshold*):** `Precision >= 70%` (dan `N >= 10` sampel).

---

## 4. Rencana Perubahan File

### A. `client/index.html`
Tambahkan elemen tahap validasi `#validation-screen` (tersembunyi secara default) setelah `#calibration-points`:
- `#validation-prompt`: Instruksi singkat 1 baris di atas titik tengah + countdown (`5` detik).
- `#validation-dot`: Titik target di pusat layar (`50vw, 50vh`) dengan tampilan kontras tinggi.
- `#validation-result-card`: Kartu hasil validasi (skor presisi %, rata-rata error px, status lolos/ulang, tombol **Kalibrasi Ulang** dan **Mulai Latihan Viat-map**).

### B. `client/css/style.css`
Tambahkan styling *dark theme* untuk:
- `#validation-screen`: Fullscreen overlay gelap (`#0f172a`) agar tidak ada distraksi visual.
- `#validation-dot`: Lingkaran target di tengah layar dengan *inner dot* kecil untuk membantu fiksasi mata yang presisi, plus animasi *ring/pulse* halus.
- `#validation-result-card`: Kartu hasil validasi konsisten dengan `.cal-card` (badge hijau jika lolos `>= 70%`, badge kuning/merah jika `< 70%`).

### C. `client/js/app.js`
1. **State baru:**
   - `isValidatingCenterDot = false`
   - `validationGazeSamples = []`
   - `calibrationValidationResult = null`
   - `recalibrationCount = 0`
2. **Update `setGazeListener`:**
   - Jika `isValidatingCenterDot === true`, masukkan `{ x: data.x, y: data.y, t: performance.now() }` ke `validationGazeSamples`.
3. **Update akhir `onCalPointClick()`:**
   - Setelah titik ke-9 (`Pt5`) selesai, panggil `startCenterDotValidation()` menggantikan pemanggilan langsung `startExperiment()`.
4. **Fungsi baru:**
   - `startCenterDotValidation()`: Menyembunyikan `#calibration-points`, menampilkan `#validation-screen`, memberi jeda persiapan singkat (1 detik), lalu menjalankan countdown 5 detik sambil merekam `validationGazeSamples`.
   - `calculateCenterDotPrecision(samples)`: Menghitung `precision_pct`, `mean_error_px`, `sample_count`, dan `passed`.
   - `showValidationResult(metrics)`: Menampilkan skor & tombol aksi yang sesuai.
   - `recalibrateWebGazer()`: Memanggil `webgazer.clearData()`, mereset `calProgress` & `currentCalStep`, menambah `recalibrationCount`, lalu memulai ulang `startCalibration()`.
5. **Integrasi Payload Logging:**
   - Sertakan `calibration_validation: calibrationValidationResult` di dalam payload `POST /api/save-trial` pada `finishViatMapSession()`.

### D. `server/app.py`
- Tambahkan field opsional `calibration_validation: Optional[Dict[str, Any]] = None` pada model `ViatMapSessionPayload` agar hasil validasi presisi otomatis tersimpan di `{participant_id}_session.json`.

---

## 5. Rencana Verifikasi
1. Selesaikan kalibrasi 9 titik → pastikan sistem otomatis masuk ke **Center-Dot Precision Test** dengan layar gelap bersih dan countdown 5 detik.
2. Tatap titik tengah selama 5 detik tanpa mengklik → pastikan hasil menampilkan skor presisi (%) dan mean error (px) yang sesuai dengan data gaze asli.
3. Uji tombol **Kalibrasi Ulang** → pastikan data kalibrasi WebGazer ter-reset dan 9 titik muncul kembali dari `Pt1`.
4. Uji **Mulai Latihan Viat-map** hingga selesai 3 soal → periksa `{participant_id}_session.json` di `data/raw_logs/` dan pastikan field `calibration_validation` tersimpan dengan benar.
5. Pastikan shortcut **`Ctrl + Shift + L`** tetap bisa langsung membuka halaman soal tanpa terhalang validasi.
