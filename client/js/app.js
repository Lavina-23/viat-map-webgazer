/**
 * Viat-map Eye Tracking Client Controller
 * Mengintegrasikan WebGazer, html2canvas, Toulmin Argument Reconstruction, dan Sinkronisasi Timestamp
 */

// Global State
let participantId = "P_" + Math.floor(10000 + Math.random() * 90000);
let currentQuestionIdx = 0;
let currentAttempt = 1;
let currentQuestionStartTime = 0;
let currentAttemptStartTime = 0;
let isCalibrated = false;

// Buffer Logging
let completedTrials = [];
let capturedScreenshots = [];
let currentGazeBuffer = [];
let currentAttemptsHistory = [];
let currentSelectedGround = null;
let currentSelectedWarrant = null;
let currentQuestionSaved = false;

// Timer
let timerInterval = null;
let sessionSeconds = 0;

// Kalibrasi 9 Titik Sekuensial (diakhiri di titik tengah Pt5)
const CAL_TARGET = 5;
const CAL_SEQUENCE = ['Pt1', 'Pt2', 'Pt3', 'Pt4', 'Pt6', 'Pt7', 'Pt8', 'Pt9', 'Pt5'];
const calProgress = { Pt1: 0, Pt2: 0, Pt3: 0, Pt4: 0, Pt5: 0, Pt6: 0, Pt7: 0, Pt8: 0, Pt9: 0 };
let currentCalStep = 0;
let isWebcamVisible = true;

// Validasi Presisi Center-Dot (Post-Calibration)
let isValidatingCenterDot = false;
let validationGazeSamples = [];
let calibrationValidationResult = null;
let recalibrationCount = 0;
let validationPrepTimeout = null;
let validationCountdownInterval = null;

// Validasi AOI Target Hit Test (Grid 2x2 - Setelah Center-Dot)
const AOI_VALIDATION_BOXES = ['aoi-box-1', 'aoi-box-2', 'aoi-box-3', 'aoi-box-4'];
const AOI_SETTLE_MS = 500;
const AOI_RECORD_MS = 2000;
let isValidatingAoi = false;
let activeAoiTargetId = null;
let aoiValidationSamples = [];
let aoiValidationResults = [];
let aoiValidationSummaryResult = null;
let aoiValidationRunToken = 0;
let aoiProgressInterval = null;

/**
 * Mengatur visibilitas panel webcam WebGazer tanpa menghentikan stream video
 * (agar tidak menjadi layar hitam saat di-toggle kembali)
 */
function setWebcamVisibility(visible) {
    isWebcamVisible = visible;
    document.body.classList.toggle("webcam-hidden", !visible);
    if (visible) {
        const videoEl = document.getElementById("webgazerVideoFeed");
        if (videoEl && videoEl.paused) {
            videoEl.play().catch(() => {});
        }
    }
}

/**
 * Shortcut Peneliti:
 * - Ctrl + Shift + V : Toggle preview webcam (+ toggle navbar jika sedang di halaman soal)
 * - Ctrl + Shift + L : Langsung buka halaman soal tanpa kalibrasi (untuk pengecekan soal)
 */
window.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        const nextVisible = !isWebcamVisible;
        setWebcamVisibility(nextVisible);

        // Tampilkan/sembunyikan navbar hanya ketika berada di halaman soal
        const expUi = document.getElementById("experiment-ui");
        if (expUi && expUi.style.display !== "none") {
            document.body.classList.toggle("navbar-visible", nextVisible);
        } else {
            document.body.classList.remove("navbar-visible");
        }
    } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'l') {
        e.preventDefault();
        const expUi = document.getElementById("experiment-ui");
        if (expUi && expUi.style.display === "none") {
            startExperiment();
        }
    }
});

window.onload = async function () {
    const statusEl = document.getElementById("camera-status");
    try {
        if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
            throw new Error(`Akses via IP butuh izin kamera. Buka chrome://flags/#unsafely-treat-insecure-origin-as-secure atau gunakan localhost.`);
        }

        await webgazer.setRegression('ridge')
            .setGazeListener((data, elapsedTime) => {
                if (!data) return;
                if (isValidatingCenterDot) {
                    validationGazeSamples.push({
                        x: data.x,
                        y: data.y,
                        t: performance.now()
                    });
                    return;
                }
                if (isValidatingAoi) {
                    aoiValidationSamples.push({
                        x: data.x,
                        y: data.y,
                        t: performance.now()
                    });
                    return;
                }
                if (!isCalibrated) return;
                recordGazePoint(data.x, data.y);
            })
            .saveDataAcrossSessions(false)
            .begin();

        webgazer.showVideoPreview(true)
            .showPredictionPoints(false)
            .applyKalmanFilter(true);
        setWebcamVisibility(true);

        statusEl.innerHTML = "🟢 <strong>Webcam Siap!</strong> Pastikan wajah Anda berada di kotak hijau, lalu klik tombol di bawah.";
        statusEl.className = "status-badge status-success";

        const btnStartCal = document.getElementById("btn-start-calibration");
        if (btnStartCal) {
            btnStartCal.removeAttribute("disabled");
        }
    } catch (err) {
        console.error("Gagal inisialisasi WebGazer:", err);
        statusEl.innerHTML = `⚠️ <strong>Kamera Belum Aktif:</strong> ${err.message}`;
        statusEl.className = "status-badge status-loading";
    }
};

/**
 * Memulai Tahap Kalibrasi Sekuensial (Layar Bersih tanpa Webcam & Kartu Instruksi)
 */
function startCalibration() {
    document.getElementById("calibration-guide").style.display = "none";
    setWebcamVisibility(false);

    if (typeof webgazer !== 'undefined') {
        webgazer.showPredictionPoints(false);
    }

    document.getElementById("calibration-points").style.display = "block";
    currentCalStep = 0;
    showCalibrationPointAt(currentCalStep);
}

/**
 * Menampilkan 1 titik kalibrasi sesuai urutan
 */
