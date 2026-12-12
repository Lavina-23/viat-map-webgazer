# Dokumen Hasil Implementasi dan Pengujian (Testing)
## Sistem Pelacakan Mata (Eye Tracking) Viat-map Berbasis WebGazer.js

**Tanggal Dokumentasi:** 30 Oktober 2026  
**Nama Projek:** `viat-map-webgazer`  
**Ruang Lingkup:** Integrasi *Webcam-based Eye Tracking* (WebGazer.js) pada Latihan Rekonstruksi Argumen Toulmin (*Viat-map Reading Comprehension*), Server Penyimpanan Log & Tangkapan Layar (FastAPI), Ekstraksi Metrik Perilaku Belajar, dan Visualisasi *Heatmap* & *Scanpath*.

---

## DAFTAR ISI
1. [Ringkasan Eksekutif](#1-ringkasan-eksekutif)
2. [Arsitektur & Hasil Implementasi Sistem](#2-arsitektur--hasil-implementasi-sistem)
3. [Struktur Direktori & Komponen Kode](#3-struktur-direktori--komponen-kode)
4. [Mekanisme Kerja & Fitur Utama yang Diimplementasikan](#4-mekanisme-kerja--fitur-utama-yang-diimplementasikan)
5. [Metodologi & Skenario Pengujian (Testing)](#5-metodologi--skenario-pengujian-testing)
6. [Hasil Pengujian & Analisis Data Eksperimen](#6-hasil-pengujian--analisis-data-eksperimen)
7. [Hasil Visualisasi Heatmap & Scanpath](#7-hasil-visualisasi-heatmap--scanpath)
8. [Kesimpulan & Rekomendasi Pengembangan](#8-kesimpulan--rekomendasi-pengembangan)

---

## 1. Ringkasan Eksekutif

Projek **Viat-map WebGazer** bertujuan untuk menangkap dan menganalisis proses kognitif serta perhatian visual (*visual attention*) siswa saat mengerjakan soal pemahaman bacaan berbasis struktur argumen **Toulmin** (*Passage*, *Claim*, *Ground*, dan *Warrant*).

Berbeda dengan evaluasi konvensional yang hanya mencatat skor akhir (benar/salah), sistem yang telah diimplementasikan ini berhasil:
1. Melacak koordinat tatapan mata pengguna `(x, y)` secara *real-time* di browser menggunakan webcam standar melalui **WebGazer.js** (kombinasi *MediaPipe FaceMesh*, *Ridge Regression*, dan *Kalman Filter*).
2. Memetakan setiap titik tatapan ke **Area of Interest (AOI)** dinamis sesuai posisi elemen DOM pada layar pengguna.
3. Mengambil tangkapan layar (*screenshot*) otomatis pada setiap soal dan percobaan (*attempt*) menggunakan `html2canvas`.
4. Mengirim dan menyimpan seluruh log sesi beserta gambar tangkapan layar ke server backend **FastAPI**.
5. Mengekstrak indikator pola perilaku belajar siswa (**Ideal**, **Struggling**, atau **Gaming the System**) serta memvisualisasikan peta kepadatan tatapan (**Heatmap**) dan urutan perpindahan fokus mata (**Scanpath**).

---

## 2. Arsitektur & Hasil Implementasi Sistem

Sistem dibangun dengan arsitektur tiga lapis (*Three-Tier Architecture*) yang memisahkan antarmuka eksperimen di sisi klien, layanan penyimpanan data di sisi server, dan pipa analisis data (*data pipeline*) berbasis Python.

```mermaid
flowchart TD
    subgraph Client ["1. Frontend Client (Browser)"]
        A["Kalibrasi 9 Titik (WebGazer.js)"] --> B["Latihan Viat-map (3 Soal Toulmin)"]
        B --> C["Deteksi AOI Real-Time (getBoundingClientRect)"]
        B --> D["Tangkapan Layar Otomatis (html2canvas)"]
        C --> E["Buffer Log Sesi (JSON + Base64 JPEG)"]
        D --> E
    end

    subgraph Server ["2. Backend Server (FastAPI - Port 8000)"]
        E -->|"POST /api/save-trial"| F["Endpoint save_trial (server/app.py)"]
        F --> G["Simpan Gambar ke data/raw_logs/{id}/screenshots/"]
        F --> H["Simpan Log JSON ke data/raw_logs/{id}/{id}_session.json"]
    end

    subgraph Analysis ["3. Data Processing & Visualization (Python)"]
        H --> I["01_extract_features.py (Ekstraksi Fitur & Pola Belajar)"]
        G --> J["03_plot_heatmap.py (Overlay Heatmap & Scanpath)"]
        H --> J
        I --> K["Output CSV: data/processed/viatmap_learning_metrics.csv"]
        J --> L["Output PNG: data/visualizations/viatmap_heatmap_*.png"]
    end
```

---

## 3. Struktur Direktori & Komponen Kode

Berikut adalah struktur file hasil implementasi beserta fungsi masing-masing komponen:

| Komponen / File | Peran & Tanggung Jawab | Status |
| :--- | :--- | :---: |
| [`client/index.html`](file:///d:/PROJEK/viat-map-webgazer/client/index.html) | Antarmuka utama aplikasi yang memuat panel kalibrasi 9 titik, ruang kerja soal Viat-map, topbar indikator waktu/langkah, dan halaman ringkasan akhir. | ✅ Selesai |
| [`client/css/style.css`](file:///d:/PROJEK/viat-map-webgazer/client/css/style.css) | Tata letak responsif ruang kerja Viat-map, desain kartu komponen Toulmin (*Claim*, *Ground*, *Warrant*), serta penempatan grid 9 titik kalibrasi. | ✅ Selesai |
| [`client/js/viat_map_data.js`](file:///d:/PROJEK/viat-map-webgazer/client/js/viat_map_data.js) | Bank data soal latihan Viat-map (`Q1`, `Q2`, `Q3`) yang masing-masing terdiri dari 1 *Passage*, 1 *Claim*, 3 opsi *Ground* (1 benar, 2 pengecoh), dan 3 opsi *Warrant* (1 benar, 2 pengecoh). | ✅ Selesai |
| [`client/js/app.js`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js) | Kontroler utama klien: inisialisasi WebGazer, logika kalibrasi, pemetaan AOI dinamis, perekaman *timestamp* presisi (`performance.now()`), tangkapan layar `html2canvas`, dan pengiriman data ke server. | ✅ Selesai |
| [`server/app.py`](file:///d:/PROJEK/viat-map-webgazer/server/app.py) | Server REST API menggunakan FastAPI (`GET /api/health` dan `POST /api/save-trial`) yang mendekode gambar Base64 menjadi file `.jpg` dan menyimpan log sesi ke format `.json`. | ✅ Selesai |
| [`analysis/01_extract_features.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/01_extract_features.py) | Skrip pengolahan data mentah untuk menghitung *dwell count* per AOI, dispersi visual (sebaran pandangan), jumlah transisi antar-komponen Toulmin, dan klasifikasi pola belajar siswa. | ✅ Selesai |
| [`analysis/02_train_models.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/02_train_models.py) | Pipeline Machine Learning (`GroupKFold`, `StandardScaler`, `SMOTE`, dan `XGBClassifier`) untuk eksperimen deteksi *Mind Wandering* (*Task-Unrelated Thought* / TUT). | ✅ Selesai |
| [`analysis/03_plot_heatmap.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/03_plot_heatmap.py) | Generator visualisasi ganda (*Heatmap* kepadatan tatapan dengan filter Gaussian 2D dan *Scanpath* arah urutan tatapan mata) di atas gambar tangkapan layar asli. | ✅ Selesai |
| [`analysis/test_simulated_session.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/test_simulated_session.py) | Skrip pengujian otomatis (*End-to-End Integration Test*) untuk menyimulasikan sesi partisipan lengkap dan memverifikasi pipa penyimpanan serta visualisasi. | ✅ Selesai |

---

## 4. Mekanisme Kerja & Fitur Utama yang Diimplementasikan

### 4.1 Kalibrasi Terstruktur 9 Titik
* Pengguna disajikan 9 titik kalibrasi (`Pt1`–`Pt9`) yang harus diklik masing-masing sebanyak **5 kali** (total 45 klik pelatihan model regresi).
* Tombol mulai latihan dikunci (`disabled`) hingga pengguna menyelesaikan minimal 5 titik kalibrasi (direkomendasikan 9 titik penuh).
* Saat latihan dimulai, preview video kamera dan titik merah prediksi disembunyikan secara otomatis (`webgazer.showVideoPreview(false)` dan `webgazer.showPredictionPoints(false)`) agar tidak mendistraksi atensi visual pengguna saat membaca.

### 4.2 Deteksi Area of Interest (AOI) Berbasis Bounding Box DOM
Setiap titik koordinat `(x, y)` yang dihasilkan oleh WebGazer diperiksa secara *real-time* menggunakan `element.getBoundingClientRect()` pada fungsi [`recordGazePoint`](file:///d:/PROJEK/viat-map-webgazer/client/js/app.js#L243-L292) dengan hierarki area:
1. **`claim`**: Kotak klaim utama (`#claim-box`).
2. **`passage`**: Kotak teks bacaan (`#passage-box`).
3. **`ground:G1` / `G2` / `G3`**: Masing-masing kotak opsi fakta pendukung di kolom kiri.
4. **`warrant:W1` / `W2` / `W3`**: Masing-masing kotak opsi logika penghubung di kolom kanan.
5. **`background`**: Area di luar keempat komponen utama di atas.

### 4.3 Verifikasi Bertahap (Multi-Attempt Mastery Learning)
* Dalam latihan Viat-map, siswa harus memilih kombinasi **1 Ground** dan **1 Warrant** yang tepat.
* Jika kombinasi salah, sistem menampilkan pesan umpan balik kesalahan, menaikkan penghitung langkah (`currentAttempt++`), mengambil tangkapan layar status percobaan baru, dan mengharuskan siswa mengevaluasi kembali bacaan hingga menemukan pasangan argumen yang benar.

### 4.4 Pemisahan Penyimpanan Gambar & JSON di Server
Untuk mencegah ukuran file `.json` membengkak akibat string gambar Base64, fungsi [`save_trial`](file:///d:/PROJEK/viat-map-webgazer/server/app.py#L40-L85) pada backend secara otomatis:
1. Mengekstrak dan mendekode setiap item di `payload.screenshots` menjadi file gambar fisik `.jpg` di dalam `data/raw_logs/{participant_id}/screenshots/`.
2. Menghapus properti `screenshots` dari memori JSON sebelum menyimpannya ke `{participant_id}_session.json`, dan menggantinya dengan metadata jumlah screenshot yang tersimpan (`saved_screenshots_count`).

---

## 5. Metodologi & Skenario Pengujian (Testing)

Pengujian dilakukan melalui **3 skenario utama** untuk memastikan seluruh komponen berfungsi baik secara terpisah (*unit/module*) maupun terintegrasi (*end-to-end*):

### Skenario 1: Pengujian Fungsional Antarmuka & Komponen (Functional Test)
| ID Uji | Komponen yang Diuji | Prosedur Pengujian | Hasil yang Diharapkan | Status |
| :---: | :--- | :--- | :--- | :---: |
| **TC-01** | Inisialisasi Kamera & WebGazer | Membuka `client/index.html` melalui `localhost` dan mengizinkan akses webcam. | Indikator status berubah menjadi hijau (*"Webcam Siap!"*) dan preview wajah tampil beserta mesh mata. | ✅ **Lulus** |
| **TC-02** | Validasi Kalibrasi 9 Titik | Mengklik titik `Pt1` s.d. `Pt9` masing-masing 5 kali. | Angka pada titik berkurang dari `5` menjadi `✓` (hijau), dan tombol mulai aktif setelah $\ge 5$ titik selesai. | ✅ **Lulus** |
| **TC-03** | Tangkapan Layar Otomatis (`html2canvas`) | Memulai soal `Q1`, melakukan kesalahan jawaban (masuk ke *Attempt 2*), lalu lanjut ke `Q2` dan `Q3`. | Setiap pergantian soal maupun penambahan *attempt* menghasilkan gambar JPEG terkompresi (~120–145 KB). | ✅ **Lulus** |
| **TC-04** | Validasi Jawaban Argumen Toulmin | Memilih pasangan Ground & Warrant yang salah terlebih dahulu, kemudian memilih pasangan yang benar (`G1` + `W1`). | Jawaban salah menahan pengguna di soal yang sama dan menaikkan penghitung langkah (*Step*); jawaban benar membuka tombol *"Lanjut ke Soal Berikutnya"*. | ✅ **Lulus** |
| **TC-05** | Pengiriman Log ke Server FastAPI | Menyelesaikan soal ke-3 dan mengamati layar ringkasan akhir serta ruang penyimpanan `data/raw_logs/`. | Server merespons HTTP `200 OK`, menampilkan kartu ringkasan pola perilaku di UI, serta menyimpan JSON dan gambar di disk. | ✅ **Lulus** |

### Skenario 2: Pengujian Integrasi Otomatis (*Simulated End-to-End Test*)
Menggunakan skrip [`analysis/test_simulated_session.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/test_simulated_session.py) dengan partisipan tiruan `P_SIMULASI_01`:
* Mensimulasikan 125 titik fiksasi mata berurutan dari *Passage* (25 titik) ➔ *Claim* (30 titik) ➔ *Ground G1* (25 titik) ➔ *Warrant W1* (30 titik) ➔ kembali ke *Claim* (15 titik).
* Memverifikasi bahwa skrip ekstraksi [`01_extract_features.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/01_extract_features.py) dan pembuat grafik [`03_plot_heatmap.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/03_plot_heatmap.py) memproses data tanpa error.

### Skenario 3: Pengujian Sesi Pengguna Nyata (*Real User Session Test*)
Pengujian langsung menggunakan webcam oleh partisipan nyata:
1. **Sesi Viat-map Lengkap (`P_17103`)**: Mengerjakan ketiga soal (`Q1`, `Q2`, `Q3`) dengan variasi percobaan (3 langkah pada `Q1`, 1 langkah pada `Q2`, dan 1 langkah pada `Q3`).
2. **Sesi Eksperimen Mind Wandering (`P_36956`, `P_46274`, `P_47892`, `P_96997`)**: Menguji perekaman tatapan mata pada tugas membaca naratif dan evaluasi model klasifikasi *On-Task* vs *Off-Task*.

---

## 6. Hasil Pengujian & Analisis Data Eksperimen

### 6.1 Hasil Ekstraksi Fitur Pembelajaran Viat-map
Berdasarkan eksekusi [`analysis/01_extract_features.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/01_extract_features.py) terhadap log di `data/raw_logs/`, diperoleh hasil metrik pada file [`data/processed/viatmap_learning_metrics.csv`](file:///d:/PROJEK/viat-map-webgazer/data/processed/viatmap_learning_metrics.csv) sebagai berikut:

| Partisipan | ID Soal | Total Langkah (*Steps*) | Durasi (Detik) | Jumlah Sampel Gaze | Dispersi Visual (px) | Dwell Passage | Dwell Claim | Dwell Ground | Dwell Warrant | Dwell Background | Transisi Claim↔Ground | Transisi Ground↔Warrant | Klasifikasi Pola Belajar |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`P_SIMULASI_01`** | `Q1` | 1 | 4.15 s | 125 | 238.97 | 25 | 45 | 25 | 30 | 0 | 1 | 1 | **Ideal** |
| **`P_17103`** | `Q1` | 3 | 121.27 s | 6,746 | 357.47 | 1,399 | 989 | 1,031 | 760 | 2,567 | 1 | 12 | **Struggling** |
| **`P_17103`** | `Q2` | 1 | 94.64 s | 5,398 | 378.60 | 774 | 598 | 817 | 711 | 2,498 | 0 | 4 | **Ideal** |
| **`P_17103`** | `Q3` | 1 | 77.55 s | 4,433 | 397.69 | 971 | 744 | 538 | 204 | 1,976 | 2 | 1 | **Ideal** |

#### Temuan Analisis Perilaku pada Partisipan `P_17103`:
1. **Deteksi Kesulitan Belajar pada `Q1` (*Struggling*)**:
   * Pada soal pertama (`Q1`), partisipan membutuhkan **3 kali percobaan** selama **121,27 detik** (erekam **6.746 titik tatapan**).
   * Terlihat adanya **12 kali transisi bolak-balik antara kolom *Ground* dan *Warrant*** (`trans_ground_warrant = 12`), serta tingginya durasi menatap teks bacaan (`dwell_passage = 1.399`) dan opsi Ground (`dwell_ground = 1.031`). Ini membuktikan bahwa saat siswa mengalami kesulitan menentukan pasangan argumen yang valid, mata mereka aktif membandingkan ulang opsi *Ground* dan *Warrant*.
   * Sistem juga berhasil merekam 3 tangkapan layar berturut-turut untuk soal ini (`P_17103_Q1_att1.jpg`, `att2.jpg`, dan `att3.jpg`).
2. **Peningkatan Efisiensi pada `Q2` dan `Q3` (*Ideal*)**:
   * Setelah memahami pola penalaran Toulmin di soal pertama, pada `Q2` dan `Q3` partisipan langsung berhasil menjawab benar dalam **1 langkah percobaan**.
   * Waktu penyelesaian membaik secara konsisten: dari **121,27 detik** (`Q1`) ➔ **94,64 detik** (`Q2`) ➔ **77,55 detik** (`Q3`), dan jumlah transisi `Ground ↔ Warrant` turun drastis dari 12 kali menjadi 4 kali (`Q2`) dan 1 kali (`Q3`).

---

### 6.2 Hasil Pengujian Pipeline Deteksi Mind Wandering (`features.csv`)
Selain metrik Viat-map, pengujian pada modul deteksi *Mind Wandering* ([`data/processed/features.csv`](file:///d:/PROJEK/viat-map-webgazer/data/processed/features.csv) dan [`analysis/02_train_models.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/02_train_models.py)) terhadap 4 sesi uji awal menunjukkan data berikut:

| Partisipan | Waktu Baca (Detik) | Total Sampel (`num_samples`) | Sampel Unik (`num_unique`) | Dispersi (px) | Total Gaze Opsi (`all_opts`) | Gaze Kalimat (`sentence`) | Label TUT (`1`=Melamun, `0`=Fokus) | Jawaban Benar (`label_correct`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`P_36956`** | 18.13 s | 1,106 | 482 | 276.54 | 256 | 130 | `1` (Off-Task) | `1` (Benar) |
| **`P_46274`** | 44.44 s | 3,925 | 1,694 | 370.93 | 702 | 345 | `1` (Off-Task) | `0` (Salah) |
| **`P_47892`** | 17.12 s | 1,145 | 604 | 327.28 | 205 | 117 | `0` (On-Task) | `1` (Benar) |
| **`P_96997`** | 11.78 s | 621 | 496 | 381.44 | 84 | 16 | `0` (On-Task) | `0` (Salah) |

* Pipeline validasi silang berbasis partisipan (`GroupKFold`) pada [`analysis/02_train_models.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/02_train_models.py) telah dilengkapi penanganan otomatis untuk dataset berukuran kecil (adaptasi nilai `k_neighbors` pada `SMOTE` dan pengecekan distribusi kelas minimum) sehingga tidak terjadi kegagalan eksekusi (*runtime crash*) saat jumlah partisipan masih terbatas.

---

## 7. Hasil Visualisasi Heatmap & Scanpath

Eksekusi skrip [`analysis/03_plot_heatmap.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/03_plot_heatmap.py) berhasil menghasilkan seluruh file visualisasi beresolusi tinggi (`150 DPI`) di dalam folder `data/visualizations/`:

| Nama File Output Visualisasi | Ukuran File | Deskripsi Visualisasi |
| :--- | :---: | :--- |
| `viatmap_heatmap_P_SIMULASI_01_Q1.png` | 1,08 MB | Visualisasi uji simulasi `Q1` (125 titik tatapan, rute terstruktur dari *Passage* ➔ *Claim* ➔ *Ground* ➔ *Warrant*). |
| `viatmap_heatmap_P_17103_Q1.png` | 1,46 MB | Heatmap & Scanpath sesi nyata `P_17103` pada Soal 1 (6.746 titik tatapan, 3 langkah percobaan). |
| `viatmap_heatmap_P_17103_Q2.png` | 1,54 MB | Heatmap & Scanpath sesi nyata `P_17103` pada Soal 2 (5.398 titik tatapan, 1 langkah percobaan). |
| `viatmap_heatmap_P_17103_Q3.png` | 1,48 MB | Heatmap & Scanpath sesi nyata `P_17103` pada Soal 3 (4.433 titik tatapan, 1 langkah percobaan). |
| `P_36956_trial1_heatmap.png` s.d. `P_96997_trial1_heatmap.png` | ~420–506 KB | Empat file visualisasi heatmap dari sesi pengujian tugas naratif sebelumnya. |

Setiap gambar visualisasi Viat-map menampilkan **2 subplot berdampingan**:
1. **Panel Kiri (`[HEATMAP]`)**: Peta distribusi intensitas tatapan mata menggunakan histogram 2D dan penghalusan `gaussian_filter` ($\sigma = 8$) dengan skema warna `jet` (biru = intensitas rendah, merah menyala = area fiksasi tertinggi) yang ditumpangkan langsung (*overlay*) di atas screenshot antarmuka soal.
2. **Panel Kanan (`[SCANPATH]`)**: Peta jalur pergerakan pandangan mata (*saccadic trajectory*) menggunakan tanda panah bergradasi (`plasma` colormap) serta penomoran titik fiksasi awal (`#1`), tengah, dan akhir untuk melacak urutan penalaran argumen siswa.

---

## 8. Kesimpulan & Rekomendasi Pengembangan

### 8.1 Kesimpulan
1. **Sistem Berjalan End-to-End**: Seluruh alur mulai dari kalibrasi WebGazer di browser, perekaman tatapan mata dan AOI, pengambilan screenshot otomatis, pengiriman ke server FastAPI, hingga ekstraksi fitur dan pembuatan *Heatmap/Scanpath* telah teruji dan berfungsi dengan baik.
2. **Sampling Rate Memadai untuk Analisis AOI**: Pada pengujian pengguna nyata (`P_17103`), WebGazer mampu merekam rata-rata **~55–57 sampel koordinat per detik**, yang sangat memadai untuk menghitung *dwell time* pada elemen-elemen argumen Toulmin (*Passage*, *Claim*, *Ground*, dan *Warrant*).
3. **Indikator Perilaku Belajar Akurat**: Kombinasi data log interaksi (jumlah *attempt* dan durasi) dengan data *eye tracking* (jumlah transisi tatapan antar-opsi dan *dwell count*) efektif membedakan kondisi siswa yang sedang mengalami kesulitan memahami argumen (*Struggling*) dengan siswa yang sudah menguasai materi (*Ideal*).

### 8.2 Rekomendasi Pengembangan Selanjutnya
1. **Penambahan Margin Toleransi AOI (*Padding*)**: Mengingat webcam standar dapat mengalami pergeseran kalibrasi (*head drift*) ketika pengguna mengubah posisi duduk, penambahan margin toleransi sekitar `15px–25px` di luar batas kotak `getBoundingClientRect()` dapat mengurangi jumlah titik yang terklasifikasi sebagai `background`.
2. **Rekalibrasi Singkat Antar-Soal (*Drift Correction*)**: Jika jumlah soal ditingkatkan (misalnya > 10 soal), disarankan menampilkan 1 titik fokus di tengah layar selama 2 detik sebelum soal baru muncul untuk mengoreksi pergeseran kalibrasi secara berkala.
3. **Pengumpulan Dataset Skala Kelas**: Untuk melatih model prediksi Machine Learning ([`analysis/02_train_models.py`](file:///d:/PROJEK/viat-map-webgazer/analysis/02_train_models.py)) dengan akurasi statistik yang kuat, disarankan mengumpulkan data dari minimal 20–30 partisipan dengan variasi tingkat pemahaman yang beragam.

