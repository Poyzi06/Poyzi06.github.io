// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: compass;

/**
 * Yaşam Radarı (Life Radar) — Modern iOS Scriptable Widget & Kontrol Merkezi
 *
 * İki temel aracı tek bir estetik Bento Glass kartta birleştirir:
 * 1. "En Son Ne Zaman Yaptım?" — Periyodik yaşam/bakım işleri (yeşil/sarı/mercan tazelik çubukları)
 * 2. Abonelik & Aylık Bütçe Radarı — Yaklaşan faturalar, radyal tempo halkası ve günlük güvenli harcama limiti
 */

const IS_TEST_HARNESS =
  (typeof process !== "undefined" && !!(process.versions && process.versions.node)) ||
  typeof __LIFE_RADAR_TEST__ !== "undefined";

const DATA_FILENAME = "life-radar-data.json";
const SCRIPT_NAME_FALLBACK = "LifeRadar";

// ============================================================================
// 1. RENK SİSTEMİ ("Obsidian Glass" Koyu & "Frosted Ceramic" Açık)
// ============================================================================

const PALETTE = {
  dark: {
    bgTop: "#0B0E14",
    bgBottom: "#131A26",
    card: "#171F2E",
    cardAlt: "#1D273A",
    border: "#27324A",
    divider: "#243047",
    textPrimary: "#F4F7FB",
    textSecondary: "#8E9BB0",
    textMuted: "#5E6C84",
    emerald: "#22C55E",
    emeraldBg: "#132F25",
    amber: "#F59E0B",
    amberBg: "#312512",
    coral: "#F43F5E",
    coralBg: "#341524",
    indigo: "#6366F1",
    indigoBg: "#1E2242",
    ringTrack: "#232E45",
    barTrack: "#232E45",
  },
  light: {
    bgTop: "#F3F6FA",
    bgBottom: "#E8EEF7",
    card: "#FFFFFF",
    cardAlt: "#F8FAFC",
    border: "#DCE3EE",
    divider: "#E2E8F0",
    textPrimary: "#111827",
    textSecondary: "#64748B",
    textMuted: "#94A3B8",
    emerald: "#16A34A",
    emeraldBg: "#DCFCE7",
    amber: "#D97706",
    amberBg: "#FEF3C7",
    coral: "#E11D48",
    coralBg: "#FFE4E6",
    indigo: "#4F46E5",
    indigoBg: "#EEF2FF",
    ringTrack: "#E2E8F0",
    barTrack: "#E5E7EB",
  },
};

function isDarkMode(themeMode) {
  if (themeMode === "dark") return true;
  if (themeMode === "light") return false;
  if (typeof Device !== "undefined" && typeof Device.isUsingDarkAppearance === "function") {
    try {
      return Boolean(Device.isUsingDarkAppearance());
    } catch (_) {}
  }
  return true;
}

function makeColor(themeMode, token) {
  const dark = isDarkMode(themeMode);
  return new Color(PALETTE[dark ? "dark" : "light"][token]);
}

function getThemeColors(themeMode) {
  const mode = themeMode === "dark" || themeMode === "light" ? themeMode : "auto";
  const dark = isDarkMode(mode);
  const c = {};
  for (const key of Object.keys(PALETTE.dark)) {
    c[key] = new Color(PALETTE[dark ? "dark" : "light"][key]);
  }
  c._mode = mode;
  c._dark = dark;
  return c;
}

function getWidgetMetrics() {
  let screenW = 390;
  let screenH = 844;
  if (typeof Device !== "undefined" && typeof Device.screenSize === "function") {
    try {
      const sz = Device.screenSize();
      if (sz && sz.width) screenW = sz.width;
      if (sz && sz.height) screenH = sz.height;
    } catch (_) {}
  }
  const innerW = screenW >= 414 ? 332 : screenW >= 390 ? 310 : 292;
  const halfW = Math.floor((innerW - 8) / 2);
  const largeTopH = 124;
  const largeTaskTileW = Math.floor((innerW - 22 - 8) / 2);
  const largeTaskTileH = 58;
  const largeBarW = largeTaskTileW - 18;
  const medLeftW = Math.floor((innerW - 8) * 0.46);
  const medRightW = innerW - 8 - medLeftW;
  const medH = 130;
  const medBarW = medRightW - 20;

  return {
    screenW,
    screenH,
    innerW,
    halfW,
    largeTopH,
    largeTaskTileW,
    largeTaskTileH,
    largeBarW,
    medLeftW,
    medRightW,
    medH,
    medBarW,
  };
}

// ============================================================================
// 2. SAF İŞ MANTIĞI & TARİH / BÜTÇE HESAPLAMALARI
// ============================================================================

const TR_MONTHS_SHORT = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const TR_DAYS_SHORT = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toISODate(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function toYearMonth(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseISODate(isoStr) {
  if (!isoStr || typeof isoStr !== "string") return null;
  const parts = isoStr.split("-");
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  return new Date(y, m - 1, d);
}

function addDaysISO(baseDate, deltaDays) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + deltaDays);
  return toISODate(d);
}

function diffDays(laterDate, earlierDate) {
  const utcLater = Date.UTC(laterDate.getFullYear(), laterDate.getMonth(), laterDate.getDate());
  const utcEarlier = Date.UTC(earlierDate.getFullYear(), earlierDate.getMonth(), earlierDate.getDate());
  return Math.round((utcLater - utcEarlier) / 86400000);
}

function getDaysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function formatTurkishHeaderDate(now = new Date()) {
  const d = now.getDate();
  const m = TR_MONTHS_SHORT[now.getMonth()];
  const day = TR_DAYS_SHORT[now.getDay()];
  return `${d} ${m} · ${day}`;
}

function formatCompactNumber(absVal, maxDecimals = 1) {
  const rounded = Number(absVal.toFixed(maxDecimals));
  return String(rounded).replace(".", ",");
}