function showCalibrationPointAt(stepIndex) {
    CAL_SEQUENCE.forEach((ptId) => {
        const el = document.getElementById(ptId);
        if (el) {
            el.style.display = "none";
            el.classList.remove("cal-active");
        }
    });

    if (stepIndex < CAL_SEQUENCE.length) {
        const activeEl = document.getElementById(CAL_SEQUENCE[stepIndex]);
        if (activeEl) {
            activeEl.style.display = "flex";
            activeEl.classList.add("cal-active");
        }
    }
}

/**
 * Logika Titik Kalibrasi Sekuensial
 */
function onCalPointClick(id) {
    if (id !== CAL_SEQUENCE[currentCalStep]) return;
    if (calProgress[id] >= CAL_TARGET) return;

    calProgress[id]++;
    const el = document.getElementById(id);
    const remaining = CAL_TARGET - calProgress[id];

    if (remaining > 0) {
        el.innerText = remaining;
    } else {
        el.innerText = "✓";
        el.classList.remove("cal-active");
        el.classList.add("calibrated");

        currentCalStep++;

        if (currentCalStep < CAL_SEQUENCE.length) {
            setTimeout(() => {
                showCalibrationPointAt(currentCalStep);
            }, 250);
        } else {
            // Semua 9 titik selesai -> lanjut ke tahap Center-Dot Precision Test
            setTimeout(() => {
                startCenterDotValidation();
            }, 400);
        }
    }
}

/**
 * Menghentikan timer validasi Center-Dot jika masih berjalan
 */
function stopCenterDotValidation() {
    isValidatingCenterDot = false;
    if (validationPrepTimeout) {
        clearTimeout(validationPrepTimeout);
        validationPrepTimeout = null;
    }
    if (validationCountdownInterval) {
        clearInterval(validationCountdownInterval);
        validationCountdownInterval = null;
    }
}

/**
 * Memulai Tahap 3: Center-Dot Precision Test (5 Detik)
 */
function startCenterDotValidation() {
    stopCenterDotValidation();
    validationGazeSamples = [];

    document.getElementById("calibration-guide").style.display = "none";
    document.getElementById("calibration-points").style.display = "none";
    setWebcamVisibility(false);

    if (typeof webgazer !== 'undefined') {
        webgazer.showPredictionPoints(false);
    }

    const validationScreen = document.getElementById("validation-screen");
    const validationStage = document.getElementById("validation-stage");
    const resultCard = document.getElementById("validation-result-card");
    const instructionEl = document.getElementById("validation-instruction-text");
    const countdownEl = document.getElementById("validation-countdown");

    validationScreen.style.display = "flex";
    validationStage.style.display = "block";
    resultCard.style.display = "none";

    let remainingSeconds = 5;
    instructionEl.innerText = "Bersiap... Tatap titik di tengah tanpa mengklik";
    countdownEl.innerText = remainingSeconds;

    // Jeda persiapan singkat 1 detik sebelum mulai merekam sampel gaze selama 5 detik
    validationPrepTimeout = setTimeout(() => {
        validationPrepTimeout = null;
        validationGazeSamples = [];
        isValidatingCenterDot = true;
        instructionEl.innerText = "Tatap titik di tengah selama 5 detik tanpa mengklik";
        countdownEl.innerText = remainingSeconds;

        validationCountdownInterval = setInterval(() => {
            remainingSeconds--;
            if (remainingSeconds > 0) {
                countdownEl.innerText = remainingSeconds;
            } else {
                stopCenterDotValidation();
                calibrationValidationResult = calculateCenterDotPrecision(validationGazeSamples);
                showValidationResult(calibrationValidationResult);
            }
        }, 1000);
    }, 1000);
}

/**
 * Menghitung skor presisi (%) dan mean error (px) berdasarkan rumus standar WebGazer
 */
function calculateCenterDotPrecision(samples) {
    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const halfHeight = window.innerHeight / 2;
    const n = samples.length;

    let sumPrecision = 0;
    let sumDistance = 0;

    for (const s of samples) {
        const dx = s.x - cx;
        const dy = s.y - cy;
        const d = Math.sqrt(dx * dx + dy * dy);
        const p = (halfHeight > 0 && d <= halfHeight) ? (1 - d / halfHeight) : 0;
        sumDistance += d;
        sumPrecision += p;
    }

    const precisionPct = n > 0 ? Math.round((sumPrecision / n) * 100) : 0;
    const meanErrorPx = n > 0 ? Math.round((sumDistance / n) * 10) / 10 : 0;
    const passed = precisionPct >= 70 && n >= 10;

    return {
        precision_pct: precisionPct,
        mean_error_px: meanErrorPx,
        sample_count: n,
        passed: passed,
        threshold_pct: 70,
        recalibration_count: recalibrationCount,
        target_center: {
            x: Math.round(cx),
            y: Math.round(cy)
        },
        tested_at: Date.now()
    };
}

/**
 * Menampilkan kartu hasil validasi presisi beserta tombol aksi yang sesuai
 */
function showValidationResult(metrics) {
    const validationStage = document.getElementById("validation-stage");
    const resultCard = document.getElementById("validation-result-card");
    const badgeEl = document.getElementById("validation-status-badge");
    const scoreEl = document.getElementById("val-precision-score");
    const errorEl = document.getElementById("val-mean-error");
    const descEl = document.getElementById("validation-result-desc");
    const btnRecalibrate = document.getElementById("btn-recalibrate");
    const btnProceed = document.getElementById("btn-proceed-experiment");

    validationStage.style.display = "none";
    resultCard.style.display = "block";

    scoreEl.innerText = `${metrics.precision_pct}%`;
    errorEl.innerText = `${metrics.mean_error_px} px`;

    if (metrics.passed) {
        badgeEl.className = "status-badge status-success";
        badgeEl.innerText = "✅ Lolos Validasi Center-Dot (Akurasi Baik)";
        descEl.innerText = `Model eye tracking siap diuji pada 4 kuadran AOI (${metrics.sample_count} sampel tatapan terekam).`;

        btnProceed.className = "btn btn-primary";
        btnProceed.innerText = "Lanjut ke Validasi AOI (2×2)";
        btnRecalibrate.className = "btn btn-secondary";
        btnRecalibrate.innerText = "Kalibrasi Ulang";
    } else {
        badgeEl.className = "status-badge status-warning";
        badgeEl.innerText = "⚠️ Presisi Kurang Akurat (< 70%)";
        descEl.innerText = `Hasil validasi belum mencapai ambang batas 70% (${metrics.sample_count} sampel terekam). Disarankan melakukan kalibrasi ulang agar data eye tracking lebih akurat.`;

        btnRecalibrate.className = "btn btn-primary";
        btnRecalibrate.innerText = "Kalibrasi Ulang";
        btnProceed.className = "btn btn-secondary";
        btnProceed.innerText = "Tetap Lanjut ke Validasi AOI";
    }
}

