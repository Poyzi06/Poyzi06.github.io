// JavaScriptCore (jsc) test runner for LifeRadar.js
// Run with: /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc test_logic.js

function assertEqual(actual, expected, msg = "") {
  if (actual !== expected) {
    throw new Error(`assertEqual failed: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}. ${msg}`);
  }
}

function assertDeepEqual(actual, expected, msg = "") {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) {
    throw new Error(`assertDeepEqual failed: expected ${b}, got ${a}. ${msg}`);
  }
}

function assertOk(val, msg = "") {
  if (!val) {
    throw new Error(`assertOk failed: ${msg}`);
  }
}

// ============================================================================
// Mock Scriptable Global APIs before loading LifeRadar.js
// ============================================================================

class MockColor {
  constructor(hex) {
    this.hex = hex;
  }
  static dynamic(light, dark) {
    return { dynamic: true, light, dark };
  }
}

class MockSize {
  constructor(width, height) {
    this.width = width;
    this.height = height;
  }
}

class MockPoint {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }
}

class MockRect {
  constructor(x, y, width, height) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
  }
}

class MockPath {
  constructor() {
    this.ops = [];
  }
  move(pt) {
    this.ops.push(["move", pt]);
  }
  addLine(pt) {
    this.ops.push(["line", pt]);
  }
  addRoundedRect(rect, rx, ry) {
    this.ops.push(["roundedRect", rect, rx, ry]);
  }
}

class MockDrawContext {
  constructor() {
    this.size = new MockSize(0, 0);
    this.opaque = true;
    this.respectScreenScale = false;
    this.commands = [];
  }
  addPath(path) {
    this.commands.push(["addPath", path.ops.length]);
  }
  setStrokeColor(c) {
    this.commands.push(["strokeColor", c]);
  }
  setFillColor(c) {
    this.commands.push(["fillColor", c]);
  }
  setLineWidth(w) {
    this.commands.push(["lineWidth", w]);
  }
  strokePath() {
    this.commands.push(["strokePath"]);
  }
  fillPath() {
    this.commands.push(["fillPath"]);
  }
  fillEllipse(rect) {
    this.commands.push(["fillEllipse", rect]);
  }
  setTextAlignedCenter() {}
  setTextColor() {}
  setFont() {}
  drawTextInRect(text, rect) {
    this.commands.push(["drawText", text, rect]);
  }
  getImage() {
    return { kind: "mockImage", size: this.size, commands: this.commands };
  }
}

class MockStack {
  constructor(type = "stack") {
    this.type = type;
    this.children = [];
  }
  layoutHorizontally() {
    this.layout = "h";
  }
  layoutVertically() {
    this.layout = "v";
  }
  centerAlignContent() {}
  setPadding() {}
  addSpacer(len = null) {
    this.children.push({ type: "spacer", len });
  }
  addStack() {
    const s = new MockStack("stack");
    this.children.push(s);
    return s;
  }
  addText(text) {
    const t = { type: "text", text, minimumScaleFactor: 1 };
    this.children.push(t);
    return t;
  }
  addImage(image) {
    const im = {
      type: "image",
      image,
      centered: false,
      centerAlignImage() {
        this.centered = true;
      },
    };
    this.children.push(im);
    return im;
  }
}

class MockListWidget extends MockStack {
  constructor() {
    super("ListWidget");
  }
}

const MockFont = {
  systemFont: (s) => ({ font: "system", s }),
  mediumSystemFont: (s) => ({ font: "medium", s }),
  semiboldSystemFont: (s) => ({ font: "semibold", s }),
  boldSystemFont: (s) => ({ font: "bold", s }),
  heavySystemFont: (s) => ({ font: "heavy", s }),
  regularRoundedSystemFont: (s) => ({ font: "roundedRegular", s }),
  mediumRoundedSystemFont: (s) => ({ font: "roundedMedium", s }),
  semiboldRoundedSystemFont: (s) => ({ font: "roundedSemibold", s }),
  boldRoundedSystemFont: (s) => ({ font: "roundedBold", s }),
};

const MockSFSymbol = {
  named(name) {
    return {
      name,
      applyFont() {},
      image: { kind: "sfSymbol", name },
    };
  },
};

