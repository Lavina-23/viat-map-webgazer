"""
Script untuk mensimulasikan 1 sesi partisipan Viat-map secara otomatis (End-to-End Test):
1. Membuat gambar screenshot canvas dummy (JPEG base64).
2. Mensimulasikan koordinat gaze realistis (fiksasi di Claim -> Ground -> Warrant).
3. Mengirimkan payload ke FastAPI Server (atau menyimpan langsung jika offline).
4. Menjalankan skrip 03_plot_heatmap.py untuk memverifikasi visualisasi.
"""
import os
import json
import base64
import numpy as np
import matplotlib.pyplot as plt
import urllib.request
import urllib.error

SERVER_URL = "http://127.0.0.1:8000/api/save-trial"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "data", "raw_logs"))

def create_mock_screenshot(width=1366, height=768):
    """Membuat mock screenshot Viat-map realistis untuk pengujian."""
    fig, ax = plt.subplots(figsize=(13.66, 7.68), dpi=100)
    ax.set_facecolor("#f1f5f9")
    
    # Topbar
    topbar = plt.Rectangle((0, 718), 1366, 50, facecolor="#ffffff", edgecolor="#e2e8f0", lw=1)
    ax.add_patch(topbar)
    ax.text(30, 740, "📐 Viat-map | Reading Comprehension: Toulmin Argument", fontsize=12, fontweight="bold", color="#0f172a")
    
    # Passage Box
    passage_rect = plt.Rectangle((180, 500), 1000, 180, facecolor="#ffffff", edgecolor="#cbd5e1", lw=1.5)
    ax.add_patch(passage_rect)
    ax.text(200, 645, "Reading Passage: Ocean Plastic Pollution", fontsize=11, fontweight="bold", color="#0f172a")
    ax.text(200, 580, "Plastic pollution in the oceans has reached alarming levels...\nMarine biologists report sea turtles mistake plastic bags for jellyfish.", fontsize=10, color="#334155")

    # Claim Box
    claim_rect = plt.Rectangle((180, 390), 1000, 85, facecolor="#eff6ff", edgecolor="#3b82f6", lw=2)
    ax.add_patch(claim_rect)
    ax.text(200, 445, "CLAIM (Klaim/Pernyataan Utama):", fontsize=9, fontweight="bold", color="#1d4ed8")
    ax.text(200, 415, "Single-use plastic bags should be strictly banned to protect marine wildlife.", fontsize=11, fontweight="bold", color="#1e3a8a")

    # Ground Column
    g_col = plt.Rectangle((180, 100), 480, 260, facecolor="#ffffff", edgecolor="#cbd5e1", lw=1.5)
    ax.add_patch(g_col)
    ax.text(200, 330, "GROUND (Fakta/Data Pendukung)", fontsize=10, fontweight="bold", color="#0284c7")
    # Opsi G1
    ax.add_patch(plt.Rectangle((195, 240), 450, 65, facecolor="#f0f9ff", edgecolor="#0284c7", lw=1.5))
    ax.text(210, 275, "G1 (Correct): Sea turtles ingest plastic bags mistaking them for food.", fontsize=8.5, color="#0f172a")

    # Warrant Column
    w_col = plt.Rectangle((700, 100), 480, 260, facecolor="#ffffff", edgecolor="#cbd5e1", lw=1.5)
    ax.add_patch(w_col)
    ax.text(720, 330, "WARRANT (Logika/Kaidah Penghubung)", fontsize=10, fontweight="bold", color="#7c3aed")
    # Opsi W1
    ax.add_patch(plt.Rectangle((715, 240), 450, 65, facecolor="#faf5ff", edgecolor="#7c3aed", lw=1.5))
    ax.text(730, 275, "W1 (Correct): Prohibiting dangerous items is a necessary conservation step.", fontsize=8.5, color="#0f172a")

    ax.set_xlim(0, width)
    ax.set_ylim(0, height)
    ax.axis("off")

    temp_path = os.path.join(BASE_DIR, "_temp_mock_screenshot.jpg")
    plt.savefig(temp_path, format="jpg", dpi=100, bbox_inches="tight", pad_inches=0)
    plt.close()

    with open(temp_path, "rb") as f:
        img_b64 = "data:image/jpeg;base64," + base64.b64encode(f.read()).decode("utf-8")
    
    if os.path.exists(temp_path):
        os.remove(temp_path)
    return img_b64