/**
 * Menghentikan proses validasi AOI Target Hit Test jika sedang berjalan
 */
function stopAoiValidation() {
    aoiValidationRunToken++;
    isValidatingAoi = false;
    activeAoiTargetId = null;
    if (aoiProgressInterval) {
        clearInterval(aoiProgressInterval);
        aoiProgressInterval = null;
    }
}

/**
 * Memulai Tahap 3b: AOI Target Hit Test (4 Kotak 2x2 x 2 Detik)
 */
async function startAoiValidation() {
    stopCenterDotValidation();
    stopAoiValidation();

    const runToken = aoiValidationRunToken;
    aoiValidationResults = [];
    aoiValidationSummaryResult = null;

    document.getElementById("calibration-guide").style.display = "none";
    document.getElementById("calibration-points").style.display = "none";
    document.getElementById("validation-screen").style.display = "none";
    setWebcamVisibility(false);

    if (typeof webgazer !== 'undefined') {
        webgazer.showPredictionPoints(false);
    }

    const aoiScreen = document.getElementById("aoi-validation-screen");
    const aoiStage = document.getElementById("aoi-val-stage");
    const resultCard = document.getElementById("aoi-val-result-card");

    aoiScreen.style.display = "flex";
    aoiStage.style.display = "flex";
    resultCard.style.display = "none";

    // Reset tampilan 4 kotak
    AOI_VALIDATION_BOXES.forEach((boxId) => {
        const boxEl = document.getElementById(boxId);
        if (boxEl) {
            boxEl.classList.remove("active", "completed");
            const bar = boxEl.querySelector(".aoi-val-progress-bar");
            if (bar) bar.style.width = "0%";
        }
    });

    for (let i = 0; i < AOI_VALIDATION_BOXES.length; i++) {
        if (runToken !== aoiValidationRunToken) return;
        const roundResult = await runSingleAoiRound(AOI_VALIDATION_BOXES[i], i, runToken);
        if (runToken !== aoiValidationRunToken || !roundResult) return;
        aoiValidationResults.push(roundResult);
    }

    if (runToken !== aoiValidationRunToken) return;
    showAoiValidationSummary();
}

/**
 * Menjalankan 1 ronde AOI Target Hit Test:
 * 500 ms settle time + 2.000 ms perekaman gaze aktif
 */
async function runSingleAoiRound(boxId, roundIndex, runToken) {
    const boxEl = document.getElementById(boxId);
    const headerInstruction = document.getElementById("aoi-val-instruction");
    const roundBadge = document.getElementById("aoi-val-round-badge");
    const progressBar = boxEl ? boxEl.querySelector(".aoi-val-progress-bar") : null;

    AOI_VALIDATION_BOXES.forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.classList.remove("active");
    });

    if (boxEl) boxEl.classList.add("active");
    if (progressBar) progressBar.style.width = "0%";
    if (roundBadge) roundBadge.innerText = `Ronde ${roundIndex + 1}/${AOI_VALIDATION_BOXES.length}`;
    if (headerInstruction) headerInstruction.innerText = `Tatap Kotak ${roundIndex + 1} yang menyala tanpa mengklik mouse`;

    activeAoiTargetId = boxId;
    aoiValidationSamples = [];
    isValidatingAoi = false;

    // 1. Settle time 500 ms (belum direkam)
    await new Promise(resolve => setTimeout(resolve, AOI_SETTLE_MS));
    if (runToken !== aoiValidationRunToken) return null;

    // 2. Perekaman gaze aktif selama 2.000 ms + animasi progress bar
    aoiValidationSamples = [];
    isValidatingAoi = true;
    const recordStart = performance.now();

    if (aoiProgressInterval) clearInterval(aoiProgressInterval);
    aoiProgressInterval = setInterval(() => {
        const elapsed = performance.now() - recordStart;
        const pct = Math.min(100, Math.round((elapsed / AOI_RECORD_MS) * 100));
        if (progressBar) progressBar.style.width = `${pct}%`;
    }, 50);

    await new Promise(resolve => setTimeout(resolve, AOI_RECORD_MS));
    if (aoiProgressInterval) {
        clearInterval(aoiProgressInterval);
        aoiProgressInterval = null;
    }
    isValidatingAoi = false;

    if (runToken !== aoiValidationRunToken) return null;

    if (progressBar) progressBar.style.width = "100%";
    if (boxEl) {
        boxEl.classList.remove("active");
        boxEl.classList.add("completed");
    }

    // 3. Hitung AOI Hit Rate & Mean Error terhadap bounding box kotak target
    const rect = boxEl.getBoundingClientRect();
    const cx = (rect.left + rect.right) / 2;
    const cy = (rect.top + rect.bottom) / 2;
    const n = aoiValidationSamples.length;

    let hitCount = 0;
    let sumDistance = 0;

    for (const s of aoiValidationSamples) {
        const isHit = s.x >= rect.left && s.x <= rect.right && s.y >= rect.top && s.y <= rect.bottom;
        if (isHit) hitCount++;
        const dx = s.x - cx;
        const dy = s.y - cy;
        sumDistance += Math.sqrt(dx * dx + dy * dy);
    }

    const hitRatePct = n > 0 ? Math.round((hitCount / n) * 1000) / 10 : 0;
    const meanErrorPx = n > 0 ? Math.round((sumDistance / n) * 10) / 10 : 0;

    return {
        box_id: boxId,
        label: boxEl.dataset.boxLabel || `Kotak ${roundIndex + 1}`,
        sample_count: n,
        hit_count: hitCount,
        hit_rate_pct: hitRatePct,
        mean_error_px: meanErrorPx,
        bounding_box: {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            w: Math.round(rect.width),
            h: Math.round(rect.height)
        }
    };
}

