// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-purple; icon-glyph: compass;

/**
 * Yaşam Radarı — Canlı Senkronizasyonlu Salt-Okunur Widget (LifeRadarLiveWidget.js)
 *
 * Web uygulamanızdan (PWA) Private GitHub Gist'e yazılan verileri otomatik çeker
 * ve Ana Ekran (Büyük/Orta/Küçük) ile Kilit Ekranında gösterir.
 *
 * Widget'a dokunulduğunda Scriptable menüsü açmadan doğrudan PWA uygulamanızı açar.
 * (Widget ayarlarında: When Interacting → Open URL → PWA_URL önerilir.)
 */

// === KENDİ BİLGİLERİNİZİ BURAYA GİRİN (Uygulamadaki Ayarlar → Widget Ayarlarını Kopyala) ===
const GIST_ID = "";
const GITHUB_TOKEN = "";
const PWA_URL = "";
// ===========================================================================================

const CACHE_FILENAME = "life-radar-live-cache.json";
const IS_TEST_HARNESS =
  (typeof process !== "undefined" && !!(process.versions && process.versions.node)) ||
  typeof __LIVE_WIDGET_TEST__ !== "undefined";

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

const TR_MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const TR_DAYS = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

function isDarkMode(mode) {
  if (mode === "dark") return true;
  if (mode === "light") return false;
  if (typeof Device !== "undefined" && typeof Device.isUsingDarkAppearance === "function") {
    try { return Boolean(Device.isUsingDarkAppearance()); } catch (_) {}
  }
  return true;
}

function getThemeColors(mode) {
  const dark = isDarkMode(mode);
  const src = PALETTE[dark ? "dark" : "light"];
  const c = {};
  for (const k of Object.keys(src)) c[k] = new Color(src[k]);
  c._dark = dark;
  return c;
}

function getWidgetMetrics() {
  let screenW = 390;
  if (typeof Device !== "undefined" && typeof Device.screenSize === "function") {
    try {
      const sz = Device.screenSize();
      if (sz && sz.width) screenW = sz.width;
    } catch (_) {}
  }
  const innerW = screenW >= 414 ? 332 : screenW >= 390 ? 310 : 292;
  const halfW = Math.floor((innerW - 8) / 2);
  const largeTopH = 124;
  const tileW = Math.floor((innerW - 22 - 8) / 2);
  const medLeftW = Math.floor((innerW - 8) * 0.46);
  const medRightW = innerW - 8 - medLeftW;
  return { innerW, halfW, largeTopH, tileW, tileH: 58, medLeftW, medRightW, medH: 130, medBarW: medRightW - 20 };
}