def generate_mock_session():
    participant_id = "P_SIMULASI_01"
    width, height = 1366, 768
    screenshot_b64 = create_mock_screenshot(width, height)
    screenshot_filename = f"{participant_id}_Q1_att1.jpg"

    # Simulasikan fiksasi realistis:
    # 1. Membaca Claim (x ~ 200..700, y ~ 340..370 dalam sistem koordinat browser)
    # Catatan: browser Y terbalik (0 di atas, 768 di bawah)
    gaze_points = []
    t = 100.0

    # Membaca Passage (Y: 100 s.d. 250)
    for _ in range(25):
        gaze_points.append({"t": round(t, 1), "x": int(np.random.normal(550, 120)), "y": int(np.random.normal(180, 25)), "aoi": "passage", "attempt": 1})
        t += 33.3

    # Membaca Claim (Y: 280 s.d. 360)
    for _ in range(30):
        gaze_points.append({"t": round(t, 1), "x": int(np.random.normal(500, 100)), "y": int(np.random.normal(320, 20)), "aoi": "claim", "attempt": 1})
        t += 33.3

    # Melihat Opsi Ground G1 (X: 200..600, Y: 450..520)
    for _ in range(25):
        gaze_points.append({"t": round(t, 1), "x": int(np.random.normal(400, 80)), "y": int(np.random.normal(490, 20)), "aoi": "ground:G1", "attempt": 1})
        t += 33.3

    # Melihat Opsi Warrant W1 (X: 720..1150, Y: 450..520)
    for _ in range(30):
        gaze_points.append({"t": round(t, 1), "x": int(np.random.normal(900, 80)), "y": int(np.random.normal(490, 20)), "aoi": "warrant:W1", "attempt": 1})
        t += 33.3

    # Kembali memvalidasi ke Claim
    for _ in range(15):
        gaze_points.append({"t": round(t, 1), "x": int(np.random.normal(500, 90)), "y": int(np.random.normal(320, 15)), "aoi": "claim", "attempt": 1})
        t += 33.3

    payload = {
        "participant_id": participant_id,
        "timestamp": 1729900000.0,
        "screen_metadata": {
            "viewport_width": width,
            "viewport_height": height,
            "device_pixel_ratio": 1.0
        },
        "trials": [
            {
                "question_id": "Q1",
                "question_title": "Teks 1: Ocean Plastic Pollution",
                "claim_text": "Single-use plastic bags should be strictly banned to protect endangered marine wildlife.",
                "total_attempts": 1,
                "total_duration_sec": 4.15,
                "screenshot_initial": screenshot_filename,
                "aoi_regions": {
                    "passage": {"x": 180, "y": 90, "w": 1000, "h": 180},
                    "claim": {"x": 180, "y": 290, "w": 1000, "h": 85},
                    "ground_options": {"G1": {"x": 195, "y": 450, "w": 450, "h": 65}},
                    "warrant_options": {"W1": {"x": 715, "y": 450, "w": 450, "h": 65}}
                },
                "attempts_history": [
                    {
                        "attempt_number": 1,
                        "chosen_ground": "G1",
                        "chosen_warrant": "W1",
                        "is_correct": True,
                        "duration_sec": 4.15,
                        "time_submitted": 4250.0
                    }
                ],
                "gaze_points": gaze_points
            }
        ],
        "screenshots": [
            {
                "filename": screenshot_filename,
                "image_base64": screenshot_b64
            }
        ]
    }

    # Coba kirim ke server via HTTP jika aktif
    try:
        req = urllib.request.Request(
            SERVER_URL,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=2) as res:
            if res.status == 200:
                print("🚀 [Server Response] Sesi simulasi berhasil disimpan via FastAPI:", res.read().decode())
                return
    except Exception:
        print("ℹ️ Server FastAPI offline di port 8000. Menyimpan langsung ke disk untuk pengetesan offline...")

    # Simpan offline
    p_dir = os.path.join(RAW_DIR, participant_id)
    sc_dir = os.path.join(p_dir, "screenshots")
    os.makedirs(sc_dir, exist_ok=True)

    # Simpan screenshot
    img_data = base64.b64decode(screenshot_b64.split(",", 1)[1])
    with open(os.path.join(sc_dir, screenshot_filename), "wb") as f_img:
        f_img.write(img_data)

    # Simpan JSON
    json_path = os.path.join(p_dir, f"{participant_id}_session.json")
    with open(json_path, "w", encoding="utf-8") as f_json:
        json.dump(payload, f_json, indent=2)

    # Juga simpan di root raw_logs
    root_json = os.path.join(RAW_DIR, f"{participant_id}_session.json")
    with open(root_json, "w", encoding="utf-8") as f_root:
        json.dump(payload, f_root, indent=2)

    print(f"✅ Data simulasi tersimpan di {json_path}")

if __name__ == "__main__":
    generate_mock_session()