let mockDarkAppearance = true;
globalThis.Device = {
  isUsingDarkAppearance: () => mockDarkAppearance,
  screenSize: () => new MockSize(390, 844),
};
globalThis.URLScheme = {
  forRunningScript: () => "scriptable:///run/LifeRadar",
};
globalThis.Color = MockColor;
globalThis.Size = MockSize;
globalThis.Point = MockPoint;
globalThis.Rect = MockRect;
globalThis.Path = MockPath;
globalThis.DrawContext = MockDrawContext;
globalThis.ListWidget = MockListWidget;
globalThis.LinearGradient = class LinearGradient {};
globalThis.Font = MockFont;
globalThis.SFSymbol = MockSFSymbol;
globalThis.Script = { name: () => "LifeRadar" };
globalThis.__LIFE_RADAR_TEST__ = true;

load("/Users/pozi06/.gemini/antigravity/scratch/iphone-life-radar-widget/LifeRadar.js");

// ============================================================================
// Helpers for inspecting rendered widget trees
// ============================================================================

function walkWidget(node, visitor) {
  visitor(node);
  if (Array.isArray(node.children)) {
    for (const ch of node.children) {
      walkWidget(ch, visitor);
    }
  }
}

// ============================================================================
// Unit Tests
// ============================================================================

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  print("✓ " + name);
}

test("isDarkMode & concrete theme colors respect Device.isUsingDarkAppearance", () => {
  mockDarkAppearance = true;
  assertEqual(isDarkMode("auto"), true);
  assertEqual(isDarkMode("light"), false);
  mockDarkAppearance = false;
  assertEqual(isDarkMode("auto"), false);
  assertEqual(isDarkMode("dark"), true);
  mockDarkAppearance = true;
});

test("getWidgetMetrics computes responsive non-zero card dimensions", () => {
  const m = getWidgetMetrics();
  assertOk(m.halfW >= 140, "halfW too small");
  assertOk(m.largeTopH === 124, "largeTopH expected 124");
  assertOk(m.medLeftW > 0 && m.medRightW > m.medLeftW, "med split invalid");
});

test("parseWidgetParams handles modes and theme overrides", () => {
  assertDeepEqual(parseWidgetParams(""), { mode: "combined", themeOverride: null });
  assertDeepEqual(parseWidgetParams("tasks"), { mode: "tasks", themeOverride: null });
  assertDeepEqual(parseWidgetParams("budget dark"), { mode: "budget", themeOverride: "dark" });
  assertDeepEqual(parseWidgetParams("görev, açık"), { mode: "tasks", themeOverride: "light" });
  assertDeepEqual(parseWidgetParams("LIGHT"), { mode: "combined", themeOverride: "light" });
});

test("getDaysInMonth handles leap years and short months", () => {
  assertEqual(getDaysInMonth(2026, 1), 28);
  assertEqual(getDaysInMonth(2024, 1), 29);
  assertEqual(getDaysInMonth(2026, 3), 30);
  assertEqual(getDaysInMonth(2026, 11), 31);
});

test("getNextBillingInfo clamps billingDay 31 in February and April", () => {
  const febNow = new Date(2026, 1, 10);
  const sub31 = { billingDay: 31, cycle: "monthly" };
  const infoFeb = getNextBillingInfo(sub31, febNow);
  assertEqual(infoFeb.nextDate.getFullYear(), 2026);
  assertEqual(infoFeb.nextDate.getMonth(), 1);
  assertEqual(infoFeb.nextDate.getDate(), 28);
  assertEqual(infoFeb.daysLeft, 18);
  assertEqual(infoFeb.label, "18g");

  const leapFebNow = new Date(2024, 1, 28);
  const infoLeap = getNextBillingInfo(sub31, leapFebNow);
  assertEqual(infoLeap.nextDate.getDate(), 29);
  assertEqual(infoLeap.daysLeft, 1);
  assertEqual(infoLeap.label, "Yarın");

  const aprNow = new Date(2026, 3, 15);
  const infoApr = getNextBillingInfo(sub31, aprNow);
  assertEqual(infoApr.nextDate.getMonth(), 3);
  assertEqual(infoApr.nextDate.getDate(), 30);

  const sameDay = getNextBillingInfo({ billingDay: 18, cycle: "monthly" }, new Date(2026, 11, 18));
  assertEqual(sameDay.daysLeft, 0);
  assertEqual(sameDay.label, "Bugün");

  const pastDay = getNextBillingInfo({ billingDay: 5, cycle: "monthly" }, new Date(2026, 11, 18));
  assertEqual(pastDay.nextDate.getFullYear(), 2027);
  assertEqual(pastDay.nextDate.getMonth(), 0);
  assertEqual(pastDay.nextDate.getDate(), 5);
  assertEqual(pastDay.daysLeft, 18);
});