function pad2(n) { return String(n).padStart(2, "0"); }
function toISODate(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function startOfDay(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function addDaysISO(base, delta) { return toISODate(new Date(base.getFullYear(), base.getMonth(), base.getDate() + delta)); }
function parseISODate(str) {
  if (!str || typeof str !== "string") return null;
  const p = str.split("-").map(Number);
  return p.length === 3 && p.every(Number.isFinite) ? new Date(p[0], p[1] - 1, p[2]) : null;
}
function diffDays(a, b) {
  return Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000);
}
function getDaysInMonth(y, mIdx) { return new Date(y, mIdx + 1, 0).getDate(); }
function formatHeaderDate(now = new Date()) {
  return `${now.getDate()} ${TR_MONTHS[now.getMonth()]} · ${TR_DAYS[now.getDay()]}`;
}
function formatCurrency(amount, currency = "Ft", opts = {}) {
  const num = Number(amount) || 0;
  const sign = num < 0 ? "-" : "";
  const abs = Math.abs(num);
  let numStr;
  if ((opts.compact || opts.short) && abs >= 1000000) {
    numStr = String(Number((abs / 1000000).toFixed(abs >= 10000000 ? 1 : 2))).replace(".", ",") + "M";
  } else if (opts.short && abs >= 1000) {
    numStr = String(Number((abs / 1000).toFixed(1))).replace(".", ",") + "k";
  } else if (opts.compact && abs >= 10000) {
    numStr = String(Number((abs / 1000).toFixed(1))).replace(".", ",") + "k";
  } else {
    numStr = String(Math.round(abs)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }
  if (opts.omitUnit) return `${sign}${numStr}`;
  return currency === "Ft" ? `${sign}${numStr} Ft` : `${sign}${currency}${numStr}`;
}

function parseWidgetParams(raw) {
  const tokens = String(raw || "").toLowerCase().split(/[\s,;]+/).map((t) => t.trim()).filter(Boolean);
  let mode = "combined";
  let themeOverride = null;
  for (const t of tokens) {
    if (t === "tasks" || t === "gorev" || t === "görev") mode = "tasks";
    else if (t === "budget" || t === "butce" || t === "bütçe" || t === "subs") mode = "budget";
    else if (t === "dark" || t === "koyu") themeOverride = "dark";
    else if (t === "light" || t === "acik" || t === "açık") themeOverride = "light";
  }
  return { mode, themeOverride };
}

function createDemoData(now = new Date()) {
  const today = startOfDay(now);
  const dim = getDaysInMonth(today.getFullYear(), today.getMonth());
  const off = (d) => (today.getDate() + d <= dim ? today.getDate() + d : today.getDate() + d - dim);
  return {
    settings: { currency: "Ft", monthlyBudget: 250000, includeUpcomingBills: true, theme: "auto" },
    expenses: [
      { amount: 38500, note: "Market" },
      { amount: 16000, note: "Kahve" },
      { amount: 24000, note: "Ulaşım" },
    ],
    subscriptions: [
      { name: "YouTube Pr.", amount: 2390, billingDay: off(2), cycle: "monthly", isTrial: true, symbol: "play.rectangle.fill", color: "coral" },
      { name: "Spotify", amount: 2190, billingDay: off(4), cycle: "monthly", isTrial: false, symbol: "music.note", color: "emerald" },
      { name: "iCloud+", amount: 1290, billingDay: off(7), cycle: "monthly", isTrial: false, symbol: "icloud.fill", color: "indigo" },
    ],
    tasks: [
      { name: "Bitkileri Sula", intervalDays: 4, lastDone: addDaysISO(today, -5), symbol: "leaf.fill" },
      { name: "Çarşaf Değişimi", intervalDays: 7, lastDone: addDaysISO(today, -6), symbol: "bed.double.fill" },
      { name: "Su Filtresi", intervalDays: 30, lastDone: addDaysISO(today, -24), symbol: "drop.fill" },
      { name: "Araç Kontrol", intervalDays: 14, lastDone: addDaysISO(today, -4), symbol: "car.fill" },
    ],
  };
}

function getNextBillingInfo(sub, now = new Date()) {
  const today = startOfDay(now);
  const y = today.getFullYear(), m = today.getMonth();
  const bDay = Math.max(1, Math.min(31, Number(sub.billingDay) || 1));
  let cand;
  if (sub.cycle === "yearly") {
    const tm = Math.max(0, Math.min(11, (Number(sub.billingMonth) || 1) - 1));
    cand = new Date(y, tm, Math.min(bDay, getDaysInMonth(y, tm)));
    if (diffDays(cand, today) < 0) cand = new Date(y + 1, tm, Math.min(bDay, getDaysInMonth(y + 1, tm)));
  } else {
    cand = new Date(y, m, Math.min(bDay, getDaysInMonth(y, m)));
    if (diffDays(cand, today) < 0) {
      const nm = new Date(y, m + 1, 1);
      cand = new Date(nm.getFullYear(), nm.getMonth(), Math.min(bDay, getDaysInMonth(nm.getFullYear(), nm.getMonth())));
    }
  }
  const daysLeft = diffDays(cand, today);
  return { nextDate: cand, daysLeft, label: daysLeft === 0 ? "Bugün" : daysLeft === 1 ? "Yarın" : `${daysLeft}g` };
}

function getTaskStatus(task, now = new Date()) {
  const today = startOfDay(now);
  const last = parseISODate(task.lastDone) || today;
  const interval = Math.max(1, Number(task.intervalDays) || 1);
  const daysSince = Math.max(0, diffDays(today, last));
  const ratio = daysSince / interval;
  const level = daysSince >= interval ? "overdue" : ratio >= 0.7 ? "soon" : "fresh";
  let label = `${daysSince}g önce`;
  if (daysSince === 0) label = "Bugün";
  else if (daysSince === 1 && interval > 1) label = "Dün";
  else if (daysSince > interval) label = `${daysSince - interval}g gecikti`;
  else if (daysSince === interval) label = "Bugün vakti";
  return { daysSince, ratio, clampedRatio: Math.max(0.06, Math.min(1, ratio)), level, label };
}

function getBudgetSummary(data, now = new Date()) {
  const today = startOfDay(now);
  const s = data.settings || {};
  const budget = Math.max(1, Number(s.monthlyBudget) || 250000);
  const includeBills = s.includeUpcomingBills !== false;
  const spent = (data.expenses || []).reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
  const subsMonthly = Math.round((data.subscriptions || []).reduce((sum, sub) => sum + (sub.isTrial ? 0 : (sub.cycle === "yearly" ? sub.amount / 12 : sub.amount)), 0));
  const upcomingBills = Math.round((data.subscriptions || []).reduce((sum, sub) => {
    if (sub.isTrial) return sum;
    const b = getNextBillingInfo(sub, today);
    const sameMonth = b.nextDate.getFullYear() === today.getFullYear() && b.nextDate.getMonth() === today.getMonth();
    return sum + (sameMonth && b.daysLeft >= 0 ? (Number(sub.amount) || 0) : 0);
  }, 0));
  const dim = getDaysInMonth(today.getFullYear(), today.getMonth());
  const remainingDays = Math.max(1, dim - today.getDate() + 1);
  const monthRatio = today.getDate() / dim;
  const spendRatio = spent / budget;
  const effectiveRemaining = includeBills ? budget - spent - upcomingBills : budget - spent;
  const dailyAllowance = effectiveRemaining > 0 ? Math.floor(effectiveRemaining / remainingDays) : 0;

  let paceStatus = "good", paceLabel = "Tempon İyi";
  if (effectiveRemaining <= 0 || spendRatio >= 1) { paceStatus = "over"; paceLabel = "Limit Aşıldı"; }
  else if (spendRatio > 0.92 || spendRatio - monthRatio > 0.18) { paceStatus = "over"; paceLabel = "Hızlı"; }
  else if (spendRatio - monthRatio > 0.05) { paceStatus = "warn"; paceLabel = "Dikkat"; }

  return { spent, budget, effectiveRemaining, upcomingBills, subsMonthly, spendRatio, clampedSpend: Math.max(0.02, Math.min(1, spendRatio)), percentUsed: Math.round(spendRatio * 100), monthRatio, remainingDays, dailyAllowance, paceStatus, paceLabel };
}

function parseGistResponse(gistJson) {
  const file = gistJson && gistJson.files && gistJson.files["life-radar-data.json"];
  if (!file || !file.content) return null;
  const parsed = JSON.parse(file.content);
  return parsed && typeof parsed === "object" ? parsed : null;
}

async function fetchLiveData(now = new Date()) {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_FILENAME);

  if (GIST_ID && GITHUB_TOKEN) {
    try {
      const req = new Request(`https://api.github.com/gists/${encodeURIComponent(GIST_ID)}`);
      req.headers = {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${GITHUB_TOKEN}`,
      };
      req.timeoutInterval = 8;
      const gistJson = await req.loadJSON();
      const parsed = parseGistResponse(gistJson);
      if (parsed) {
        fm.writeString(cachePath, JSON.stringify(parsed));
        return { data: parsed, source: "live" };
      }
    } catch (_) {}
  }

  if (fm.fileExists(cachePath)) {
    try {
      return { data: JSON.parse(fm.readString(cachePath)), source: "cache" };
    } catch (_) {}
  }

  return { data: createDemoData(now), source: "demo" };
}

function colorForLevel(theme, level) {
  if (level === "overdue" || level === "over") return theme.coral;
  if (level === "soon" || level === "warn") return theme.amber;
  return theme.emerald;
}
function bgForLevel(theme, level) {
  if (level === "overdue" || level === "over") return theme.coralBg;
  if (level === "soon" || level === "warn") return theme.amberBg;
  return theme.emeraldBg;
}

function addSymbol(stack, name, size, color) {
  const sym = SFSymbol.named(name) || SFSymbol.named("circle.fill");
  sym.applyFont(Font.semiboldSystemFont(size));
  const img = stack.addImage(sym.image);
  img.imageSize = new Size(size, size);
  img.tintColor = color;
  if (typeof img.centerAlignImage === "function") img.centerAlignImage();
  return img;
}

function addPill(parent, text, textColor, bgColor, fontSize = 9.5) {
  const p = parent.addStack();
  p.layoutHorizontally();
  p.centerAlignContent();
  p.backgroundColor = bgColor;
  p.cornerRadius = 7;
  p.setPadding(2.5, 6.5, 2.5, 6.5);
  const t = p.addText(text);
  t.font = Font.semiboldRoundedSystemFont(fontSize);
  t.textColor = textColor;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.8;
  return p;
}

function drawRing(size, stroke, b, theme) {
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const cx = size / 2, cy = size / 2, r = (size - stroke - 4) / 2;
  const segs = 72, start = -Math.PI / 2;

  const track = new Path();
  for (let i = 0; i <= segs; i++) {
    const a = start + (i / segs) * Math.PI * 2;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    if (i === 0) track.move(new Point(x, y)); else track.addLine(new Point(x, y));
  }
  ctx.addPath(track);
  ctx.setStrokeColor(theme.ringTrack);
  ctx.setLineWidth(stroke);
  ctx.strokePath();

  const arcColor = colorForLevel(theme, b.paceStatus);
  const steps = Math.max(2, Math.round(segs * b.clampedSpend));
  const arc = new Path();
  let ex = cx, ey = cy - r;
  for (let i = 0; i <= steps; i++) {
    const a = start + (i / steps) * b.clampedSpend * Math.PI * 2;
    const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
    if (i === 0) arc.move(new Point(x, y)); else arc.addLine(new Point(x, y));
    ex = x; ey = y;
  }
  ctx.addPath(arc);
  ctx.setStrokeColor(arcColor);
  ctx.setLineWidth(stroke);
  ctx.strokePath();

  const cr = stroke / 2;
  ctx.setFillColor(arcColor);
  ctx.fillEllipse(new Rect(cx - cr, cy - r - cr, stroke, stroke));
  ctx.fillEllipse(new Rect(ex - cr, ey - cr, stroke, stroke));

  const pa = start + b.monthRatio * Math.PI * 2;
  const px = cx + r * Math.cos(pa), py = cy + r * Math.sin(pa);
  const mo = stroke * 0.95, mi = stroke * 0.52;
  ctx.setFillColor(theme.card);
  ctx.fillEllipse(new Rect(px - mo / 2, py - mo / 2, mo, mo));
  ctx.setFillColor(theme.textPrimary);
  ctx.fillEllipse(new Rect(px - mi / 2, py - mi / 2, mi, mi));

  ctx.setTextAlignedCenter();
  ctx.setTextColor(theme.textPrimary);
  const fs = size >= 52 ? 12 : 10.5;
  ctx.setFont(Font.boldRoundedSystemFont(fs));
  ctx.drawTextInRect(`%${Math.min(999, b.percentUsed)}`, new Rect(0, cy - fs * 0.65, size, fs + 6));
  return ctx.getImage();
}

function drawBar(w, h, ratio, fill, track) {
  const ctx = new DrawContext();
  ctx.size = new Size(w, h);
  ctx.opaque = false;
  ctx.respectScreenScale = true;
  const r = h / 2;
  const tp = new Path();
  tp.addRoundedRect(new Rect(0, 0, w, h), r, r);
  ctx.addPath(tp);
  ctx.setFillColor(track);
  ctx.fillPath();

  const fw = Math.max(h, Math.round(w * Math.max(0.04, Math.min(1, ratio))));
  const fp = new Path();
  fp.addRoundedRect(new Rect(0, 0, fw, h), r, r);
  ctx.addPath(fp);
  ctx.setFillColor(fill);
  ctx.fillPath();
  return ctx.getImage();
}

function styleCard(stack, theme, radius = 16, pv = 9, ph = 10) {
  stack.backgroundColor = theme.card;
  stack.cornerRadius = radius;
  stack.borderWidth = 1;
  stack.borderColor = theme.border;
  stack.setPadding(pv, ph, pv, ph);
  return stack;
}

function buildSubRow(parent, entry, cur, theme) {
  const { sub, billing } = entry;
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  const cTok = PALETTE.dark[sub.color] ? sub.color : "indigo";
  const box = row.addStack();
  box.backgroundColor = theme[`${cTok}Bg`] || theme.indigoBg;
  box.cornerRadius = 6;
  box.setPadding(3, 3, 3, 3);
  addSymbol(box, sub.symbol || "creditcard.fill", 9, theme[cTok] || theme.indigo);
  row.addSpacer(5);
  const name = row.addText(sub.name);
  name.font = Font.mediumSystemFont(10.5);
  name.textColor = theme.textPrimary;
  name.lineLimit = 1;
  row.addSpacer();
  const amt = row.addText(formatCurrency(sub.amount, cur, { short: true, omitUnit: cur === "Ft" }));
  amt.font = Font.semiboldRoundedSystemFont(9.5);
  amt.textColor = theme.textSecondary;
  amt.lineLimit = 1;
  row.addSpacer(4);
  const urgent = sub.isTrial || billing.daysLeft <= 2;
  addPill(row, sub.isTrial ? `D·${billing.label}` : billing.label, urgent ? theme.coral : billing.daysLeft <= 5 ? theme.amber : theme.textSecondary, urgent ? theme.coralBg : billing.daysLeft <= 5 ? theme.amberBg : theme.cardAlt, 9);
}

function buildTaskTile(parent, item, theme, w, h) {
  const { task, status } = item;
  const col = colorForLevel(theme, status.level);
  const compact = h <= 46;
  const bw = Math.max(60, w - 18);
  const tile = parent.addStack();
  tile.layoutVertically();
  tile.size = new Size(w, h);
  tile.backgroundColor = theme.cardAlt;
  tile.cornerRadius = 12;
  tile.borderWidth = 1;
  tile.borderColor = theme.border;
  tile.setPadding(compact ? 5 : 7, 9, compact ? 5 : 7, 9);
  const top = tile.addStack();
  top.layoutHorizontally();
  top.centerAlignContent();
  const ib = top.addStack();
  ib.backgroundColor = bgForLevel(theme, status.level);
  ib.cornerRadius = 6;
  ib.setPadding(3, 3, 3, 3);
  addSymbol(ib, task.symbol || "checkmark.circle.fill", compact ? 10 : 11, col);
  top.addSpacer();
  const st = top.addText(status.label);
  st.font = Font.semiboldRoundedSystemFont(compact ? 9 : 10);
  st.textColor = col;
  st.lineLimit = 1;
  st.minimumScaleFactor = 0.8;
  tile.addSpacer(compact ? 3 : 4);
  const nm = tile.addText(task.name);
  nm.font = Font.semiboldSystemFont(compact ? 11 : 12);
  nm.textColor = theme.textPrimary;
  nm.lineLimit = 1;
  nm.minimumScaleFactor = 0.8;
  tile.addSpacer(compact ? 3 : 4);
  const bEl = tile.addImage(drawBar(bw, compact ? 4 : 5, status.clampedRatio, col, theme.barTrack));
  bEl.imageSize = new Size(bw, compact ? 4 : 5);
}

function buildWidget(data, options = {}) {
  const now = options.now || new Date();
  const size = options.size || (typeof config !== "undefined" && config.widgetFamily) || "large";
  const parsed = parseWidgetParams(options.widgetParameter);
  const themeMode = parsed.themeOverride || data.settings?.theme || "auto";
  const theme = getThemeColors(themeMode);
  const cur = data.settings?.currency || "Ft";
  const b = getBudgetSummary(data, now);
  const m = getWidgetMetrics();

  const tasks = [...(data.tasks || [])].map((task) => ({ task, status: getTaskStatus(task, now) }))
    .sort((x, y) => {
      const rank = { overdue: 0, soon: 1, fresh: 2 };
      return rank[x.status.level] !== rank[y.status.level] ? rank[x.status.level] - rank[y.status.level] : y.status.ratio - x.status.ratio;
    });
  const subs = [...(data.subscriptions || [])].map((sub) => ({ sub, billing: getNextBillingInfo(sub, now) }))
    .sort((x, y) => x.billing.daysLeft - y.billing.daysLeft);

  const w = new ListWidget();
  if (PWA_URL) w.url = PWA_URL;
  w.refreshAfterDate = new Date(now.getTime() + 20 * 60 * 1000);

  if (size === "accessoryRectangular") {
    w.setPadding(4, 6, 4, 6);
    const top = w.addStack();
    top.layoutHorizontally();
    const t = top.addText("RADAR");
    t.font = Font.heavySystemFont(10);
    top.addSpacer();
    const d = top.addText(b.effectiveRemaining > 0 ? `${formatCurrency(b.dailyAllowance, cur, { short: true })}/gün` : "Aşım");
    d.font = Font.boldRoundedSystemFont(11);
    w.addSpacer(2);
    const trial = subs.find((s) => s.sub.isTrial && s.billing.daysLeft <= 5);
    const l2 = w.addText(trial ? `Deneme: ${trial.sub.name} (${trial.billing.label})` : tasks[0] ? `${tasks[0].task.name} · ${tasks[0].status.label}` : formatCurrency(b.spent, cur, { compact: true }));
    l2.font = Font.mediumSystemFont(10.5);
    l2.lineLimit = 1;
    return w;
  }

  const grad = new LinearGradient();
  grad.colors = [new Color(PALETTE[theme._dark ? "dark" : "light"].bgTop), new Color(PALETTE[theme._dark ? "dark" : "light"].bgBottom)];
  grad.locations = [0, 1];
  w.backgroundGradient = grad;
  w.setPadding(12, 12, 12, 12);

  const dailyColor = b.effectiveRemaining > 0 ? theme.emerald : theme.coral;
  const dailyBg = b.effectiveRemaining > 0 ? theme.emeraldBg : theme.coralBg;
  const dailyStr = b.effectiveRemaining > 0 ? `Günlük ${formatCurrency(b.dailyAllowance, cur, { short: true })}` : `Aşım ${formatCurrency(Math.abs(b.effectiveRemaining), cur, { short: true })}`;

  if (size === "small") {
    const top = w.addStack();
    top.layoutHorizontally();
    top.centerAlignContent();
    const rEl = top.addImage(drawRing(46, 5.5, b, theme));
    rEl.imageSize = new Size(46, 46);
    top.addSpacer(8);
    const rt = top.addStack();
    rt.layoutVertically();
    const sp = rt.addText(formatCurrency(b.spent, cur, { compact: true }));
    sp.font = Font.boldRoundedSystemFont(12.5);
    sp.textColor = theme.textPrimary;
    sp.lineLimit = 1;
    sp.minimumScaleFactor = 0.8;
    const dl = rt.addText(b.effectiveRemaining > 0 ? `${formatCurrency(b.dailyAllowance, cur, { short: true })}/g` : "Aşıldı");
    dl.font = Font.semiboldRoundedSystemFont(9.5);
    dl.textColor = dailyColor;
    dl.lineLimit = 1;
    w.addSpacer();
    const foot = styleCard(w.addStack(), theme, 12, 7, 9);
    foot.layoutVertically();
    const trial = subs.find((s) => s.sub.isTrial && s.billing.daysLeft <= 5);
    if (trial) buildSubRow(foot, trial, cur, theme);
    else if (tasks[0]) {
      const tn = foot.addText(tasks[0].task.name);
      tn.font = Font.semiboldSystemFont(11);
      tn.textColor = theme.textPrimary;
      tn.lineLimit = 1;
      const ts = foot.addText(tasks[0].status.label);
      ts.font = Font.semiboldRoundedSystemFont(9.5);
      ts.textColor = colorForLevel(theme, tasks[0].status.level);
    }
    return w;
  }

  if (size === "medium" && parsed.mode !== "tasks") {
    const row = w.addStack();
    row.layoutHorizontally();
    const lc = styleCard(row.addStack(), theme, 16, 9, 10);
    lc.layoutVertically();
    lc.size = new Size(m.medLeftW, m.medH);
    const lh = lc.addStack();
    lh.layoutHorizontally();
    lh.centerAlignContent();
    addSymbol(lh, "dot.radiowaves.left.and.right", 10, theme.indigo);
    lh.addSpacer(4);
    const lt = lh.addText("BÜTÇE");
    lt.font = Font.boldSystemFont(9.5);
    lt.textColor = theme.textSecondary;
    lh.addSpacer();
    addPill(lh, b.paceLabel, colorForLevel(theme, b.paceStatus), bgForLevel(theme, b.paceStatus), 8.5);
    lc.addSpacer(6);
    const rr = lc.addStack();
    rr.layoutHorizontally();
    rr.centerAlignContent();
    rr.addImage(drawRing(44, 5, b, theme)).imageSize = new Size(44, 44);
    rr.addSpacer(6);
    const rs = rr.addStack();
    rs.layoutVertically();
    const sv = rs.addText(formatCurrency(b.spent, cur, { compact: true }));
    sv.font = Font.boldRoundedSystemFont(12.5);
    sv.textColor = theme.textPrimary;
    sv.lineLimit = 1;
    sv.minimumScaleFactor = 0.8;
    const dv = rs.addText(b.effectiveRemaining > 0 ? `${formatCurrency(b.dailyAllowance, cur, { short: true })}/g` : "Aşım");
    dv.font = Font.semiboldRoundedSystemFont(9.5);
    dv.textColor = dailyColor;
    dv.lineLimit = 1;
    lc.addSpacer();
    const div = lc.addStack();
    div.backgroundColor = theme.divider;
    div.size = new Size(Math.max(40, m.medLeftW - 20), 1);
    lc.addSpacer(5);
    if (subs[0]) buildSubRow(lc, subs[0], cur, theme);

    row.addSpacer(8);
    const rc = styleCard(row.addStack(), theme, 16, 9, 10);
    rc.layoutVertically();
    rc.size = new Size(m.medRightW, m.medH);
    const rh = rc.addStack();
    rh.layoutHorizontally();
    const rt = rh.addText(parsed.mode === "budget" ? "YAKLAŞANLAR" : "EN SON NE ZAMAN?");
    rt.font = Font.boldSystemFont(9.5);
    rt.textColor = theme.textSecondary;
    rh.addSpacer();
    const dt = rh.addText(formatHeaderDate(now).split("·")[0].trim());
    dt.font = Font.mediumSystemFont(9);
    dt.textColor = theme.textMuted;
    rc.addSpacer(6);
    if (parsed.mode === "budget") {
      subs.slice(0, 3).forEach((s, i) => { buildSubRow(rc, s, cur, theme); if (i < 2) rc.addSpacer(6); });
    } else {
      tasks.slice(0, 3).forEach((item, i) => {
        const col = colorForLevel(theme, item.status.level);
        const tr = rc.addStack();
        tr.layoutVertically();
        const ln = tr.addStack();
        ln.layoutHorizontally();
        ln.centerAlignContent();
        addSymbol(ln, item.task.symbol || "checkmark.circle.fill", 10, col);
        ln.addSpacer(5);
        const nm = ln.addText(item.task.name);
        nm.font = Font.semiboldSystemFont(10.5);
        nm.textColor = theme.textPrimary;
        nm.lineLimit = 1;
        ln.addSpacer();
        const lb = ln.addText(item.status.label);
        lb.font = Font.semiboldRoundedSystemFont(9);
        lb.textColor = col;
        lb.lineLimit = 1;
        tr.addSpacer(3);
        tr.addImage(drawBar(m.medBarW, 4, item.status.clampedRatio, col, theme.barTrack)).imageSize = new Size(m.medBarW, 4);
        if (i < 2) rc.addSpacer(6);
      });
    }
    rc.addSpacer();
    return w;
  }

  // LARGE (or medium tasks)
  const isLarge = size !== "medium";
  if (isLarge) {
    const hdr = w.addStack();
    hdr.layoutHorizontally();
    hdr.centerAlignContent();
    addSymbol(hdr, "dot.radiowaves.left.and.right", 12, theme.indigo);
    hdr.addSpacer(5);
    const br = hdr.addText("RADAR");
    br.font = Font.heavySystemFont(11);
    br.textColor = theme.textPrimary;
    hdr.addSpacer(6);
    const dtx = hdr.addText(formatHeaderDate(now));
    dtx.font = Font.mediumSystemFont(11);
    dtx.textColor = theme.textSecondary;
    hdr.addSpacer();
    const soonTrial = subs.find((s) => s.sub.isTrial && s.billing.daysLeft <= 5);
    const overdueCount = tasks.filter((t) => t.status.level === "overdue").length;
    if (soonTrial) addPill(hdr, `Deneme · ${soonTrial.billing.label}`, theme.coral, theme.coralBg, 9.5);
    else if (overdueCount > 0) addPill(hdr, `${overdueCount} Geciken`, theme.coral, theme.coralBg, 9.5);
    else addPill(hdr, "Her Şey Yolunda", theme.emerald, theme.emeraldBg, 9.5);
    w.addSpacer(8);
  }

  if (parsed.mode === "tasks") {
    const tc = styleCard(w.addStack(), theme, 16, 9, 11);
    tc.layoutVertically();
    const th = tc.addStack();
    th.layoutHorizontally();
    const tt = th.addText("EN SON NE ZAMAN?");
    tt.font = Font.boldSystemFont(9.5);
    tt.textColor = theme.textSecondary;
    th.addSpacer();
    const ct = th.addText(`${tasks.length} takip`);
    ct.font = Font.mediumSystemFont(9.5);
    ct.textColor = theme.textMuted;
    tc.addSpacer(7);
    const slice = tasks.slice(0, isLarge ? 8 : 4);
    const thgt = isLarge ? 52 : 44;
    for (let i = 0; i < slice.length; i += 2) {
      const r = tc.addStack();
      r.layoutHorizontally();
      buildTaskTile(r, slice[i], theme, m.tileW, thgt);
      r.addSpacer(8);
      if (slice[i + 1]) buildTaskTile(r, slice[i + 1], theme, m.tileW, thgt); else r.addSpacer();
      if (i + 2 < slice.length) tc.addSpacer(isLarge ? 7 : 6);
    }
    return w;
  }

  // Top Bento Row (Large Combined)
  const topRow = w.addStack();
  topRow.layoutHorizontally();
  const bc = styleCard(topRow.addStack(), theme, 16, 9, 10);
  bc.layoutVertically();
  bc.size = new Size(m.halfW, m.largeTopH);
  const bh = bc.addStack();
  bh.layoutHorizontally();
  bh.centerAlignContent();
  const bt = bh.addText("BÜTÇE");
  bt.font = Font.boldSystemFont(9.5);
  bt.textColor = theme.textSecondary;
  bh.addSpacer();
  addPill(bh, b.paceLabel, colorForLevel(theme, b.paceStatus), bgForLevel(theme, b.paceStatus), 8.5);
  bc.addSpacer(7);
  const bb = bc.addStack();
  bb.layoutHorizontally();
  bb.centerAlignContent();
  bb.addImage(drawRing(50, 5.5, b, theme)).imageSize = new Size(50, 50);
  bb.addSpacer(7);
  const bs = bb.addStack();
  bs.layoutVertically();
  const sl = bs.addText(formatCurrency(b.spent, cur, { compact: true }));
  sl.font = Font.boldRoundedSystemFont(14);
  sl.textColor = theme.textPrimary;
  sl.lineLimit = 1;
  sl.minimumScaleFactor = 0.8;
  const ll = bs.addText(`/ ${formatCurrency(b.budget, cur, { compact: true })}`);
  ll.font = Font.mediumSystemFont(10);
  ll.textColor = theme.textSecondary;
  ll.lineLimit = 1;
  bc.addSpacer();
  addPill(bc, dailyStr, dailyColor, dailyBg, 9.5);

  topRow.addSpacer(8);
  const sc = styleCard(topRow.addStack(), theme, 16, 9, 10);
  sc.layoutVertically();
  sc.size = new Size(m.halfW, m.largeTopH);
  const sh = sc.addStack();
  sh.layoutHorizontally();
  const st = sh.addText("ABONELİKLER");
  st.font = Font.boldSystemFont(9.5);
  st.textColor = theme.textSecondary;
  sh.addSpacer();
  const sto = sh.addText(`${formatCurrency(b.subsMonthly, cur, { short: true })}/ay`);
  sto.font = Font.semiboldRoundedSystemFont(9.5);
  sto.textColor = theme.indigo;
  sto.lineLimit = 1;
  sc.addSpacer(7);
  subs.slice(0, 3).forEach((s, i) => { buildSubRow(sc, s, cur, theme); if (i < 2) sc.addSpacer(5); });
  sc.addSpacer();

  w.addSpacer(8);
  const tc = styleCard(w.addStack(), theme, 16, 9, 11);
  tc.layoutVertically();
  const th = tc.addStack();
  th.layoutHorizontally();
  const tt = th.addText("EN SON NE ZAMAN?");
  tt.font = Font.boldSystemFont(9.5);
  tt.textColor = theme.textSecondary;
  th.addSpacer();
  const ts = th.addText(`${tasks.length} takip`);
  ts.font = Font.mediumSystemFont(9.5);
  ts.textColor = theme.textMuted;
  tc.addSpacer(7);
  const top4 = tasks.slice(0, 4);
  if (top4[0]) {
    const r1 = tc.addStack();
    r1.layoutHorizontally();
    buildTaskTile(r1, top4[0], theme, m.tileW, m.tileH);
    r1.addSpacer(8);
    if (top4[1]) buildTaskTile(r1, top4[1], theme, m.tileW, m.tileH); else r1.addSpacer();
  }
  if (top4[2]) {
    tc.addSpacer(7);
    const r2 = tc.addStack();
    r2.layoutHorizontally();
    buildTaskTile(r2, top4[2], theme, m.tileW, m.tileH);
    r2.addSpacer(8);
    if (top4[3]) buildTaskTile(r2, top4[3], theme, m.tileW, m.tileH); else r2.addSpacer();
  }
  return w;
}

async function main() {
  const now = new Date();
  const { data } = await fetchLiveData(now);
  const widget = buildWidget(data, {
    now,
    size: typeof config !== "undefined" ? config.widgetFamily || "large" : "large",
    widgetParameter: typeof args !== "undefined" ? args.widgetParameter : "",
  });
  if (typeof config !== "undefined" && config.runsInWidget) {
    Script.setWidget(widget);
  } else {
    await widget.presentLarge();
  }
}

if (IS_TEST_HARNESS) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { isDarkMode, getWidgetMetrics, formatCurrency, getBudgetSummary, parseGistResponse, createDemoData, buildWidget };
  }
} else {
  (async () => {
    try {
      await main();
    } catch (err) {
      const fb = new ListWidget();
      fb.backgroundColor = new Color("#171F2E");
      const t = fb.addText("Yaşam Radarı: " + (err.message || err));
      t.textColor = new Color("#F43F5E");
      t.font = Font.systemFont(11);
      if (typeof config !== "undefined" && config.runsInWidget) Script.setWidget(fb);
    }
    Script.complete();
  })();
}
