// Hide Notch Bar 1.2 for 34306/jinsb (iOS 27)
// Does not hide the status bar or Dynamic Island.
// Only hides recording/streaming indicators and non-Island call plaques.

const ISLAND = /SystemAperture|GainMap|Jindo|Aperture|MagiciansCurtain/i;
const KEEP = /Time|Clock|Date|Battery|Wifi|WiFi|Cellular|Signal|Carrier|Service|Quiet|Ringer|Focus|VPN|Alarm|Rotation|Bluetooth|Lock|Percent|StatusBar/i;
const HIDE = /RecordingIndicator|ScreenRecording|SBRecording|Broadcast|ScreenShare|ReplayKit|InCallStatusBar|ReturnToApp|BreadcrumbView/i;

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
  return s;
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

function hideView(view) {
  if (!view) return;
  setHidden(view, true);
  hidden.push(view);
}

function scanStatusBar(bar) {
  const todo = [[bar, 0]];
  while (todo.length) {
    const [view, depth] = todo.shift();
    if (!view || depth > 5) continue;
    const n = className(view);
    if (ISLAND.test(n)) continue;
    const blob = n + " " + labelOf(view);
    if (HIDE.test(blob) && !KEEP.test(n)) {
      hideView(view);
      continue;
    }
    if (depth < 5) {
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
  for (const name of ["STUIStatusBar", "_UIStatusBar", "UIStatusBar_Modern"]) {
    for (const bar of asList(attempt(name, () => views(name), []))) scanStatusBar(bar);
  }
  // Separate recording / in-call windows, never the Island window.
  try {
    const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, true));
    for (const w of wins) {
      const n = className(w);
      if (ISLAND.test(n)) continue;
      if (HIDE.test(n)) hideView(w);
    }
  } catch (e) {}
}

function start() {
  restoreIsland();
  apply(active);
  if (stopPoll) stopPoll();
  stopPoll = every(1.5, () => { if (active) apply(true); });
  say("1.2 ready: island kept, only recording/call plaques hidden");
}

onSwitch((on) => {
  active = !!on;
  apply(active);
  if (!active && stopPoll) { stopPoll(); stopPoll = null; }
  if (active) start();
});

try { start(); } catch (e) { say("start", e); }
