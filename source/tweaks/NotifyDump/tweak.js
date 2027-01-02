// GlassDump 1.7 for 34306/jinsb (iOS 27)
// Read-only dump of Liquid Glass on the current SpringBoard screen.
// No hooks, no visual changes. Walks only known glass hosts, not the whole tree.

const VERSION = "1.7";
const CLASS_NAMES = [
  "UIGlassEffect",
  "UIGlassContainerEffect",
  "_UIViewGlass",
  "UIVisualEffectView",
  "UIView",
  "NCGlassGroupView",
  "NCPlatterView",
  "PLPlatterView",
  "PLPlatterCustomContentView",
  "NCNotificationShortLookView",
  "CSCoverSheetView",
  "CSCoverSheetViewController",
  "CSCoverSheetSDFView",
  "CSQuickActionsView",
  "CSQuickActionsButton",
  "CSQuickActionImageGlyphView",
  "CSProminentButtonControl",
  "CSProminentButtonsView",
  "CSCoverSheetButton",
  "UICoverSheetButton",
  "NCNotificationListClearButton",
  "NCNotificationClearAllView",
  "NCMaterialButton",
  "NCNotificationListCoalescingControlsView",
  "NCNotificationListCountIndicatorButton",
  "NCSymbolButton",
  "NCInsetGroupedButton",
  "NCNotificationAppSectionListHeaderOptionsButton",
  "NCToggleControl",
  "NCToggleControlPair",
  "SBDockView",
  "SBFolderBackgroundView",
  "SBHLibraryPodBackgroundView",
  "SBHSearchPillView",
  "SBIconListPageControl",
  "CCUIContentModuleContainerView",
  "CCUIContentModuleContentContainerView",
  "CCUIMainViewController",
  "MTMaterialView",
  "SBSwitcherWindow",
  "SBHomeScreenWindow"
];
const SCAN_CLASSES = [
  "CSQuickActionImageGlyphView",
  "CSQuickActionsButton",
  "CSProminentButtonControl",
  "CSQuickActionsView",
  "CSProminentButtonsView",
  "NCNotificationListCoalescingControlsView",
  "NCNotificationListCountIndicatorButton",
  "NCSymbolButton",
  "NCInsetGroupedButton",
  "NCNotificationAppSectionListHeaderOptionsButton",
  "NCToggleControl",
  "NCToggleControlPair",
  "NCNotificationListClearButton",
  "NCNotificationClearAllView",
  "NCMaterialButton",
  "UIVisualEffectView",
  "MTMaterialView",
  "NCGlassGroupView",
  "NCPlatterView",
  "PLPlatterView",
  "PLPlatterCustomContentView",
  "NCNotificationShortLookView",
  "CSCoverSheetView",
  "CSCoverSheetSDFView",
  "CSCoverSheetButton",
  "UICoverSheetButton",
  "SBDockView",
  "SBFloatingDockPlatterView",
  "SBFolderBackgroundView",
  "SBFolderIconImageView",
  "SBHLibraryPodBackgroundView",
  "SBHLibraryCategoryPodBackgroundView",
  "SBHSearchPillView",
  "SBHSearchTextField",
  "CCUIContentModuleContainerView",
  "CCUIContentModuleContentContainerView",
  "CCUIModularControlCenterOverlayViewController",
  "_UILiquidLensView",
  "_UIGlassView",
  "_UISliderGlassVisualElement"
];
const KNOWN_SELS = [
  "_glassEffect",
  "_setGlassEffect:",
  "_glassContainerEffect",
  "_setGlassContainerEffect:",
  "_background",
  "_setBackground:",
  "nc_configureGlassWithGlassConfiguration:",
  "_shouldConfigureGlass",
  "_configureGlassIfNecessary"
];
const VIEW_SELS = [
  "_glassEffect",
  "_glassContainerEffect",
  "_background",
  "effect",
  "backgroundView",
  "backgroundMaterialView",
  "_backgroundEffectView",
  "tintColor",
  "glyphView",
  "usesGlassMaterial"
];
const MAX_DUMPS = 40;
const MAX_PER_CLASS = 8;
const GLASS_CLASSES = /^(UIGlassEffect|UIGlassContainerEffect|_UIViewGlass|NCGlassGroupView|CSCoverSheetSDFView|_UILiquidLensView|_UIGlassView|_UISliderGlassVisualElement)$/;