/**
 * Menampilkan ringkasan hasil AOI Target Hit Test (Overall + per kuadran Q1-Q4)
 */
function showAoiValidationSummary() {
    const aoiStage = document.getElementById("aoi-val-stage");
    const resultCard = document.getElementById("aoi-val-result-card");
    const badgeEl = document.getElementById("aoi-val-status-badge");
    const overallHitEl = document.getElementById("aoi-val-overall-hit");
    const overallErrEl = document.getElementById("aoi-val-overall-error");
    const gridEl = document.getElementById("aoi-val-result-grid");
    const descEl = document.getElementById("aoi-val-result-desc");
    const btnRecalibrate = document.getElementById("btn-aoi-recalibrate");
    const btnProceed = document.getElementById("btn-aoi-proceed");

    const count = aoiValidationResults.length || 1;
    const totalSamples = aoiValidationResults.reduce((acc, r) => acc + r.sample_count, 0);
    const overallHitRatePct = Math.round(
        (aoiValidationResults.reduce((acc, r) => acc + r.hit_rate_pct, 0) / count) * 10
    ) / 10;
    const overallMeanErrorPx = Math.round(
        (aoiValidationResults.reduce((acc, r) => acc + r.mean_error_px, 0) / count) * 10
    ) / 10;
    const passed = overallHitRatePct >= 70 && totalSamples >= 40;

    aoiValidationSummaryResult = {
        method: "aoi_target_2x2",
        overall_hit_rate_pct: overallHitRatePct,
        overall_mean_error_px: overallMeanErrorPx,
        total_samples: totalSamples,
        threshold_pct: 70,
        passed: passed,
        recalibration_count: recalibrationCount,
        per_box_results: aoiValidationResults,
        tested_at: Date.now()
    };

    aoiStage.style.display = "none";
    resultCard.style.display = "block";

    overallHitEl.innerText = `${overallHitRatePct}%`;
    overallErrEl.innerText = `${overallMeanErrorPx} px`;

    gridEl.innerHTML = aoiValidationResults.map((r, idx) => {
        const quadClass = r.hit_rate_pct >= 70 ? "quad-pass" : "quad-warn";
        return `
            <div class="aoi-val-quad-item ${quadClass}">
                <span>Q${idx + 1}: ${r.label}</span>
                <span class="aoi-val-quad-score">${r.hit_rate_pct}%</span>
            </div>
        `;
    }).join("");

    if (passed) {
        badgeEl.className = "status-badge status-success";
        badgeEl.innerText = "✅ Lolos Validasi AOI (Akurasi Kuadran Baik)";
        descEl.innerText = `Tatapan konsisten mengenai kotak target pada 4 kuadran (${totalSamples} total sampel terekam).`;

        btnProceed.className = "btn btn-primary";
        btnProceed.innerText = "Mulai Latihan Viat-map";
        btnRecalibrate.className = "btn btn-secondary";
        btnRecalibrate.innerText = "Kalibrasi Ulang";
    } else {
        badgeEl.className = "status-badge status-warning";
        badgeEl.innerText = "⚠️ Akurasi AOI Kurang (< 70%)";
        descEl.innerText = `Overall AOI Hit Rate belum mencapai target 70% (${totalSamples} sampel terekam). Disarankan kalibrasi ulang agar pemetaan AOI soal lebih akurat.`;

        btnRecalibrate.className = "btn btn-primary";
        btnRecalibrate.innerText = "Kalibrasi Ulang";
        btnProceed.className = "btn btn-secondary";
        btnProceed.innerText = "Tetap Lanjut";
    }
}

/**
 * Mereset data kalibrasi WebGazer dan mengulang kalibrasi 9 titik dari awal
 */
function recalibrateWebGazer() {
    stopCenterDotValidation();
    stopAoiValidation();
    document.getElementById("validation-screen").style.display = "none";
    const aoiScreen = document.getElementById("aoi-validation-screen");
    if (aoiScreen) aoiScreen.style.display = "none";

    if (typeof webgazer !== 'undefined' && typeof webgazer.clearData === 'function') {
        webgazer.clearData();
    }

    CAL_SEQUENCE.forEach((ptId) => {
        calProgress[ptId] = 0;
        const el = document.getElementById(ptId);
        if (el) {
            el.innerText = String(CAL_TARGET);
            el.classList.remove("calibrated", "cal-active");
            el.style.display = "none";
        }
    });

    currentCalStep = 0;
    recalibrationCount++;
    startCalibration();
}

/**
 * Memulai Sesi Eksperimen Viat-map
 */
function startExperiment() {
    stopCenterDotValidation();
    stopAoiValidation();
    isCalibrated = true;
    document.getElementById("calibration-guide").style.display = "none";
    document.getElementById("calibration-points").style.display = "none";
    const validationScreen = document.getElementById("validation-screen");
    if (validationScreen) validationScreen.style.display = "none";
    const aoiScreen = document.getElementById("aoi-validation-screen");
    if (aoiScreen) aoiScreen.style.display = "none";

    // Pastikan video webcam, navbar, dan titik merah prediksi tersembunyi saat eksperimen membaca berlangsung
    setWebcamVisibility(false);
    document.body.classList.remove("navbar-visible");
    if (typeof webgazer !== 'undefined') {
        webgazer.showPredictionPoints(false);
    }

    document.getElementById("experiment-ui").style.display = "block";

    // Start timer sesi (pastikan tidak ada timer ganda)
    if (timerInterval) clearInterval(timerInterval);
    sessionSeconds = 0;
    timerInterval = setInterval(() => {
        sessionSeconds++;
        const mins = String(Math.floor(sessionSeconds / 60)).padStart(2, '0');
        const secs = String(sessionSeconds % 60).padStart(2, '0');
        document.getElementById("timer-display").innerText = `${mins}:${secs}`;
    }, 1000);

    loadQuestion(0);
}

