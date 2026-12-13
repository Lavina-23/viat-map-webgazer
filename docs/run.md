# Cara Menjalankan Projek Viat-map WebGazer

Panduan singkat untuk menjalankan backend (FastAPI) dan frontend (`client/`) secara lokal di Windows.

---

## 1. Prasyarat & Setup Awal (Opsional jika `venv` sudah siap)

Pastikan Python sudah terinstal, lalu buat virtual environment dan instal dependensi dari `requirements.txt`:

```powershell
python -m venv venv
.\venv\Scripts\pip.exe install -r requirements.txt
```

---

## 2. Jalankan Backend (FastAPI - Port 8001)

Buka terminal pertama di root folder projek (`D:\PROJEK\viat-map-webgazer`), lalu jalankan:

```powershell
.\venv\Scripts\python.exe server/app.py
```

Backend akan berjalan di `http://localhost:8001`.

Untuk memastikan backend aktif, buka di browser atau jalankan:
```powershell
Invoke-RestMethod -Uri "http://localhost:8001/api/health"
```
Respon normal: `{"status": "ok", "message": "Viat-map Eye Tracking Server is running"}`.

---

## 3. Jalankan Frontend (`client/` - Port 8080)

Buka terminal kedua di root folder projek, lalu jalankan server statis untuk folder `client/`:

```powershell
.\venv\Scripts\python.exe -m http.server 8080 --directory client
```

Frontend akan berjalan di `http://localhost:8080`.

---

## 4. Akses Aplikasi

1. Buka browser (disarankan Chrome/Edge) dan akses: **`http://localhost:8080`**
2. Izinkan akses **kamera (webcam)** saat diminta browser agar WebGazer dapat melakukan eye-tracking.
3. Data sesi dan screenshot yang disimpan dari frontend akan dikirim ke `http://localhost:8001/api/save-trial` dan tersimpan di folder `data/raw_logs/`.

---

## 5. Troubleshooting

### Port 8001 sudah dipakai (`Errno 10048`)
Jika backend gagal start karena port `8000` sedang dipakai proses lain, cek prosesnya dengan PowerShell:

```powershell
Get-NetTCPConnection -LocalPort 8001 -State Listen | Select-Object LocalPort, OwningProcess
```

Untuk menghentikan proses tersebut (ganti `<PID>` dengan angka `OwningProcess` yang muncul):

```powershell
Stop-Process -Id <PID> -Force
```

Setelah itu, jalankan ulang perintah backend pada langkah 2.