test("getNextBillingInfo supports yearly cycle", () => {
  const now = new Date(2026, 11, 18);
  const yearlyPast = getNextBillingInfo(
    { billingDay: 10, billingMonth: 3, cycle: "yearly" },
    now
  );
  assertEqual(yearlyPast.nextDate.getFullYear(), 2027);
  assertEqual(yearlyPast.nextDate.getMonth(), 2);
  assertEqual(yearlyPast.nextDate.getDate(), 10);
});

test("getTaskStatus computes fresh, soon, and overdue levels accurately", () => {
  const now = new Date(2026, 11, 18);
  const fresh = getTaskStatus({ intervalDays: 10, lastDone: "2026-12-18" }, now);
  assertEqual(fresh.level, "fresh");
  assertEqual(fresh.label, "Bugün");

  const yesterday = getTaskStatus({ intervalDays: 10, lastDone: "2026-12-17" }, now);
  assertEqual(yesterday.level, "fresh");
  assertEqual(yesterday.label, "Dün");

  const soon = getTaskStatus({ intervalDays: 10, lastDone: "2026-12-11" }, now);
  assertEqual(soon.level, "soon");
  assertEqual(soon.label, "7g önce");

  const dueToday = getTaskStatus({ intervalDays: 4, lastDone: "2026-12-14" }, now);
  assertEqual(dueToday.level, "overdue");
  assertEqual(dueToday.label, "Bugün vakti");

  const overdue = getTaskStatus({ intervalDays: 4, lastDone: "2026-12-12" }, now);
  assertEqual(overdue.level, "overdue");
  assertEqual(overdue.label, "2g gecikti");
});

test("getTaskStats & recordTaskCompletion track completion history and average cycle", () => {
  const task = {
    id: "t1",
    name: "Bitki",
    intervalDays: 4,
    lastDone: "2026-12-15",
    history: [
      { date: "2026-12-05", note: "" },
      { date: "2026-12-10", note: "Gübre" },
      { date: "2026-12-15", note: "" },
    ],
  };
  let stats = getTaskStats(task);
  assertEqual(stats.count, 3);
  assertEqual(stats.avgIntervalDays, 5);

  recordTaskCompletion(task, new Date(2026, 11, 18), "Sulandı");
  assertEqual(task.lastDone, "2026-12-18");
  stats = getTaskStats(task);
  assertEqual(stats.count, 4);
  assertEqual(stats.avgIntervalDays, 4);
  assertEqual(stats.recent[0].note, "Sulandı");
});

test("getBudgetSummary computes true safe-to-spend with upcoming bills & excludes trials", () => {
  const now = new Date(2026, 11, 18);
  const data = {
    settings: { monthlyBudget: 250000, includeUpcomingBills: true },
    expenses: [{ amount: 80000 }],
    subscriptions: [
      { amount: 2390, billingDay: 20, cycle: "monthly", isTrial: true },
      { amount: 16000, billingDay: 25, cycle: "monthly", isTrial: false },
      { amount: 120000, billingDay: 5, cycle: "yearly", billingMonth: 1, isTrial: false },
    ],
  };
  const withBills = getBudgetSummary(data, now);
  assertEqual(withBills.spent, 80000);
  assertEqual(withBills.upcomingBillsThisMonth, 16000);
  assertEqual(withBills.monthlyFixedSubs, 26000);
  assertEqual(withBills.effectiveRemaining, 154000);
  assertEqual(withBills.dailyAllowance, Math.floor(154000 / 14));

  data.settings.includeUpcomingBills = false;
  const withoutBills = getBudgetSummary(data, now);
  assertEqual(withoutBills.effectiveRemaining, 170000);
  assertEqual(withoutBills.dailyAllowance, Math.floor(170000 / 14));
});

test("rolloverMonthIfNeeded archives old month and resets expenses", () => {
  const data = {
    currentMonth: "2026-11",
    settings: { monthlyBudget: 250000 },
    expenses: [{ amount: 42000 }, { amount: 8000 }],
    history: [],
  };
  const changed = rolloverMonthIfNeeded(data, new Date(2026, 11, 1));
  assertEqual(changed, true);
  assertEqual(data.currentMonth, "2026-12");
  assertEqual(data.expenses.length, 0);
  assertEqual(data.history.length, 1);
  assertDeepEqual(data.history[0], { month: "2026-11", total: 50000, budget: 250000 });

  const notChanged = rolloverMonthIfNeeded(data, new Date(2026, 11, 18));
  assertEqual(notChanged, false);
});