/**
 * Memuat Soal Viat-map
 */
async function loadQuestion(idx) {
    currentQuestionIdx = idx;
    currentAttempt = 1;
    currentSelectedGround = null;
    currentSelectedWarrant = null;
    currentGazeBuffer = [];
    currentAttemptsHistory = [];
    currentQuestionSaved = false;

    const q = VIAT_MAP_QUESTIONS[currentQuestionIdx];

    // Update Topbar
    document.getElementById("question-progress-label").innerText = `Soal ${currentQuestionIdx + 1} dari ${VIAT_MAP_QUESTIONS.length}`;
    document.getElementById("step-display").innerText = currentAttempt;

    // Reset UI State
    const alertBox = document.getElementById("feedback-alert");
    alertBox.style.display = "none";
    document.getElementById("btn-submit-answer").style.display = "inline-block";
    document.getElementById("btn-next-question").style.display = "none";

    // Kunci Langkah 2 (Warrant) sampai siswa memilih Langkah 1 (Ground)
    const warrantCol = document.getElementById("warrant-column");
    const warrantHint = document.getElementById("warrant-step-hint");
    if (warrantCol) warrantCol.classList.add("step-locked");
    if (warrantHint) warrantHint.innerText = "Pilih Fakta (Langkah 1) terlebih dahulu untuk membuka langkah ini";

    // Render Teks Soal & Claim
    document.getElementById("passage-title").innerText = q.title;
    document.getElementById("passage-text").innerText = q.passage;
    document.getElementById("claim-text").innerText = q.claim;

    // Render Opsi Ground
    const groundContainer = document.getElementById("ground-options-container");
    groundContainer.innerHTML = "";
    q.grounds.forEach(g => {
        const item = document.createElement("div");
        item.className = "option-item aoi-element";
        item.id = `opt-ground-${g.id}`;
        item.dataset.groundId = g.id;
        item.onclick = () => selectGround(g.id);
        item.innerHTML = `
            <input type="radio" name="ground-choice" id="radio-${g.id}" class="option-radio" value="${g.id}">
            <div class="option-text">${g.text}</div>
        `;
        groundContainer.appendChild(item);
    });

    // Render Opsi Warrant
    const warrantContainer = document.getElementById("warrant-options-container");
    warrantContainer.innerHTML = "";
    q.warrants.forEach(w => {
        const item = document.createElement("div");
        item.className = "option-item aoi-element";
        item.id = `opt-warrant-${w.id}`;
        item.dataset.warrantId = w.id;
        item.onclick = () => selectWarrant(w.id);
        item.innerHTML = `
            <input type="radio" name="warrant-choice" id="radio-${w.id}" class="option-radio" value="${w.id}">
            <div class="option-text">${w.text}</div>
        `;
        warrantContainer.appendChild(item);
    });

    // Catat waktu mulai dengan presisi sub-milidetik (performance.now)
    currentQuestionStartTime = performance.now();
    currentAttemptStartTime = performance.now();

    // Ambil screenshot otomatis halaman setelah DOM dirender sempurna
    await captureScreen(q.id, currentAttempt);
}

/**
 * Menangkap Screenshot Halaman Menggunakan html2canvas
 */
async function captureScreen(questionId, attemptNum) {
    try {
        // Beri jeda kecil agar rendering CSS stabil
        await new Promise(r => setTimeout(r, 150));
        const targetElement = document.getElementById("experiment-ui");
        
        const canvas = await html2canvas(targetElement, {
            scale: 1, // Skala 1:1 sesuai CSS Viewport
            backgroundColor: "#0f172a",
            logging: false,
            useCORS: true
        });

        // Kompres ke JPEG kualitas 0.75 (ukuran file ~100-150KB)
        const base64Data = canvas.toDataURL("image/jpeg", 0.75);
        const filename = `${participantId}_${questionId}_att${attemptNum}.jpg`;

        capturedScreenshots.push({
            filename: filename,
            image_base64: base64Data
        });

        return filename;
    } catch (err) {
        console.warn("Gagal mengambil screenshot:", err);
        return null;
    }
}

/**
 * Pilihan Ground & Warrant oleh Siswa
 */
function selectGround(groundId) {
    currentSelectedGround = groundId;
    document.querySelectorAll("#ground-options-container .option-item").forEach(el => {
        el.classList.remove("selected");
    });
    const selectedEl = document.getElementById(`opt-ground-${groundId}`);
    if (selectedEl) {
        selectedEl.classList.add("selected");
        document.getElementById(`radio-${groundId}`).checked = true;
    }

    // Buka Langkah 2 (Warrant) setelah Fakta (Ground) dipilih
    const warrantCol = document.getElementById("warrant-column");
    const warrantHint = document.getElementById("warrant-step-hint");
    if (warrantCol) warrantCol.classList.remove("step-locked");
    if (warrantHint) warrantHint.innerText = "Pilih alasan sederhana yang menjelaskan hubungan Fakta dan Claim";
}

function selectWarrant(warrantId) {
    currentSelectedWarrant = warrantId;
    document.querySelectorAll("#warrant-options-container .option-item").forEach(el => {
        el.classList.remove("selected");
    });
    const selectedEl = document.getElementById(`opt-warrant-${warrantId}`);
    if (selectedEl) {
        selectedEl.classList.add("selected");
        document.getElementById(`radio-${warrantId}`).checked = true;
    }
}

/**
 * Perekaman Titik Gaze & Identifikasi AOI Dinamis
 */
