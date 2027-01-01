// Hide Notch Bar for 34306/jinsb (iOS 27)
// Hides status bar indicators on iPhones with a notch.

const BAR_CLASSES = ["STUIStatusBar", "_UIStatusBar", "UIStatusBar_Modern", "UIStatusBar"];
const EXTRA_HINT = /InCall|Recording|RecordIndicator|StatusBar|ReturnToApp|SensorAttribution|PrivacyIndicator|LocationIndicator|Hotspot/i;

let active = true;
let stopPoll = null;
let notch = null;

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

function topInset() {
  try {
    const app = cls("UIApplication").sharedApplication();
    const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false));
    for (const w of wins) {
      try {
        const t = w.safeAreaInsets()[0];
        if (t > 0) return t;
      } catch (e) {}
    }
    if (app && app.keyWindow()) return app.keyWindow().safeAreaInsets()[0];
  } catch (e) {}
  try { return cls("UIScreen").mainScreen().bounds()[3] >= 812 ? 47 : 20; } catch (e) {}
  return 20;
}

function isNotchPhone() {
  if (device && device.duo) return false;
  const top = topInset();
  return top >= 44 && top < 58;
}

function setHidden(view, hide) {
  if (!view) return;
  try { view.setHidden_(hide ? 1 : 0); } catch (e) {}
  try { view.setAlpha_(hide ? 0 : 1); } catch (e) {}
}

function hideTree(view, depth, hide) {
  if (!view || depth > 10) return;
  const n = className(view);
  if (EXTRA_HINT.test(n) && !/Keyboard|Dock|Folder|Icon/.test(n)) setHidden(view, hide);
  for (const s of asList(view.subviews())) hideTree(s, depth + 1, hide);
}

function apply(hide) {
  if (!isNotchPhone()) return;
  const hideAll = pref("hideAll") !== false;
  const hideActivity = pref("hideActivity") !== false;
  if (hideAll) {
    for (const clsName of BAR_CLASSES) {
      for (const v of asList(views(clsName))) setHidden(v, hide);
    }
  }
  if (hideActivity || hideAll) {
    try {
      const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false));
      for (const w of wins) hideTree(w, 0, hide && hideActivity);
    } catch (e) {}
  }
}

function start() {
  notch = isNotchPhone();
  if (!notch) {
    say("not a notch iPhone; nothing changed");
    return;
  }
  apply(active);
  if (stopPoll) stopPoll();
  stopPoll = every(0.45, () => { if (active) apply(true); });
  say("hiding status indicators on notch iPhone");
}

onPrefs(() => { if (active) apply(true); });
onSwitch((on) => {
  active = !!on;
  apply(active);
  if (!active && stopPoll) { stopPoll(); stopPoll = null; }
  if (active && notch) start();
});

try { start(); } catch (e) { say("start", e); }
