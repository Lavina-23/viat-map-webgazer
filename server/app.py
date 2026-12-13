from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
import json
import os
import sys
import glob
import time
import base64
from datetime import datetime
from html import escape
from urllib.parse import quote

# Tambahkan folder analysis ke sys.path agar bisa auto-generate heatmap saat sesi disimpan
ANALYSIS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "analysis"))
if ANALYSIS_DIR not in sys.path:
    sys.path.insert(0, ANALYSIS_DIR)

app = FastAPI(title="Viat-map Eye Tracking Server")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Direktori penyimpanan data & visualisasi
BASE_DATA_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "raw_logs"))
VISUALIZATIONS_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "visualizations"))
os.makedirs(BASE_DATA_DIR, exist_ok=True)
os.makedirs(VISUALIZATIONS_DIR, exist_ok=True)

app.mount("/visualizations-files", StaticFiles(directory=VISUALIZATIONS_DIR), name="visualizations-files")

class ScreenshotItem(BaseModel):
    filename: str
    image_base64: str  # Format: "data:image/jpeg;base64,...."

class ViatMapSessionPayload(BaseModel):
    participant_id: str
    timestamp: float
    screen_metadata: Dict[str, Any]
    calibration_validation: Optional[Dict[str, Any]] = None
    trials: List[Dict[str, Any]]
    screenshots: Optional[List[ScreenshotItem]] = []

class GazeValidationPayload(BaseModel):
    participant_id: str
    validations: List[Dict[str, Any]]
    notes: Optional[str] = ""
    submitted_at: Optional[float] = None

@app.get("/api/health")
def health():
    return {"status": "ok", "message": "Viat-map Eye Tracking Server is running"}

