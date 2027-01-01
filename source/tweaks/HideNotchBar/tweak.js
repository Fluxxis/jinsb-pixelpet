// Hide Notch Bar for 34306/jinsb (iOS 27)
// Keeps the normal status bar. Hides left-side activity pills
// (screen recording, streaming, call) and top-center plaques
// such as the Telegram / return-to-call banner.

const KEEP = /Time|Clock|Date|Battery|Wifi|WiFi|Cellular|Signal|Carrier|Service|Quiet|Ringer|Focus|VPN|Alarm|Rotation|Bluetooth|Lock|Percent/i;
const LEFT_ACTIVITY = /Record|Broadcast|Stream|Replay|Capture|SharePlay|ScreenShare|AirPlay|NowPlaying|Mic|Microphone|Call|Phone|InCall|Sensor|Privacy|Activity/i;
const BANNER = /InCall|ReturnTo|Breadcrumb|CallStatus|DoubleHeight|StatusBarBanner|ActivityBanner|LiveActivity|NowPlaying|Pill|Platter|RecordingIndicator|ScreenRecording/i;

let active = true;
let stopPoll = null;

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
  try { if (view.accessibilityLabel) s += " " + String(view.accessibilityLabel() || ""); } catch (e) {}
  try { if (view.accessibilityIdentifier) s += " " + String(view.accessibilityIdentifier() || ""); } catch (e) {}
  try { if (view.text) s += " " + String(view.text() || ""); } catch (e) {}
  return s;
}
function frameOf(view) {
  try { return view.frame(); } catch (e) { return [0, 0, 0, 0]; }
}
function screenSize() {
  try {
    const b = cls("UIScreen").mainScreen().bounds();
    if (b && b[2] > 0) return [b[2], b[3]];
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}

function topInset() {
  try {
    const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false));
    for (const w of wins) {
      try {
        const t = w.safeAreaInsets()[0];
        if (t > 0) return t;
      } catch (e) {}
    }
  } catch (e) {}
  return 47;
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

function isClockText(text) {
  return /^\s*\d{1,2}[:.]\d{2}/.test(String(text || ""));
}

function shouldHide(view, screenW) {
  const n = className(view);
  const lab = labelOf(view);
  const blob = n + " " + lab;
  if (/StatusBar$|StatusBar_Wrapper|ForegroundView|BackgroundView/.test(n)) return false;
  if (KEEP.test(n) && !LEFT_ACTIVITY.test(blob)) return false;
  if (isClockText(lab)) return false;

  const f = frameOf(view);
  const x = f[0], y = f[1], w = f[2], h = f[3];
  if (w < 2 || h < 2) return false;
  if (w > screenW * 0.85) return false;
  const cx = x + w / 2;
  const topish = y < 90;

  if (LEFT_ACTIVITY.test(blob) || BANNER.test(blob)) return true;
  if (/record|recording|streaming|трансляц|запись|звонок|telegram|whatsapp|facetime|calling/i.test(lab)) return true;

  // Top-center plaque: wide, short, sitting under the notch.
  if (topish && w >= 90 && w < screenW * 0.85 && h <= 56 && Math.abs(cx - screenW / 2) <= screenW * 0.28) {
    if (!KEEP.test(n)) return true;
  }

  // Left-side activity chip, not the clock.
  if (topish && cx < screenW * 0.42 && w >= 18 && h >= 12 && LEFT_ACTIVITY.test(blob)) return true;
  return false;
}

function walk(view, depth, hide, screenW) {
  if (!view || depth > 14) return;
  if (shouldHide(view, screenW)) {
    setHidden(view, hide);
    return;
  }
  for (const s of asList(view.subviews())) walk(s, depth + 1, hide, screenW);
}

function apply(hide) {
  if (!isNotchPhone()) return;
  const screenW = screenSize()[0];
  try {
    const wins = asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false));
    for (const w of wins) walk(w, 0, hide, screenW);
  } catch (e) {
    say("walk", e);
  }
}

function start() {
  if (!isNotchPhone()) {
    say("not a notch iPhone; nothing changed");
    return;
  }
  apply(active);
  if (stopPoll) stopPoll();
  stopPoll = every(0.4, () => { if (active) apply(true); });
  say("hiding left activity pills and top plaques");
}

onPrefs(() => { if (active) apply(true); });
onSwitch((on) => {
  active = !!on;
  apply(active);
  if (!active && stopPoll) { stopPoll(); stopPoll = null; }
  if (active) start();
});

try { start(); } catch (e) { say("start", e); }