test("formatCurrency formats HUF (Ft) full, compact, short, millions, and other currencies", () => {
  assertEqual(formatCurrency(78500, "Ft"), "78.500 Ft");
  assertEqual(formatCurrency(250000, "Ft", { compact: true }), "250k Ft");
  assertEqual(formatCurrency(78500, "Ft", { compact: true }), "78,5k Ft");
  assertEqual(formatCurrency(2190, "Ft", { compact: true }), "2.190 Ft");
  assertEqual(formatCurrency(2190, "Ft", { short: true }), "2,2k Ft");
  assertEqual(formatCurrency(2190, "Ft", { short: true, omitUnit: true }), "2,2k");
  assertEqual(formatCurrency(1250000, "Ft", { compact: true }), "1,25M Ft");
  assertEqual(formatCurrency(-350, "$"), "-$350");
  assertEqual(formatCurrency(12450, "₺"), "₺12.450");
  assertEqual(formatCurrency(890, "€"), "€890");
});

test("handleShortcutCommand handles expense, JSON, listTasks, done, and status", () => {
  const now = new Date(2026, 11, 18);
  const data = createDefaultData(now);
  let savedCount = 0;
  const mockSave = () => { savedCount++; };

  const expOut = handleShortcutCommand("expense|3500|Kahve", data, now, mockSave);
  assertOk(expOut.includes("3.500 Ft (Kahve) eklendi"), expOut);
  assertEqual(savedCount, 1);

  // Also test newer Scriptable Shortcuts Input Type: Text (plainTexts) with spaces & caps
  const extractedText = extractShortcutInput({ plainTexts: ["Expense | 2500 | Kahve"] });
  assertEqual(extractedText, "Expense | 2500 | Kahve");
  const spacedOut = handleShortcutCommand(extractedText, data, now, mockSave);
  assertOk(spacedOut.includes("2.500 Ft (Kahve) eklendi"), spacedOut);
  assertEqual(savedCount, 2);

  assertEqual(extractShortcutInput({ shortcutParameter: "status" }), "status");
  assertDeepEqual(extractShortcutInput({ shortcutParameter: { action: "status" } }), { action: "status" });
  assertEqual(extractShortcutInput({}), "");

  const jsonOut = handleShortcutCommand(JSON.stringify({ action: "expense", amount: 1500, note: "Su" }), data, now, mockSave);
  assertOk(jsonOut.includes("1.500 Ft (Su) eklendi"), jsonOut);
  assertEqual(savedCount, 3);

  const listOut = handleShortcutCommand("listTasks", data, now, mockSave);
  assertOk(listOut.includes("Bitkileri Sula (1g gecikti)"), listOut);

  const doneOut = handleShortcutCommand("done|Bitkileri Sula (1g gecikti)|Kış sulaması", data, now, mockSave);
  assertEqual(doneOut, "Bitkileri Sula bugün yapıldı ✓");
  assertEqual(savedCount, 4);
  const plant = data.tasks.find((t) => t.name === "Bitkileri Sula");
  assertEqual(plant.lastDone, "2026-12-18");
  assertEqual(plant.history[plant.history.length - 1].note, "Kış sulaması");

  const statusOut = handleShortcutCommand("status", data, now, mockSave);
  assertOk(statusOut.includes("Harcanan:"), statusOut);
});

test("buildWidget enforces explicit card sizes, non-zero divider, and valid SF Symbol sizing", () => {
  const now = new Date(2026, 11, 18);
  const data = createDefaultData(now);

  const cases = [
    { size: "large", widgetParameter: "" },
    { size: "large", widgetParameter: "tasks dark" },
    { size: "large", widgetParameter: "budget light" },
    { size: "medium", widgetParameter: "" },
    { size: "medium", widgetParameter: "tasks" },
    { size: "medium", widgetParameter: "budget" },
    { size: "small", widgetParameter: "dark" },
    { size: "small", widgetParameter: "light" },
    { size: "accessoryRectangular", widgetParameter: "" },
  ];

  for (const c of cases) {
    const widget = buildWidget(data, { now, ...c });
    assertEqual(widget.type, "ListWidget");
    assertOk(widget.children.length > 0, "Widget empty for " + JSON.stringify(c));
    if (c.size !== "accessoryRectangular") {
      assertOk(widget.backgroundGradient, "Missing background gradient");
    }

    walkWidget(widget, (node) => {
      if (node.type === "stack" && node.size) {
        assertOk(node.size.width > 0 && node.size.height > 0, "Collapsed stack size found");
      }
      if (node.type === "image" && node.image && node.image.kind === "sfSymbol") {
        assertOk(node.resizable !== false, "SF Symbol must not set resizable=false");
      }
    });
  }
});

print("\nAll " + passed + " tests passed.");
