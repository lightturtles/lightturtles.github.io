// Relaxation oscillator page: controls, plots and export for each simulator on
// the page (markup in _simulator.html). The simulations themselves are in
// simulate.js and simulate-diodes.js, which the page also shows as its code.
(function () {
  "use strict";

  const css = getComputedStyle(document.documentElement);
  const token = (name) => css.getPropertyValue(name).trim();

  function download(blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ── Plot styling ──────────────────────────────────────────────
  const Q1_COLOR = token("--teal");
  const Q2_COLOR = token("--orange");
  const AXIS = { stroke: token("--text-muted"), grid: { stroke: token("--bg-card") }, ticks: { stroke: token("--border") } };
  const fmtV = (u, v) => (v == null ? "–" : v.toFixed(2) + " V");

  // PNG of a graph as currently shown: title, legend of visible traces, then
  // uPlot's own canvas (which already holds the axes and lines).
  function savePng(u, title, filename) {
    const src = u.ctx.canvas;
    const s = src.width / src.getBoundingClientRect().width; // device pixel ratio
    const pad = 16 * s, titleH = 28 * s, legendH = 24 * s;
    const out = document.createElement("canvas");
    out.width = src.width + 2 * pad;
    out.height = src.height + titleH + legendH + 2 * pad;
    const ctx = out.getContext("2d");

    ctx.fillStyle = token("--bg");
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.textBaseline = "middle";
    ctx.fillStyle = token("--primary");
    ctx.font = `600 ${16 * s}px ${token("--font-mono")}`;
    ctx.fillText(title, pad, pad + titleH / 2);

    let x = pad;
    const y = pad + titleH + legendH / 2;
    ctx.font = `${13 * s}px ${token("--font-mono")}`;
    u.series.forEach((series, i) => {
      if (i === 0 || !series.show) return;
      ctx.strokeStyle = typeof series.stroke === "function" ? series.stroke(u, i) : series.stroke;
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 20 * s, y);
      ctx.stroke();
      ctx.fillStyle = token("--text");
      ctx.fillText(series.label, x + 26 * s, y);
      x += 26 * s + ctx.measureText(series.label).width + 20 * s;
    });

    ctx.drawImage(src, pad, pad + titleH + legendH);
    out.toBlob((blob) => download(blob, filename), "image/png");
  }

  // ── One simulator ─────────────────────────────────────────────
  // rootId: the simulator's <section>. simulateFn: called with SI units.
  // graphs: one per [data-plot] element, with the two result columns to draw.
  function createSimulator({ rootId, simulateFn, graphs, csvCols, csvName }) {
    const root = document.getElementById(rootId);
    const role = (name) => root.querySelector(`[data-role="${name}"]`);

    // ── Controls: each slider is paired with a number box ─────────
    const ids = ["ra", "rb", "c", "v", "dt", "tend"];
    const values = {};

    for (const id of ids) {
      const slider = root.querySelector(`[data-param="${id}"]`);
      const box = root.querySelector(`input[type="number"][data-for="${id}"]`);
      values[id] = +slider.value;
      box.value = slider.value;

      slider.addEventListener("input", () => {
        values[id] = +slider.value;
        box.value = slider.value;
        box.classList.remove("bad");
        run();
      });
      // Typed values can fall between slider steps; the slider just shows the nearest.
      box.addEventListener("input", () => {
        const x = box.valueAsNumber;
        const ok = Number.isFinite(x) && x >= +box.min && x <= +box.max;
        box.classList.toggle("bad", !ok);
        if (!ok) return;
        values[id] = x;
        slider.value = x;
        run();
      });
      box.addEventListener("change", () => {
        box.value = values[id];
        box.classList.remove("bad");
      });
    }

    // ── Plots ─────────────────────────────────────────────────────
    // Keep this simulator's plots on the same time window when any one zooms.
    const plots = [];
    let syncing = false;
    function syncZoom(src) {
      if (syncing) return;
      syncing = true;
      const { min, max } = src.scales.x;
      for (const p of plots) if (p !== src) p.setScale("x", { min, max });
      syncing = false;
    }

    function makePlot({ name, labels }) {
      const el = root.querySelector(`[data-plot="${name}"]`);
      const opts = {
        width: el.clientWidth,
        height: 240,
        scales: { x: { time: false } },
        cursor: { sync: { key: rootId }, drag: { x: true, y: false } },
        axes: [{ label: "Time (ms)", ...AXIS }, { label: "Volts", ...AXIS }],
        series: [
          { label: "t", value: (u, v) => (v == null ? "–" : v.toFixed(3) + " ms") },
          { label: labels[0], stroke: Q1_COLOR, width: 2, value: fmtV },
          { label: labels[1], stroke: Q2_COLOR, width: 2, value: fmtV },
        ],
        hooks: { setScale: [(u, key) => key === "x" && syncZoom(u)] },
      };
      return new uPlot(opts, [[], [], []], el);
    }

    for (const g of graphs) plots.push(makePlot(g));

    new ResizeObserver(() => {
      for (const p of plots) p.setSize({ width: p.root.parentElement.clientWidth, height: 240 });
    }).observe(plots[0].root.parentElement);

    // ── Run ───────────────────────────────────────────────────────
    let sim = null;

    function run() {
      const RA = values.ra * 1e3;
      const RB = values.rb * 1e3;
      const C = values.c * 1e-9;
      const V = values.v;
      const dt = values.dt * 1e-6;
      sim = simulateFn(RA, RB, C, V, dt, values.tend * 1e-3);

      const tMs = sim.t.map((s) => s * 1e3);
      graphs.forEach((g, i) => plots[i].setData([tMs, ...g.cols.map((c) => sim[c])]));

      role("warn-tau").textContent = (RA * C * 1e6).toFixed(0);
      role("warn").hidden = !(dt > 0.2 * RA * C);
    }

    // ── Export ────────────────────────────────────────────────────
    // CSV of the whole run, matching the notebook's columns and %.6g format.
    role("dl-csv").addEventListener("click", () => {
      const g6 = (x) => String(Number(x.toPrecision(6)));
      const rows = [csvCols.join(",")];
      for (let k = 0; k < sim.t.length; k++) rows.push(csvCols.map((c) => g6(sim[c][k])).join(","));
      download(new Blob([rows.join("\n") + "\n"], { type: "text/csv" }), csvName);
    });

    graphs.forEach((g, i) => {
      root.querySelector(`[data-png="${g.name}"]`)
        .addEventListener("click", () => savePng(plots[i], g.title, g.png));
    });

    run();
  }

  // ── The page's simulators ─────────────────────────────────────
  const CSV_COLS = ["t", "q1", "q2", "vc1", "vc2", "vce1", "vbe1", "vce2", "vbe2"];

  createSimulator({
    rootId: "osc-basic",
    simulateFn: simulate,
    graphs: [
      { name: "collectors", title: "Collector voltages", labels: ["V_CE1", "V_CE2"], cols: ["vce1", "vce2"], png: "collector_voltages.png" },
      { name: "bases", title: "Base voltages", labels: ["V_BE1", "V_BE2"], cols: ["vbe1", "vbe2"], png: "base_voltages.png" },
    ],
    csvCols: CSV_COLS,
    csvName: "relaxation_oscillator.csv",
  });

  createSimulator({
    rootId: "osc-diodes",
    simulateFn: simulateDiodes,
    graphs: [
      { name: "collectors", title: "Collector voltages (with diodes)", labels: ["V_CE1", "V_CE2"], cols: ["vce1", "vce2"], png: "collector_voltages_diodes.png" },
      { name: "node-a", title: "Node A voltages (with diodes)", labels: ["V_A1", "V_A2"], cols: ["va1", "va2"], png: "node_a_voltages_diodes.png" },
      { name: "bases", title: "Base voltages (with diodes)", labels: ["V_BE1", "V_BE2"], cols: ["vbe1", "vbe2"], png: "base_voltages_diodes.png" },
    ],
    csvCols: [...CSV_COLS, "va1", "va2"],
    csvName: "relaxation_oscillator_diodes.csv",
  });
})();