function formatCurrency(amount, currency = "Ft", opts = {}) {
  const num = Number(amount) || 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  const compact = Boolean(opts.compact);
  const short = Boolean(opts.short);
  const omitUnit = Boolean(opts.omitUnit);

  let numStr;
  if ((compact || short) && abs >= 1000000) {
    numStr = `${formatCompactNumber(abs / 1000000, abs >= 10000000 ? 1 : 2)}M`;
  } else if (short && abs >= 1000) {
    numStr = `${formatCompactNumber(abs / 1000, 1)}k`;
  } else if (compact && abs >= 10000) {
    numStr = `${formatCompactNumber(abs / 1000, 1)}k`;
  } else {
    const absInt = Math.round(abs);
    numStr = String(absInt).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  if (omitUnit) return `${sign}${numStr}`;
  if (currency === "Ft") return `${sign}${numStr} Ft`;
  return `${sign}${currency}${numStr}`;
}

function parseWidgetParams(rawParam) {
  const tokens = String(rawParam || "")
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  let mode = "combined";
  let themeOverride = null;

  for (const token of tokens) {
    if (token === "tasks" || token === "gorev" || token === "görev") {
      mode = "tasks";
    } else if (token === "budget" || token === "butce" || token === "bütçe" || token === "subs") {
      mode = "budget";
    } else if (token === "combined" || token === "all") {
      mode = "combined";
    } else if (token === "dark" || token === "koyu") {
      themeOverride = "dark";
    } else if (token === "light" || token === "acik" || token === "açık") {
      themeOverride = "light";
    }
  }

  return { mode, themeOverride };
}

function getNextBillingInfo(sub, now = new Date()) {
  const today = startOfDay(now);
  const year = today.getFullYear();
  const monthIdx = today.getMonth();
  const billingDay = Math.max(1, Math.min(31, Number(sub.billingDay) || 1));

  let candidate;
  if (sub.cycle === "yearly") {
    const targetMonthIdx = Math.max(0, Math.min(11, (Number(sub.billingMonth) || 1) - 1));
    const maxDayThisYear = getDaysInMonth(year, targetMonthIdx);
    candidate = new Date(year, targetMonthIdx, Math.min(billingDay, maxDayThisYear));
    if (diffDays(candidate, today) < 0) {
      const maxDayNextYear = getDaysInMonth(year + 1, targetMonthIdx);
      candidate = new Date(year + 1, targetMonthIdx, Math.min(billingDay, maxDayNextYear));
    }
  } else {
    const maxDayThisMonth = getDaysInMonth(year, monthIdx);
    candidate = new Date(year, monthIdx, Math.min(billingDay, maxDayThisMonth));
    if (diffDays(candidate, today) < 0) {
      const nextMonthDate = new Date(year, monthIdx + 1, 1);
      const maxDayNextMonth = getDaysInMonth(nextMonthDate.getFullYear(), nextMonthDate.getMonth());
      candidate = new Date(
        nextMonthDate.getFullYear(),
        nextMonthDate.getMonth(),
        Math.min(billingDay, maxDayNextMonth)
      );
    }
  }

  const daysLeft = diffDays(candidate, today);
  let label;
  if (daysLeft === 0) label = "Bugün";
  else if (daysLeft === 1) label = "Yarın";
  else label = `${daysLeft}g`;

  return { nextDate: candidate, daysLeft, label };
}

function getTaskStatus(task, now = new Date()) {
  const today = startOfDay(now);
  const lastDate = parseISODate(task.lastDone) || today;
  const intervalDays = Math.max(1, Number(task.intervalDays) || 1);
  const daysSince = Math.max(0, diffDays(today, lastDate));
  const daysLeft = intervalDays - daysSince;
  const ratio = daysSince / intervalDays;

  let level = "fresh";
  if (daysSince >= intervalDays) {
    level = "overdue";
  } else if (ratio >= 0.7) {
    level = "soon";
  }

  let label;
  if (daysSince === 0) {
    label = "Bugün";
  } else if (daysSince === 1 && intervalDays > 1) {
    label = "Dün";
  } else if (daysSince > intervalDays) {
    label = `${daysSince - intervalDays}g gecikti`;
  } else if (daysSince === intervalDays) {
    label = "Bugün vakti";
  } else {
    label = `${daysSince}g önce`;
  }

  return {
    daysSince,
    daysLeft,
    ratio,
    clampedRatio: Math.max(0.06, Math.min(1, ratio)),
    level,
    label,
  };
}

function getTaskStats(task) {
  const history = Array.isArray(task.history) ? task.history : [];
  const dates = history
    .map((h) => parseISODate(typeof h === "string" ? h : h.date))
    .filter(Boolean)
    .sort((a, b) => a - b);

  let avgIntervalDays = null;
  if (dates.length >= 2) {
    let totalGap = 0;
    for (let i = 1; i < dates.length; i++) {
      totalGap += Math.max(0, diffDays(dates[i], dates[i - 1]));
    }
    avgIntervalDays = Math.round(totalGap / (dates.length - 1));
  }

  return {
    count: history.length,
    avgIntervalDays,
    recent: [...history].slice(-4).reverse(),
  };
}

function recordTaskCompletion(task, now = new Date(), note = "") {
  const iso = toISODate(now);
  task.lastDone = iso;
  if (!Array.isArray(task.history)) task.history = [];
  task.history.push({ date: iso, note: String(note || "").trim() });
  if (task.history.length > 20) {
    task.history = task.history.slice(-20);
  }
}

function getBudgetSummary(data, now = new Date()) {
  const today = startOfDay(now);
  const settings = data.settings || {};
  const budget = Math.max(1, Number(settings.monthlyBudget) || 250000);
  const includeUpcomingBills = settings.includeUpcomingBills !== false;
  const expenses = Array.isArray(data.expenses) ? data.expenses : [];
  const subs = Array.isArray(data.subscriptions) ? data.subscriptions : [];

  const spent = expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const monthlyFixedSubs = subs.reduce((sum, s) => {
    if (s.isTrial) return sum;
    const amt = Number(s.amount) || 0;
    return sum + (s.cycle === "yearly" ? amt / 12 : amt);
  }, 0);

  const daysInMonth = getDaysInMonth(today.getFullYear(), today.getMonth());
  const dayOfMonth = today.getDate();
  const remainingDays = Math.max(1, daysInMonth - dayOfMonth + 1);

  const upcomingBillsThisMonth = subs.reduce((sum, s) => {
    if (s.isTrial) return sum;
    const billing = getNextBillingInfo(s, today);
    const sameMonth =
      billing.nextDate.getFullYear() === today.getFullYear() &&
      billing.nextDate.getMonth() === today.getMonth();
    if (sameMonth && billing.daysLeft >= 0) {
      return sum + (Number(s.amount) || 0);
    }
    return sum;
  }, 0);

  const monthRatio = Math.max(0, Math.min(1, dayOfMonth / daysInMonth));
  const rawRemaining = budget - spent;
  const effectiveRemaining = includeUpcomingBills ? rawRemaining - upcomingBillsThisMonth : rawRemaining;
  const committedSpent = includeUpcomingBills ? spent + upcomingBillsThisMonth : spent;
  const spendRatio = spent / budget;
  const dailyAllowance = effectiveRemaining > 0 ? Math.floor(effectiveRemaining / remainingDays) : 0;

  let paceStatus = "good";
  let paceLabel = "Tempon İyi";
  if (effectiveRemaining <= 0 || spendRatio >= 1) {
    paceStatus = "over";
    paceLabel = "Limit Aşıldı";
  } else if (spendRatio > 0.92 || spendRatio - monthRatio > 0.18) {
    paceStatus = "over";
    paceLabel = "Hızlı";
  } else if (spendRatio - monthRatio > 0.05) {
    paceStatus = "warn";
    paceLabel = "Dikkat";
  }

  return {
    spent,
    budget,
    remaining: rawRemaining,
    effectiveRemaining,
    upcomingBillsThisMonth: Math.round(upcomingBillsThisMonth),
    committedSpent: Math.round(committedSpent),
    includeUpcomingBills,
    spendRatio,
    clampedSpendRatio: Math.max(0, Math.min(1, spendRatio)),
    percentUsed: Math.round(spendRatio * 100),
    monthRatio,
    daysInMonth,
    dayOfMonth,
    remainingDays,
    dailyAllowance,
    monthlyFixedSubs: Math.round(monthlyFixedSubs),
    paceStatus,
    paceLabel,
  };
}

function rolloverMonthIfNeeded(data, now = new Date()) {
  const ym = toYearMonth(now);
  if (!data.currentMonth) {
    data.currentMonth = ym;
    return false;
  }
  if (data.currentMonth !== ym) {
    const spent = (data.expenses || []).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
    if (!Array.isArray(data.history)) data.history = [];
    data.history.push({
      month: data.currentMonth,
      total: spent,
      budget: Number(data.settings?.monthlyBudget) || 250000,
    });
    if (data.history.length > 24) {
      data.history = data.history.slice(-24);
    }
    data.currentMonth = ym;
    data.expenses = [];
    return true;
  }
  return false;
}

function createDefaultData(now = new Date()) {
  const today = startOfDay(now);
  const day = today.getDate();
  const dim = getDaysInMonth(today.getFullYear(), today.getMonth());
  const offsetDay = (delta) => {
    const d = day + delta;
    if (d <= dim) return d;
    return d - dim;
  };

  return {
    version: 2,
    settings: {
      currency: "Ft",
      monthlyBudget: 250000,
      includeUpcomingBills: true,
      theme: "auto",
    },
    currentMonth: toYearMonth(today),
    expenses: [
      { id: "exp-1", amount: 38500, note: "Market (Aldi/Lidl)", date: addDaysISO(today, -3) },
      { id: "exp-2", amount: 16000, note: "Kahve & Yemek", date: addDaysISO(today, -1) },
      { id: "exp-3", amount: 24000, note: "BKK & Ulaşım", date: addDaysISO(today, 0) },
    ],
    history: [],
    subscriptions: [
      { id: "sub-0", name: "YouTube Pr.", amount: 2390, billingDay: offsetDay(2), cycle: "monthly", isTrial: true, symbol: "play.rectangle.fill", color: "coral" },
      { id: "sub-1", name: "Spotify", amount: 2190, billingDay: offsetDay(4), cycle: "monthly", isTrial: false, symbol: "music.note", color: "emerald" },
      { id: "sub-2", name: "iCloud+", amount: 1290, billingDay: offsetDay(7), cycle: "monthly", isTrial: false, symbol: "icloud.fill", color: "indigo" },
      { id: "sub-3", name: "Netflix", amount: 4490, billingDay: offsetDay(10), cycle: "monthly", isTrial: false, symbol: "tv.fill", color: "coral" },
      { id: "sub-4", name: "İnternet", amount: 7900, billingDay: offsetDay(12), cycle: "monthly", isTrial: false, symbol: "wifi", color: "amber" },
      { id: "sub-5", name: "Spor Salonu", amount: 19900, billingDay: offsetDay(18), cycle: "monthly", isTrial: false, symbol: "figure.run", color: "emerald" },
    ],
    tasks: [
      {
        id: "task-1",
        name: "Bitkileri Sula",
        intervalDays: 4,
        lastDone: addDaysISO(today, -5),
        symbol: "leaf.fill",
        history: [
          { date: addDaysISO(today, -14), note: "" },
          { date: addDaysISO(today, -9), note: "Sıvı gübre eklendi" },
          { date: addDaysISO(today, -5), note: "" },
        ],
      },
      {
        id: "task-2",
        name: "Çarşaf Değişimi",
        intervalDays: 7,
        lastDone: addDaysISO(today, -6),
        symbol: "bed.double.fill",
        history: [
          { date: addDaysISO(today, -20), note: "" },
          { date: addDaysISO(today, -13), note: "" },
          { date: addDaysISO(today, -6), note: "" },
        ],
      },
      {
        id: "task-3",
        name: "Su Filtresi",
        intervalDays: 30,
        lastDone: addDaysISO(today, -24),
        symbol: "drop.fill",
        history: [
          { date: addDaysISO(today, -55), note: "Brita Maxtra+" },
          { date: addDaysISO(today, -24), note: "Brita Maxtra+" },
        ],
      },
      {
        id: "task-4",
        name: "Araç Kontrol",
        intervalDays: 14,
        lastDone: addDaysISO(today, -4),
        symbol: "car.fill",
        history: [
          { date: addDaysISO(today, -19), note: "Lastik basıncı" },
          { date: addDaysISO(today, -4), note: "Cam suyu" },
        ],
      },
      {
        id: "task-5",
        name: "Yedekleme",
        intervalDays: 14,
        lastDone: addDaysISO(today, -1),
        symbol: "externaldrive.fill",
        history: [
          { date: addDaysISO(today, -15), note: "Time Machine" },
          { date: addDaysISO(today, -1), note: "SSD yedek" },
        ],
      },
      {
        id: "task-6",
        name: "Diş Fırçası",
        intervalDays: 90,
        lastDone: addDaysISO(today, -18),
        symbol: "sparkles",
        history: [{ date: addDaysISO(today, -18), note: "Yeni başlık" }],
      },
    ],
  };
}

function getSortedTasks(tasks, now = new Date()) {
  return [...(tasks || [])]
    .map((task) => ({ task, status: getTaskStatus(task, now) }))
    .sort((a, b) => {
      const rank = { overdue: 0, soon: 1, fresh: 2 };
      if (rank[a.status.level] !== rank[b.status.level]) {
        return rank[a.status.level] - rank[b.status.level];
      }
      return b.status.ratio - a.status.ratio;
    });
}

function getSortedSubscriptions(subscriptions, now = new Date()) {
  return [...(subscriptions || [])]
    .map((sub) => ({ sub, billing: getNextBillingInfo(sub, now) }))
    .sort((a, b) => a.billing.daysLeft - b.billing.daysLeft);
}

// ============================================================================
// 3. VERİ DEPOLAMA (iCloud Drive + Yerel Yedek)
// ============================================================================

function getStorageContext() {
  let fm;
  try {
    fm = FileManager.iCloud();
  } catch (_) {
    fm = FileManager.local();
  }
  const dir = fm.documentsDirectory();
  const path = fm.joinPath(dir, DATA_FILENAME);
  return { fm, path };
}

async function loadData(now = new Date()) {
  const { fm, path } = getStorageContext();
  if (!fm.fileExists(path)) {
    const starter = createDefaultData(now);
    saveData(starter);
    return starter;
  }

  try {
    if (typeof fm.isFileDownloaded === "function" && !fm.isFileDownloaded(path)) {
      await fm.downloadFileFromiCloud(path);
    }
    const raw = fm.readString(path);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      throw new Error("Invalid JSON root");
    }
    if (!parsed.settings) parsed.settings = { currency: "Ft", monthlyBudget: 250000, includeUpcomingBills: true, theme: "auto" };
    if (parsed.settings.includeUpcomingBills === undefined) parsed.settings.includeUpcomingBills = true;
    if (!Array.isArray(parsed.expenses)) parsed.expenses = [];
    if (!Array.isArray(parsed.subscriptions)) parsed.subscriptions = [];
    if (!Array.isArray(parsed.tasks)) parsed.tasks = [];
    if (!Array.isArray(parsed.history)) parsed.history = [];

    if (rolloverMonthIfNeeded(parsed, now)) {
      saveData(parsed);
    }
    return parsed;
  } catch (err) {
    console.warn("LifeRadar veri okunamadı, varsayılan yükleniyor:", err);
    const fallback = createDefaultData(now);
    saveData(fallback);
    return fallback;
  }
}

