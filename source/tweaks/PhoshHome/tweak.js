// PhoshHome 1.0 for 34306/jinsb (iOS 27)
// Phone-Linux home: top bar, clock, favorite capsule, swipe-up app drawer.

const TAG = 0x50484F53;
const STORE = "com.fluxxis.phoshhome.favorites";
const ACTION = "restoreUserActivityState:";
const DOWN = "updateUserActivityState:";
const UP = "buildMenuWithBuilder:";
const CHROME = ["SBIconListView", "SBDockView", "SBIconListPageControl", "SBHWidgetContainerView", "SBIconScrollView"];
const SKIP = { "com.apple.springboard": 1, "com.apple.webapp": 1 };
const DEFAULT_FAVS = [
  "com.apple.mobilephone",
  "com.apple.MobileSMS",
  "com.apple.mobilesafari",
  "com.apple.camera",
  "com.apple.Preferences"
];
const ACCENTS = { Teal: 0x2EE6C5, Violet: 0xA78BFA, White: 0xF4F7FB, Amber: 0xF5C16C };

const say = (...a) => log("PhoshHome:", ...a);
const attempt = (what, fn, otherwise) => { try { return fn(); } catch (e) { say(what, e); return otherwise; } };
const has = (o, sel) => { try { return !!(o && o.respondsToSelector_(sel)); } catch (e) { return false; } };

function asList(obj) {
  if (!obj) return [];
  if (Array.isArray(obj)) return obj;
  try { if (typeof obj.allObjects === "function") return asList(obj.allObjects()); } catch (e) {}
  try {
    if (typeof obj.count === "function") {
      const n = Number(obj.count()), out = [];
      for (let i = 0; i < n; i++) out.push(obj.objectAtIndex_(i));
      return out;
    }
  } catch (e) {}
  return [];
}

