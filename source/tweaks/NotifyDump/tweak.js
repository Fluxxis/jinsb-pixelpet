// NotifyDump 1.1 for 34306/jinsb (iOS 27)
// Read-only dump of notification glass classes and live lock-screen / banner views.
// No hooks, no layout walks from JS, no visual changes.

const VERSION = "1.1";
const CLASS_NAMES = [
  "UIGlassEffect",
  "UIGlassContainerEffect",
  "_UIViewGlass",
  "UIVisualEffectView",
  "UIBlurEffect",
  "UIView",
  "PLPlatterView",
  "NCPlatterView",
  "PLTitledPlatterView",
  "PLExpandedPlatterView",
  "NCNotificationShortLookView",
  "NCNotificationLongLookView",
  "NCNotificationViewControllerView",
  "NCNotificationContentView",
  "NCNotificationListCell",
  "NCNotificationListView",
  "NCNotificationStructuredListViewController",
  "NCNotificationCombinedListViewController",
  "CSCoverSheetViewController",
  "CSCoverSheetView",
  "CSCombinedListViewController",
  "SBCoverSheetWindow",
  "SBNotificationBannerDestination",
  "MTMaterialView",
  "MTPlatterView"
];
const VIEW_ROOTS = [
  "NCNotificationShortLookView",
  "NCNotificationLongLookView",
  "NCPlatterView",
  "PLPlatterView",
  "NCNotificationListCell"
];
const KNOWN_SELS = [
  "_shouldConfigureGlass",
  "_configureGlassIfNecessary",
  "_shouldAllowGlassCoverSheet",
  "_wantsAutomaticGlass",
  "_glassEffect",
  "_setGlassEffect:",
  "_glassContainerEffect",
  "_setGlassContainerEffect:",
  "_background",
  "_setBackground:",
  "nc_configureGlassWithGlassConfiguration:",
  "backgroundView",
  "backgroundMaterialView",
  "materialRecipe"
];
const VIEW_SELS = [
  "_glassEffect",
  "_glassContainerEffect",
  "_background",
  "backgroundView",
  "backgroundMaterialView",
  "effect",
  "_shouldConfigureGlass",
  "_wantsAutomaticGlass",
  "materialRecipe",
  "isBackgroundBlurred"
];
const METHOD_FILTER = /glass|Glass|material|Material|blur|Blur|platter|Platter|background|Background|recipe|Recipe|visual|Visual/;
const MAX_DUMPS = 30;
const MAX_ROOTS = 8;
const MAX_SUBVIEWS = 12;

let active = true;
let started = false;
let stopWatch = null;
let dumpedViews = new Set();
let lastCount = {};
let emptyLogged = false;

function say(...a) { log("[NotifyDump]", ...a); }
function attempt(what, fn, otherwise) {
  try { return fn(); } catch (e) { say(what, String(e)); return otherwise; }
}
function cname(o) {
  if (!o) return "nil";
  try { return String(o.call("class")); } catch (e) { return "?"; }
}
function asList(obj) {
  if (!obj) return [];
  if (Array.isArray(obj)) return obj;
  try {
    if (typeof obj.count === "function") {
      const n = Number(obj.count()), out = [];
      for (let i = 0; i < n; i++) out.push(obj.objectAtIndex_(i));
      return out;
    }
  } catch (e) {}
  return [];
}
function has(o, sel) {
  return attempt("has " + sel, () => !!(o && o.respondsToSelector_(sel)), false);
}
function short(v) {
  if (v == null) return "nil";
  if (typeof v === "boolean" || typeof v === "number" || typeof v === "string") return String(v);
  const n = cname(v);
  if (n && n !== "?" && n !== "nil") {
    try { if (has(v, "style")) return n + "(style=" + v.style() + ")"; } catch (e) {}
    return n;
  }
  try { return String(v).slice(0, 120); } catch (e) { return "?"; }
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
function dumpMethods(name) {
  const c = cls(name);
  if (!c) { say("class", name, "missing"); return; }
  say("class", name, "yes");
  const hits = [];
  for (const sel of KNOWN_SELS) {
    try { if (c.instancesRespondToSelector_(sel)) hits.push(sel); } catch (e) {}
  }
  if (hits.length) say("sels", name, hits.join(" "));
  try {
    const desc = String(c._shortMethodDescription());
    const lines = desc.split("\n").map(s => s.trim()).filter(s => METHOD_FILTER.test(s)).slice(0, 40);
    if (lines.length) say("methods", name, lines.join(" | "));
  } catch (e) {
    say("methods", name, "unavailable");
  }
}
function dumpView(view, depth, tag) {
  if (!view || depth > 2) return;
  const bits = [tag, cname(view), "frame=" + frameOf(view)];
  try { bits.push("hidden=" + !!view.isHidden()); } catch (e) {}
  try { bits.push("alpha=" + Number(view.alpha()).toFixed(2)); } catch (e) {}
  for (const sel of VIEW_SELS) {
    if (!has(view, sel)) continue;
    bits.push(sel + "=" + short(attempt(sel, () => view.call(sel), null)));
  }
  say(bits.join(" "));
  if (depth === 0) say("chain", chain(view));
  const subs = asList(attempt("subviews", () => view.subviews(), []));
  const limit = Math.min(subs.length, MAX_SUBVIEWS);
  for (let i = 0; i < limit; i++) dumpView(subs[i], depth + 1, tag + "." + i);
  if (subs.length > limit) say(tag, "subviews", subs.length, "truncated");
}
function dumpClasses() {
  try { say("device", device.model, device.system, device.width + "x" + device.height); }
  catch (e) { say("device unavailable"); }
  for (const name of CLASS_NAMES) dumpMethods(name);
}
function viewKey(view) {
  try { return String(view); } catch (e) { return cname(view) + " " + frameOf(view); }
}
function scanViews() {
  if (!active || !pref("watch")) return;
  let foundNew = 0;
  for (const name of VIEW_ROOTS) {
    if (!cls(name)) continue;
    const list = attempt("views " + name, () => views(name), []) || [];
    if (lastCount[name] !== list.length) {
      lastCount[name] = list.length;
      say("count", name, list.length);
    }
    for (const view of list) {
      if (foundNew >= MAX_ROOTS) break;
      const key = viewKey(view);
      if (dumpedViews.has(key)) continue;
      if (dumpedViews.size >= MAX_DUMPS) {
        say("dump limit reached");
        stopWatching();
        return;
      }
      dumpedViews.add(key);
      foundNew++;
      say("---- view", name, dumpedViews.size, "----");
      dumpView(view, 0, name);
    }
  }
  if (!foundNew && dumpedViews.size === 0 && !emptyLogged) {
    emptyLogged = true;
    say("no notification views yet; lock the phone or open Notification Center, then open Log");
  }
  if (dumpedViews.size > 0 && foundNew === 0) {
    say("dump complete, watch stopped");
    stopWatching();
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
  stopWatch = every(5, scanViews);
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
  lastCount = {};
  emptyLogged = false;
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
    dumpClasses();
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