function saveData(data) {
  const { fm, path } = getStorageContext();
  fm.writeString(path, JSON.stringify(data, null, 2));
}

// ============================================================================
// 4. RETINA ÇİZİM YARDIMCILARI (DrawContext — Path.addArc KULLANILMAZ)
// ============================================================================

function statusColorForLevel(theme, level) {
  if (level === "overdue" || level === "over") return theme.coral;
  if (level === "soon" || level === "warn") return theme.amber;
  return theme.emerald;
}

function statusBgForLevel(theme, level) {
  if (level === "overdue" || level === "over") return theme.coralBg;
  if (level === "soon" || level === "warn") return theme.amberBg;
  return theme.emeraldBg;
}

function safeSymbol(name, size, color) {
  let sym = SFSymbol.named(name);
  if (!sym) {
    sym = SFSymbol.named("circle.fill");
  }
  sym.applyFont(Font.semiboldSystemFont(size));
  const img = sym.image;
  return { image: img, tintColor: color };
}

function addSymbolToStack(stack, name, size, color) {
  const s = safeSymbol(name, size, color);
  const imgEl = stack.addImage(s.image);
  imgEl.imageSize = new Size(size, size);
  imgEl.tintColor = s.tintColor;
  if (typeof imgEl.centerAlignImage === "function") {
    imgEl.centerAlignImage();
  }
  return imgEl;
}

/**
 * Radyal Bütçe Tempo Halkası
 * Scriptable Path üzerinde addArc bulunmadığından 72 segmentli cos/sin çizgisi + yuvarlak uç kullanır.
 */
function drawBudgetRing(size, strokeWidth, budgetInfo, theme) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const cx = size / 2;
  const cy = size / 2;
  const r = (size - strokeWidth - 4) / 2;
  const segments = 72;
  const startAngle = -Math.PI / 2;

  // 1) Arka plan halkası
  const trackPath = new Path();
  for (let i = 0; i <= segments; i++) {
    const angle = startAngle + (i / segments) * Math.PI * 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) trackPath.move(new Point(x, y));
    else trackPath.addLine(new Point(x, y));
  }
  ctx.addPath(trackPath);
  ctx.setStrokeColor(theme.ringTrack);
  ctx.setLineWidth(strokeWidth);
  ctx.strokePath();

  // 2) Harcama ilerleme yayı
  const fillRatio = Math.max(0.02, budgetInfo.clampedSpendRatio);
  const arcColor = statusColorForLevel(theme, budgetInfo.paceStatus);
  const arcSteps = Math.max(2, Math.round(segments * fillRatio));
  const arcPath = new Path();

  let endX = cx;
  let endY = cy - r;
  for (let i = 0; i <= arcSteps; i++) {
    const t = i / arcSteps;
    const angle = startAngle + t * fillRatio * Math.PI * 2;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    if (i === 0) arcPath.move(new Point(x, y));
    else arcPath.addLine(new Point(x, y));
    endX = x;
    endY = y;
  }
  ctx.addPath(arcPath);
  ctx.setStrokeColor(arcColor);
  ctx.setLineWidth(strokeWidth);
  ctx.strokePath();

  // Yuvarlak başlangıç ve bitiş uçları
  const capRadius = strokeWidth / 2;
  ctx.setFillColor(arcColor);
  ctx.fillEllipse(new Rect(cx - capRadius, cy - r - capRadius, strokeWidth, strokeWidth));
  ctx.fillEllipse(new Rect(endX - capRadius, endY - capRadius, strokeWidth, strokeWidth));

  // 3) Ay içi tempo işaret noktası (ayın kaçında olduğumuzu halkada gösterir)
  const paceAngle = startAngle + budgetInfo.monthRatio * Math.PI * 2;
  const px = cx + r * Math.cos(paceAngle);
  const py = cy + r * Math.sin(paceAngle);
  const markerOuter = strokeWidth * 0.95;
  const markerInner = strokeWidth * 0.52;

  ctx.setFillColor(theme.card);
  ctx.fillEllipse(new Rect(px - markerOuter / 2, py - markerOuter / 2, markerOuter, markerOuter));
  ctx.setFillColor(theme.textPrimary);
  ctx.fillEllipse(new Rect(px - markerInner / 2, py - markerInner / 2, markerInner, markerInner));

  // 4) Merkez yüzdesi
  ctx.setTextAlignedCenter();
  ctx.setTextColor(theme.textPrimary);
  const pctFontSize = size >= 64 ? 14 : 11;
  ctx.setFont(Font.boldRoundedSystemFont(pctFontSize));
  const pctText = `%${Math.min(999, budgetInfo.percentUsed)}`;
  ctx.drawTextInRect(pctText, new Rect(0, cy - pctFontSize * 0.65, size, pctFontSize + 6));

  return ctx.getImage();
}

/**
 * Retina Kapsül Tazelik Çubuğu (En Son Ne Zaman Yaptım? için)
 */
function drawProgressBar(width, height, ratio, fillColor, trackColor) {
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const radius = height / 2;
  const trackPath = new Path();
  trackPath.addRoundedRect(new Rect(0, 0, width, height), radius, radius);
  ctx.addPath(trackPath);
  ctx.setFillColor(trackColor);
  ctx.fillPath();

  const fillW = Math.max(height, Math.round(width * Math.max(0.04, Math.min(1, ratio))));
  const fillPath = new Path();
  fillPath.addRoundedRect(new Rect(0, 0, fillW, height), radius, radius);
  ctx.addPath(fillPath);
  ctx.setFillColor(fillColor);
  ctx.fillPath();

  return ctx.getImage();
}

// ============================================================================
// 5. WIDGET TASARIMI (Large 4x4, Medium 4x2, Small 2x2 + Modlar)
// ============================================================================

function getDeepLinkUrl(action) {
  try {
    if (typeof URLScheme !== "undefined" && typeof URLScheme.forRunningScript === "function") {
      const base = URLScheme.forRunningScript();
      if (base) {
        return `${base}${base.includes("?") ? "&" : "?"}action=${encodeURIComponent(action)}`;
      }
    }
    const scriptName = encodeURIComponent(Script.name() || SCRIPT_NAME_FALLBACK);
    return `scriptable:///run/${scriptName}?action=${encodeURIComponent(action)}`;
  } catch (_) {
    return `scriptable:///run/${SCRIPT_NAME_FALLBACK}?action=${encodeURIComponent(action)}`;
  }
}

function addPillBadge(parent, text, textColor, bgColor, fontSize = 10) {
  const pill = parent.addStack();
  pill.layoutHorizontally();
  pill.centerAlignContent();
  pill.backgroundColor = bgColor;
  pill.cornerRadius = 7;
  pill.setPadding(2.5, 7, 2.5, 7);

  const lbl = pill.addText(text);
  lbl.font = Font.semiboldRoundedSystemFont(fontSize);
  lbl.textColor = textColor;
  lbl.lineLimit = 1;
  lbl.minimumScaleFactor = 0.8;
  return pill;
}

function styleBentoCard(card, theme, radius = 16, padV = 10, padH = 12) {
  card.backgroundColor = theme.card;
  card.cornerRadius = radius;
  card.borderWidth = 1;
  card.borderColor = theme.border;
  card.setPadding(padV, padH, padV, padH);
  return card;
}

function buildHeaderBar(widget, data, now, theme, showRightBadge = true) {
  const header = widget.addStack();
  header.layoutHorizontally();
  header.centerAlignContent();

  // Sol: Marka & Tarih
  const left = header.addStack();
  left.layoutHorizontally();
  left.centerAlignContent();
  addSymbolToStack(left, "dot.radiowaves.left.and.right", 13, theme.indigo);
  left.addSpacer(5);

  const brand = left.addText("RADAR");
  brand.font = Font.heavySystemFont(11);
  brand.textColor = theme.textPrimary;
  brand.lineLimit = 1;

  left.addSpacer(6);
  const dateTxt = left.addText(formatTurkishHeaderDate(now));
  dateTxt.font = Font.mediumSystemFont(11);
  dateTxt.textColor = theme.textSecondary;
  dateTxt.lineLimit = 1;

  header.addSpacer();

  if (showRightBadge) {
    const sortedTasks = getSortedTasks(data.tasks, now);
    const overdueCount = sortedTasks.filter((t) => t.status.level === "overdue").length;
    const sortedSubs = getSortedSubscriptions(data.subscriptions, now);
    const soonTrial = sortedSubs.find((s) => s.sub.isTrial && s.billing.daysLeft <= 5);
    const soonSub = sortedSubs.find((s) => s.billing.daysLeft <= 3);

    let badgeText = "Her Şey Yolunda";
    let badgeColor = theme.emerald;
    let badgeBg = theme.emeraldBg;

    if (soonTrial) {
      badgeText = `Deneme · ${soonTrial.billing.label}`;
      badgeColor = theme.coral;
      badgeBg = theme.coralBg;
    } else if (overdueCount > 0) {
      badgeText = `${overdueCount} Geciken`;
      badgeColor = theme.coral;
      badgeBg = theme.coralBg;
    } else if (soonSub) {
      badgeText = `${soonSub.sub.name} · ${soonSub.billing.label}`;
      badgeColor = theme.amber;
      badgeBg = theme.amberBg;
    }

    addPillBadge(header, badgeText, badgeColor, badgeBg, 10);
  }

  return header;
}