@app.post("/api/save-trial")
def save_trial(payload: ViatMapSessionPayload):
    try:
        participant_dir = os.path.join(BASE_DATA_DIR, payload.participant_id)
        screenshots_dir = os.path.join(participant_dir, "screenshots")
        os.makedirs(screenshots_dir, exist_ok=True)

        # 1. Simpan screenshot images (jika ada)
        saved_screenshots_count = 0
        if payload.screenshots:
            for item in payload.screenshots:
                try:
                    data = item.image_base64
                    if "," in data:
                        data = data.split(",", 1)[1]
                    img_bytes = base64.b64decode(data)
                    file_path = os.path.join(screenshots_dir, item.filename)
                    with open(file_path, "wb") as f_img:
                        f_img.write(img_bytes)
                    saved_screenshots_count += 1
                except Exception as img_err:
                    print(f"Warning: Gagal menyimpan screenshot {item.filename}: {img_err}")

        # 2. Simpan session log (hilangkan base64 agar file JSON tidak membengkak ratusan megabyte)
        session_data = payload.model_dump()
        session_data.pop("screenshots", None)
        session_data["saved_screenshots_count"] = saved_screenshots_count

        json_filename = f"{payload.participant_id}_session.json"
        json_path = os.path.join(participant_dir, json_filename)
        with open(json_path, "w", encoding="utf-8") as f_json:
            json.dump(session_data, f_json, indent=2)

        # Simpan juga link atau salinan ke root raw_logs untuk kompatibilitas skrip analisis terdahulu
        root_summary_path = os.path.join(BASE_DATA_DIR, f"{payload.participant_id}_{int(time.time())}.json")
        with open(root_summary_path, "w", encoding="utf-8") as f_root:
            json.dump(session_data, f_root, indent=2)

        # Auto-generate gambar visualisasi Heatmap & Scanpath
        try:
            import matplotlib
            matplotlib.use("Agg")
            import importlib
            plot_mod = importlib.import_module("03_plot_heatmap")
            plot_mod.generate_viat_map_heatmap(json_path)
        except Exception as plot_err:
            print(f"Warning: Gagal auto-generate visualisasi untuk {payload.participant_id}: {plot_err}")

        return {
            "status": "success",
            "participant_id": payload.participant_id,
            "session_file": json_path,
            "screenshots_count": saved_screenshots_count
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/api/save-validation")
def save_validation(payload: GazeValidationPayload):
    try:
        participant_dir = os.path.join(BASE_DATA_DIR, payload.participant_id)
        os.makedirs(participant_dir, exist_ok=True)
        json_path = os.path.join(participant_dir, f"{payload.participant_id}_session.json")

        validation_data = payload.model_dump()
        if os.path.exists(json_path):
            with open(json_path, "r", encoding="utf-8") as f_in:
                session_data = json.load(f_in)
            session_data["gaze_validation"] = validation_data
            with open(json_path, "w", encoding="utf-8") as f_out:
                json.dump(session_data, f_out, indent=2)
        else:
            val_path = os.path.join(participant_dir, f"{payload.participant_id}_validation.json")
            with open(val_path, "w", encoding="utf-8") as f_out:
                json.dump(validation_data, f_out, indent=2)

        return {"status": "success", "participant_id": payload.participant_id}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/testing-results", response_class=HTMLResponse)
def list_testing_results():
    """Halaman khusus peneliti untuk melihat daftar sesi testing & gambar hasil visualisasi."""
    png_files = sorted(
        glob.glob(os.path.join(VISUALIZATIONS_DIR, "*.png")),
        key=lambda p: os.path.getmtime(p),
        reverse=True
    )

    # Kelompokkan berdasarkan participant_id (format: viatmap_heatmap_P_XXXXX_Q1.png atau P_XXXXX_trial1_heatmap.png)
    grouped: Dict[str, List[Dict[str, Any]]] = {}
    for fp in png_files:
        fname = os.path.basename(fp)
        mtime = os.path.getmtime(fp)
        mtime_str = datetime.fromtimestamp(mtime).strftime("%Y-%m-%d %H:%M:%S")

        if fname.startswith("viatmap_heatmap_"):
            rest = fname[len("viatmap_heatmap_"):]
            parts = rest.rsplit("_", 1)
            pid = parts[0] if len(parts) == 2 else rest
        else:
            parts = fname.split("_trial", 1)
            pid = parts[0]

        grouped.setdefault(pid, []).append({
            "filename": fname,
            "url": f"/visualizations-files/{quote(fname, safe='')}",
            "mtime": mtime,
            "mtime_str": mtime_str
        })

    # Urutkan grup berdasarkan waktu terbaru
    sorted_groups = sorted(
        grouped.items(),
        key=lambda kv: max(item["mtime"] for item in kv[1]),
        reverse=True
    )

    rows = []
    for pid, items in sorted_groups:
        for item in sorted(items, key=lambda item: item["filename"]):
            filename = escape(item["filename"])
            rows.append(f"""
                <tr>
                    <td>{escape(pid)}</td>
                    <td>{filename}</td>
                    <td>{item['mtime_str']}</td>
                    <td><a href="{escape(item['url'])}" target="_blank" rel="noopener"
                           aria-label="Buka gambar {filename} di tab baru">Buka gambar</a></td>
                </tr>
            """)

    rows_html = "".join(rows) or (
        '<tr><td colspan="4">Belum ada gambar visualisasi.</td></tr>'
    )

    html = f"""<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Daftar Hasil Visualisasi Testing - Viat-map</title>
    <style>
        * {{ box-sizing: border-box; }}
        body {{
            margin: 0;
            padding: 32px 24px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #0f172a;
            color: #f1f5f9;
        }}
        .container {{ max-width: 1320px; margin: 0 auto; }}
        h1 {{ margin: 0 0 8px; font-size: 1.7rem; color: #f8fafc; }}
        .subtitle {{ margin: 0 0 28px; color: #94a3b8; font-size: 0.95rem; }}
        .table-wrapper {{
            overflow-x: auto;
            background: #1e293b;
            border: 1px solid #334155;
            border-radius: 12px;
        }}
        table {{ width: 100%; border-collapse: collapse; }}
        th, td {{ padding: 14px 16px; text-align: left; }}
        th {{ background: #334155; }}
        tbody tr + tr {{ border-top: 1px solid #334155; }}
        td:nth-child(3), td:nth-child(4) {{ white-space: nowrap; }}
        a {{ color: #93c5fd; }}
    </style>
</head>
<body>
    <div class="container">
        <h1>Daftar Hasil Testing Viat-map</h1>
        <p class="subtitle">Buka gambar untuk melihat visualisasi dalam ukuran penuh di tab baru.</p>
        <div class="table-wrapper">
            <table>
                <thead>
                    <tr>
                        <th scope="col">Peserta</th>
                        <th scope="col">Visualisasi</th>
                        <th scope="col">Terakhir diperbarui</th>
                        <th scope="col">Aksi</th>
                    </tr>
                </thead>
                <tbody>{rows_html}</tbody>
            </table>
        </div>
    </div>
</body>
</html>"""
    return HTMLResponse(content=html)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)
