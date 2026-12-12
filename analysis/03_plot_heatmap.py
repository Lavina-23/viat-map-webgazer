import os
import json
import glob
import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from scipy.ndimage import gaussian_filter

# Direktori Data & Output
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.abspath(os.path.join(CURRENT_DIR, "..", "data", "raw_logs"))
OUTPUT_DIR = os.path.abspath(os.path.join(CURRENT_DIR, "..", "data", "visualizations"))
os.makedirs(OUTPUT_DIR, exist_ok=True)

def draw_toulmin_aoi_fallback(ax, aoi_regions, screen_w, screen_h):
    """Fallback jika screenshot gambar tidak ditemukan: gambar AOI berdasarkan koordinat bounding box."""
    ax.set_facecolor('#f8fafc')
    
    # Passage
    if "passage" in aoi_regions:
        p = aoi_regions["passage"]
        rect = patches.Rectangle((p["x"], p["y"]), p["w"], p["h"],
                                 linewidth=1.5, edgecolor='#94a3b8', facecolor='#ffffff', alpha=0.8, zorder=1)
        ax.add_patch(rect)
        ax.text(p["x"] + 15, p["y"] + 25, "AREA BACAAN (PASSAGE)", fontsize=9, fontweight='bold', color='#475569', zorder=2)

    # Claim
    if "claim" in aoi_regions:
        c = aoi_regions["claim"]
        rect = patches.Rectangle((c["x"], c["y"]), c["w"], c["h"],
                                 linewidth=2, edgecolor='#3b82f6', facecolor='#eff6ff', alpha=0.85, zorder=1)
        ax.add_patch(rect)
        ax.text(c["x"] + 15, c["y"] + 25, "CLAIM (Klaim Utama)", fontsize=9, fontweight='bold', color='#1e3a8a', zorder=2)

    # Ground Options
    for gid, gbox in aoi_regions.get("ground_options", {}).items():
        rect = patches.Rectangle((gbox["x"], gbox["y"]), gbox["w"], gbox["h"],
                                 linewidth=1.5, edgecolor='#0284c7', facecolor='#f0f9ff', alpha=0.8, zorder=1)
        ax.add_patch(rect)
        ax.text(gbox["x"] + 10, gbox["y"] + 20, f"Ground: {gid}", fontsize=8, fontweight='bold', color='#0369a1', zorder=2)

    # Warrant Options
    for wid, wbox in aoi_regions.get("warrant_options", {}).items():
        rect = patches.Rectangle((wbox["x"], wbox["y"]), wbox["w"], wbox["h"],
                                 linewidth=1.5, edgecolor='#7c3aed', facecolor='#faf5ff', alpha=0.8, zorder=1)
        ax.add_patch(rect)
        ax.text(wbox["x"] + 10, wbox["y"] + 20, f"Warrant: {wid}", fontsize=8, fontweight='bold', color='#6d28d9', zorder=2)

