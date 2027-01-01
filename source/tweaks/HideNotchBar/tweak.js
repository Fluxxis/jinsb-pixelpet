// Hide Notch Bar 1.3 for 34306/jinsb (iOS 27)
// Keeps Dynamic Island and the normal status icons.
// Hides the app plaque that sits at the top, above the Island:
// return-to-app breadcrumb, in-call / Telegram banner, recording banner.

const ISLAND = /SystemAperture|GainMap|Jindo|Aperture|MagiciansCurtain/i;
const KEEP = /Time|Clock|Date|Battery|Wifi|WiFi|Cellular|Signal|Carrier|Service|Quiet|Ringer|Focus|VPN|Alarm|Rotation|Bluetooth|Lock|Percent/i;
const PLAQUE = /Breadcrumb|ReturnTo|InCall|CallStatus|RecordingIndicator|ScreenRecording|Broadcast|Banner|StatusBarBanner|DoubleHeight/i;

let active = true;
let stopPoll = null;
const hidden = [];

function say(...a) { log("HideNotchBar:", ...a); }
function attempt(what, fn, otherwise) { try { return fn(); } catch (e) { say(what, e); return otherwise; } }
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
function className(obj) {
  try { return String(obj.call("class")); } catch (e) {}
  try { return String(obj); } catch (e) { return ""; }
}
function labelOf(view) {
  let s = "";
  try { s += " " + String(view.accessibilityLabel() || ""); } catch (e) {}
  try { s += " " + String(view.accessibilityIdentifier() || ""); } catch (e) {}
  try { s += " " + String(view.text() || ""); } catch (e) {}
  return s;
}
function frameOf(view) {
  try {
    if (view.convertRect_toView_) return view.convertRect_toView_(view.bounds(), null);
  } catch (e) {}
  try { return view.frame(); } catch (e) { return [0, 0, 0, 0]; }
}
function screenW() {
  try { return cls("UIScreen").mainScreen().bounds()[2]; } catch (e) { return device.width || 390; }
}

function setHidden(view, hide) {
  if (!view) return;
  try { view.setHidden_(hide ? 1 : 0); } catch (e) {}
  try { view.setAlpha_(hide ? 0 : 1); } catch (e) {}
}

function restoreIsland() {
  try {
    const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false));
    for (const w of wins) {
      if (ISLAND.test(className(w))) {
        setHidden(w, false);
        try { w.setAlpha_(1); } catch (e) {}
      }
    }
  } catch (e) {}
  for (const name of ["SBSystemApertureWindow", "SBSystemApertureContainerView", "_SBGainMapView", "_SBSystemApertureGainMapView"]) {
    for (const v of asList(attempt(name, () => views(name), []))) setHidden(v, false);
  }
}

function islandBox() {
  for (const name of ["SBSystemApertureContainerView", "SBSystemApertureWindow"]) {
    const list = asList(attempt(name, () => views(name), []));
    for (const v of list) {
      const f = frameOf(v);
      if (f[2] > 40 && f[3] > 16) return f;
    }
  }
  return null;
}

function hideView(view) {
  if (!view) return;
  setHidden(view, true);
  hidden.push(view);
}

function isIslandView(view) {
  let cur = view, n = 0;
  while (cur && n++ < 8) {
    if (ISLAND.test(className(cur))) return true;
    try { cur = cur.superview(); } catch (e) { break; }
  }
  return false;
}

function looksLikePlaque(view, island, width) {
  if (!view || isIslandView(view)) return false;
  const n = className(view);
  if (KEEP.test(n) || /StatusBar$|StatusBar_Wrapper|ForegroundView/.test(n)) return false;
  const blob = n + " " + labelOf(view);
  const f = frameOf(view);
  const x = f[0], y = f[1], w = f[2], h = f[3];
  if (w < 24 || h < 10 || w > width * 0.92) return false;
  if (y > 78) return false;

  if (PLAQUE.test(blob)) return true;
  if (/back to|вернуться|telegram|whatsapp|запись|recording|calling|звонок/i.test(blob)) return true;

  // App plaque above the Island: centered, short, sitting in the top strip.
  const cx = x + w / 2;
  const aboveIsland = !island || (y + h) <= (island[1] + 6) || y < island[1];
  if (aboveIsland && h <= 44 && w >= 70 && Math.abs(cx - width / 2) < width * 0.28) return true;
  return false;
}

function scan(root, island, width) {
  const todo = [[root, 0]];
  while (todo.length) {
    const [view, depth] = todo.shift();
    if (!view || depth > 6) continue;
    if (isIslandView(view)) continue;
    if (looksLikePlaque(view, island, width)) {
      hideView(view);
      continue;
    }
    if (depth < 6) {
      for (const s of asList(view.subviews())) todo.push([s, depth + 1]);
    }
  }
}

function apply(hide) {
  restoreIsland();
  if (!hide) {
    for (const v of hidden) setHidden(v, false);
    hidden.length = 0;
    return;
  }
  hidden.length = 0;
  const island = islandBox();
  const width = screenW();

  for (const name of [
    "UIStatusBarBreadcrumbItemView",
    "STUIStatusBarBreadcrumbItemView",
    "_UIStatusBarBreadcrumbItemView"
  ]) {
    for (const v of asList(attempt(name, () => views(name), []))) hideView(v);
  }

  for (const name of ["STUIStatusBar", "_UIStatusBar", "UIStatusBar_Modern"]) {
    for (const bar of asList(attempt(name, () => views(name), []))) scan(bar, island, width);
  }

  try {
    const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, true));
    for (const w of wins) {
      const n = className(w);
      if (ISLAND.test(n) || /StatusBar/.test(n)) continue;
      const f = frameOf(w);
      if (f[1] > 12 || f[3] > 90) continue;
      if (PLAQUE.test(n)) hideView(w);
      else scan(w, island, width);
    }
  } catch (e) {}
}

function start() {
  restoreIsland();
  apply(active);
  if (stopPoll) stopPoll();
  stopPoll = every(1.2, () => { if (active) apply(true); });
  say("1.3 ready: hiding app plaque above Dynamic Island");
}

onSwitch((on) => {
  active = !!on;
  apply(active);
  if (!active && stopPoll) { stopPoll(); stopPoll = null; }
  if (active) start();
});

try { start(); } catch (e) { say("start", e); }
