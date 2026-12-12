# Plan Sinkronisasi & Standardisasi Heatmap Eye-Tracking

## 1. Latar Belakang
Saat ini terdapat perbedaan tampilan antara **Preview Heatmap di Browser** (`#summary-ui`) dan **Visualisasi Analisis Python** (`data/visualizations/` & `/testing-results`):
- **Browser (`client/js/app.js`)** menggunakan *radial gradient* per titik dengan batas saturasi (*clamping* `alpha / 180`), sehingga area dengan intensitas sedang dan tinggi sama-sama menyala merah pekat (*oversaturated*).
- **Python (`analysis/03_plot_heatmap.py`)** menggunakan 2D histogram + `gaussian_filter(sigma=8)` + normalisasi linear terhadap nilai maksimum (`val / max_val`), yang lebih akurat secara ilmiah namun sedikit terlalu buram (`sigma=8`) dan belum menyamakan skala koordinat terhadap `viewport_width`/`viewport_height`.

Akibatnya, gambar heatmap yang divalidasi oleh siswa di akhir sesi tidak identik dengan gambar yang dianalisis oleh peneliti.

---

## 2. Tujuan
1. Menerapkan standar **best practice riset eye-tracking** (Gaussian density smoothing + normalisasi proporsional tanpa *clamping* agresif) pada kedua sisi.
2. Memastikan **preview heatmap di browser** dan **hasil visualisasi Python** memiliki tampilan dan posisi koordinat yang **konsisten/identik**.
3. Menjaga ketajaman area fokus dengan menurunkan blur dari `sigma=8` menjadi `sigma=5`.

---

## 3. Spesifikasi Teknis Penyatuan Algoritma

| Parameter | Standar Baru (Python & Browser) |
| :--- | :--- |
| **Penskalaan Koordinat** | Skalakan `(x, y)` dari `viewport_width x viewport_height` ke dimensi screenshot `(img_w x img_h)` secara identik |
| **Filter Batas** | Hanya gunakan titik gaze dalam rentang `[0..img_w, 0..img_h]` |
| **Resolusi Grid Density** | `grid_w = 300`, `grid_h = round(300 * (img_h / img_w))` |
| **Smoothing** | Gaussian blur `sigma = 5` (lebih tajam dari `8`, tetap halus & proporsional) |
| **Normalisasi** | Linear proporsional `density / max_density` (rentang `0.0 – 1.0`, tanpa *clamping* saturasi) |
| **Threshold Transparansi** | Nilai `< 0.05` dibuat transparan (`alpha = 0`) agar teks bacaan tetap bersih |
| **Colormap & Opacity** | Spektrum `jet` (biru → cyan → hijau → kuning → merah) dengan `alpha = 0.55` |

---

## 4. Rencana Perubahan File

### A. `analysis/03_plot_heatmap.py`
1. **Penskalaan koordinat konsisten:** Simpan `viewport_w` dan `viewport_h` dari `screen_metadata`, lalu skalakan `xs` dan `ys` ke dimensi screenshot `(img_w, img_h)` jika ukurannya berbeda.
2. **Penajaman Gaussian:** Ubah `gaussian_filter(heatmap_grid.T, sigma=8)` menjadi `sigma=5` agar hotspot lebih tajam namun tetap menjaga proporsi intensitas asli.
3. Pertahankan grafik kanan (`[SCANPATH]`) dengan durasi gaze asli dari timestamp `t`.

### B. `client/js/app.js`
1. **Ganti algoritma `drawGazeHeatmapOnCanvas()`:**
   - Ubah dari metode *radial gradient + clamping* menjadi **2D histogram grid (`300 x grid_h`) + separable 2D Gaussian blur (`sigma = 5`) + normalisasi linear `val / max_val`**.
   - Terapkan threshold `< 0.05` transparan, peta warna `jet`, dan opacity `0.55` agar hasil render `<canvas>` di browser identik dengan output Matplotlib di Python.
2. **Alternatif lebih akurat (opsional):** Jika server FastAPI aktif, preview di `#summary-ui` juga bisa langsung menampilkan gambar yang baru di-generate dari `/visualizations-files/viatmap_heatmap_{participantId}_{q_id}.png` dengan fallback ke `<canvas>` di atas jika offline.

### C. Regenerasi Visualisasi Lama
- Jalankan `venv\Scripts\python.exe analysis\03_plot_heatmap.py` untuk memperbarui seluruh gambar di `data/visualizations/` (termasuk sesi `P_94064`).

---

## 5. Langkah Verifikasi
1. Bandingkan secara visual hasil heatmap `P_94064` di browser (`#summary-ui`) dengan hasil di `http://localhost:8000/testing-results`.
2. Pastikan:
   - Posisi hotspot di *Passage*, *Claim*, *Ground*, dan *Warrant* sejajar persis.
   - Intensitas warna merah hanya muncul di area dengan durasi/kepadatan tatapan tertinggi (tidak *oversaturated*).
   - Teks soal tetap mudah dibaca di balik layer heatmap.