function screenSize() {
  try {
    const b = cls("UIScreen").mainScreen().bounds();
    if (b && b[2] > 0 && b[3] > 0) return [b[2], b[3]];
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}

const color = (hex, a = 1) => cls("UIColor").colorWithRed_green_blue_alpha_((hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255, a);
const white = (a = 1) => cls("UIColor").colorWithWhite_alpha_(1, a);
const black = (a = 1) => cls("UIColor").colorWithWhite_alpha_(0, a);

let on = true;
let host = null;
let overlay = null;
let topBar = null;
let clockLabel = null;
let dateLabel = null;
let hint = null;
let dock = null;
let drawer = null;
let search = null;
let grid = null;
let timeLabel = null;
let battLabel = null;
let hooked = false;
let chrome = [];
let apps = [];
let favs = [];
let drawerOpen = false;
let drag = null;
let tickStop = null;
let searchStop = null;
let lastQuery = "";
let accent = ACCENTS.Teal;
let pressTag = 0;
let pressAt = 0;

function prefOn(key, fallback) {
  const v = pref(key);
  return v === null || v === undefined ? fallback : !!v;
}
function favCount() { return String(pref("favorites") || "5") === "4" ? 4 : 5; }
function accentHex() { return ACCENTS[String(pref("accent") || "Teal")] || ACCENTS.Teal; }

function homeVC() {
  return attempt("home", () => cls("UIApplication").sharedApplication()
    .windowSceneManager().embeddedDisplayWindowScene()
    .homeScreenController().homeScreenViewController(), null);
}

function make(clsName, parent, frame) {
  const v = cls(clsName).alloc().initWithFrame_(frame || [0, 0, 0, 0]);
  if (parent) parent.addSubview_(v);
  return v;
}
function label(parent, size, weight, text) {
  const l = make("UILabel", parent);
  l.setFont_(cls("UIFont").systemFontOfSize_weight_(size, weight));
  l.setTextColor_(white(0.96));
  l.setTextAlignment_(1);
  if (text) l.setText_(text);
  return l;
}
function blur(parent, frame, radius) {
  const effect = cls("UIBlurEffect").effectWithStyle_(2);
  const v = cls("UIVisualEffectView").alloc().initWithEffect_(effect);
  v.setFrame_(frame);
  v.layer().setCornerRadius_(radius || 0);
  v.setClipsToBounds_(true);
  if (parent) parent.addSubview_(v);
  return v;
}
function content(view) {
  try { if (view && has(view, "contentView") && view.contentView()) return view.contentView(); } catch (e) {}
  return view;
}
function haptic() {
  attempt("haptic", () => cls("UIImpactFeedbackGenerator").alloc().initWithStyle_(0).impactOccurred());
}

function iconFor(bid) {
  return attempt("icon " + bid, () => {
    const ctl = cls("SBIconController").sharedInstance();
    const model = has(ctl, "model") ? ctl.model() : null;
    const icon = model && has(model, "applicationIconForBundleIdentifier:") ? model.applicationIconForBundleIdentifier_(bid) : null;
    if (icon) {
      if (has(icon, "generateIconImage:")) {
        const img = icon.generateIconImage_(2);
        if (img) return img;
      }
      if (has(icon, "getIconImage:")) {
        const img = icon.getIconImage_(2);
        if (img) return img;
      }
    }
    const UIImage = cls("UIImage");
    if (has(UIImage, "_applicationIconImageForBundleIdentifier:format:scale:")) {
      return UIImage._applicationIconImageForBundleIdentifier_format_scale_(bid, 0, 3);
    }
    return null;
  }, null);
}

function appName(app, bid) {
  try { if (has(app, "displayName") && app.displayName()) return String(app.displayName()); } catch (e) {}
  try {
    const proxy = cls("LSApplicationProxy").applicationProxyForIdentifier_(bid);
    if (proxy && has(proxy, "localizedName") && proxy.localizedName()) return String(proxy.localizedName());
  } catch (e) {}
  return bid.split(".").pop();
}

function loadApps() {
  const out = [];
  const seen = {};
  attempt("apps", () => {
    const list = asList(cls("SBApplicationController").sharedInstance().allApplications());
    for (const app of list) {
      const bid = has(app, "bundleIdentifier") ? String(app.bundleIdentifier() || "") : "";
      if (!bid || SKIP[bid] || seen[bid]) continue;
      if (has(app, "isHidden") && app.isHidden()) continue;
      seen[bid] = 1;
      out.push({ id: bid, name: appName(app, bid), icon: iconFor(bid) });
    }
  });
  if (!out.length) {
    attempt("workspace", () => {
      const ws = cls("LSApplicationWorkspace").defaultWorkspace();
      for (const proxy of asList(ws.allApplications())) {
        const bid = has(proxy, "applicationIdentifier") ? String(proxy.applicationIdentifier() || "") : "";
        if (!bid || SKIP[bid] || seen[bid]) continue;
        seen[bid] = 1;
        out.push({ id: bid, name: appName(proxy, bid), icon: iconFor(bid) });
      }
    });
  }
  out.sort((a, b) => a.name.localeCompare(b.name));
  apps = out;
  return out;
}

function loadFavs() {
  const n = favCount();
  let saved = [];
  try {
    const raw = cls("NSUserDefaults").standardUserDefaults().stringForKey_(STORE);
    if (raw) saved = String(raw).split(",").map(s => s.trim()).filter(Boolean);
  } catch (e) {}
  const ids = [];
  const pool = saved.length ? saved : DEFAULT_FAVS;
  for (const id of pool) {
    if (ids.length >= n) break;
    if (id && !ids.includes(id)) ids.push(id);
  }
  if (!ids.length) {
    for (const id of DEFAULT_FAVS) {
      if (ids.length >= n) break;
      ids.push(id);
    }
  }
  favs = ids.slice(0, n);
}
function saveFavs() {
  attempt("save favs", () => cls("NSUserDefaults").standardUserDefaults().setObject_forKey_(favs.join(","), STORE));
}

function launch(bid) {
  if (!bid) return;
  haptic();
  closeDrawer(false);
  attempt("launch", () => cls("UIApplication").sharedApplication().launchApplicationWithIdentifier_suspended_(bid, false));
}

function collectChrome() {
  const found = [];
  for (const name of CHROME) {
    try { for (const v of views(name)) found.push(v); } catch (e) {}
  }
  chrome = found;
}
function setChrome(hidden) {
  collectChrome();
  for (const v of chrome) {
    attempt("chrome", () => {
      v.setHidden_(hidden);
      whenGone(v, "setHidden:", 0);
    });
  }
}

function nowText() {
  const fmt = cls("NSDateFormatter").alloc().init();
  fmt.setDateFormat_("HH:mm");
  return String(fmt.stringFromDate_(cls("NSDate").date()));
}
function dateText() {
  const fmt = cls("NSDateFormatter").alloc().init();
  fmt.setDateFormat_("EEEE, d MMMM");
  try { fmt.setLocale_(cls("NSLocale").currentLocale()); } catch (e) {}
  return String(fmt.stringFromDate_(cls("NSDate").date()));
}
function batteryText() {
  return attempt("battery", () => {
    const d = cls("UIDevice").currentDevice();
    d.setBatteryMonitoringEnabled_(true);
    const level = Number(d.batteryLevel());
    if (!(level >= 0)) return "";
    return Math.round(level * 100) + "%";
  }, "");
}

function refreshClock() {
  if (!overlay) return;
  const t = nowText();
  if (timeLabel) timeLabel.setText_(t);
  if (clockLabel) clockLabel.setText_(t);
  if (dateLabel) dateLabel.setText_(dateText());
  if (battLabel) battLabel.setText_(batteryText());
}

function clearSubs(view) {
  if (!view) return;
  for (const sub of asList(view.subviews())) attempt("clear", () => sub.removeFromSuperview());
}

function appButton(parent, app, frame, tag, showName) {
  const c = make("UIControl", parent, frame);
  c.setTag_(tag);
  c.addTarget_action_forControlEvents_(host, ACTION, 64);
  c.addTarget_action_forControlEvents_(host, DOWN, 1);
  c.addTarget_action_forControlEvents_(host, UP, 64 | 128 | 256);
  const side = Math.min(frame[2], showName ? frame[3] - 18 : frame[3]);
  const ix = (frame[2] - side) / 2;
  const img = make("UIImageView", c, [ix, 0, side, side]);
  img.setContentMode_(1);
  img.setUserInteractionEnabled_(false);
  img.layer().setCornerRadius_(side * 0.223);
  img.setClipsToBounds_(true);
  if (app.icon) img.setImage_(app.icon);
  else img.setBackgroundColor_(color(accent, 0.35));
  if (showName) {
    const n = label(c, 11, 0.2, app.name);
    n.setFrame_([0, side + 3, frame[2], 14]);
    n.setTextColor_(white(0.88));
    n.setUserInteractionEnabled_(false);
  }
  return c;
}

function paintDock() {
  if (!dock) return;
  const box = content(dock);
  clearSubs(box);
  const w = dock.bounds()[2], h = dock.bounds()[3];
  const n = favs.length || 1;
  const pad = 14, gap = 10;
  const side = Math.min(56, (w - pad * 2 - gap * (n - 1)) / n);
  const total = n * side + (n - 1) * gap;
  let x = (w - total) / 2;
  const y = (h - side) / 2;
  favs.forEach((id, i) => {
    const app = apps.find(a => a.id === id) || { id, name: id, icon: iconFor(id) };
    appButton(box, app, [x, y, side, side], TAG + 100 + i, false);
    if (i === 0) {
      const dot = make("UIView", box, [x + side / 2 - 2, h - 8, 4, 4]);
      dot.setBackgroundColor_(color(accent, 1));
      dot.layer().setCornerRadius_(2);
      dot.setUserInteractionEnabled_(false);
    }
    x += side + gap;
  });
}

function visibleApps() {
  const q = lastQuery.trim().toLowerCase();
  if (!q) return apps;
  return apps.filter(a => a.name.toLowerCase().indexOf(q) >= 0 || a.id.toLowerCase().indexOf(q) >= 0);
}

function paintGrid() {
  if (!grid) return;
  clearSubs(grid);
  const list = visibleApps();
  const w = grid.bounds()[2];
  const cols = 4, gap = 14, sidePad = 18;
  const cellW = (w - sidePad * 2 - gap * (cols - 1)) / cols;
  const showName = !prefOn("hideLabels", false);
  const cellH = showName ? cellW + 20 : cellW + 8;
  list.forEach((app, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = sidePad + col * (cellW + gap);
    const y = 8 + row * (cellH + 10);
    appButton(grid, app, [x, y, cellW, cellH], TAG + 200 + i, showName);
  });
  const rows = Math.ceil(list.length / cols) || 1;
  grid.setContentSize_([w, 16 + rows * (cellH + 10)]);
}

function layout() {
  if (!overlay) return;
  const [W, H] = screenSize();
  overlay.setFrame_([0, 0, W, H]);
  const top = 54, barH = 28;
  topBar.setFrame_([12, top, W - 24, barH]);
  timeLabel.setFrame_([10, 0, 70, barH]);
  battLabel.setFrame_([W - 24 - 78, 0, 68, barH]);
  try { topBar.layer().setBorderWidth_(1); topBar.layer().setBorderColor_(white(0.12).CGColor()); } catch (e) {}
  const showClock = prefOn("clock", true);
  clockLabel.setHidden_(!showClock);
  dateLabel.setHidden_(!showClock);
  clockLabel.setFrame_([20, H * 0.22, W - 40, 76]);
  dateLabel.setFrame_([24, H * 0.22 + 74, W - 48, 24]);
  const dockH = 76, dockW = Math.min(W - 36, favCount() === 4 ? 280 : 332);
  dock.setFrame_([(W - dockW) / 2, H - dockH - 38, dockW, dockH]);
  hint.setFrame_([0, H - 28, W, 16]);
  drawer.setFrame_([0, drawerOpen ? 0 : H, W, H]);
  search.setFrame_([18, 62, W - 36, 40]);
  grid.setFrame_([0, 114, W, H - 114]);
  paintDock();
  if (drawerOpen) paintGrid();
}

function openDrawer() {
  if (!drawer || drawerOpen) return;
  drawerOpen = true;
  lastQuery = "";
  if (search) search.setText_("");
  paintGrid();
  drawer.setHidden_(false);
  const [W, H] = screenSize();
  drawer.setFrame_([0, H, W, H]);
  attempt("open", () => {
    cls("UIView").beginAnimations_context_(null, null);
    cls("UIView").setAnimationDuration_(0.28);
    drawer.setFrame_([0, 0, W, H]);
    cls("UIView").commitAnimations();
  });
  if (!searchStop) searchStop = every(0.35, () => {
    if (!drawerOpen || !search) return;
    const q = String(search.text() || "");
    if (q !== lastQuery) { lastQuery = q; paintGrid(); }
  });
}
function closeDrawer(animate) {
  if (!drawer) return;
  drawerOpen = false;
  if (search) attempt("keyboard", () => search.resignFirstResponder());
  if (searchStop) { searchStop(); searchStop = null; }
  const [W, H] = screenSize();
  const done = () => { if (!drawerOpen) drawer.setHidden_(true); };
  if (!animate) { drawer.setFrame_([0, H, W, H]); done(); return; }
  attempt("close", () => {
    cls("UIView").beginAnimations_context_(null, null);
    cls("UIView").setAnimationDuration_(0.22);
    drawer.setFrame_([0, H, W, H]);
    cls("UIView").commitAnimations();
  });
  after(0.24, done);
}

function togglePin(bid) {
  const i = favs.indexOf(bid);
  if (i >= 0) {
    if (favs.length <= 1) return;
    favs.splice(i, 1);
  } else {
    favs.push(bid);
    while (favs.length > favCount()) favs.shift();
  }
  saveFavs();
  paintDock();
  haptic();
}

function onAction(sender) {
  if (!on || !sender) return false;
  const tag = has(sender, "tag") ? Number(sender.tag()) : 0;
  if (tag >= TAG + 100 && tag < TAG + 200) {
    if (pressTag === tag && Date.now() - pressAt > 420) onHold(sender);
    else launch(favs[tag - TAG - 100]);
    pressTag = 0;
    return true;
  }
  if (tag >= TAG + 200 && tag < TAG + 800) {
    const app = visibleApps()[tag - TAG - 200];
    if (pressTag === tag && Date.now() - pressAt > 420) onHold(sender);
    else if (app) launch(app.id);
    pressTag = 0;
    return true;
  }
  if (has(sender, "view") && has(sender, "translationInView:")) {
    const t = sender.translationInView_(overlay);
    const dy = t ? t[1] : 0;
    if (Number(sender.state()) === 3) {
      if (!drawerOpen && dy < -40) openDrawer();
      else if (drawerOpen && dy > 50) closeDrawer(true);
    }
    return true;
  }
  return false;
}

function onHold(sender) {
  if (!on || !sender) return false;
  const tag = has(sender, "tag") ? Number(sender.tag()) : 0;
  if (tag >= TAG + 100 && tag < TAG + 200) {
    const id = favs[tag - TAG - 100];
    if (id) togglePin(id);
    return true;
  }
  if (tag >= TAG + 200 && tag < TAG + 800) {
    const app = visibleApps()[tag - TAG - 200];
    if (app) togglePin(app.id);
    return true;
  }
  return false;
}

function build() {
  const vc = homeVC();
  if (!vc) return false;
  host = vc;
  const root = vc.view();
  const old = root.viewWithTag_(TAG);
  if (old) old.removeFromSuperview();

  const [W, H] = screenSize();
  overlay = make("UIView", root, [0, 0, W, H]);
  overlay.setTag_(TAG);
  overlay.setBackgroundColor_(black(0.08));
  overlay.setUserInteractionEnabled_(true);

  topBar = blur(overlay, [12, 54, W - 24, 28], 14);
  timeLabel = label(content(topBar), 13, 0.4, nowText());
  timeLabel.setTextAlignment_(0);
  battLabel = label(content(topBar), 13, 0.3, batteryText());
  battLabel.setTextAlignment_(2);

  clockLabel = label(overlay, 68, 0.15, nowText());
  dateLabel = label(overlay, 16, 0.2, dateText());
  dateLabel.setTextColor_(white(0.72));

  dock = blur(overlay, [0, 0, 100, 76], 28);
  dock.layer().setBorderWidth_(1);
  try { dock.layer().setBorderColor_(white(0.14).CGColor()); } catch (e) {}

  hint = label(overlay, 12, 0.2, "swipe up");
  hint.setTextColor_(white(0.45));

  drawer = blur(overlay, [0, H, W, H], 0);
  drawer.setHidden_(true);
  const sheet = content(drawer);
  search = make("UITextField", sheet, [18, 62, W - 36, 40]);
  search.setPlaceholder_("Search apps");
  search.setTextColor_(white(1));
  search.setBackgroundColor_(white(0.08));
  search.layer().setCornerRadius_(12);
  search.setClipsToBounds_(true);
  search.setLeftView_(make("UIView", null, [0, 0, 12, 40]));
  search.setLeftViewMode_(3);
  search.setClearButtonMode_(1);
  try { search.setKeyboardAppearance_(1); } catch (e) {}

  grid = make("UIScrollView", sheet, [0, 114, W, H - 114]);
  grid.setAlwaysBounceVertical_(true);
  grid.setShowsVerticalScrollIndicator_(false);

  const pan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(host, ACTION);
  try { pan.setCancelsTouchesInView_(false); } catch (e) {}
  overlay.addGestureRecognizer_(pan);

  whenGone(overlay, "setHidden:", 1);
  loadApps();
  loadFavs();
  accent = accentHex();
  layout();
  refreshClock();
  say("ready,", apps.length, "apps");
  return true;
}

function teardown() {
  closeDrawer(false);
  setChrome(false);
  if (overlay) overlay.setHidden_(true);
  if (tickStop) { tickStop(); tickStop = null; }
}

function apply() {
  if (!on) { teardown(); return; }
  if (overlay) {
    try { if (!overlay.superview()) overlay = null; } catch (e) { overlay = null; }
  }
  if (!overlay && !build()) return;
  overlay.setHidden_(false);
  accent = accentHex();
  if (!apps.length) loadApps();
  loadFavs();
  setChrome(true);
  layout();
  refreshClock();
  if (!tickStop) tickStop = every(1, () => { if (on && overlay && !overlay.isHidden()) refreshClock(); });
}

function hooks() {
  if (hooked || !host) return;
  const name = String(host.call("class"));
  hook(name, ACTION, (self, orig, sender) => {
    if (on && overlay && sender && attempt("tap", () => onAction(sender), false)) return;
    return orig();
  });
  hook(name, DOWN, (self, orig, sender) => {
    const tag = sender && has(sender, "tag") ? Number(sender.tag()) : 0;
    if (on && tag >= TAG + 100) { pressTag = tag; pressAt = Date.now(); return; }
    return orig();
  });
  hook(name, UP, (self, orig, sender) => orig());
  hook("SpringBoard", "frontDisplayDidChange:", (self, orig, display) => {
    orig();
    if (!on || !overlay) return;
    const bid = display && has(display, "bundleIdentifier") ? String(display.bundleIdentifier() || "") : "";
    const home = !bid;
    overlay.setHidden_(!home);
    setChrome(home);
    if (home) { closeDrawer(false); layout(); refreshClock(); }
  });
  hooked = true;
}

let booted = false;
function boot() {
  if (!cls("UIApplication") || !cls("UIApplication").sharedApplication()) return false;
  host = homeVC();
  if (!host) return false;
  booted = true;
  hooks();
  onSwitch(state => { on = state; apply(); });
  onPrefs(() => { if (on) apply(); });
  apply();
  return true;
}

say("1.0");
if (!attempt("boot", boot, false)) {
  say("waiting for SpringBoard");
  const stop = every(2, () => {
    if (booted || attempt("boot", boot, false)) stop();
  });
}
