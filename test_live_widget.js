// JavaScriptCore (jsc) test runner for LifeRadarLiveWidget.js
function assertEqual(a, b, msg = "") {
  if (a !== b) throw new Error(`Expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}. ${msg}`);
}
function assertOk(v, msg = "") {
  if (!v) throw new Error(`Assertion failed: ${msg}`);
}

class MockColor { constructor(hex) { this.hex = hex; } }
class MockSize { constructor(w, h) { this.width = w; this.height = h; } }
class MockPoint { constructor(x, y) { this.x = x; this.y = y; } }
class MockRect { constructor(x, y, w, h) { this.x = x; this.y = y; this.width = w; this.height = h; } }
class MockPath {
  constructor() { this.ops = []; }
  move(p) { this.ops.push(["m", p]); }
  addLine(p) { this.ops.push(["l", p]); }
  addRoundedRect(r, rx, ry) { this.ops.push(["rr", r, rx, ry]); }
}
class MockDrawContext {
  constructor() { this.size = new MockSize(0, 0); }
  addPath() {} setStrokeColor() {} setFillColor() {} setLineWidth() {}
  strokePath() {} fillPath() {} fillEllipse() {}
  setTextAlignedCenter() {} setTextColor() {} setFont() {} drawTextInRect() {}
  getImage() { return { kind: "mockImg", size: this.size }; }
}
class MockStack {
  constructor(t = "stack") { this.type = t; this.children = []; }
  layoutHorizontally() {} layoutVertically() {} centerAlignContent() {} setPadding() {}
  addSpacer(n) { this.children.push({ type: "spacer", n }); }
  addStack() { const s = new MockStack(); this.children.push(s); return s; }
  addText(txt) { const t = { type: "text", text: txt, minimumScaleFactor: 1 }; this.children.push(t); return t; }
  addImage(im) { const x = { type: "image", image: im, centerAlignImage() {} }; this.children.push(x); return x; }
}
class MockListWidget extends MockStack { constructor() { super("ListWidget"); } }
const MockFont = {
  systemFont: (s) => ({ s }), mediumSystemFont: (s) => ({ s }), semiboldSystemFont: (s) => ({ s }),
  boldSystemFont: (s) => ({ s }), heavySystemFont: (s) => ({ s }),
  semiboldRoundedSystemFont: (s) => ({ s }), boldRoundedSystemFont: (s) => ({ s }),
};

let darkFlag = true;
globalThis.Device = { isUsingDarkAppearance: () => darkFlag, screenSize: () => new MockSize(390, 844) };
globalThis.Color = MockColor;
globalThis.Size = MockSize;
globalThis.Point = MockPoint;
globalThis.Rect = MockRect;
globalThis.Path = MockPath;
globalThis.DrawContext = MockDrawContext;
globalThis.ListWidget = MockListWidget;
globalThis.LinearGradient = class {};
globalThis.Font = MockFont;
globalThis.SFSymbol = { named: (n) => ({ applyFont() {}, image: { kind: "sfSymbol", n } }) };
globalThis.__LIVE_WIDGET_TEST__ = true;

load("/Users/pozi06/.gemini/antigravity/scratch/iphone-life-radar-widget/LifeRadarLiveWidget.js");

function walk(node, fn) {
  fn(node);
  if (Array.isArray(node.children)) node.children.forEach((c) => walk(c, fn));
}

let passed = 0;
function test(name, fn) { fn(); passed++; print("✓ " + name); }

test("isDarkMode resolves auto via Device.isUsingDarkAppearance", () => {
  darkFlag = true; assertEqual(isDarkMode("auto"), true);
  darkFlag = false; assertEqual(isDarkMode("auto"), false);
  assertEqual(isDarkMode("dark"), true);
  assertEqual(isDarkMode("light"), false);
  darkFlag = true;
});

test("formatCurrency handles HUF Ft compact and short formats", () => {
  assertEqual(formatCurrency(78500, "Ft"), "78.500 Ft");
  assertEqual(formatCurrency(78500, "Ft", { compact: true }), "78,5k Ft");
  assertEqual(formatCurrency(250000, "Ft", { compact: true }), "250k Ft");
  assertEqual(formatCurrency(2190, "Ft", { short: true, omitUnit: true }), "2,2k");
  assertEqual(formatCurrency(1250000, "Ft", { compact: true }), "1,25M Ft");
});

test("parseGistResponse extracts valid life-radar-data.json payload", () => {
  const sample = { files: { "life-radar-data.json": { content: JSON.stringify({ settings: { currency: "Ft" }, tasks: [] }) } } };
  const parsed = parseGistResponse(sample);
  assertOk(parsed && parsed.settings.currency === "Ft", "Failed to parse Gist payload");
  assertEqual(parseGistResponse({}), null);
});

test("buildWidget renders all 4 families cleanly without collapsed stacks or resizable=false", () => {
  const now = new Date(2026, 11, 21);
  const data = createDemoData(now);
  const cases = [
    { size: "large", widgetParameter: "" },
    { size: "large", widgetParameter: "tasks dark" },
    { size: "medium", widgetParameter: "" },
    { size: "medium", widgetParameter: "budget light" },
    { size: "medium", widgetParameter: "tasks" },
    { size: "small", widgetParameter: "dark" },
    { size: "accessoryRectangular", widgetParameter: "" },
  ];
  for (const c of cases) {
    const w = buildWidget(data, { now, ...c });
    assertEqual(w.type, "ListWidget");
    assertOk(w.children.length > 0, "Empty widget for " + JSON.stringify(c));
    walk(w, (node) => {
      if (node.type === "stack" && node.size) {
        assertOk(node.size.width > 0 && node.size.height > 0, "Collapsed stack");
      }
      if (node.type === "image" && node.image && node.image.kind === "sfSymbol") {
        assertOk(node.resizable !== false, "SF Symbol must not set resizable=false");
      }
    });
  }
});

print("\nAll " + passed + " live widget tests passed.");