function buildTaskTile(parent, item, theme, tileWidth = 140, tileHeight = 58) {
  const { task, status } = item;
  const color = statusColorForLevel(theme, status.level);
  const bg = statusBgForLevel(theme, status.level);
  const isCompact = tileHeight <= 46;
  const barWidth = Math.max(60, tileWidth - 18);

  const tile = parent.addStack();
  tile.layoutVertically();
  tile.size = new Size(tileWidth, tileHeight);
  tile.backgroundColor = theme.cardAlt;
  tile.cornerRadius = 12;
  tile.borderWidth = 1;
  tile.borderColor = theme.border;
  tile.setPadding(isCompact ? 5 : 7, 9, isCompact ? 5 : 7, 9);

  // Üst satır: ikon + durum rozeti
  const top = tile.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const iconBox = top.addStack();
  iconBox.backgroundColor = bg;
  iconBox.cornerRadius = 6;
  iconBox.setPadding(isCompact ? 3 : 4, isCompact ? 3 : 4, isCompact ? 3 : 4, isCompact ? 3 : 4);
  addSymbolToStack(iconBox, task.symbol || "checkmark.circle.fill", isCompact ? 10 : 11, color);

  top.addSpacer();

  const badge = top.addText(status.label);
  badge.font = Font.semiboldRoundedSystemFont(isCompact ? 9.5 : 10);
  badge.textColor = color;
  badge.lineLimit = 1;
  badge.minimumScaleFactor = 0.8;

  tile.addSpacer(isCompact ? 3 : 4);

  const title = tile.addText(task.name);
  title.font = Font.semiboldSystemFont(isCompact ? 11 : 12);
  title.textColor = theme.textPrimary;
  title.lineLimit = 1;
  title.minimumScaleFactor = 0.8;

  tile.addSpacer(isCompact ? 3 : 4);

  const barImg = drawProgressBar(barWidth, isCompact ? 4 : 5, status.clampedRatio, color, theme.barTrack);
  const barEl = tile.addImage(barImg);
  barEl.imageSize = new Size(barWidth, isCompact ? 4 : 5);

  return tile;
}

function buildSubRow(parent, entry, currency, theme, compact = false) {
  const { sub, billing } = entry;
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();

  const subColorToken = PALETTE.dark[sub.color] ? sub.color : "indigo";
  const accentColor = theme[subColorToken] || theme.indigo;
  const accentBg = theme[`${subColorToken}Bg`] || theme.indigoBg;

  const iconBadge = row.addStack();
  iconBadge.backgroundColor = accentBg;
  iconBadge.cornerRadius = 6;
  iconBadge.setPadding(3.5, 3.5, 3.5, 3.5);
  addSymbolToStack(iconBadge, sub.symbol || "creditcard.fill", compact ? 9 : 10, accentColor);

  row.addSpacer(5);

  const nameTxt = row.addText(sub.name);
  nameTxt.font = Font.mediumSystemFont(compact ? 10.5 : 12);
  nameTxt.textColor = theme.textPrimary;
  nameTxt.lineLimit = 1;

  row.addSpacer();

  const amtTxt = row.addText(
    formatCurrency(sub.amount, currency, {
      short: compact,
      compact: !compact,
      omitUnit: compact && currency === "Ft",
    })
  );
  amtTxt.font = Font.semiboldRoundedSystemFont(compact ? 10 : 11);
  amtTxt.textColor = theme.textSecondary;
  amtTxt.lineLimit = 1;
  amtTxt.minimumScaleFactor = 0.8;

  row.addSpacer(4);

  let dayColor = theme.textSecondary;
  let dayBg = theme.cardAlt;
  if (sub.isTrial || billing.daysLeft <= 2) {
    dayColor = theme.coral;
    dayBg = theme.coralBg;
  } else if (billing.daysLeft <= 5) {
    dayColor = theme.amber;
    dayBg = theme.amberBg;
  }
  const dayText = sub.isTrial ? `D·${billing.label}` : billing.label;
  addPillBadge(row, dayText, dayColor, dayBg, 9.5);

  return row;
}

// --- LARGE (4x4) COMBINED ---
function buildLargeCombined(widget, data, now, theme) {
  const currency = data.settings?.currency || "Ft";
  const budgetInfo = getBudgetSummary(data, now);
  const sortedSubs = getSortedSubscriptions(data.subscriptions, now);
  const sortedTasks = getSortedTasks(data.tasks, now);
  const m = getWidgetMetrics();

  buildHeaderBar(widget, data, now, theme, true);
  widget.addSpacer(8);

  // ÜST BENTO SATIRI (Bütçe + Abonelikler)
  const topRow = widget.addStack();
  topRow.layoutHorizontally();

  // Sol Kart: Bütçe
  const budgetCard = topRow.addStack();
  budgetCard.layoutVertically();
  budgetCard.size = new Size(m.halfW, m.largeTopH);
  budgetCard.url = getDeepLinkUrl("expense");
  styleBentoCard(budgetCard, theme, 16, 9, 10);

  const bHead = budgetCard.addStack();
  bHead.layoutHorizontally();
  bHead.centerAlignContent();
  const bTitle = bHead.addText("BÜTÇE");
  bTitle.font = Font.boldSystemFont(9.5);
  bTitle.textColor = theme.textSecondary;
  bHead.addSpacer();
  addPillBadge(
    bHead,
    budgetInfo.paceLabel,
    statusColorForLevel(theme, budgetInfo.paceStatus),
    statusBgForLevel(theme, budgetInfo.paceStatus),
    8.5
  );

  budgetCard.addSpacer(7);

  const bBody = budgetCard.addStack();
  bBody.layoutHorizontally();
  bBody.centerAlignContent();

  const ringImg = drawBudgetRing(50, 5.5, budgetInfo, theme);
  const ringEl = bBody.addImage(ringImg);
  ringEl.imageSize = new Size(50, 50);

  bBody.addSpacer(7);

  const bStats = bBody.addStack();
  bStats.layoutVertically();

  const spentLbl = bStats.addText(formatCurrency(budgetInfo.spent, currency, { compact: true }));
  spentLbl.font = Font.boldRoundedSystemFont(14);
  spentLbl.textColor = theme.textPrimary;
  spentLbl.lineLimit = 1;
  spentLbl.minimumScaleFactor = 0.8;

  const limitLbl = bStats.addText(`/ ${formatCurrency(budgetInfo.budget, currency, { compact: true })}`);
  limitLbl.font = Font.mediumSystemFont(10);
  limitLbl.textColor = theme.textSecondary;
  limitLbl.lineLimit = 1;
  limitLbl.minimumScaleFactor = 0.8;

  budgetCard.addSpacer();

  const dailyColor = budgetInfo.effectiveRemaining > 0 ? theme.emerald : theme.coral;
  const dailyBg = budgetInfo.effectiveRemaining > 0 ? theme.emeraldBg : theme.coralBg;
  const dailyText =
    budgetInfo.effectiveRemaining > 0
      ? `Günlük ${formatCurrency(budgetInfo.dailyAllowance, currency, { short: true })}`
      : `Aşım ${formatCurrency(Math.abs(budgetInfo.effectiveRemaining), currency, { short: true })}`;
  addPillBadge(budgetCard, dailyText, dailyColor, dailyBg, 9.5);

  topRow.addSpacer(8);

  // Sağ Kart: Abonelikler
  const subsCard = topRow.addStack();
  subsCard.layoutVertically();
  subsCard.size = new Size(m.halfW, m.largeTopH);
  subsCard.url = getDeepLinkUrl("subs");
  styleBentoCard(subsCard, theme, 16, 9, 10);

  const sHead = subsCard.addStack();
  sHead.layoutHorizontally();
  sHead.centerAlignContent();
  const sTitle = sHead.addText("ABONELİKLER");
  sTitle.font = Font.boldSystemFont(9.5);
  sTitle.textColor = theme.textSecondary;
  sHead.addSpacer();
  const sTotal = sHead.addText(`${formatCurrency(budgetInfo.monthlyFixedSubs, currency, { short: true })}/ay`);
  sTotal.font = Font.semiboldRoundedSystemFont(9.5);
  sTotal.textColor = theme.indigo;
  sTotal.lineLimit = 1;
  sTotal.minimumScaleFactor = 0.8;

  subsCard.addSpacer(7);

  const topSubs = sortedSubs.slice(0, 3);
  if (topSubs.length === 0) {
    const emptySub = subsCard.addText("Henüz abonelik yok");
    emptySub.font = Font.mediumSystemFont(11);
    emptySub.textColor = theme.textMuted;
  } else {
    topSubs.forEach((entry, idx) => {
      buildSubRow(subsCard, entry, currency, theme, true);
      if (idx < topSubs.length - 1) subsCard.addSpacer(5);
    });
  }
  subsCard.addSpacer();

  widget.addSpacer(8);

  // ALT BENTO BÖLÜMÜ: En Son Ne Zaman Yaptım? (2x2 Grid)
  const tasksCard = widget.addStack();
  tasksCard.layoutVertically();
  tasksCard.url = getDeepLinkUrl("tasks");
  styleBentoCard(tasksCard, theme, 16, 9, 11);

  const tHead = tasksCard.addStack();
  tHead.layoutHorizontally();
  tHead.centerAlignContent();
  const tTitle = tHead.addText("EN SON NE ZAMAN?");
  tTitle.font = Font.boldSystemFont(9.5);
  tTitle.textColor = theme.textSecondary;
  tHead.addSpacer();
  const tCount = tHead.addText(`${data.tasks.length} takip · dokun & sıfırla`);
  tCount.font = Font.mediumSystemFont(9.5);
  tCount.textColor = theme.textMuted;
  tCount.lineLimit = 1;

  tasksCard.addSpacer(7);

  const topTasks = sortedTasks.slice(0, 4);
  if (topTasks.length === 0) {
    const emptyTask = tasksCard.addText("Takip edilen görev yok — eklemek için dokun.");
    emptyTask.font = Font.mediumSystemFont(11);
    emptyTask.textColor = theme.textMuted;
  } else {
    const row1 = tasksCard.addStack();
    row1.layoutHorizontally();
    buildTaskTile(row1, topTasks[0], theme, m.largeTaskTileW, m.largeTaskTileH);
    row1.addSpacer(8);
    if (topTasks[1]) {
      buildTaskTile(row1, topTasks[1], theme, m.largeTaskTileW, m.largeTaskTileH);
    } else {
      row1.addSpacer();
    }

    if (topTasks[2]) {
      tasksCard.addSpacer(7);
      const row2 = tasksCard.addStack();
      row2.layoutHorizontally();
      buildTaskTile(row2, topTasks[2], theme, m.largeTaskTileW, m.largeTaskTileH);
      row2.addSpacer(8);
      if (topTasks[3]) {
        buildTaskTile(row2, topTasks[3], theme, m.largeTaskTileW, m.largeTaskTileH);
      } else {
        row2.addSpacer();
      }
    }
  }
}

