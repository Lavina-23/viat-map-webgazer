import os
import json
import glob
import numpy as np
import pandas as pd

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
RAW_DIR = os.path.abspath(os.path.join(CURRENT_DIR, "..", "data", "raw_logs"))
OUTPUT_DIR = os.path.abspath(os.path.join(CURRENT_DIR, "..", "data", "processed"))
os.makedirs(OUTPUT_DIR, exist_ok=True)
OUTPUT_FILE = os.path.join(OUTPUT_DIR, "viatmap_learning_metrics.csv")

def extract_features():
    json_files = glob.glob(os.path.join(RAW_DIR, "*.json")) + glob.glob(os.path.join(RAW_DIR, "*", "*.json"))
    json_files = list(set(json_files))

    rows = []
    for filepath in json_files:
        try:
            with open(filepath, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            continue

        p_id = data.get("participant_id", "Unknown")
        trials = data.get("trials", [])

        for trial in trials:
            q_id = trial.get("question_id", "Unknown")
            gaze_pts = trial.get("gaze_points", [])
            total_attempts = trial.get("total_attempts", 1)
            total_duration = trial.get("total_duration_sec", 0.0)

            if len(gaze_pts) < 5:
                continue

            xs = np.array([p["x"] for p in gaze_pts], dtype=float)
            ys = np.array([p["y"] for p in gaze_pts], dtype=float)
            aois = [p.get("aoi", "background") for p in gaze_pts]

            # Dwell counts / time per AOI
            n_samples = len(gaze_pts)
            passage_dwell = sum(1 for a in aois if a == "passage")
            claim_dwell = sum(1 for a in aois if a == "claim")
            ground_dwell = sum(1 for a in aois if str(a).startswith("ground"))
            warrant_dwell = sum(1 for a in aois if str(a).startswith("warrant"))
            background_dwell = sum(1 for a in aois if a == "background")

            # Dispersion (sebaran visual)
            mx, my = np.mean(xs), np.mean(ys)
            dispersion = float(np.sqrt(np.mean((xs - mx)**2 + (ys - my)**2)))

            # Transisi atensi antar komponen Toulmin (Claim <-> Ground <-> Warrant)
            transitions_claim_ground = 0
            transitions_ground_warrant = 0
            for i in range(len(aois) - 1):
                a1, a2 = str(aois[i]), str(aois[i+1])
                if (a1 == "claim" and a2.startswith("ground")) or (a1.startswith("ground") and a2 == "claim"):
                    transitions_claim_ground += 1
                if (a1.startswith("ground") and a2.startswith("warrant")) or (a1.startswith("warrant") and a2.startswith("ground")):
                    transitions_ground_warrant += 1

            # Klasifikasi Pola Belajar Toulmin Siswa
            # 1. Ideal: 1 attempt, claim dibaca cukup lama, transisi teratur
            # 2. Struggling: attempt >= 3, durasi panjang, banyak transisi bolak-balik
            # 3. Gaming the system: durasi sangat singkat (< 5 detik) atau klik tebak tanpa membaca claim
            if total_attempts >= 3:
                learning_pattern = "Struggling"
            elif total_duration < 5.0 and total_attempts > 1:
                learning_pattern = "Gaming the System"
            elif total_attempts == 1 and claim_dwell > 5:
                learning_pattern = "Ideal"
            else:
                learning_pattern = "Normal"

            rows.append({
                "participant_id": p_id,
                "question_id": q_id,
                "total_steps": total_attempts,
                "duration_seconds": total_duration,
                "gaze_samples_count": n_samples,
                "dispersion_px": round(dispersion, 2),
                "dwell_passage": passage_dwell,
                "dwell_claim": claim_dwell,
                "dwell_ground": ground_dwell,
                "dwell_warrant": warrant_dwell,
                "dwell_background": background_dwell,
                "trans_claim_ground": transitions_claim_ground,
                "trans_ground_warrant": transitions_ground_warrant,
                "learning_pattern": learning_pattern
            })

    if rows:
        df = pd.DataFrame(rows)
        # Drop duplicates if any participant loaded from both root & subfolder
        df = df.drop_duplicates(subset=["participant_id", "question_id"])
        df.to_csv(OUTPUT_FILE, index=False)
        print(f"✅ Sukses! {len(df)} baris fitur pembelajaran Viat-map diekstrak ke: {OUTPUT_FILE}")
        print("\n--- Preview Indikator Pola Belajar Siswa ---")
        print(df[["participant_id", "question_id", "total_steps", "duration_seconds", "dwell_claim", "learning_pattern"]].to_string(index=False))
    else:
        print("⚠️ Tidak ada data valid yang dapat diekstrak.")

if __name__ == "__main__":
    extract_features()
