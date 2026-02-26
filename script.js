/**
 * ═══════════════════════════════════════════════════════════════
 *  IoT Speed Monitoring Dashboard — script.js
 *  Architecture : Modular ES6 IIFE namespace
 *  Version      : 1.0.0
 *
 *  Modules:
 *    CONFIG          — all tunable constants
 *    STATE           — single source of truth
 *    DOM             — element references
 *    DataService     — fetch + auto-refresh
 *    SpeedCard       — live speed display
 *    ChartModule     — Chart.js line chart
 *    TableModule     — data table + CSV export
 *    StatusModule    — device online / offline
 *    StatsModule     — max / min / avg
 *    SkeletonModule  — loading skeletons
 *    ToastModule     — error notifications
 *    AnimModule      — GSAP + Lenis
 *    App             — orchestrator + init
 * ═══════════════════════════════════════════════════════════════
 */

(function IoTDashboard(global) {
  "use strict";

  /* ─────────────────────────────────────────────
     CONFIG — edit here to adapt the dashboard
  ───────────────────────────────────────────── */
  const CONFIG = Object.freeze({
    // ← Replace with your deployed Apps Script URL
    API_URL: "https://script.google.com/macros/s/AKfycbwyyAzqzjEF7RwCgWEeVg16hbbHYHbmjPV96IVMyfMvKoKqywTPSzA1NULzX1p7Gwf-Kg/exec",

    REFRESH_INTERVAL: 5000, // ms between auto-refresh
    OFFLINE_TIMEOUT: 30000, // ms without update → offline
    DEFAULT_CHART_RANGE: 50, // data points shown in chart
    MAX_TABLE_ROWS: 500, // rows kept in table
    SPEED_UNIT: "m/s",

    CHART_COLOR: "#1d4ed8",
    CHART_FILL: "rgba(29,78,216,0.06)",

    // Demo mode: set true to use mock data (no network needed)
    DEMO_MODE: false,
  });

  /* ─────────────────────────────────────────────
     STATE — mutable application state
  ───────────────────────────────────────────── */
  const STATE = {
    allData: [], // full dataset from API
    chartRange: CONFIG.DEFAULT_CHART_RANGE,
    lastFetchTime: null,
    isOnline: false,
    refreshTimer: null,
    offlineTimer: null,
    chart: null,
    animHasRun: false,
    previousSpeed: null,
  };

  /* ─────────────────────────────────────────────
     DOM — lazy-resolved element refs
  ───────────────────────────────────────────── */
  const DOM = {
    get: (id) => document.getElementById(id),
    speedValue: () => DOM.get("speedValue"),
    speedMeta: () => DOM.get("speedMeta"),
    speedCard: () => DOM.get("speedCard"),
    speedVisualizer: () => DOM.get("speedVisualizer"),
    vehicleWrap: () => DOM.get("vehicleWrap"),
    vehicleIcon: () => DOM.get("vehicleIcon"),
    vehicleSpeedBadge: () => DOM.get("vehicleSpeedBadge"),
    navStatusBadge: () => DOM.get("navStatusBadge"),
    navStatusDot: () => DOM.get("navStatusDot"),
    navStatusLabel: () => DOM.get("navStatusLabel"),
    navLastUpdated: () => DOM.get("navLastUpdated"),
    deviceStatusDisplay: () => DOM.get("deviceStatusDisplay"),
    deviceStatusDot: () => DOM.get("deviceStatusDot"),
    deviceStatusText: () => DOM.get("deviceStatusText"),
    speedChart: () => DOM.get("speedChart"),
    chartSkeleton: () => DOM.get("chartSkeleton"),
    tableBody: () => DOM.get("tableBody"),
    tableWrapper: () => DOM.get("tableWrapper"),
    tableSkeleton: () => DOM.get("tableSkeleton"),
    tableCount: () => DOM.get("tableCount"),
    statMax: () => DOM.get("statMax"),
    statMin: () => DOM.get("statMin"),
    statAvg: () => DOM.get("statAvg"),
    statCount: () => DOM.get("statCount"),
    speedProgress: () => DOM.get("speedProgress"),
    progressMax: () => DOM.get("progressMax"),
    exportBtn: () => DOM.get("exportBtn"),
    errorToast: () => DOM.get("errorToast"),
    toastMessage: () => DOM.get("toastMessage"),
    toastClose: () => DOM.get("toastClose"),
    speedSkeleton: () => DOM.get("speedSkeleton"),
    chartCard: () => DOM.get("chartCard"),
    tableCard: () => DOM.get("tableCard"),
    statusCard: () => DOM.get("statusCard"),
    statsCard: () => DOM.get("statsCard"),
    liveBadge: () => DOM.get("liveBadge"),
  };

  /* ─────────────────────────────────────────────
     UTILS — small helper functions
  ───────────────────────────────────────────── */
  const Utils = {
    formatTime: (timeStr) => {
      try {
        const [h, m, s] = timeStr.split(":");
        const date = new Date();
        date.setHours(+h, +m, +s || 0);
        return date.toLocaleTimeString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        });
      } catch {
        return timeStr;
      }
    },

    formatNow: () => {
      const now = new Date();
      return now.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    },

    parseSpeed: (val) => {
      const n = parseFloat(val);
      return isNaN(n) ? null : n;
    },

    toFixed: (val, decimals = 2) => Number(val).toFixed(decimals),

    clamp: (val, min, max) => Math.max(min, Math.min(max, val)),

    // Generate mock data for DEMO_MODE
    generateMockData: () => {
      const now = new Date();
      return Array.from({ length: 20 }, (_, i) => {
        const t = new Date(now - (20 - i) * 5000);
        return {
          date: t.toLocaleDateString("en-GB").replace(/\//g, "/"),
          time: t.toTimeString().slice(0, 8),
          speed: String((Math.random() * 2 + 0.5).toFixed(2)),
        };
      });
    },

    downloadCSV: (data, filename = "speed-data.csv") => {
      const header = ["#", "Date", "Time", "Speed (m/s)"];
      const rows = data.map((row, i) => [i + 1, row.date, row.time, row.speed]);
      const csv = [header, ...rows].map((r) => r.join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },
  };

  /* ─────────────────────────────────────────────
     SKELETON MODULE
  ───────────────────────────────────────────── */
  const SkeletonModule = {
    showChart() {
      DOM.chartSkeleton()?.classList.remove("is-loading");
      DOM.chartSkeleton().style.display = "flex";
      const canvas = DOM.speedChart();
      if (canvas) canvas.style.display = "none";
    },
    hideChart() {
      const sk = DOM.chartSkeleton();
      if (sk) sk.style.display = "none";
      const canvas = DOM.speedChart();
      if (canvas) canvas.style.display = "block";
    },
    showTable() {
      const sk = DOM.tableSkeleton();
      if (sk) sk.style.display = "flex";
      const tw = DOM.tableWrapper();
      if (tw) tw.style.display = "none";
    },
    hideTable() {
      const sk = DOM.tableSkeleton();
      if (sk) sk.style.display = "none";
      const tw = DOM.tableWrapper();
      if (tw) tw.style.display = "block";
    },
    showSpeed() {
      const sk = DOM.speedSkeleton();
      if (sk) sk.style.display = "block";
      const sd = DOM.speedCard()?.querySelector(".speed-display");
      if (sd) sd.style.display = "none";
    },
    hideSpeed() {
      const sk = DOM.speedSkeleton();
      if (sk) sk.style.display = "none";
      const sd = DOM.speedCard()?.querySelector(".speed-display");
      if (sd) sd.style.display = "flex";
    },
  };

  /* ─────────────────────────────────────────────
     TOAST MODULE
  ───────────────────────────────────────────── */
  let toastTimeout = null;
  const ToastModule = {
    show(message, duration = 5000) {
      const toast = DOM.errorToast();
      const msg = DOM.toastMessage();
      if (!toast || !msg) return;
      msg.textContent = message;
      toast.classList.add("is-visible");
      clearTimeout(toastTimeout);
      if (duration > 0) {
        toastTimeout = setTimeout(() => ToastModule.hide(), duration);
      }
    },
    hide() {
      DOM.errorToast()?.classList.remove("is-visible");
    },
    init() {
      DOM.toastClose()?.addEventListener("click", () => ToastModule.hide());
    },
  };

  /* ─────────────────────────────────────────────
     STATUS MODULE
  ───────────────────────────────────────────── */
  const StatusModule = {
    setOnline() {
      STATE.isOnline = true;
      // Navbar badge
      const badge = DOM.navStatusBadge();
      if (badge) {
        badge.className = "status-badge";
        DOM.navStatusLabel().textContent = "Online";
      }
      // Device card
      const disp = DOM.deviceStatusDisplay();
      if (disp) {
        disp.className = "device-status";
        DOM.deviceStatusText().textContent = "Online";
      }
      // Reset offline timer
      clearTimeout(STATE.offlineTimer);
      STATE.offlineTimer = setTimeout(
        () => StatusModule.setOffline(),
        CONFIG.OFFLINE_TIMEOUT,
      );
    },

    setOffline() {
      STATE.isOnline = false;
      const badge = DOM.navStatusBadge();
      if (badge) {
        badge.className = "status-badge is-offline";
        DOM.navStatusLabel().textContent = "Offline";
      }
      const disp = DOM.deviceStatusDisplay();
      if (disp) {
        disp.className = "device-status is-offline";
        DOM.deviceStatusText().textContent = "Offline";
      }
    },

    setConnecting() {
      const badge = DOM.navStatusBadge();
      if (badge) {
        badge.className = "status-badge is-connecting";
        DOM.navStatusLabel().textContent = "Connecting…";
      }
    },

    updateTimestamp() {
      const ts = Utils.formatNow();
      STATE.lastFetchTime = ts;
      const navTs = DOM.navLastUpdated();
      if (navTs) navTs.textContent = ts;
      const meta = DOM.speedMeta();
      if (meta) meta.textContent = `Last updated: ${ts}`;
    },
  };

  /* ─────────────────────────────────────────────
     SPEED CARD MODULE
  ───────────────────────────────────────────── */
  const SpeedCard = {
    update(speedStr) {
      const speed = Utils.parseSpeed(speedStr);
      if (speed === null) return;

      SkeletonModule.hideSpeed();

      const el = DOM.speedValue();
      if (!el) return;

      // Animate number transition
      const current = Utils.parseSpeed(el.textContent) || 0;
      const target = speed;
      const duration = 600;
      const startTime = performance.now();

      const animateCount = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
        const value = current + (target - current) * eased;
        el.textContent = Utils.toFixed(value);

        if (progress < 1) {
          requestAnimationFrame(animateCount);
        } else {
          el.textContent = Utils.toFixed(target);
        }
      };

      requestAnimationFrame(animateCount);

      // Flash accent color on update
      el.classList.add("is-updated");
      setTimeout(() => el.classList.remove("is-updated"), 700);

      // Glow animation on card
      const card = DOM.speedCard();
      if (card) {
        card.classList.add("value-flash");
        setTimeout(() => card.classList.remove("value-flash"), 700);
      }

      // 🚗 Update Visualizer
      const visualizer = DOM.speedVisualizer();
      if (visualizer) {
        visualizer.style.display = "block"; // reveal it when we get data
        
        const wrap  = DOM.vehicleWrap();
        const icon  = DOM.vehicleIcon();
        const badge = DOM.vehicleSpeedBadge();
        
        if (wrap && icon && badge) {
          // Define a logical max speed for the track width 
          // (e.g., 50 m/s = ~180 km/h is the far-right side of the track)
          const MAX_TRACK_SPEED = 50; 
          const pct = Utils.clamp((speed / MAX_TRACK_SPEED) * 100, 0, 100);
          wrap.style.left = `${pct}%`;

          // Determine vehicle tier based on speed
          if (speed < 10) {
            icon.textContent  = "🚲";
            badge.textContent = "Slow";
            badge.style.background = "#f59e0b"; // amber
            icon.style.setProperty("--anim-speed", "1.2s");
            icon.style.setProperty("--bounce-ht", "-3px");
          } else if (speed < 30) {
            icon.textContent  = "🚗";
            badge.textContent = "Medium";
            badge.style.background = "var(--accent-primary)"; // blue
            icon.style.setProperty("--anim-speed", "0.6s");
            icon.style.setProperty("--bounce-ht", "-1.5px");
          } else {
            icon.textContent  = "✈️";
            badge.textContent = "Fast";
            badge.style.background = "var(--status-offline)"; // red
            icon.style.setProperty("--anim-speed", "0.3s");
            icon.style.setProperty("--bounce-ht", "-0.5px");
          }
        }
      }

      STATE.previousSpeed = speed;
    },
  };

  /* ─────────────────────────────────────────────
     STATS MODULE
  ───────────────────────────────────────────── */
  const StatsModule = {
    update(data) {
      if (!data || !data.length) return;

      const speeds = data
        .map((d) => Utils.parseSpeed(d.speed))
        .filter((v) => v !== null);
      if (!speeds.length) return;

      const max = Math.max(...speeds);
      const min = Math.min(...speeds);
      const avg = speeds.reduce((a, b) => a + b, 0) / speeds.length;

      const setEl = (id, val) => {
        const el = DOM.get(id);
        if (el) el.textContent = Utils.toFixed(val);
      };

      setEl("statMax", max);
      setEl("statMin", min);
      setEl("statAvg", avg);
      setEl("statCount", data.length);

      // Progress bar: current speed relative to max
      const current = Utils.parseSpeed(data[data.length - 1]?.speed) ?? 0;
      const pct = max > 0 ? Utils.clamp((current / max) * 100, 0, 100) : 0;
      const bar = DOM.speedProgress();
      const label = DOM.progressMax();
      if (bar) bar.style.width = `${pct}%`;
      if (label)
        label.textContent = `${Utils.toFixed(max)} ${CONFIG.SPEED_UNIT}`;
    },
  };

  /* ─────────────────────────────────────────────
     CHART MODULE
  ───────────────────────────────────────────── */
  const ChartModule = {
    init() {
      const canvas = DOM.speedChart();
      if (!canvas) return;

      const ctx = canvas.getContext("2d");

      // Gradient fill
      const gradient = ctx.createLinearGradient(0, 0, 0, 300);
      gradient.addColorStop(0, CONFIG.CHART_FILL);
      gradient.addColorStop(1, "rgba(255,255,255,0)");

      STATE.chart = new Chart(ctx, {
        type: "line",
        data: {
          labels: [],
          datasets: [
            {
              label: `Speed (${CONFIG.SPEED_UNIT})`,
              data: [],
              borderColor: CONFIG.CHART_COLOR,
              borderWidth: 2,
              backgroundColor: gradient,
              fill: true,
              tension: 0.35,
              pointRadius: 3,
              pointHoverRadius: 6,
              pointBackgroundColor: "#fff",
              pointBorderColor: CONFIG.CHART_COLOR,
              pointBorderWidth: 2,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: {
            duration: 400,
            easing: "easeInOutQuart",
          },
          interaction: {
            mode: "index",
            intersect: false,
          },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: "#1f2933",
              titleColor: "#9ca3af",
              bodyColor: "#ffffff",
              padding: 10,
              cornerRadius: 8,
              titleFont: {
                family: "'JetBrains Mono', monospace",
                size: 11,
              },
              bodyFont: {
                family: "'JetBrains Mono', monospace",
                size: 13,
                weight: "700",
              },
              callbacks: {
                label: (ctx) =>
                  ` ${Utils.toFixed(ctx.parsed.y)} ${CONFIG.SPEED_UNIT}`,
              },
            },
          },
          scales: {
            x: {
              grid: { color: "#e8ecf0", drawBorder: false },
              ticks: {
                color: "#9ca3af",
                font: { family: "'JetBrains Mono', monospace", size: 11 },
                maxRotation: 0,
                maxTicksLimit: 8,
              },
            },
            y: {
              grid: { color: "#e8ecf0", drawBorder: false },
              ticks: {
                color: "#9ca3af",
                font: { family: "'JetBrains Mono', monospace", size: 11 },
                callback: (v) => `${v}`,
              },
              beginAtZero: true,
            },
          },
        },
      });
    },

    update(data) {
      if (!STATE.chart || !data.length) return;

      const slice =
        STATE.chartRange === "all" ? data : data.slice(-STATE.chartRange);

      STATE.chart.data.labels = slice.map((d) => d.time);
      STATE.chart.data.datasets[0].data = slice.map(
        (d) => Utils.parseSpeed(d.speed) ?? 0,
      );
      STATE.chart.update("none"); // 'none' = skip default animation, use our own
    },

    setRange(range) {
      STATE.chartRange = range === "all" ? "all" : parseInt(range, 10);
      ChartModule.update(STATE.allData);
    },

    initControls() {
      document.querySelectorAll(".chart-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll(".chart-btn").forEach((b) => {
            b.classList.remove("chart-btn--active");
            b.setAttribute("aria-pressed", "false");
          });
          btn.classList.add("chart-btn--active");
          btn.setAttribute("aria-pressed", "true");
          ChartModule.setRange(btn.dataset.range);
        });
      });
    },
  };

  /* ─────────────────────────────────────────────
     TABLE MODULE
  ───────────────────────────────────────────── */
  const TableModule = {
    render(data) {
      const tbody = DOM.tableBody();
      const countEl = DOM.tableCount();
      if (!tbody) return;

      // Slice to max rows (newest first)
      const rows = [...data].reverse().slice(0, CONFIG.MAX_TABLE_ROWS);

      // Update count
      if (countEl)
        countEl.textContent = `${data.length} record${data.length !== 1 ? "s" : ""} loaded`;

      // Build rows
      const fragment = document.createDocumentFragment();

      rows.forEach((row, i) => {
        const speed = Utils.parseSpeed(row.speed);
        const prevIdx = i + 1;
        const prevRow = rows[prevIdx];
        const prevSpd = prevRow ? Utils.parseSpeed(prevRow.speed) : null;

        let trendHTML = '<span class="trend-badge trend-badge--flat">—</span>';
        if (speed !== null && prevSpd !== null) {
          const diff = speed - prevSpd;
          if (diff > 0.01) {
            trendHTML = `<span class="trend-badge trend-badge--up">↑ ${Utils.toFixed(diff)}</span>`;
          } else if (diff < -0.01) {
            trendHTML = `<span class="trend-badge trend-badge--down">↓ ${Utils.toFixed(Math.abs(diff))}</span>`;
          }
        }

        const tr = document.createElement("tr");
        tr.style.setProperty("animation-delay", `${Math.min(i * 20, 300)}ms`);
        tr.innerHTML = `
          <td class="td--index">${data.length - i}</td>
          <td class="td--mono">${row.date}</td>
          <td class="td--mono">${row.time}</td>
          <td class="td--speed">${Utils.toFixed(speed ?? 0)}</td>
          <td>${trendHTML}</td>
        `;
        fragment.appendChild(tr);
      });

      tbody.innerHTML = "";
      tbody.appendChild(fragment);
    },

    initExport() {
      DOM.exportBtn()?.addEventListener("click", () => {
        if (!STATE.allData.length) {
          ToastModule.show("No data to export yet.", 3000);
          return;
        }
        Utils.downloadCSV(STATE.allData);
      });
    },
  };

  /* ─────────────────────────────────────────────
     DATA SERVICE — fetch + auto-refresh
  ───────────────────────────────────────────── */
  const DataService = {
    async fetchData() {
      try {
        let data;

        if (CONFIG.DEMO_MODE) {
          // Simulate network delay
          await new Promise((r) => setTimeout(r, 600));
          data = Utils.generateMockData();
        } else {
          try {
            const response = await fetch(CONFIG.API_URL);
            data = await response.json();
          } catch (fetchErr) {
            throw new Error(`Network error fetching data: ${fetchErr.message}`);
          }
        }

        // Validate structure
        if (!Array.isArray(data)) {
          throw new Error("Received invalid data format from API");
        }
        
        // Handle empty sheet case gracefully
        if (data.length === 0) {
          console.warn("[IoTDashboard] API returned empty dataset");
          return STATE.allData; 
        }

        // Merge with existing (deduplicate by time)
        const existingTimes = new Set(
          STATE.allData.map((d) => `${d.date}_${d.time}`),
        );
        const newRows = data.filter(
          (d) => !existingTimes.has(`${d.date}_${d.time}`),
        );
        STATE.allData = [...STATE.allData, ...newRows].slice(
          -CONFIG.MAX_TABLE_ROWS,
        );

        return STATE.allData;
      } catch (err) {
        throw err;
      }
    },

    async refresh() {
      try {
        const data = await DataService.fetchData();
        const latest = data[data.length - 1];

        // First load → hide skeletons
        if (!STATE.animHasRun) {
          SkeletonModule.hideChart();
          SkeletonModule.hideTable();
          STATE.animHasRun = true;
        }

        // Update all modules
        SpeedCard.update(latest.speed);
        ChartModule.update(data);
        TableModule.render(data);
        StatsModule.update(data);
        StatusModule.setOnline();
        StatusModule.updateTimestamp();
      } catch (err) {
        console.error("[IoTDashboard] Fetch error:", err);
        StatusModule.setOffline();
        ToastModule.show(`Connection error: ${err.message}`);
      }
    },

    autoRefresh() {
      clearInterval(STATE.refreshTimer);
      STATE.refreshTimer = setInterval(
        () => DataService.refresh(),
        CONFIG.REFRESH_INTERVAL,
      );
    },

    stop() {
      clearInterval(STATE.refreshTimer);
      clearTimeout(STATE.offlineTimer);
    },
  };

  /* ─────────────────────────────────────────────
     ANIM MODULE — GSAP + Lenis
  ───────────────────────────────────────────── */
  const AnimModule = {
    initLenis() {
      if (typeof Lenis === "undefined") return;
      const lenis = new Lenis({ 
        lerp: 0.08, 
        smoothWheel: true 
      });
      
      if (typeof gsap !== "undefined" && typeof ScrollTrigger !== "undefined") {
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((time) => {
          lenis.raf(time * 1000);
        });
        gsap.ticker.lagSmoothing(0);
      } else {
        function raf(time) {
          lenis.raf(time);
          requestAnimationFrame(raf);
        }
        requestAnimationFrame(raf);
      }
    },

    initGSAP() {
      if (typeof gsap === "undefined") return;
      if (typeof ScrollTrigger !== "undefined") {
        gsap.registerPlugin(ScrollTrigger);
      }

      // Initial card entrance (staggered)
      const cards = [
        DOM.get("speedCard"),
        DOM.get("statusCard"),
        DOM.get("statsCard"),
        DOM.get("chartCard"),
        DOM.get("tableCard"),
      ].filter(Boolean);

      gsap.to(cards, {
        opacity: 1,
        y: 0,
        duration: 0.55,
        stagger: 0.08,
        ease: "power2.out",
        delay: 0.15,
      });

      // Scroll-triggered reveal for chart + table cards
      if (typeof ScrollTrigger !== "undefined") {
        [DOM.get("chartCard"), DOM.get("tableCard")].forEach((card) => {
          if (!card) return;
          card.style.opacity = 0;
          card.style.transform = "translateY(20px)";
          ScrollTrigger.create({
            trigger: card,
            start: "top 85%",
            onEnter: () => {
              gsap.to(card, {
                opacity: 1,
                y: 0,
                duration: 0.5,
                ease: "power2.out",
              });
            },
          });
        });
      }
    },

    initNavbarScroll() {
      const navbar = document.getElementById("navbar");
      if (!navbar) return;
      let lastY = 0;
      window.addEventListener(
        "scroll",
        () => {
          const y = window.scrollY;
          if (y > 10) {
            navbar.style.boxShadow = "0 2px 16px rgba(0,0,0,0.10)";
          } else {
            navbar.style.boxShadow = "";
          }
          lastY = y;
        },
        { passive: true },
      );
    },
  };

  /* ─────────────────────────────────────────────
     APP — orchestrator
  ───────────────────────────────────────────── */
  const App = {
    async init() {
      // Guard: wait for DOM
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", App.init);
        return;
      }

      console.log("[IoTDashboard] Initializing v1.0.0");

      // Show initial loading states
      SkeletonModule.showChart();
      SkeletonModule.showTable();
      SkeletonModule.showSpeed();

      // Status: connecting
      StatusModule.setConnecting();

      // Init UI modules
      ChartModule.initControls();
      TableModule.initExport();
      ToastModule.init();

      // Init animations (non-blocking)
      requestAnimationFrame(() => {
        AnimModule.initLenis();
        AnimModule.initGSAP();
        AnimModule.initNavbarScroll();
      });

      // Init Chart.js (needs canvas to exist)
      ChartModule.init();

      // First fetch
      await DataService.refresh();

      // Start auto-refresh
      DataService.autoRefresh();

      // Visibility API: pause refresh when tab hidden
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) {
          DataService.stop();
        } else {
          DataService.refresh();
          DataService.autoRefresh();
        }
      });

      console.log("[IoTDashboard] Ready");
    },
  };

  /* ─────────────────────────────────────────────
     BOOT
  ───────────────────────────────────────────── */
  App.init();

  // Expose public API for debugging / extensions
  global.IoTDashboard = { CONFIG, STATE, DataService, ChartModule, App };
})(window);