// --- MEDIUM (4x2) COMBINED ---
function buildMediumCombined(widget, data, now, theme) {
  const currency = data.settings?.currency || "Ft";
  const budgetInfo = getBudgetSummary(data, now);
  const sortedSubs = getSortedSubscriptions(data.subscriptions, now);
  const sortedTasks = getSortedTasks(data.tasks, now);
  const m = getWidgetMetrics();

  const mainRow = widget.addStack();
  mainRow.layoutHorizontally();

  // Sol Panel: Bütçe Halkası + Sıradaki Fatura
  const leftCard = mainRow.addStack();
  leftCard.layoutVertically();
  leftCard.size = new Size(m.medLeftW, m.medH);
  leftCard.url = getDeepLinkUrl("expense");
  styleBentoCard(leftCard, theme, 16, 9, 10);

  const lHead = leftCard.addStack();
  lHead.layoutHorizontally();
  lHead.centerAlignContent();
  addSymbolToStack(lHead, "dot.radiowaves.left.and.right", 10, theme.indigo);
  lHead.addSpacer(4);
  const lTitle = lHead.addText("BÜTÇE");
  lTitle.font = Font.boldSystemFont(9.5);
  lTitle.textColor = theme.textSecondary;
  lHead.addSpacer();
  addPillBadge(
    lHead,
    budgetInfo.paceLabel,
    statusColorForLevel(theme, budgetInfo.paceStatus),
    statusBgForLevel(theme, budgetInfo.paceStatus),
    8.5
  );

  leftCard.addSpacer(6);

  const ringRow = leftCard.addStack();
  ringRow.layoutHorizontally();
  ringRow.centerAlignContent();

  const ringImg = drawBudgetRing(44, 5, budgetInfo, theme);
  const ringEl = ringRow.addImage(ringImg);
  ringEl.imageSize = new Size(44, 44);

  ringRow.addSpacer(6);

  const rStats = ringRow.addStack();
  rStats.layoutVertically();
  const sVal = rStats.addText(formatCurrency(budgetInfo.spent, currency, { compact: true }));
  sVal.font = Font.boldRoundedSystemFont(12.5);
  sVal.textColor = theme.textPrimary;
  sVal.lineLimit = 1;
  sVal.minimumScaleFactor = 0.8;

  const dVal = rStats.addText(
    budgetInfo.effectiveRemaining > 0
      ? `${formatCurrency(budgetInfo.dailyAllowance, currency, { short: true })}/g`
      : `Aşım ${formatCurrency(Math.abs(budgetInfo.effectiveRemaining), currency, { short: true })}`
  );
  dVal.font = Font.semiboldRoundedSystemFont(9.5);
  dVal.textColor = budgetInfo.effectiveRemaining > 0 ? theme.emerald : theme.coral;
  dVal.lineLimit = 1;
  dVal.minimumScaleFactor = 0.8;

  leftCard.addSpacer();

  // İnce ayırıcı + Sıradaki abonelik
  const divider = leftCard.addStack();
  divider.backgroundColor = theme.divider;
  divider.size = new Size(Math.max(40, m.medLeftW - 20), 1);
  leftCard.addSpacer(5);

  if (sortedSubs[0]) {
    buildSubRow(leftCard, sortedSubs[0], currency, theme, true);
  } else {
    const noSub = leftCard.addText("Yaklaşan fatura yok");
    noSub.font = Font.mediumSystemFont(10);
    noSub.textColor = theme.textMuted;
  }

  mainRow.addSpacer(8);

  // Sağ Panel: En Son Ne Zaman Yaptım? (Top 3)
  const rightCard = mainRow.addStack();
  rightCard.layoutVertically();
  rightCard.size = new Size(m.medRightW, m.medH);
  rightCard.url = getDeepLinkUrl("tasks");
  styleBentoCard(rightCard, theme, 16, 9, 10);

  const rHead = rightCard.addStack();
  rHead.layoutHorizontally();
  rHead.centerAlignContent();
  const rTitle = rHead.addText("EN SON NE ZAMAN?");
  rTitle.font = Font.boldSystemFont(9.5);
  rTitle.textColor = theme.textSecondary;
  rHead.addSpacer();
  const dateTag = rHead.addText(formatTurkishHeaderDate(now).split("·")[0].trim());
  dateTag.font = Font.mediumSystemFont(9.5);
  dateTag.textColor = theme.textMuted;

  rightCard.addSpacer(6);

  const topTasks = sortedTasks.slice(0, 3);
  if (topTasks.length === 0) {
    const empty = rightCard.addText("Görev eklenmedi");
    empty.font = Font.mediumSystemFont(11);
    empty.textColor = theme.textMuted;
  } else {
    topTasks.forEach((item, idx) => {
      const { task, status } = item;
      const color = statusColorForLevel(theme, status.level);
      const tRow = rightCard.addStack();
      tRow.layoutVertically();

      const line = tRow.addStack();
      line.layoutHorizontally();
      line.centerAlignContent();
      addSymbolToStack(line, task.symbol || "checkmark.circle.fill", 10, color);
      line.addSpacer(5);

      const tName = line.addText(task.name);
      tName.font = Font.semiboldSystemFont(10.5);
      tName.textColor = theme.textPrimary;
      tName.lineLimit = 1;
      tName.minimumScaleFactor = 0.8;

      line.addSpacer();

      const tLbl = line.addText(status.label);
      tLbl.font = Font.semiboldRoundedSystemFont(9);
      tLbl.textColor = color;
      tLbl.lineLimit = 1;
      tLbl.minimumScaleFactor = 0.8;

      tRow.addSpacer(3);
      const barImg = drawProgressBar(m.medBarW, 4, status.clampedRatio, color, theme.barTrack);
      const barEl = tRow.addImage(barImg);
      barEl.imageSize = new Size(m.medBarW, 4);

      if (idx < topTasks.length - 1) rightCard.addSpacer(6);
    });
  }
  rightCard.addSpacer();
}

// --- DEDICATED TASKS VIEW ---
function buildTasksOnlyView(widget, data, now, theme, isLarge) {
  const sortedTasks = getSortedTasks(data.tasks, now);
  const m = getWidgetMetrics();
  if (isLarge) {
    buildHeaderBar(widget, data, now, theme, true);
    widget.addSpacer(8);
  }

  const card = widget.addStack();
  card.layoutVertically();
  card.url = getDeepLinkUrl("tasks");
  styleBentoCard(card, theme, 16, 9, 11);

  const head = card.addStack();
  head.layoutHorizontally();
  head.centerAlignContent();
  const title = head.addText("EN SON NE ZAMAN YAPTIM?");
  title.font = Font.boldSystemFont(9.5);
  title.textColor = theme.textSecondary;
  head.addSpacer();
  const sub = head.addText(`${data.tasks.length} takip`);
  sub.font = Font.mediumSystemFont(9.5);
  sub.textColor = theme.textMuted;

  card.addSpacer(7);

  const maxCount = isLarge ? 8 : 4;
  const tileH = isLarge ? 52 : 44;
  const items = sortedTasks.slice(0, maxCount);
  for (let i = 0; i < items.length; i += 2) {
    const row = card.addStack();
    row.layoutHorizontally();
    buildTaskTile(row, items[i], theme, m.largeTaskTileW, tileH);
    row.addSpacer(8);
    if (items[i + 1]) {
      buildTaskTile(row, items[i + 1], theme, m.largeTaskTileW, tileH);
    } else {
      row.addSpacer();
    }
    if (i + 2 < items.length) card.addSpacer(isLarge ? 7 : 6);
  }
}