def generate_viat_map_heatmap(filepath):
    """Membaca log Viat-map dan menghasilkan heatmap + scanpath di atas gambar screenshot asli."""
    with open(filepath, "r", encoding="utf-8") as f:
        data = json.load(f)

    p_id = data.get("participant_id", "Unknown")
    screen_meta = data.get("screen_metadata") or {}
    viewport_w = int(screen_meta.get("viewport_width") or 1366)
    viewport_h = int(screen_meta.get("viewport_height") or 768)

    trials = data.get("trials", [])
    if not trials:
        print(f"⏩ [Skip] Tidak ada trials pada file: {filepath}")
        return

    # Folder pencarian screenshot
    p_folder = os.path.join(os.path.dirname(filepath), p_id, "screenshots")
    root_screenshots = os.path.join(os.path.dirname(filepath), "screenshots")

    for trial_idx, trial in enumerate(trials):
        screen_w, screen_h = viewport_w, viewport_h
        q_id = trial.get("question_id", f"Q{trial_idx+1}")
        gaze_pts = trial.get("gaze_points", [])

        if not gaze_pts:
            print(f"⏩ [Skip] {p_id} {q_id} titik tatapan terlalu sedikit ({len(gaze_pts)}).")
            continue

        xs = np.array([pt["x"] for pt in gaze_pts], dtype=float)
        ys = np.array([pt["y"] for pt in gaze_pts], dtype=float)
        ts = np.array([pt.get("t", 0.0) for pt in gaze_pts], dtype=float)

        # Cari screenshot
        screenshot_filename = trial.get("screenshot_initial") or f"{p_id}_{q_id}_att1.jpg"
        possible_paths = [
            os.path.join(p_folder, screenshot_filename),
            os.path.join(RAW_DIR, p_id, "screenshots", screenshot_filename),
            os.path.join(root_screenshots, screenshot_filename),
            os.path.join(os.path.dirname(filepath), screenshot_filename)
        ]

        screenshot_img = None
        for sp in possible_paths:
            if os.path.exists(sp):
                try:
                    screenshot_img = plt.imread(sp)
                    # Sesuaikan resolusi layar jika gambar memiliki dimensi spesifik
                    img_h, img_w = screenshot_img.shape[:2]
                    screen_w, screen_h = img_w, img_h
                    break
                except Exception as e:
                    print(f"Warning: Gagal membaca screenshot {sp}: {e}")

        xs *= screen_w / viewport_w
        ys *= screen_h / viewport_h

        # Filter koordinat yang masih dalam bounds layar
        valid_mask = (xs >= 0) & (xs <= screen_w) & (ys >= 0) & (ys <= screen_h)
        xs_val = xs[valid_mask]
        ys_val = ys[valid_mask]
        ts_val = ts[valid_mask]

        if not len(xs_val):
            continue

        fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(20, 8), dpi=150)

        # ----------------------------------------------------
        # SUBPLOT 1: HEATMAP KEPADATAN TATAPAN DI ATAS SCREENSHOT
        # ----------------------------------------------------
        if screenshot_img is not None:
            ax1.imshow(screenshot_img, extent=[0, screen_w, screen_h, 0], zorder=1)
        else:
            draw_toulmin_aoi_fallback(ax1, trial.get("aoi_regions", {}), screen_w, screen_h)

        # 2D Histogram Density
        grid_w = 300
        grid_h = max(1, int(np.floor(grid_w * (screen_h / screen_w) + 0.5)))
        cols = np.minimum((xs_val * grid_w / screen_w).astype(int), grid_w - 1)
        rows = np.minimum((ys_val * grid_h / screen_h).astype(int), grid_h - 1)
        heatmap_grid = np.bincount(rows * grid_w + cols, minlength=grid_w * grid_h)
        heatmap_grid = heatmap_grid.reshape(grid_h, grid_w).astype(float)

        heatmap_blurred = gaussian_filter(heatmap_grid, sigma=5, mode='reflect', truncate=4)
        heatmap_norm = heatmap_blurred / heatmap_blurred.max()
        heatmap_norm[heatmap_norm < 0.05] = np.nan  # Masking transparan pada area kosong

        im = ax1.imshow(
            heatmap_norm,
            extent=[0, screen_w, screen_h, 0],
            cmap='jet', vmin=0, vmax=1, alpha=0.55, zorder=3, interpolation='nearest', aspect='equal'
        )

        ax1.set_xlim(0, screen_w)
        ax1.set_ylim(screen_h, 0)
        ax1.set_title(f"[HEATMAP] {q_id}: {trial.get('question_title', '')}\n({len(xs_val)} Titik Tatapan | {trial.get('total_attempts', 1)} Langkah/Step)",
                      fontsize=12, fontweight='bold', pad=10)
        ax1.set_xlabel("X (Pixel)")
        ax1.set_ylabel("Y (Pixel)")
        cbar = fig.colorbar(im, ax=ax1, fraction=0.03, pad=0.02)
        cbar.set_label("Intensitas Tatapan Visual", rotation=270, labelpad=15)

        # ----------------------------------------------------
        # SUBPLOT 2: SCANPATH (JALUR ATENSI DAN SAKADIK)
        # ----------------------------------------------------
        if screenshot_img is not None:
            ax2.imshow(screenshot_img, extent=[0, screen_w, screen_h, 0], zorder=1)
        else:
            draw_toulmin_aoi_fallback(ax2, trial.get("aoi_regions", {}), screen_w, screen_h)

        # Segmentasi titik gaze berurutan menjadi titik kunci scanpath + hitung durasi asli dari timestamp 't' (ms)
        max_nodes = min(25, len(xs_val))
        split_indices = np.array_split(np.arange(len(xs_val)), max_nodes)

        xs_scan = []
        ys_scan = []
        dur_scan = []  # durasi nyata dalam detik berdasarkan timestamp t

        for seg_idx, idxs in enumerate(split_indices):
            if len(idxs) == 0:
                continue
            xs_scan.append(float(np.mean(xs_val[idxs])))
            ys_scan.append(float(np.mean(ys_val[idxs])))

            t_start = ts_val[idxs[0]]
            # Gunakan timestamp awal segmen berikutnya agar kontinuitas waktu akurat, atau titik terakhir segmen ini
            if seg_idx + 1 < len(split_indices) and len(split_indices[seg_idx + 1]) > 0:
                t_end = ts_val[split_indices[seg_idx + 1][0]]
            else:
                t_end = ts_val[idxs[-1]]

            dur_sec = max(0.0, (t_end - t_start) / 1000.0)
            dur_scan.append(dur_sec)

        xs_scan = np.array(xs_scan)
        ys_scan = np.array(ys_scan)
        dur_scan = np.array(dur_scan)
        n_scan = len(xs_scan)

        colors = plt.cm.plasma(np.linspace(0, 1, n_scan))
        for i in range(n_scan - 1):
            ax2.annotate(
                '', xy=(xs_scan[i+1], ys_scan[i+1]), xytext=(xs_scan[i], ys_scan[i]),
                arrowprops=dict(arrowstyle="->", color=colors[i], lw=1.8, alpha=0.85),
                zorder=3
            )

        # Ukuran titik proporsional terhadap durasi gaze asli
        max_dur = max(dur_scan.max(), 0.1) if n_scan > 0 else 1.0
        sizes = 70 + (dur_scan / max_dur) * 260
        ax2.scatter(xs_scan, ys_scan, c=range(n_scan), cmap='plasma', s=sizes, edgecolors='white', linewidths=1.2, zorder=4)

        # Tampilkan label nomor urut + durasi gaze asli (detik / ms) di setiap titik scanpath
        for i in range(n_scan):
            d = dur_scan[i]
            dur_label = f"{d:.1f}s" if d >= 1.0 else f"{int(round(d * 1000))}ms"
            is_key = i in (0, n_scan - 1)
            label_text = f"#{i+1} ({dur_label})" if is_key else dur_label
            ax2.text(
                xs_scan[i], ys_scan[i] - 14, label_text,
                fontsize=7.5 if not is_key else 8.5,
                fontweight='bold',
                color='#ffffff',
                bbox=dict(
                    boxstyle="round,pad=0.2",
                    facecolor='#0f172a' if is_key else '#1e293b',
                    edgecolor='#38bdf8' if is_key else '#94a3b8',
                    alpha=0.88,
                    lw=0.9
                ),
                ha='center', va='bottom', zorder=5
            )

        ax2.set_xlim(0, screen_w)
        ax2.set_ylim(screen_h, 0)
        total_gaze_dur = float(np.sum(dur_scan))
        ax2.set_title(f"[SCANPATH] Alur Penalaran Argumen ({n_scan} Titik Kunci)\nTotal Durasi Gaze: {total_gaze_dur:.2f}s (Trial: {trial.get('total_duration_sec', 0)}s)",
                      fontsize=12, fontweight='bold', pad=10)
        ax2.set_xlabel("X (Pixel)")
        ax2.set_ylabel("Y (Pixel)")

        plt.tight_layout()
        out_name = f"viatmap_heatmap_{p_id}_{q_id}.png"
        out_path = os.path.join(OUTPUT_DIR, out_name)
        plt.savefig(out_path, dpi=150, bbox_inches='tight')
        plt.close()
        print(f"✅ [Tersimpan] Heatmap & Scanpath: {out_path}")

def run_all_analyses():
    # Cari semua file JSON log di RAW_DIR
    json_files = glob.glob(os.path.join(RAW_DIR, "*.json")) + glob.glob(os.path.join(RAW_DIR, "*", "*.json"))
    # Hilangkan duplikat jika ada path matching ganda
    json_files = sorted(set(json_files))

    if not json_files:
        print(f"⚠️ Belum ada file log di {RAW_DIR}. Jalankan latihan Viat-map di browser terlebih dahulu.")
        return

    print(f"🔍 Ditemukan {len(json_files)} file log. Memproses visualisasi...")
    for jf in json_files:
        try:
            generate_viat_map_heatmap(jf)
        except Exception as e:
            print(f"❌ Error memproses {jf}: {e}")

if __name__ == "__main__":
    run_all_analyses()