function recordGazePoint(x, y) {
    const timestamp = performance.now();
    let detectedAoi = "background";

    // Deteksi AOI Berbasis Bounding Box Elemen Viat-map
    const checkBoundingBox = (elementId, label) => {
        const el = document.getElementById(elementId);
        if (el) {
            const rect = el.getBoundingClientRect();
            if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                detectedAoi = label;
                return true;
            }
        }
        return false;
    };

    if (!checkBoundingBox("claim-box", "claim")) {
        if (!checkBoundingBox("passage-box", "passage")) {
            // Cek opsi ground
            const groundItems = document.querySelectorAll("#ground-options-container .option-item");
            for (let item of groundItems) {
                const rect = item.getBoundingClientRect();
                if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                    detectedAoi = `ground:${item.dataset.groundId}`;
                    break;
                }
            }
            // Cek opsi warrant jika bukan ground
            if (detectedAoi === "background") {
                const warrantItems = document.querySelectorAll("#warrant-options-container .option-item");
                for (let item of warrantItems) {
                    const rect = item.getBoundingClientRect();
                    if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) {
                        detectedAoi = `warrant:${item.dataset.warrantId}`;
                        break;
                    }
                }
            }
        }
    }

    currentGazeBuffer.push({
        t: Math.round(timestamp * 100) / 100,
        x: Math.round(x),
        y: Math.round(y),
        aoi: detectedAoi,
        attempt: currentAttempt
    });
}

/**
 * Ekstraksi Bounding Box Semua Elemen AOI untuk Analisis Python
 */
function extractAoiBoundingBoxes() {
    const aoiMap = {};
    const elementsToTrack = [
        { id: "passage-box", name: "passage" },
        { id: "claim-box", name: "claim" },
        { id: "ground-column", name: "ground_column" },
        { id: "warrant-column", name: "warrant_column" }
    ];

    elementsToTrack.forEach(item => {
        const el = document.getElementById(item.id);
        if (el) {
            const rect = el.getBoundingClientRect();
            aoiMap[item.name] = {
                x: Math.round(rect.left),
                y: Math.round(rect.top),
                w: Math.round(rect.width),
                h: Math.round(rect.height)
            };
        }
    });

    // Opsi Ground
    aoiMap.ground_options = {};
    document.querySelectorAll("#ground-options-container .option-item").forEach(item => {
        const rect = item.getBoundingClientRect();
        aoiMap.ground_options[item.dataset.groundId] = {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            w: Math.round(rect.width),
            h: Math.round(rect.height)
        };
    });

    // Opsi Warrant
    aoiMap.warrant_options = {};
    document.querySelectorAll("#warrant-options-container .option-item").forEach(item => {
        const rect = item.getBoundingClientRect();
        aoiMap.warrant_options[item.dataset.warrantId] = {
            x: Math.round(rect.left),
            y: Math.round(rect.top),
            w: Math.round(rect.width),
            h: Math.round(rect.height)
        };
    });

    return aoiMap;
}

/**
 * Verifikasi Pasangan Argumen Toulmin Siswa
 */
async function verifyToulminAnswer() {
    const q = VIAT_MAP_QUESTIONS[currentQuestionIdx];
    const alertBox = document.getElementById("feedback-alert");

    if (!currentSelectedGround || !currentSelectedWarrant) {
        alertBox.className = "feedback-alert feedback-error";
        alertBox.innerText = "⚠️ Harap pilih 1 Ground dan 1 Warrant terlebih dahulu!";
        alertBox.style.display = "block";
        return;
    }

    const groundObj = q.grounds.find(g => g.id === currentSelectedGround);
    const warrantObj = q.warrants.find(w => w.id === currentSelectedWarrant);

    const isCorrect = groundObj.is_correct && warrantObj.is_correct;
    const now = performance.now();
    const attemptDurationSec = (now - currentAttemptStartTime) / 1000;

    // Simpan snapshot langkah / attempt
    const attemptLog = {
        attempt_number: currentAttempt,
        chosen_ground: currentSelectedGround,
        chosen_warrant: currentSelectedWarrant,
        is_correct: isCorrect,
        duration_sec: Math.round(attemptDurationSec * 100) / 100,
        time_submitted: now
    };
    currentAttemptsHistory.push(attemptLog);

    if (isCorrect) {
        // === JAWABAN BENAR ===
        alertBox.className = "feedback-alert feedback-success";
        alertBox.innerHTML = `
            🎉 <strong>Jawaban Tepat!</strong><br>
            Fakta (Ground) dan Alasan (Warrant) yang Anda pilih cocok mendukung Claim.
        `;
        alertBox.style.display = "block";

        document.getElementById("btn-submit-answer").style.display = "none";
        document.getElementById("btn-next-question").style.display = "inline-block";
    } else {
        // === JAWABAN SALAH (Tetap diizinkan lanjut ke soal berikutnya) ===
        alertBox.className = "feedback-alert feedback-error";
        alertBox.innerHTML = `
            ❌ <strong>Kombinasi Belum Tepat.</strong><br>
            Anda dapat mencoba memilih ulang atau langsung lanjut ke soal berikutnya.
        `;
        alertBox.style.display = "block";

        // Izinkan siswa langsung lanjut meskipun salah
        document.getElementById("btn-next-question").style.display = "inline-block";

        // Tambah counter langkah / attempt jika siswa memilih mencoba lagi
        currentAttempt++;
        document.getElementById("step-display").innerText = currentAttempt;
        currentAttemptStartTime = performance.now();
    }
}

/**
 * Menyimpan data trial soal aktif sebelum pindah ke soal berikutnya
 */
function saveCurrentTrialData() {
    if (currentQuestionSaved) return;
    currentQuestionSaved = true;

    const q = VIAT_MAP_QUESTIONS[currentQuestionIdx];
    const now = performance.now();
    const lastAttempt = currentAttemptsHistory[currentAttemptsHistory.length - 1];

    const trialData = {
        question_id: q.id,
        question_title: q.title,
        claim_text: q.claim,
        total_attempts: currentAttemptsHistory.length || 1,
        is_final_correct: lastAttempt ? lastAttempt.is_correct : false,
        total_duration_sec: Math.round((now - currentQuestionStartTime) / 1000 * 100) / 100,
        screenshot_initial: `${participantId}_${q.id}_att1.jpg`,
        aoi_regions: extractAoiBoundingBoxes(),
        attempts_history: [...currentAttemptsHistory],
        gaze_points: [...currentGazeBuffer]
    };

    completedTrials.push(trialData);
}

/**
 * Pindah ke Soal Berikutnya
 */