// --- DEDICATED BUDGET & SUBS VIEW ---
function buildBudgetOnlyView(widget, data, now, theme, isLarge) {
  const currency = data.settings?.currency || "Ft";
  const budgetInfo = getBudgetSummary(data, now);
  const sortedSubs = getSortedSubscriptions(data.subscriptions, now);
  const m = getWidgetMetrics();

  if (isLarge) {
    buildHeaderBar(widget, data, now, theme, false);
    widget.addSpacer(8);
  }

  const topRow = widget.addStack();
  topRow.layoutHorizontally();

  const bCard = topRow.addStack();
  bCard.layoutVertically();
  if (!isLarge) bCard.size = new Size(m.medLeftW, m.medH);
  bCard.url = getDeepLinkUrl("expense");
  styleBentoCard(bCard, theme, 16, 9, 11);

  const bRow = bCard.addStack();
  bRow.layoutHorizontally();
  bRow.centerAlignContent();

  const ringSize = isLarge ? 60 : 44;
  const ringImg = drawBudgetRing(ringSize, isLarge ? 6 : 5, budgetInfo, theme);
  const ringEl = bRow.addImage(ringImg);
  ringEl.imageSize = new Size(ringSize, ringSize);

  bRow.addSpacer(8);

  const col = bRow.addStack();
  col.layoutVertically();
  const spent = col.addText(
    isLarge
      ? `${formatCurrency(budgetInfo.spent, currency)} / ${formatCurrency(budgetInfo.budget, currency)}`
      : `${formatCurrency(budgetInfo.spent, currency, { compact: true })}`
  );
  spent.font = Font.boldRoundedSystemFont(isLarge ? 13.5 : 12.5);
  spent.textColor = theme.textPrimary;
  spent.lineLimit = 1;
  spent.minimumScaleFactor = 0.8;

  col.addSpacer(2);
  const paceLine = col.addText(
    budgetInfo.effectiveRemaining > 0
      ? `Günlük: ${formatCurrency(budgetInfo.dailyAllowance, currency, { short: true })}`
      : `Aşım: ${formatCurrency(Math.abs(budgetInfo.effectiveRemaining), currency, { short: true })}`
  );
  paceLine.font = Font.mediumSystemFont(10);
  paceLine.textColor = statusColorForLevel(theme, budgetInfo.paceStatus);
  paceLine.lineLimit = 1;
  paceLine.minimumScaleFactor = 0.8;

  if (budgetInfo.includeUpcomingBills && budgetInfo.upcomingBillsThisMonth > 0) {
    col.addSpacer(2);
    const billsLine = col.addText(
      `Faturalar: ${formatCurrency(budgetInfo.upcomingBillsThisMonth, currency, { compact: true })}`
    );
    billsLine.font = Font.mediumSystemFont(9.5);
    billsLine.textColor = theme.textSecondary;
    billsLine.lineLimit = 1;
    billsLine.minimumScaleFactor = 0.8;
  }

  if (!isLarge) {
    topRow.addSpacer(8);
    const sCard = topRow.addStack();
    sCard.layoutVertically();
    sCard.size = new Size(m.medRightW, m.medH);
    sCard.url = getDeepLinkUrl("subs");
    styleBentoCard(sCard, theme, 16, 9, 10);
    const sHead = sCard.addText("YAKLAŞANLAR");
    sHead.font = Font.boldSystemFont(9.5);
    sHead.textColor = theme.textSecondary;
    sCard.addSpacer(6);
    sortedSubs.slice(0, 3).forEach((entry, idx) => {
      buildSubRow(sCard, entry, currency, theme, true);
      if (idx < 2) sCard.addSpacer(5);
    });
    return;
  }

  widget.addSpacer(10);

  const sCard = widget.addStack();
  sCard.layoutVertically();
  sCard.url = getDeepLinkUrl("subs");
  styleBentoCard(sCard, theme, 16, 10, 12);

  const sHead = sCard.addStack();
  sHead.layoutHorizontally();
  sHead.centerAlignContent();
  const st = sHead.addText("YAKLAŞAN ABONELİKLER");
  st.font = Font.boldSystemFont(10);
  st.textColor = theme.textSecondary;
  sHead.addSpacer();
  const tot = sHead.addText(`Aylık Sabit: ${formatCurrency(budgetInfo.monthlyFixedSubs, currency)}`);
  tot.font = Font.semiboldRoundedSystemFont(10);
  tot.textColor = theme.indigo;

  sCard.addSpacer(8);
  sortedSubs.slice(0, 5).forEach((entry, idx) => {
    buildSubRow(sCard, entry, currency, theme, false);
    if (idx < Math.min(4, sortedSubs.length - 1)) sCard.addSpacer(7);
  });
}

// --- SMALL (2x2) ---
function buildSmallWidget(widget, data, now, theme) {
  const currency = data.settings?.currency || "Ft";
  const budgetInfo = getBudgetSummary(data, now);
  const sortedTasks = getSortedTasks(data.tasks, now);
  const sortedSubs = getSortedSubscriptions(data.subscriptions, now);

  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();

  const ringImg = drawBudgetRing(46, 5.5, budgetInfo, theme);
  const ringEl = top.addImage(ringImg);
  ringEl.imageSize = new Size(46, 46);

  top.addSpacer(8);

  const right = top.addStack();
  right.layoutVertically();
  const spent = right.addText(formatCurrency(budgetInfo.spent, currency, { compact: true }));
  spent.font = Font.boldRoundedSystemFont(12.5);
  spent.textColor = theme.textPrimary;
  spent.lineLimit = 1;

  const daily = right.addText(
    budgetInfo.effectiveRemaining > 0
      ? `${formatCurrency(budgetInfo.dailyAllowance, currency, { short: true })}/g`
      : "Aşıldı"
  );
  daily.font = Font.semiboldRoundedSystemFont(9.5);
  daily.textColor = budgetInfo.effectiveRemaining > 0 ? theme.emerald : theme.coral;
  daily.lineLimit = 1;

  widget.addSpacer();

  // En acil tek uyarı (deneme süresi, geciken görev veya yaklaşan fatura)
  const urgentCard = widget.addStack();
  urgentCard.layoutVertically();
  styleBentoCard(urgentCard, theme, 12, 7, 9);

  const soonTrial = sortedSubs.find((s) => s.sub.isTrial && s.billing.daysLeft <= 5);
  const topTask = sortedTasks[0];
  const topSub = sortedSubs[0];
  if (soonTrial) {
    buildSubRow(urgentCard, soonTrial, currency, theme, true);
  } else if (topTask && topTask.status.level === "overdue") {
    const tColor = statusColorForLevel(theme, topTask.status.level);
    const lbl = urgentCard.addText(topTask.task.name);
    lbl.font = Font.semiboldSystemFont(11);
    lbl.textColor = theme.textPrimary;
    lbl.lineLimit = 1;

    const st = urgentCard.addText(topTask.status.label);
    st.font = Font.semiboldRoundedSystemFont(10);
    st.textColor = tColor;
  } else if (topSub) {
    buildSubRow(urgentCard, topSub, currency, theme, true);
  }
}

// --- LOCK SCREEN (accessoryRectangular) ---
function buildLockScreenWidget(widget, data, now) {
  const currency = data.settings?.currency || "Ft";
  const budgetInfo = getBudgetSummary(data, now);
  const sortedTasks = getSortedTasks(data.tasks, now);
  const sortedSubs = getSortedSubscriptions(data.subscriptions, now);

  widget.setPadding(4, 6, 4, 6);
  const top = widget.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  const title = top.addText("RADAR");
  title.font = Font.heavySystemFont(10);
  top.addSpacer();
  const daily = top.addText(
    budgetInfo.effectiveRemaining > 0
      ? `${formatCurrency(budgetInfo.dailyAllowance, currency, { short: true })}/gün`
      : "Limit Aşıldı"
  );
  daily.font = Font.boldRoundedSystemFont(11);

  widget.addSpacer(2);

  const soonTrial = sortedSubs.find((s) => s.sub.isTrial && s.billing.daysLeft <= 5);
  const topTask = sortedTasks[0];
  const line2Text = soonTrial
    ? `Deneme: ${soonTrial.sub.name} (${soonTrial.billing.label})`
    : topTask
      ? `${topTask.task.name} · ${topTask.status.label}`
      : `Harcanan: ${formatCurrency(budgetInfo.spent, currency, { compact: true })}`;
  const line2 = widget.addText(line2Text);
  line2.font = Font.mediumSystemFont(11);
  line2.lineLimit = 1;
}

function buildWidget(data, options = {}) {
  const now = options.now || new Date();
  const size = options.size || (typeof config !== "undefined" && config.widgetFamily) || "large";
  const parsed = parseWidgetParams(options.widgetParameter);
  const themeMode = parsed.themeOverride || data.settings?.theme || "auto";
  const theme = getThemeColors(themeMode);

  const widget = new ListWidget();
  // Arka plan yenilemesini en az 30 dakika sonraya planla
  widget.refreshAfterDate = new Date(now.getTime() + 30 * 60 * 1000);

  if (size === "accessoryRectangular") {
    buildLockScreenWidget(widget, data, now);
    return widget;
  }

  const bgGradient = new LinearGradient();
  bgGradient.colors = [makeColor(themeMode, "bgTop"), makeColor(themeMode, "bgBottom")];
  bgGradient.locations = [0, 1];
  widget.backgroundGradient = bgGradient;
  widget.setPadding(12, 12, 12, 12);

  if (size === "small") {
    buildSmallWidget(widget, data, now, theme);
  } else if (size === "medium") {
    if (parsed.mode === "tasks") {
      buildTasksOnlyView(widget, data, now, theme, false);
    } else if (parsed.mode === "budget") {
      buildBudgetOnlyView(widget, data, now, theme, false);
    } else {
      buildMediumCombined(widget, data, now, theme);
    }
  } else {
    if (parsed.mode === "tasks") {
      buildTasksOnlyView(widget, data, now, theme, true);
    } else if (parsed.mode === "budget") {
      buildBudgetOnlyView(widget, data, now, theme, true);
    } else {
      buildLargeCombined(widget, data, now, theme);
    }
  }

  return widget;
}

// ============================================================================
// 6. ETKİLEŞİMLİ KONTROL MERKEZİ (Uygulama İçi UITable & Diyaloglar)
// ============================================================================

async function promptQuickExpense(data) {
  const summary = getBudgetSummary(data);
  const cur = data.settings.currency || "Ft";
  const alert = new Alert();
  alert.title = "Hızlı Harcama Ekle";
  alert.message = `Harcanan: ${formatCurrency(summary.spent, cur)} · Bu ay kalan faturalar: ${formatCurrency(summary.upcomingBillsThisMonth, cur)}`;
  alert.addTextField("Tutar (ör. 3500)", "");
  alert.addTextField("Açıklama (isteğe bağlı)", "");
  alert.addAction("Ekle");
  alert.addCancelAction("İptal");

  const idx = await alert.presentAlert();
  if (idx !== 0) return false;

  const rawAmt = alert.textFieldValue(0).replace(",", ".").replace(/[^\d.]/g, "");
  const amount = Number(rawAmt);
  if (!Number.isFinite(amount) || amount <= 0) return false;

  const note = alert.textFieldValue(1).trim() || "Harcama";
  data.expenses.push({
    id: `exp-${Date.now()}`,
    amount: Math.round(amount),
    note,
    date: toISODate(new Date()),
  });
  saveData(data);
  return true;
}

async function promptQuickResetTasks(data) {
  const table = new UITable();
  table.showSeparators = true;

  function populate() {
    table.removeAllRows();
    const header = new UITableRow();
    header.isHeader = true;
    header.addText("Tek Tıkla Görev Sıfırla", "Bugün yaptığın işe dokun");
    table.addRow(header);

    const sorted = getSortedTasks(data.tasks, new Date());
    for (const { task, status } of sorted) {
      const stats = getTaskStats(task);
      const avgPart = stats.avgIntervalDays !== null ? ` · Ort. ${stats.avgIntervalDays}g` : "";
      const row = new UITableRow();
      row.dismissOnSelect = false;
      const left = row.addText(task.name, `${status.label} · Her ${task.intervalDays}g${avgPart}`);
      left.widthWeight = 70;
      const btn = row.addButton("✓ Yaptım");
      btn.widthWeight = 30;
      btn.onTap = () => {
        recordTaskCompletion(task, new Date());
        saveData(data);
        populate();
        table.reload();
      };
      row.onSelect = () => {
        recordTaskCompletion(task, new Date());
        saveData(data);
        populate();
        table.reload();
      };
      table.addRow(row);
    }

    const doneRow = new UITableRow();
    doneRow.dismissOnSelect = true;
    doneRow.addText("✓ Tamam (Kapat)");
    table.addRow(doneRow);
  }

  populate();
  await table.present();
}

