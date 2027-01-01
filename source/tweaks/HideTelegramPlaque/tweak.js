// Hide Telegram Plaque for 34306/jinsb (iOS 27)
// Runs inside Telegram (ph.telegra.Telegraph) and hides the top plaque.

const KEEP = /NavigationBar|NavBar|TabBar|ChatList|Search|Keyboard|Input|TextField|Avatar/i;
const PLAQUE = /Breadcrumb|Call|VoiceChat|Banner|Plaque|Overlay|StatusBar|Return|Ongoing|Pip|PictureInPicture/i;

let active = true;
let stopPoll = null;
const hidden = [];

function say(...a) { log("HideTelegramPlaque:", ...a); }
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
  try { return view.convertRect_toView_(view.bounds(), null); } catch (e) {}
  try { return view.frame(); } catch (e) { return [0, 0, 0, 0]; }
}
function screenSize() {
  try {
    const b = cls("UIScreen").mainScreen().bounds();
    if (b && b[2] > 0) return [b[2], b[3]];
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}
function setHidden(view, hide) {
  if (!view) return;
  try { view.setHidden_(hide ? 1 : 0); } catch (e) {}
  try { view.setAlpha_(hide ? 0 : 1); } catch (e) {}
}
function hideView(view) {
  if (!view) return;
  setHidden(view, true);
  hidden.push(view);
}

function looksLikePlaque(view, width) {
  const n = className(view);
  if (KEEP.test(n)) return false;
  const blob = n + " " + labelOf(view);
  const f = frameOf(view);
  const x = f[0], y = f[1], w = f[2], h = f[3];
  if (w < 28 || h < 12) return false;
  if (w > width * 0.96 && h > 90) return false;
  if (y > 110) return false;

  if (PLAQUE.test(blob)) return true;
  if (/telegram|voice chat|ongoing|calling|tap to return|вернуться|звонок/i.test(blob)) return true;

  const cx = x + w / 2;
  if (y < 96 && h <= 64 && w >= 80 && w < width * 0.92 && Math.abs(cx - width / 2) < width * 0.3) return true;
  return false;
}

function scan(root, width) {
  const todo = [[root, 0]];
  while (todo.length) {
    const [view, depth] = todo.shift();
    if (!view || depth > 8) continue;
    if (looksLikePlaque(view, width)) {
      hideView(view);
      continue;
    }
    if (depth < 8) {
      for (const s of asList(view.subviews())) todo.push([s, depth + 1]);
    }
  }
}

function apply(hide) {
  if (!hide) {
    for (const v of hidden) setHidden(v, false);
    hidden.length = 0;
    return;
  }
  hidden.length = 0;
  const width = screenSize()[0];

  for (const name of [
    "UIStatusBarBreadcrumbItemView",
    "STUIStatusBarBreadcrumbItemView",
    "_UIStatusBarBreadcrumbItemView"
  ]) {
    for (const v of asList(attempt(name, () => views(name), []))) hideView(v);
  }

  try {
    const app = cls("UIApplication").sharedApplication();
    const wins = asList(app.windows());
    for (const w of wins) scan(w, width);
  } catch (e) {
    say("scan", e);
  }
}

function start() {
  apply(active);
  if (stopPoll) stopPoll();
  stopPoll = every(1.0, () => { if (active) apply(true); });
  say("1.0 ready inside Telegram");
}

onSwitch((on) => {
  active = !!on;
  apply(active);
  if (!active && stopPoll) { stopPoll(); stopPoll = null; }
  if (active) start();
});

try { start(); } catch (e) { say("start", e); }