function goToNextQuestion() {
    saveCurrentTrialData();
    currentQuestionIdx++;
    if (currentQuestionIdx < VIAT_MAP_QUESTIONS.length) {
        loadQuestion(currentQuestionIdx);
    } else {
        finishViatMapSession();
    }
}

/**
 * Selesai Sesi, Kirim Data ke Server, & Tampilkan Preview Heatmap + Form Validasi
 */
async function finishViatMapSession() {
    clearInterval(timerInterval);
    setWebcamVisibility(false);
    document.body.classList.remove("navbar-visible");
    document.getElementById("experiment-ui").style.display = "none";
    document.getElementById("summary-ui").style.display = "flex";

    // Render Preview Heatmap & Form Validasi langsung dari data sesi di browser
    renderValidationForm();

    const metricsContainer = document.getElementById("summary-metrics");
    metricsContainer.innerHTML = `<p style="grid-column: span 3; color: #94a3b8;">Mengirim data &amp; tangkapan layar ke server...</p>`;

    const payload = {
        participant_id: participantId,
        timestamp: Date.now(),
        screen_metadata: {
            viewport_width: window.innerWidth,
            viewport_height: window.innerHeight,
            screen_width: window.screen.width,
            screen_height: window.screen.height,
            device_pixel_ratio: window.devicePixelRatio || 1
        },
        calibration_validation: (calibrationValidationResult || aoiValidationSummaryResult) ? {
            center_dot: calibrationValidationResult,
            aoi_target_2x2: aoiValidationSummaryResult,
            recalibration_count: recalibrationCount
        } : null,
        trials: completedTrials,
        screenshots: capturedScreenshots
    };

    renderHeatmapPreviews(payload.screen_metadata);

    try {
        const backendHost = window.location.hostname || "127.0.0.1";
        const backendOrigin = window.location.protocol === "https:"
            ? `https://${backendHost}:8443`
            : `http://${backendHost}:8001`;
        const res = await fetch(`${backendOrigin}/api/save-trial`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error("HTTP " + res.status);
        const result = await res.json();

        const totalSteps = completedTrials.reduce((acc, t) => acc + t.total_attempts, 0);
        const correctCount = completedTrials.filter(t => t.is_final_correct).length;
        const avgSteps = (totalSteps / completedTrials.length).toFixed(1);

        metricsContainer.innerHTML = `
            <div class="metric-box">
                <div class="metric-value">${correctCount} / ${completedTrials.length}</div>
                <div class="metric-label">Jawaban Benar</div>
            </div>
            <div class="metric-box">
                <div class="metric-value">${totalSteps} Langkah</div>
                <div class="metric-label">Rata-rata: ${avgSteps} step/soal</div>
            </div>
            <div class="metric-box">
                <div class="metric-value">${sessionSeconds}s</div>
                <div class="metric-label">Total Waktu Belajar</div>
            </div>
            <div class="metric-box" style="grid-column: span 3; background: rgba(59, 130, 246, 0.12); border-color: #3b82f6;">
                <div class="metric-label">Data tersimpan di: <code>${result.session_file}</code> (${result.screenshots_count} Screenshot)</div>
            </div>
        `;
    } catch (err) {
        console.error("Gagal mengirim data:", err);
        metricsContainer.innerHTML = `
            <div class="metric-box" style="grid-column: span 3; background: rgba(239, 68, 68, 0.15); border-color: #ef4444;">
                <div class="metric-value" style="color: #fca5a5; font-size: 1.15rem;">⚠️ Gagal Kirim ke Server</div>
                <div class="metric-label" style="color: #fecaca;">Pastikan FastAPI aktif di port 8001. Error: ${err.message}</div>
            </div>
        `;
    }
}

/**
 * Render Preview Heatmap Eye Gaze per Soal (Overlay di atas Screenshot Soal)
 */
function renderHeatmapPreviews(screenMetadata) {
    const gallery = document.getElementById("heatmap-gallery");
    if (!gallery) return;
    gallery.innerHTML = "";

    completedTrials.forEach((trial, idx) => {
        const item = document.createElement("div");
        item.className = "heatmap-item";

        const statusBadge = trial.is_final_correct ? "✅ Benar" : "❌ Belum Tepat";
        const gazeCount = trial.gaze_points ? trial.gaze_points.length : 0;

        item.innerHTML = `
            <div class="heatmap-item-header">
                <span>Soal ${idx + 1}: ${trial.question_title} (${statusBadge})</span>
                <span class="heatmap-meta">${gazeCount} titik gaze terekam</span>
            </div>
            <canvas id="heatmap-canvas-${trial.question_id}" class="heatmap-canvas"></canvas>
        `;
        gallery.appendChild(item);

        const canvas = document.getElementById(`heatmap-canvas-${trial.question_id}`);
        const screenshotObj = capturedScreenshots.find(s => s.filename === trial.screenshot_initial);
        drawGazeHeatmapOnCanvas(canvas, screenshotObj ? screenshotObj.image_base64 : null, trial.gaze_points || [], screenMetadata);
    });
}

// Sama dengan scipy.ndimage.gaussian_filter: sigma 5, radius 4*sigma, mode reflect.
function blurHeatmapDensity(density, width, height) {
    const sigma = 5;
    const radius = 4 * sigma;
    const kernel = Array.from({ length: 2 * radius + 1 }, (_, i) =>
        Math.exp(-0.5 * ((i - radius) / sigma) ** 2)
    );
    const weightSum = kernel.reduce((sum, weight) => sum + weight, 0);
    const vertical = new Float64Array(density.length);
    const blurred = new Float64Array(density.length);

    function reflect(index, size) {
        const wrapped = ((index % (2 * size)) + 2 * size) % (2 * size);
        return wrapped < size ? wrapped : 2 * size - 1 - wrapped;
    }

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const index = y * width + x;
            for (let k = -radius; k <= radius; k++) {
                vertical[index] += density[reflect(y + k, height) * width + x] * kernel[k + radius] / weightSum;
            }
        }
    }

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const index = y * width + x;
            for (let k = -radius; k <= radius; k++) {
                blurred[index] += vertical[y * width + reflect(x + k, width)] * kernel[k + radius] / weightSum;
            }
        }
    }
    return blurred;
}