async function promptAddOrEditTask(data, existingTask = null) {
  const alert = new Alert();
  alert.title = existingTask ? "Görevi Düzenle" : "Yeni Periyodik Görev";
  alert.message = "İkon örnekleri: leaf.fill, drop.fill, car.fill, bed.double.fill, sparkles";
  alert.addTextField("Görev Adı", existingTask ? existingTask.name : "");
  alert.addTextField("Tekrar Süresi (gün)", existingTask ? String(existingTask.intervalDays) : "7");
  alert.addTextField("SF Symbol İkon", existingTask ? existingTask.symbol : "checkmark.circle.fill");
  alert.addAction("Kaydet");
  alert.addCancelAction("İptal");

  const idx = await alert.presentAlert();
  if (idx !== 0) return false;

  const name = alert.textFieldValue(0).trim();
  const intervalDays = Math.max(1, Math.round(Number(alert.textFieldValue(1)) || 7));
  const symbol = alert.textFieldValue(2).trim() || "checkmark.circle.fill";
  if (!name) return false;

  if (existingTask) {
    existingTask.name = name;
    existingTask.intervalDays = intervalDays;
    existingTask.symbol = symbol;
  } else {
    const todayIso = toISODate(new Date());
    data.tasks.push({
      id: `task-${Date.now()}`,
      name,
      intervalDays,
      lastDone: todayIso,
      symbol,
      history: [{ date: todayIso, note: "" }],
    });
  }
  saveData(data);
  return true;
}

async function promptAddOrEditSub(data, existingSub = null) {
  const alert = new Alert();
  alert.title = existingSub ? "Aboneliği Düzenle" : "Yeni Abonelik / Deneme Ekle";
  alert.message = "Döngü: monthly / yearly · Deneme için 'evet' yazın";
  alert.addTextField("Hizmet Adı (ör. Spotify)", existingSub ? existingSub.name : "");
  alert.addTextField("Tutar", existingSub ? String(existingSub.amount) : "");
  alert.addTextField("Fatura Günü (1-31)", existingSub ? String(existingSub.billingDay) : "15");
  alert.addTextField("Döngü (monthly / yearly)", existingSub ? existingSub.cycle : "monthly");
  alert.addTextField("Deneme Süresi mi? (evet / hayır)", existingSub && existingSub.isTrial ? "evet" : "hayır");
  alert.addAction("Kaydet");
  alert.addCancelAction("İptal");

  const idx = await alert.presentAlert();
  if (idx !== 0) return false;

  const name = alert.textFieldValue(0).trim();
  const amount = Math.round(Number(alert.textFieldValue(1).replace(",", ".")) || 0);
  const billingDay = Math.max(1, Math.min(31, Math.round(Number(alert.textFieldValue(2)) || 1)));
  const cycleRaw = alert.textFieldValue(3).trim().toLowerCase();
  const cycle = cycleRaw === "yearly" ? "yearly" : "monthly";
  const trialRaw = alert.textFieldValue(4).trim().toLowerCase();
  const isTrial = trialRaw === "evet" || trialRaw === "yes" || trialRaw === "true" || trialRaw === "1";
  if (!name || amount <= 0) return false;

  if (existingSub) {
    existingSub.name = name;
    existingSub.amount = amount;
    existingSub.billingDay = billingDay;
    existingSub.cycle = cycle;
    existingSub.isTrial = isTrial;
  } else {
    data.subscriptions.push({
      id: `sub-${Date.now()}`,
      name,
      amount,
      billingDay,
      cycle,
      isTrial,
      billingMonth: new Date().getMonth() + 1,
      symbol: "creditcard.fill",
      color: isTrial ? "coral" : "indigo",
    });
  }
  saveData(data);
  return true;
}

async function showExpensesManager(data) {
  const table = new UITable();
  table.showSeparators = true;

  function populate() {
    table.removeAllRows();
    const head = new UITableRow();
    head.isHeader = true;
    head.addText("Bu Ayki Harcamalar", `${data.expenses.length} kayıt`);
    table.addRow(head);

    const addRow = new UITableRow();
    addRow.dismissOnSelect = false;
    addRow.addText("+ Yeni Harcama Ekle").widthWeight = 100;
    addRow.onSelect = async () => {
      await promptQuickExpense(data);
      populate();
      table.reload();
    };
    table.addRow(addRow);

    for (let i = data.expenses.length - 1; i >= 0; i--) {
      const exp = data.expenses[i];
      const row = new UITableRow();
      row.dismissOnSelect = false;
      row.addText(`${exp.note} — ${formatCurrency(exp.amount, data.settings.currency)}`, exp.date).widthWeight = 75;
      const delBtn = row.addButton("Sil");
      delBtn.widthWeight = 25;
      delBtn.onTap = () => {
        const idx = data.expenses.findIndex((x) => x.id === exp.id);
        if (idx >= 0) {
          data.expenses.splice(idx, 1);
          saveData(data);
          populate();
          table.reload();
        }
      };
      table.addRow(row);
    }

    const backRow = new UITableRow();
    backRow.dismissOnSelect = true;
    backRow.addText("← Geri");
    table.addRow(backRow);
  }

  populate();
  await table.present();
}

async function showSettingsMenu(data) {
  const billsEnabled = data.settings.includeUpcomingBills !== false;
  const alert = new Alert();
  alert.title = "Ayarlar & Önizleme";
  alert.addAction("Aylık Bütçe Limitini Değiştir");
  alert.addAction(`Para Birimi (${data.settings.currency})`);
  alert.addAction(`Kalan Faturaları Bütçeden Düş (${billsEnabled ? "Açık" : "Kapalı"})`);
  alert.addAction(`Tema (${data.settings.theme})`);
  alert.addAction("Büyük Widget Önizle (4x4)");
  alert.addAction("Orta Widget Önizle (4x2)");
  alert.addCancelAction("Geri");

  const idx = await alert.presentAlert();
  if (idx === 0) {
    const a = new Alert();
    a.title = "Aylık Bütçe Limiti";
    a.addTextField("Yeni Limit", String(data.settings.monthlyBudget));
    a.addAction("Kaydet");
    a.addCancelAction("İptal");
    if ((await a.presentAlert()) === 0) {
      const val = Math.round(Number(a.textFieldValue(0)) || 0);
      if (val > 0) {
        data.settings.monthlyBudget = val;
        saveData(data);
      }
    }
  } else if (idx === 1) {
    const c = new Alert();
    c.title = "Para Birimi Seç";
    const currencies = ["Ft", "₺", "€", "$"];
    currencies.forEach((sym) => c.addAction(sym));
    c.addCancelAction("İptal");
    const ci = await c.presentAlert();
    if (ci >= 0 && ci < currencies.length) {
      data.settings.currency = currencies[ci];
      saveData(data);
    }
  } else if (idx === 2) {
    data.settings.includeUpcomingBills = !billsEnabled;
    saveData(data);
  } else if (idx === 3) {
    const t = new Alert();
    t.title = "Widget Teması";
    ["auto", "dark", "light"].forEach((m) => t.addAction(m));
    t.addCancelAction("İptal");
    const ti = await t.presentAlert();
    if (ti >= 0 && ti < 3) {
      data.settings.theme = ["auto", "dark", "light"][ti];
      saveData(data);
    }
  } else if (idx === 4) {
    const w = buildWidget(data, { size: "large" });
    await w.presentLarge();
  } else if (idx === 5) {
    const w = buildWidget(data, { size: "medium" });
    await w.presentMedium();
  }
}