let active = true;
let started = false;
let stopWatch = null;
let dumpedViews = new Set();
let lastContext = "";
let lastCounts = "";
let limitLogged = false;

function say(...a) { log("[GlassDump]", ...a); }
function attempt(what, fn, otherwise) {
  try { return fn(); } catch (e) { return otherwise; }
}
function cname(o) {
  if (!o) return "nil";
  try { return String(o.call("class")); } catch (e) { return "?"; }
}
function has(o, sel) {
  return attempt("has", () => !!(o && o.respondsToSelector_(sel)), false);
}
function short(v) {
  if (v == null) return "nil";
  if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") return String(v);
  const n = cname(v);
  if (n && n !== "?" && n !== "nil") {
    try { if (has(v, "style")) return n + "(style=" + v.style() + ")"; } catch (e) {}
    return n;
  }
  try { return String(v).slice(0, 80); } catch (e) { return "?"; }
}
function frameOf(view) {
  return attempt("frame", () => {
    const f = view.frame();
    return Array.isArray(f) ? f.map(x => Math.round(Number(x))).join(",") : String(f);
  }, "?");
}
function chain(view) {
  const out = [];
  let cur = view;
  for (let i = 0; i < 8 && cur; i++) {
    out.push(cname(cur));
    cur = attempt("superview", () => cur.superview(), null);
  }
  return out.join(" < ");
}
function glassName(v) {
  const n = cname(v);
  return n === "UIGlassEffect" || n === "UIGlassContainerEffect" || n === "_UIViewGlass";
}
function isGlassish(view) {
  if (!view) return false;
  try { if (glassName(view.call("_glassEffect"))) return true; } catch (e) {}
  try { if (glassName(view.call("_glassContainerEffect"))) return true; } catch (e) {}
  try { if (glassName(view.call("_background"))) return true; } catch (e) {}
  try { if (glassName(view.effect())) return true; } catch (e) {}
  try {
    const bg = view.call("_backgroundEffectView");
    if (bg) {
      try { if (glassName(bg.call("_glassEffect"))) return true; } catch (e) {}
      try { if (glassName(bg.call("_background"))) return true; } catch (e) {}
      try { if (glassName(bg.effect())) return true; } catch (e) {}
    }
  } catch (e) {}
  const name = cname(view);
  if (/QuickActions|QuickActionImageGlyph|ProminentButton|CoverSheetButton|CoalescingControls|CountIndicator|SymbolButton|InsetGroupedButton|HeaderOptionsButton|NCToggleControl/.test(name)) return true;
  return GLASS_CLASSES.test(name);
}
function alphaOf(view) {
  try {
    const n = Number(view.alpha());
    if (n >= 0 && n <= 1) return n.toFixed(2);
    return String(view.alpha());
  } catch (e) { return "?"; }
}
function dumpClasses() {
  try { say("device", device.model, device.system, device.width + "x" + device.height); }
  catch (e) { say("device unavailable"); }
  for (const name of CLASS_NAMES) {
    const c = cls(name);
    if (!c) { say("class", name, "missing"); continue; }
    const hits = [];
    for (const sel of KNOWN_SELS) {
      try { if (c.instancesRespondToSelector_(sel)) hits.push(sel); } catch (e) {}
    }
    say("class", name, "yes", hits.join(" "));
  }
}
function windowContext() {
  const names = [];
  try {
    const wins = cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, true);
    const n = wins && typeof wins.count === "function" ? Number(wins.count()) : 0;
    for (let i = 0; i < n && i < 16; i++) names.push(cname(wins.objectAtIndex_(i)));
  } catch (e) {
    try {
      const wins = cls("UIApplication").sharedApplication().windows();
      const list = Array.isArray(wins) ? wins : [];
      for (const w of list) names.push(cname(w));
    } catch (e2) {}
  }
  return names.join(",") || "unknown";
}
function dumpView(view, tag) {
  const bits = [tag, cname(view), "frame=" + frameOf(view)];
  try { bits.push("hidden=" + !!view.isHidden()); } catch (e) {}
  bits.push("alpha=" + alphaOf(view));
  for (const sel of VIEW_SELS) {
    if (!has(view, sel)) continue;
    bits.push(sel + "=" + short(attempt(sel, () => view.call(sel), null)));
  }
  say(bits.join(" "));
  say("chain", chain(view));
  if (/QuickActions|QuickActionImageGlyph|ProminentButton|CoverSheetButton|CoalescingControls|CountIndicator|SymbolButton|InsetGroupedButton|HeaderOptionsButton|NCToggleControl/.test(cname(view))) {
    dumpKids(view, 0);
  }
}
function dumpKids(view, depth) {
  if (!view || depth > 3) return;
  const kids = attempt("subviews", () => view.subviews(), []) || [];
  for (const kid of kids) {
    const kidBits = [depth ? "nest" : "child", cname(kid), "frame=" + frameOf(kid)];
    try { kidBits.push("hidden=" + !!kid.isHidden()); } catch (e) {}
    kidBits.push("alpha=" + alphaOf(kid));
    for (const sel of VIEW_SELS) {
      if (!has(kid, sel)) continue;
      kidBits.push(sel + "=" + short(attempt(sel, () => kid.call(sel), null)));
    }
    say(kidBits.join(" "));
    dumpKids(kid, depth + 1);
  }
}
function viewKey(view) {
  try { return String(view); } catch (e) { return cname(view) + " " + frameOf(view); }
}
function scanViews() {
  if (!active || !pref("watch")) return;
  const context = windowContext();
  if (context !== lastContext) {
    lastContext = context;
    say("screen", context);
  }
  const counts = [];
  let foundNew = 0;
  for (const name of SCAN_CLASSES) {
    if (!cls(name)) continue;
    const list = attempt("views " + name, () => views(name), []) || [];
    let glassCount = 0;
    let dumpedHere = 0;
    for (const view of list) {
      if (!isGlassish(view)) continue;
      glassCount++;
      if (dumpedHere >= MAX_PER_CLASS) continue;
      const key = viewKey(view);
      if (dumpedViews.has(key)) continue;
      if (dumpedViews.size >= MAX_DUMPS) {
        if (!limitLogged) {
          limitLogged = true;
          say("dump limit reached; open the next screen and turn Dump Again on");
        }
        return;
      }
      dumpedViews.add(key);
      dumpedHere++;
      foundNew++;
      say("----", name, dumpedViews.size, "----");
      dumpView(view, name);
    }
    if (glassCount) counts.push(name + "=" + glassCount);
  }
  const summary = counts.join(" ");
  if (summary !== lastCounts) {
    lastCounts = summary;
    say("glass", summary || "none on this screen");
  }
}
function stopWatching() {
  if (!stopWatch) return;
  try { stopWatch(); } catch (e) {}
  stopWatch = null;
}
function startWatch() {
  stopWatching();
  if (!active || !pref("watch")) return;
  scanViews();
  stopWatch = every(4, scanViews);
}
function boot() {
  if (started) return;
  started = true;
  say("ready", VERSION, "read-only");
  if (pref("classes")) dumpClasses();
  startWatch();
}
function resetDump() {
  dumpedViews = new Set();
  lastContext = "";
  lastCounts = "";
  limitLogged = false;
}

onSwitch(on => {
  active = !!on;
  if (!active) {
    started = false;
    stopWatching();
    say("off");
    return;
  }
  resetDump();
  boot();
});
onPrefs(() => {
  if (!active) return;
  if (pref("again")) {
    resetDump();
    if (pref("classes")) dumpClasses();
    scanViews();
  }
  startWatch();
});

if (!cls("UIApplication")) {
  say("waiting for SpringBoard");
  const stop = every(3, () => {
    if (!cls("UIApplication")) return;
    stop();
    boot();
  });
} else boot();