// Titik kontrol dan kuantisasi 256 warna dari colormap jet Matplotlib.
function jetHeatmapColor(value) {
    const t = Math.min(255, Math.floor(value * 256)) / 255;
    const ramp = (start, end) => Math.max(0, Math.min(1, (t - start) / (end - start)));
    return [
        Math.min(ramp(0.35, 0.66), 1 - 0.5 * ramp(0.89, 1)),
        Math.min(ramp(0.125, 0.375), 1 - ramp(0.64, 0.91)),
        Math.min(0.5 + 0.5 * ramp(0, 0.11), 1 - ramp(0.34, 0.65))
    ].map(channel => Math.floor(channel * 255 + 1e-10));
}

/**
 * Menggambar Screenshot + Heatmap Eye Gaze pada elemen Canvas
 */
function drawGazeHeatmapOnCanvas(canvas, bgImageBase64, gazePoints, screenMetadata) {
    const ctx = canvas.getContext("2d");
    const vw = screenMetadata.viewport_width;
    const vh = screenMetadata.viewport_height;

    const drawHeatmapOverlay = (width, height) => {
        if (!gazePoints.length) {
            ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
            ctx.fillRect(0, height - 44, width, 44);
            ctx.fillStyle = "#cbd5e1";
            ctx.font = "14px sans-serif";
            ctx.fillText("Belum ada titik eye gaze yang terekam pada soal ini (misal: mode bypass kalibrasi).", 16, height - 17);
            return;
        }

        const gridWidth = 300;
        const gridHeight = Math.max(1, Math.round(gridWidth * (height / width)));
        const density = new Float64Array(gridWidth * gridHeight);
        const scaleX = width / vw;
        const scaleY = height / vh;
        for (const point of gazePoints) {
            const px = point.x * scaleX;
            const py = point.y * scaleY;
            if (!(px >= 0 && px <= width && py >= 0 && py <= height)) continue;
            const col = Math.min(gridWidth - 1, Math.floor(px * gridWidth / width));
            const row = Math.min(gridHeight - 1, Math.floor(py * gridHeight / height));
            density[row * gridWidth + col]++;
        }

        const blurred = blurHeatmapDensity(density, gridWidth, gridHeight);
        const maxDensity = blurred.reduce((max, value) => Math.max(max, value), 0);
        if (maxDensity === 0) return;

        const heatCanvas = document.createElement("canvas");
        heatCanvas.width = gridWidth;
        heatCanvas.height = gridHeight;
        const heatContext = heatCanvas.getContext("2d");
        const overlay = heatContext.createImageData(gridWidth, gridHeight);
        for (let i = 0; i < blurred.length; i++) {
            const value = blurred[i] / maxDensity;
            if (value < 0.05) continue;
            const [r, g, b] = jetHeatmapColor(value);
            overlay.data.set([r, g, b, Math.round(0.55 * 255)], i * 4);
        }
        heatContext.putImageData(overlay, 0, 0);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(heatCanvas, 0, 0, width, height);
    };

    const drawFallback = () => {
        canvas.width = vw;
        canvas.height = vh;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        drawHeatmapOverlay(canvas.width, canvas.height);
    };

    if (bgImageBase64) {
        const img = new Image();
        img.onload = () => {
            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);
            drawHeatmapOverlay(canvas.width, canvas.height);
        };
        img.onerror = drawFallback;
        img.src = bgImageBase64;
    } else {
        drawFallback();
    }
}

/**
 * Render Form Validasi Fokus Eye Gaze per Soal
 */
function renderValidationForm() {
    const container = document.getElementById("validation-questions-list");
    if (!container) return;
    container.innerHTML = "";

    completedTrials.forEach((trial, idx) => {
        const div = document.createElement("div");
        div.className = "validation-item";
        div.innerHTML = `
            <div class="validation-item-title">Soal ${idx + 1} (${trial.question_title}) — Apakah heatmap sesuai dengan area fokus pandangan Anda?</div>
            <div class="validation-options">
                <label><input type="radio" name="val_${trial.question_id}" value="sesuai" required> Ya, sesuai</label>
                <label><input type="radio" name="val_${trial.question_id}" value="sebagian"> Sebagian sesuai</label>
                <label><input type="radio" name="val_${trial.question_id}" value="tidak_sesuai"> Tidak sesuai</label>
            </div>
        `;
        container.appendChild(div);
    });
}

/**
 * Kirim Hasil Validasi Heatmap ke Server
 */
async function submitGazeValidation(event) {
    event.preventDefault();
    const statusBox = document.getElementById("validation-status");
    const submitBtn = document.getElementById("btn-submit-validation");

    const validations = completedTrials.map(trial => {
        const checked = document.querySelector(`input[name="val_${trial.question_id}"]:checked`);
        return {
            question_id: trial.question_id,
            match_rating: checked ? checked.value : null
        };
    });

    const notes = document.getElementById("validation-notes").value.trim();

    submitBtn.disabled = true;
    submitBtn.innerText = "Menyimpan Validasi...";

    try {
        const backendHost = window.location.hostname || "127.0.0.1";
        const backendOrigin = window.location.protocol === "https:"
            ? `https://${backendHost}:8443`
            : `http://${backendHost}:8001`;
        const res = await fetch(`${backendOrigin}/api/save-validation`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                participant_id: participantId,
                validations: validations,
                notes: notes,
                submitted_at: Date.now()
            })
        });

        if (!res.ok) throw new Error("HTTP " + res.status);

        statusBox.className = "feedback-alert feedback-success";
        statusBox.innerText = "✅ Terima kasih! Validasi heatmap eye gaze Anda telah berhasil disimpan.";
        statusBox.style.display = "block";
        submitBtn.innerText = "Validasi Tersimpan ✓";
    } catch (err) {
        console.error("Gagal menyimpan validasi:", err);
        statusBox.className = "feedback-alert feedback-error";
        statusBox.innerText = `⚠️ Gagal menyimpan validasi ke server: ${err.message}`;
        statusBox.style.display = "block";
        submitBtn.disabled = false;
        submitBtn.innerText = "Kirim Validasi Heatmap";
    }
}