async function showMainMenu(data) {
  const table = new UITable();
  table.showSeparators = true;

  function refresh() {
    populate();
    table.reload();
  }

  function populate() {
    table.removeAllRows();
    const now = new Date();
    const budget = getBudgetSummary(data, now);
    const currency = data.settings.currency || "Ft";

    const summaryRow = new UITableRow();
    summaryRow.isHeader = true;
    summaryRow.addText(
      `Yaşam Radarı · ${formatCurrency(budget.spent, currency)} / ${formatCurrency(budget.budget, currency)}`,
      `Günlük güvenli: ${formatCurrency(budget.dailyAllowance, currency)} (Kalan faturalar: ${formatCurrency(budget.upcomingBillsThisMonth, currency)})`
    );
    table.addRow(summaryRow);

    const quickExpenseRow = new UITableRow();
    quickExpenseRow.dismissOnSelect = false;
    quickExpenseRow.addText("➕ Hızlı Harcama Ekle", "2 saniyede bütçeye işle");
    quickExpenseRow.onSelect = async () => {
      await promptQuickExpense(data);
      refresh();
    };
    table.addRow(quickExpenseRow);

    const quickTaskRow = new UITableRow();
    quickTaskRow.dismissOnSelect = false;
    quickTaskRow.addText("✅ Tek Tıkla Görev Sıfırla", "Bugün yaptığın periyodik işi işaretle");
    quickTaskRow.onSelect = async () => {
      await promptQuickResetTasks(data);
      refresh();
    };
    table.addRow(quickTaskRow);

    const tasksHeader = new UITableRow();
    tasksHeader.isHeader = true;
    tasksHeader.addText("En Son Ne Zaman Yaptım?", "Satıra dokunarak sıfırla, not ekle veya geçmişi gör");
    table.addRow(tasksHeader);

    const sortedTasks = getSortedTasks(data.tasks, now);
    for (const { task, status } of sortedTasks) {
      const stats = getTaskStats(task);
      const avgPart = stats.avgIntervalDays !== null ? ` · Ort. ${stats.avgIntervalDays}g` : "";
      const row = new UITableRow();
      row.dismissOnSelect = false;
      row.addText(`${task.name}`, `${status.label} · Her ${task.intervalDays}g${avgPart}`).widthWeight = 72;
      const doneBtn = row.addButton("Bugün");
      doneBtn.widthWeight = 28;
      doneBtn.onTap = () => {
        recordTaskCompletion(task, new Date());
        saveData(data);
        refresh();
      };
      row.onSelect = async () => {
        const recentStr = stats.recent
          .map((h) => `• ${h.date}${h.note ? ` (${h.note})` : ""}`)
          .join("\n");
        const act = new Alert();
        act.title = task.name;
        act.message = `Son: ${task.lastDone} (${status.label})\nToplam: ${stats.count} kez${avgPart}\n${recentStr ? `\nSon Kayıtlar:\n${recentStr}` : ""}`;
        act.addTextField("İsteğe bağlı not (ör. filtre değişti)", "");
        act.addAction("Bugün Yaptım (Sıfırla)");
        act.addAction("Düzenle");
        act.addDestructiveAction("Sil");
        act.addCancelAction("İptal");
        const choice = await act.presentAlert();
        if (choice === 0) {
          recordTaskCompletion(task, new Date(), act.textFieldValue(0));
          saveData(data);
          refresh();
        } else if (choice === 1) {
          await promptAddOrEditTask(data, task);
          refresh();
        } else if (choice === 2) {
          const i = data.tasks.findIndex((x) => x.id === task.id);
          if (i >= 0) {
            data.tasks.splice(i, 1);
            saveData(data);
            refresh();
          }
        }
      };
      table.addRow(row);
    }

    const addTaskRow = new UITableRow();
    addTaskRow.dismissOnSelect = false;
    addTaskRow.addText("+ Yeni Periyodik Görev Ekle");
    addTaskRow.onSelect = async () => {
      await promptAddOrEditTask(data);
      refresh();
    };
    table.addRow(addTaskRow);

    const subsHeader = new UITableRow();
    subsHeader.isHeader = true;
    subsHeader.addText("Abonelikler & Faturalar", `Aylık toplam ${formatCurrency(budget.monthlyFixedSubs, currency)}`);
    table.addRow(subsHeader);

    const sortedSubs = getSortedSubscriptions(data.subscriptions, now);
    for (const { sub, billing } of sortedSubs) {
      const row = new UITableRow();
      row.dismissOnSelect = false;
      const trialTag = sub.isTrial ? " · Deneme" : "";
      row.addText(`${sub.name}${trialTag} — ${formatCurrency(sub.amount, currency)}`, `Sonraki: ${billing.label} (Ayın ${sub.billingDay}. günü)`);
      row.onSelect = async () => {
        const act = new Alert();
        act.title = sub.name;
        act.addAction("Düzenle");
        act.addDestructiveAction("Sil");
        act.addCancelAction("İptal");
        const choice = await act.presentAlert();
        if (choice === 0) {
          await promptAddOrEditSub(data, sub);
          refresh();
        } else if (choice === 1) {
          const i = data.subscriptions.findIndex((x) => x.id === sub.id);
          if (i >= 0) {
            data.subscriptions.splice(i, 1);
            saveData(data);
            refresh();
          }
        }
      };
      table.addRow(row);
    }

    const addSubRow = new UITableRow();
    addSubRow.dismissOnSelect = false;
    addSubRow.addText("+ Yeni Abonelik Ekle");
    addSubRow.onSelect = async () => {
      await promptAddOrEditSub(data);
      refresh();
    };
    table.addRow(addSubRow);

    const expRow = new UITableRow();
    expRow.dismissOnSelect = false;
    expRow.addText("💳 Bu Ayki Harcamaları Yönet", `${data.expenses.length} kayıt`);
    expRow.onSelect = async () => {
      await showExpensesManager(data);
      refresh();
    };
    table.addRow(expRow);

    const cfgRow = new UITableRow();
    cfgRow.dismissOnSelect = false;
    cfgRow.addText("⚙️ Ayarlar & Widget Önizleme", `Tema: ${data.settings.theme} · Para Birimi: ${currency}`);
    cfgRow.onSelect = async () => {
      await showSettingsMenu(data);
      refresh();
    };
    table.addRow(cfgRow);

    const closeRow = new UITableRow();
    closeRow.dismissOnSelect = true;
    closeRow.addText("✕ Kapat");
    table.addRow(closeRow);
  }

  populate();
  await table.present();
}

// ============================================================================
// 7. BAŞLIKSIZ KESTİRMELER (APPLE SHORTCUTS) & ANA GİRİŞ NOKTASI
// ============================================================================

function handleShortcutCommand(rawInput, data, now = new Date(), persistFn = saveData) {
  const cur = data.settings?.currency || "Ft";
  let cmd = "";
  let param1 = "";
  let param2 = "";

  if (rawInput && typeof rawInput === "object") {
    cmd = String(rawInput.action || rawInput.command || "").trim().toLowerCase();
    param1 = rawInput.amount !== undefined ? String(rawInput.amount) : String(rawInput.name || "");
    param2 = String(rawInput.note || "").trim();
  } else {
    const str = String(rawInput || "").trim();
    if (str.startsWith("{")) {
      try {
        const parsed = JSON.parse(str);
        return handleShortcutCommand(parsed, data, now, persistFn);
      } catch (_) {}
    }
    const parts = str.split("|");
    cmd = String(parts[0] || "").trim().toLowerCase();
    param1 = String(parts[1] || "").trim();
    param2 = parts.slice(2).join("|").trim();
  }

  if (cmd === "expense") {
    const cleanedAmt = param1.replace(",", ".").replace(/[^\d.]/g, "");
    const amount = Math.round(Number(cleanedAmt) || 0);
    if (!Number.isFinite(amount) || amount <= 0) {
      return "Geçerli bir tutar girilmedi.";
    }
    const note = param2 || "Harcama";
    data.expenses.push({
      id: `exp-${Date.now()}`,
      amount,
      note,
      date: toISODate(now),
    });
    if (typeof persistFn === "function") persistFn(data);
    const updated = getBudgetSummary(data, now);
    return `${formatCurrency(amount, cur)} (${note}) eklendi · Günlük güvenli: ${formatCurrency(updated.dailyAllowance, cur, { short: true })}`;
  }

  if (cmd === "listtasks") {
    const sorted = getSortedTasks(data.tasks, now);
    if (sorted.length === 0) return "Takip edilen görev yok.";
    return sorted.map(({ task, status }) => `${task.name} (${status.label})`).join("\n");
  }

  if (cmd === "done") {
    const targetName = param1.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
    if (!targetName) return "Görev adı belirtilmedi.";
    const match = (data.tasks || []).find((t) => t.name.trim().toLowerCase() === targetName)
      || (data.tasks || []).find((t) => t.name.trim().toLowerCase().includes(targetName));
    if (!match) {
      return `Görev bulunamadı: ${param1}`;
    }
    recordTaskCompletion(match, now, param2);
    if (typeof persistFn === "function") persistFn(data);
    return `${match.name} bugün yapıldı ✓`;
  }

  if (cmd === "status" || !cmd) {
    const summary = getBudgetSummary(data, now);
    const sortedTasks = getSortedTasks(data.tasks, now);
    const overdueCount = sortedTasks.filter((t) => t.status.level === "overdue").length;
    return `Harcanan: ${formatCurrency(summary.spent, cur)} / ${formatCurrency(summary.budget, cur)} · Günlük: ${formatCurrency(summary.dailyAllowance, cur)} · ${overdueCount} geciken görev`;
  }

  return `Bilinmeyen komut: ${cmd}`;
}

function buildErrorFallbackWidget(err) {
  const widget = new ListWidget();
  widget.backgroundColor = new Color("#171F2E");
  widget.setPadding(12, 12, 12, 12);
  const title = widget.addText("Yaşam Radarı — Hata");
  title.font = Font.boldSystemFont(12);
  title.textColor = new Color("#F43F5E");
  widget.addSpacer(4);
  const msg = widget.addText(String(err && err.message ? err.message : err));
  msg.font = Font.systemFont(10);
  msg.textColor = new Color("#F4F7FB");
  msg.lineLimit = 4;
  return widget;
}

function extractShortcutInput(rawArgs) {
  if (!rawArgs || typeof rawArgs !== "object") return "";
  if (rawArgs.shortcutParameter !== undefined && rawArgs.shortcutParameter !== null) {
    if (typeof rawArgs.shortcutParameter === "object") {
      return rawArgs.shortcutParameter;
    }
    const str = String(rawArgs.shortcutParameter).trim();
    if (str) return str;
  }
  if (Array.isArray(rawArgs.plainTexts) && rawArgs.plainTexts.length > 0) {
    const joined = rawArgs.plainTexts
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .join("\n");
    if (joined) return joined;
  }
  return "";
}

async function main() {
  const now = new Date();
  const data = await loadData(now);

  if (typeof config !== "undefined" && config.runsInWidget) {
    try {
      const widget = buildWidget(data, {
        now,
        size: config.widgetFamily || "large",
        widgetParameter: typeof args !== "undefined" ? args.widgetParameter : "",
      });
      Script.setWidget(widget);
    } catch (err) {
      Script.setWidget(buildErrorFallbackWidget(err));
    }
    return;
  }

  const shortcutInput = extractShortcutInput(typeof args !== "undefined" ? args : null);
  if (shortcutInput) {
    const out = handleShortcutCommand(shortcutInput, data, now, saveData);
    if (typeof Script.setShortcutOutput === "function") {
      Script.setShortcutOutput(out);
    }
    return;
  }

  const action =
    typeof args !== "undefined" && args.queryParameters ? args.queryParameters.action : null;

  if (action === "expense") {
    await promptQuickExpense(data);
    return;
  }
  if (action === "tasks") {
    await promptQuickResetTasks(data);
    return;
  }

  await showMainMenu(data);
}

if (IS_TEST_HARNESS) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      PALETTE,
      isDarkMode,
      getWidgetMetrics,
      parseWidgetParams,
      getDaysInMonth,
      getNextBillingInfo,
      getTaskStatus,
      getTaskStats,
      recordTaskCompletion,
      getBudgetSummary,
      rolloverMonthIfNeeded,
      formatCurrency,
      formatTurkishHeaderDate,
      createDefaultData,
      getSortedTasks,
      getSortedSubscriptions,
      drawBudgetRing,
      drawProgressBar,
      buildWidget,
      extractShortcutInput,
      handleShortcutCommand,
    };
  }
} else {
  (async () => {
    await main();
    Script.complete();
  })();
}
