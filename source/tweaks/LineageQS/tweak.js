// LineageQS for 34306/jinsb (iOS 27)
// Own overlay window on top of Control Center. Stock CC is hidden only
// after the overlay is actually on screen, and restored if anything fails.

const OVERLAY_TAG = 880001;
const TILE_TAG0 = 880100;
const SLIDER_TAG = 880200;
const DISMISS_TAG = 880300;
const FW_LOADED = {};

const ACCENTS = {
  "Blue": "#4C8BF5",
  "Sky Blue": "#29B6F6",
  "Cyan": "#00ACC1",
  "Teal": "#00897B",
  "Mint": "#26A69A",
  "Emerald": "#2E7D32",
  "Lime": "#C0CA33",
  "Amber": "#FFB300",
  "Gold": "#F9A825",
  "Orange": "#FB8C00",
  "Coral": "#FF7043",
  "Rose": "#EC407A",
  "Red": "#E53935",
  "Raspberry": "#C2185B",
  "Pink": "#F06292",
  "Sakura": "#FF8BB0",
  "Magenta": "#D500F9",
  "Violet": "#7E57C2",
  "Grape": "#8E24AA",
  "Lavender": "#B69DF8",
  "Indigo": "#5C6BC0",
  "Navy": "#1565C0",
  "Slate": "#546E7A",
  "Graphite": "#424242",
  "Monochrome": "#9E9E9E",
  "White / Black": "__auto__",
  "Custom Hex": "__custom__"
};

const TILES = [
  { id: "wifi", title: "Internet", symbol: "wifi", settings: "prefs:root=WIFI" },
  { id: "cell", title: "Mobile data", symbol: "antenna.radiowaves.left.and.right", settings: "prefs:root=MOBILE_DATA_SETTINGS_ID" },
  { id: "bt", title: "Bluetooth", symbol: "wave.3.right", settings: "prefs:root=Bluetooth" },
  { id: "airplane", title: "Airplane", symbol: "airplane", settings: "prefs:root=ROOT" },
  { id: "flashlight", title: "Flashlight", symbol: "flashlight.on.fill", settings: null },
  { id: "rotation", title: "Auto-rotate", symbol: "rotate.right", settings: "prefs:root=General&path=AUTOLOCK" },
  { id: "dnd", title: "Do Not Disturb", symbol: "moon.fill", settings: "prefs:root=DO_NOT_DISTURB" },
  { id: "battery", title: "Battery Saver", symbol: "battery.100.bolt", settings: "prefs:root=BATTERY_USAGE" },
  { id: "dark", title: "Dark theme", symbol: "circle.lefthalf.filled", settings: "prefs:root=DISPLAY" },
  { id: "night", title: "Night Light", symbol: "sun.max.fill", settings: "prefs:root=DISPLAY&path=BLUE_LIGHT_REDUCTION" }
];

const STOCK_VIEW_CLASSES = [
  "CCUIHeaderPocketView",
  "CCUIPagingView",
  "CCUIModuleCollectionView"
];

const UIColor = cls("UIColor");
const UIFont = cls("UIFont");
const UIView = cls("UIView");
const UILabel = cls("UILabel");
const UIImage = cls("UIImage");
const UIImageView = cls("UIImageView");
const UIScreen = cls("UIScreen");
const UIWindow = cls("UIWindow");
const UIWindowScene = cls("UIWindowScene");
const UIViewController = cls("UIViewController");
const NSBundle = cls("NSBundle");
const UIApplication = cls("UIApplication");

let overlayWin = null;
let overlayVC = null;
let overlay = null;
let tileViews = [];
let brightTrack = null;
let brightFill = null;
let clockLabel = null;
let subLabel = null;
let mediaLabel = null;
let grabber = null;
let active = true;
let overlayShown = false;
let stockHidden = false;
let holdDismissUntil = 0;
let lastAccent = "";
let lastDark = null;
let stopPoll = null;
let gesturesReady = false;
let hooksReady = false;
let blueLightClient = null;
let brightClient = null;

function now() { return Date.now(); }
function holdingCC() { return now() < holdDismissUntil; }
function holdCC(ms) { holdDismissUntil = now() + (ms || 1800); }

function loadFw(path) {
  if (FW_LOADED[path]) return;
  try {
    const b = NSBundle.bundleWithPath_(path);
    if (b && !b.isLoaded()) b.load();
  } catch (e) {}
  FW_LOADED[path] = true;
}

function tryCls(name, fws) {
  let c = cls(name);
  if (c) return c;
  if (fws) for (const p of fws) loadFw(p);
  return cls(name);
}

function asList(obj) {
  if (!obj) return [];
  if (Array.isArray(obj)) return obj;
  try {
    if (typeof obj.count === "function") {
      const n = Number(obj.count());
      const out = [];
      for (let i = 0; i < n; i++) out.push(obj.objectAtIndex_(i));
      return out;
    }
  } catch (e) {}
  return [];
}

function className(obj) {
  if (!obj) return "";
  try {
    const c = obj.class();
    if (c) return String(c);
  } catch (e) {}
  try { return String(obj); } catch (e) { return ""; }
}

function screenSize() {
  try {
    const b = UIScreen.mainScreen().bounds();
    if (b && b[2] > 0) return [b[2], b[3]];
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}

function isDark() {
  try {
    const arb = cls("UIUserInterfaceStyleArbiter");
    if (arb) return Number(arb.sharedInstance().currentStyle()) === 2;
  } catch (e) {}
  try {
    return Number(UIScreen.mainScreen().traitCollection().userInterfaceStyle()) === 2;
  } catch (e) {}
  return true;
}

function parseHex(raw) {
  let h = String(raw || "").trim().replace("#", "");
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(r, g, b, a) {
  return UIColor.colorWithRed_green_blue_alpha_(r / 255, g / 255, b / 255, a == null ? 1 : a);
}

function accentRGB() {
  const name = String(pref("accentColor") || "Blue");
  if (name === "White / Black") return isDark() ? [255, 255, 255] : [18, 18, 18];
  if (name === "Custom Hex") {
    const custom = parseHex(pref("customHex"));
    if (custom) return custom;
  }
  const hex = ACCENTS[name] || ACCENTS.Blue;
  if (hex === "__auto__") return isDark() ? [255, 255, 255] : [18, 18, 18];
  if (hex === "__custom__") {
    const custom = parseHex(pref("customHex"));
    if (custom) return custom;
  }
  return parseHex(hex) || [76, 139, 245];
}

function accentColor(a) {
  const rgb = accentRGB();
  return rgba(rgb[0], rgb[1], rgb[2], a == null ? 1 : a);
}

function onIconColor() {
  const rgb = accentRGB();
  const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  return lum > 0.62 ? rgba(20, 20, 24, 1) : rgba(255, 255, 255, 1);
}

function theme() {
  const dark = isDark();
  const rgb = accentRGB();
  const tint = pref("panelTint") !== false && !dark;
  return {
    dark,
    panel: dark ? rgba(28, 27, 31, 0.96) : (tint ? rgba(Math.min(255, rgb[0] + 180), Math.min(255, rgb[1] + 180), Math.min(255, rgb[2] + 180), 0.96) : rgba(255, 251, 254, 0.96)),
    tileOff: dark ? rgba(43, 41, 48, 1) : rgba(230, 224, 233, 1),
    text: dark ? rgba(230, 224, 233, 1) : rgba(28, 27, 31, 1),
    muted: dark ? rgba(202, 196, 208, 0.85) : rgba(73, 69, 79, 0.9),
    track: dark ? rgba(73, 69, 79, 1) : rgba(202, 196, 208, 1)
  };
}

function round(view, r) {
  try {
    const layer = view.layer();
    layer.setCornerRadius_(r);
    layer.setMasksToBounds_(true);
    try { layer.setCornerCurve_("continuous"); } catch (e) {}
  } catch (e) {}
}

function shared(name, sel) {
  const c = cls(name);
  if (!c) return null;
  try { return c[sel](); } catch (e) { return null; }
}

function has(obj, sel) {
  try { return !!(obj && obj.respondsToSelector_(sel)); } catch (e) { return false; }
}

function findScene() {
  let best = null;
  let most = -1;
  try {
    const app = UIApplication.sharedApplication();
    for (const s of asList(app.connectedScenes().allObjects())) {
      if (UIWindowScene && !s.isKindOfClass_(UIWindowScene)) continue;
      let score = 0;
      try { if (Number(s.activationState()) === 0) score += 1; } catch (e) {}
      try { if (s.session().role() === "UIWindowSceneSessionRoleApplication") score += 2; } catch (e) {}
      if (score > most) { most = score; best = s; }
    }
  } catch (e) {
    log("LineageQS findScene: " + e);
  }
  return best;
}

function ccController() {
  return shared("SBControlCenterController", "sharedInstanceIfExists") ||
         shared("SBControlCenterController", "sharedInstance");
}

function allWindows() {
  try {
    return asList(UIWindow.allWindowsIncludingInternalWindows_onlyVisibleWindows_(1, 0));
  } catch (e) {}
  try {
    return asList(UIApplication.sharedApplication().windows());
  } catch (e) {}
  return [];
}

function findCCWindow() {
  try {
    const found = views("SBControlCenterWindow");
    const list = asList(found);
    if (list.length) return list[0];
  } catch (e) {}
  for (const w of allWindows()) {
    const n = className(w);
    if (/ControlCenter/.test(n)) return w;
    try {
      const vc = w.rootViewController();
      if (vc && /ControlCenter|CCUIMain|CCUIModular/.test(className(vc))) return w;
    } catch (e) {}
  }
  try {
    const cc = ccController();
    if (cc && has(cc, "window")) {
      const w = cc.window();
      if (w) return w;
    }
  } catch (e) {}
  return null;
}

function ccPresented() {
  const cc = ccController();
  if (cc) {
    try {
      if (has(cc, "isPresented")) return !!cc.isPresented();
    } catch (e) {}
    try {
      if (has(cc, "isVisible")) return !!cc.isVisible();
    } catch (e) {}
  }
  const w = findCCWindow();
  if (!w) return false;
  try {
    if (w.hidden()) return false;
    if (Number(w.alpha()) < 0.05) return false;
    return true;
  } catch (e) {
    return false;
  }
}

function setStockHidden(hide) {
  for (const name of STOCK_VIEW_CLASSES) {
    try {
      for (const v of asList(views(name))) {
        try { v.setHidden_(hide ? 1 : 0); } catch (e) {}
        try { v.setAlpha_(hide ? 0 : 1); } catch (e) {}
        try { v.setUserInteractionEnabled_(hide ? 0 : 1); } catch (e) {}
      }
    } catch (e) {}
  }
  const win = findCCWindow();
  if (win) hideStockTree(win, 0, hide);
  stockHidden = !!hide;
}

function hideStockTree(view, depth, hide) {
  if (!view || depth > 16) return;
  try { if (Number(view.tag()) === OVERLAY_TAG) return; } catch (e) {}
  const n = className(view);
  if (/CCUIHeaderPocketView|CCUIPagingView|CCUIModuleCollectionView/.test(n)) {
    try { view.setHidden_(hide ? 1 : 0); } catch (e) {}
    try { view.setAlpha_(hide ? 0 : 1); } catch (e) {}
    return;
  }
  for (const s of asList(view.subviews())) hideStockTree(s, depth + 1, hide);
}

function dismissCC() {
  try {
    const cc = ccController();
    if (!cc) return;
    if (has(cc, "dismissAnimated:")) cc.dismissAnimated_(1);
    else if (has(cc, "dismissAnimated:completion:")) cc.dismissAnimated_completion_(1, null);
  } catch (e) {
    log("LineageQS dismiss: " + e);
  }
}

// ---------- backends ----------
function wifiMgr() { return shared("SBWiFiManager", "sharedInstance"); }
function btMgr() {
  loadFw("/System/Library/PrivateFrameworks/BluetoothManager.framework");
  return shared("BluetoothManager", "sharedInstance");
}
function airplaneMgr() { return shared("SBAirplaneModeController", "sharedInstance"); }
function orientMgr() { return shared("SBOrientationLockManager", "sharedInstance"); }
function torchMgr() {
  loadFw("/System/Library/PrivateFrameworks/SpringBoardUIServices.framework");
  return shared("SBUIFlashlightController", "sharedInstance");
}
function styleArbiter() { return shared("UIUserInterfaceStyleArbiter", "sharedInstance"); }
function lpmMgr() {
  loadFw("/System/Library/PrivateFrameworks/LowPowerMode.framework");
  return shared("_PMLowPowerMode", "sharedInstance");
}
function focusMgr() {
  loadFw("/System/Library/PrivateFrameworks/Focus.framework");
  return shared("FCActivityManager", "sharedActivityManager");
}
function blueLight() {
  if (blueLightClient) return blueLightClient;
  loadFw("/System/Library/PrivateFrameworks/CoreBrightness.framework");
  const c = cls("CBBlueLightClient");
  blueLightClient = c ? c.alloc().init() : null;
  return blueLightClient;
}
function brightnessClient() {
  if (brightClient) return brightClient;
  loadFw("/System/Library/PrivateFrameworks/CoreBrightness.framework");
  const c = cls("BrightnessSystemClient");
  brightClient = c ? c.alloc().init() : null;
  return brightClient;
}
function ctClient() {
  const C = tryCls("CoreTelephonyClient", ["/System/Library/Frameworks/CoreTelephony.framework"]);
  if (!C) return null;
  try { return C.alloc().init(); } catch (e) { return null; }
}
function dataCache() {
  const C = tryCls("PSUICoreTelephonyDataCache", [
    "/System/Library/PrivateFrameworks/SettingsCellularUI.framework",
    "/System/Library/PrivateFrameworks/PreferencesUI.framework"
  ]);
  if (!C) return null;
  try {
    if (has(C, "sharedInstance")) return C.sharedInstance();
  } catch (e) {}
  try { return C.alloc().init(); } catch (e) { return null; }
}

function preferredDataContext(client) {
  if (!client) return null;
  const sels = [
    "getPreferredDataSubscriptionContextSync:",
    "getCurrentDataSubscriptionContextSync:"
  ];
  for (const sel of sels) {
    try {
      if (!has(client, sel)) continue;
      const ctx = client[sel.replace(/:/g, "_")](null);
      if (ctx) return ctx;
    } catch (e) {}
  }
  try {
    const Ctx = cls("CTXPCServiceSubscriptionContext");
    if (Ctx && has(Ctx, "contextWithSlot:")) {
      for (const slot of [1, 2, 0]) {
        try {
          const ctx = Ctx.contextWithSlot_(slot);
          if (ctx) return ctx;
        } catch (e) {}
      }
    }
  } catch (e) {}
  return null;
}

function cellRead() {
  try {
    const cache = dataCache();
    if (cache) {
      if (has(cache, "isCellularDataEnabled")) return !!cache.isCellularDataEnabled();
      if (has(cache, "cellularDataEnabled")) return !!cache.cellularDataEnabled();
    }
  } catch (e) {}
  try {
    const tm = shared("SBTelephonyManager", "sharedTelephonyManager") || shared("SBTelephonyManager", "sharedInstance");
    if (tm) {
      if (has(tm, "isCellularDataEnabled")) return !!tm.isCellularDataEnabled();
      if (has(tm, "cellularDataEnabled")) return !!tm.cellularDataEnabled();
    }
  } catch (e) {}
  return false;
}

function setCapabilityOnContext(client, ctx, want) {
  const names = ["dataAllowed", "cellularData", "internet"];
  for (const cap of names) {
    try {
      if (has(client, "context:setCapability:enabled:with:")) {
        client.context_setCapability_enabled_with_(ctx, cap, want ? 1 : 0, null);
        return true;
      }
    } catch (e) {
      log("LineageQS cap " + cap + ": " + e);
    }
  }
  try {
    if (has(client, "setDataEnabled:forContext:")) {
      client.setDataEnabled_forContext_(want ? 1 : 0, ctx);
      return true;
    }
  } catch (e) {}
  return false;
}

function cellSet(want) {
  holdCC(2200);
  let ok = false;
  try {
    const client = ctClient();
    const ctx = preferredDataContext(client);
    if (client && ctx) ok = setCapabilityOnContext(client, ctx, want) || ok;
  } catch (e) {
    log("LineageQS CT set: " + e);
  }
  try {
    const cache = dataCache();
    if (cache) {
      if (has(cache, "setCellularDataEnabled:")) {
        cache.setCellularDataEnabled_(want ? 1 : 0);
        ok = true;
      } else if (has(cache, "setDataEnabled:")) {
        cache.setDataEnabled_(want ? 1 : 0);
        ok = true;
      } else if (has(cache, "setCellularDataEnabled:specifier:")) {
        cache.setCellularDataEnabled_specifier_(want ? 1 : 0, null);
        ok = true;
      }
    }
  } catch (e) {
    log("LineageQS cache set: " + e);
  }
  try {
    const tm = shared("SBTelephonyManager", "sharedTelephonyManager") || shared("SBTelephonyManager", "sharedInstance");
    if (tm) {
      if (has(tm, "setCellularDataEnabled:")) { tm.setCellularDataEnabled_(want ? 1 : 0); ok = true; }
      else if (has(tm, "setIsCellularDataEnabled:")) { tm.setIsCellularDataEnabled_(want ? 1 : 0); ok = true; }
    }
  } catch (e) {}
  log("LineageQS mobile data -> " + (want ? "on" : "off") + " ok=" + ok);
  return ok;
}

function tileOn(id) {
  try {
    if (id === "wifi") {
      const w = wifiMgr();
      return !!(w && (has(w, "wiFiEnabled") ? w.wiFiEnabled() : w.isWiFiEnabled()));
    }
    if (id === "cell") return cellRead();
    if (id === "bt") {
      const b = btMgr();
      return !!(b && b.powered());
    }
    if (id === "airplane") {
      const a = airplaneMgr();
      return !!(a && a.isInAirplaneMode());
    }
    if (id === "flashlight") {
      const f = torchMgr();
      if (!f) return false;
      if (has(f, "level")) return Number(f.level()) > 0;
      return !!(has(f, "isOn") && f.isOn());
    }
    if (id === "rotation") {
      const o = orientMgr();
      return !!(o && !o.isUserLocked());
    }
    if (id === "dnd") {
      const f = focusMgr();
      return !!(f && f.activeActivity());
    }
    if (id === "battery") {
      return !!cls("NSProcessInfo").processInfo().isLowPowerModeEnabled();
    }
    if (id === "dark") {
      const s = styleArbiter();
      return !!(s && Number(s.currentStyle()) === 2);
    }
    if (id === "night") {
      const b = blueLight();
      if (b && has(b, "isEnabled")) return !!b.isEnabled();
    }
  } catch (e) {
    log("LineageQS state " + id + ": " + e);
  }
  return false;
}

function tileSet(id, on) {
  try {
    if (id === "wifi") {
      const w = wifiMgr();
      if (w && has(w, "setWiFiEnabled:")) w.setWiFiEnabled_(on ? 1 : 0);
      return;
    }
    if (id === "cell") { cellSet(on); return; }
    if (id === "bt") {
      const b = btMgr();
      if (!b) return;
      if (has(b, "setPowered:")) b.setPowered_(on ? 1 : 0);
      if (has(b, "setEnabled:")) b.setEnabled_(on ? 1 : 0);
      return;
    }
    if (id === "airplane") {
      const a = airplaneMgr();
      if (a && has(a, "setInAirplaneMode:")) a.setInAirplaneMode_(on ? 1 : 0);
      return;
    }
    if (id === "flashlight") {
      const f = torchMgr();
      if (!f) return;
      if (on && has(f, "turnFlashlightOnForReason:")) f.turnFlashlightOnForReason_("LineageQS");
      else if (!on && has(f, "turnFlashlightOffForReason:")) f.turnFlashlightOffForReason_("LineageQS");
      else if (has(f, "setLevel:")) f.setLevel_(on ? 1 : 0);
      return;
    }
    if (id === "rotation") {
      const o = orientMgr();
      if (!o) return;
      if (on && has(o, "unlock")) o.unlock();
      if (!on && has(o, "lock")) o.lock();
      return;
    }
    if (id === "dnd") {
      const f = focusMgr();
      if (!f) return;
      const act = on
        ? (has(f, "defaultActivity") ? f.defaultActivity() : null)
        : (has(f, "activeActivity") ? f.activeActivity() : null);
      if (act && has(f, "setActivity:active:reason:")) f.setActivity_active_reason_(act, on ? 1 : 0, "LineageQS");
      return;
    }
    if (id === "battery") {
      const b = lpmMgr();
      if (b && has(b, "setPowerMode:fromSource:")) b.setPowerMode_fromSource_(on ? 1 : 0, "LineageQS");
      return;
    }
    if (id === "dark") {
      const s = styleArbiter();
      const isOn = tileOn("dark");
      if (s && isOn !== on && has(s, "toggleCurrentStyle")) s.toggleCurrentStyle();
      return;
    }
    if (id === "night") {
      const b = blueLight();
      if (!b) return;
      if (has(b, "setActive:")) b.setActive_(on ? 1 : 0);
      else if (has(b, "setEnabled:")) b.setEnabled_(on ? 1 : 0);
    }
  } catch (e) {
    log("LineageQS set " + id + ": " + e);
  }
}

function openSettings(url) {
  if (!url) return;
  try {
    const ws = shared("LSApplicationWorkspace", "defaultWorkspace");
    if (ws && has(ws, "openSensitiveURL:withOptions:")) {
      ws.openSensitiveURL_withOptions_(cls("NSURL").URLWithString_(url), null);
      return;
    }
  } catch (e) {}
  try {
    UIApplication.sharedApplication().openURL_(cls("NSURL").URLWithString_(url));
  } catch (e) {}
}

function getBrightness() {
  try {
    const c = brightnessClient();
    if (c && has(c, "copyPropertyForKey:")) {
      const v = c.copyPropertyForKey_("DisplayBrightness");
      if (v != null) return Math.max(0, Math.min(1, Number(v)));
    }
  } catch (e) {}
  try { return Math.max(0, Math.min(1, Number(UIScreen.mainScreen().brightness()))); } catch (e) {}
  return 0.5;
}

function setBrightness(v) {
  v = Math.max(0.01, Math.min(1, Number(v)));
  try {
    const c = brightnessClient();
    if (c && has(c, "setProperty:forKey:")) {
      c.setProperty_forKey_(v, "DisplayBrightness");
      return;
    }
  } catch (e) {}
  try { UIScreen.mainScreen().setBrightness_(v); } catch (e) {}
}

function mediaLine() {
  try {
    const m = shared("SBMediaController", "sharedInstance");
    if (!m || !m.isPlaying()) return "";
    return "Now playing";
  } catch (e) {}
  return "";
}

function clockText() {
  try {
    const d = cls("NSDate").date();
    const f = cls("NSDateFormatter").alloc().init();
    f.setDateFormat_("EEEE, d MMMM  •  HH:mm");
    return String(f.stringFromDate_(d));
  } catch (e) {}
  return "Quick Settings";
}

// ---------- overlay UI ----------
function hideOverlayWindow() {
  overlayShown = false;
  if (overlayWin) {
    try { overlayWin.setHidden_(1); } catch (e) {}
  }
  if (stockHidden) setStockHidden(false);
}

function addTap(view, tag) {
  view.setTag_(tag);
  view.setUserInteractionEnabled_(true);
  try {
    const gr = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(view, "updateUserActivityState:");
    view.addGestureRecognizer_(gr);
  } catch (e) {}
  try {
    const lp = cls("UILongPressGestureRecognizer").alloc().initWithTarget_action_(view, "buildMenuWithBuilder:");
    lp.setMinimumPressDuration_(0.45);
    view.addGestureRecognizer_(lp);
  } catch (e) {}
}

function addPan(view, tag) {
  view.setTag_(tag);
  view.setUserInteractionEnabled_(true);
  try {
    const gr = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(view, "updateUserActivityState:");
    view.addGestureRecognizer_(gr);
  } catch (e) {}
}

function makeLabel(text, size, color, weight) {
  const l = UILabel.alloc().init();
  l.setText_(text);
  l.setTextColor_(color);
  try { l.setFont_(UIFont.systemFontOfSize_weight_(size, weight == null ? 0.23 : weight)); } catch (e) {
    l.setFont_(UIFont.systemFontOfSize_(size));
  }
  l.setNumberOfLines_(2);
  return l;
}

function symbolImage(name, color) {
  try {
    const img = UIImage.systemImageNamed_(name);
    if (!img) return null;
    const templ = has(img, "imageWithRenderingMode:") ? img.imageWithRenderingMode_(2) : img;
    const iv = UIImageView.alloc().init();
    iv.setImage_(templ);
    iv.setTintColor_(color);
    iv.setContentMode_(1);
    iv.setUserInteractionEnabled_(false);
    return iv;
  } catch (e) {
    return null;
  }
}

function layoutOverlay() {
  if (!overlay) return;
  const sz = screenSize();
  const W = sz[0];
  const H = sz[1];
  if (overlayWin) overlayWin.setFrame_([0, 0, W, H]);
  overlay.setFrame_([0, 0, W, H]);
  const compact = !!pref("compact");
  const pad = 18;
  const gap = compact ? 8 : 10;
  const cols = 4;
  const tileW = (W - pad * 2 - gap * (cols - 1)) / cols;
  const tileH = compact ? Math.min(72, tileW * 0.92) : Math.min(84, tileW);
  const top = Math.max(54, H * 0.08);
  const th = theme();

  overlay.setBackgroundColor_(th.panel);
  if (grabber) {
    grabber.setFrame_([(W - 42) / 2, 12, 42, 5]);
    grabber.setBackgroundColor_(th.muted);
    round(grabber, 2.5);
  }
  if (clockLabel) {
    clockLabel.setFrame_([pad, top, W - pad * 2, 26]);
    clockLabel.setText_(clockText());
    clockLabel.setTextColor_(th.text);
  }
  if (subLabel) {
    const rgb = accentRGB();
    subLabel.setFrame_([pad, top + 26, W - pad * 2, 18]);
    subLabel.setTextColor_(rgba(rgb[0], rgb[1], rgb[2], 1));
  }

  const gridY = top + 56;
  for (let i = 0; i < tileViews.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = pad + col * (tileW + gap);
    const y = gridY + row * (tileH + gap);
    const wrap = tileViews[i];
    wrap.box.setFrame_([x, y, tileW, tileH]);
    if (wrap.icon) wrap.icon.setFrame_([tileW * 0.28, 12, tileW * 0.44, tileH * 0.42]);
    if (wrap.label) wrap.label.setFrame_([6, tileH - 28, tileW - 12, 22]);
  }

  const rows = Math.ceil(TILES.length / cols);
  const sliderY = gridY + rows * (tileH + gap) + 8;
  const sliderH = 48;
  if (brightTrack) {
    brightTrack.setFrame_([pad, sliderY, W - pad * 2, sliderH]);
    round(brightTrack, sliderH / 2);
    updateBrightFill();
  }
  if (mediaLabel) {
    mediaLabel.setFrame_([pad, sliderY + sliderH + 14, W - pad * 2, 22]);
    mediaLabel.setText_(mediaLine());
    mediaLabel.setTextColor_(th.muted);
  }
}

function updateBrightFill() {
  if (!brightTrack || !brightFill) return;
  const fr = brightTrack.frame();
  const w = fr[2] || 48;
  const h = fr[3] || 48;
  brightFill.setFrame_([0, 0, Math.max(h, w * getBrightness()), h]);
  round(brightFill, h / 2);
}

function paintTiles() {
  if (!overlayShown) return;
  const th = theme();
  const onCol = accentColor(1);
  const icOn = onIconColor();
  for (let i = 0; i < tileViews.length; i++) {
    const spec = TILES[i];
    const wrap = tileViews[i];
    const on = tileOn(spec.id);
    wrap.box.setBackgroundColor_(on ? onCol : th.tileOff);
    if (wrap.label) wrap.label.setTextColor_(on ? icOn : th.text);
    if (wrap.icon) wrap.icon.setTintColor_(on ? icOn : th.text);
  }
  if (clockLabel) clockLabel.setText_(clockText());
  if (subLabel) {
    const name = String(pref("accentColor") || "Blue");
    subLabel.setText_(name === "Custom Hex" ? String(pref("customHex") || "") : name);
  }
  if (mediaLabel) mediaLabel.setText_(mediaLine());
  updateBrightFill();
}

function ensureOverlayWindow() {
  if (overlayWin && overlay) return true;
  try {
    const sz = screenSize();
    const scene = findScene();
    const empty = UIWindow.alloc();
    overlayWin = scene ? empty.initWithWindowScene_(scene) : empty.initWithFrame_([0, 0, sz[0], sz[1]]);
    overlayWin.setTag_(OVERLAY_TAG);
    overlayWin.setFrame_([0, 0, sz[0], sz[1]]);
    overlayWin.setWindowLevel_(10000050);
    overlayWin.setBackgroundColor_(UIColor.clearColor());
    overlayWin.setOpaque_(0);
    overlayWin.setUserInteractionEnabled_(true);
    overlayWin.setHidden_(1);

    overlayVC = UIViewController.alloc().init();
    overlay = overlayVC.view();
    overlay.setTag_(OVERLAY_TAG);
    overlay.setUserInteractionEnabled_(true);
    overlayWin.setRootViewController_(overlayVC);

    const th = theme();
    overlay.setBackgroundColor_(th.panel);

    grabber = UIView.alloc().init();
    grabber.setUserInteractionEnabled_(false);
    overlay.addSubview_(grabber);

    clockLabel = makeLabel(clockText(), 20, th.text, 0.5);
    overlay.addSubview_(clockLabel);
    subLabel = makeLabel(String(pref("accentColor") || "Blue"), 13, accentColor(1), 0.3);
    overlay.addSubview_(subLabel);

    tileViews = [];
    for (let i = 0; i < TILES.length; i++) {
      const spec = TILES[i];
      const box = UIView.alloc().init();
      round(box, 26);
      addTap(box, TILE_TAG0 + i);
      const icon = symbolImage(spec.symbol, th.text);
      if (icon) box.addSubview_(icon);
      const lab = makeLabel(spec.title, 11, th.text, 0.4);
      lab.setTextAlignment_(1);
      box.addSubview_(lab);
      overlay.addSubview_(box);
      tileViews.push({ box, icon, label: lab, spec });
    }

    brightTrack = UIView.alloc().init();
    brightTrack.setBackgroundColor_(th.track);
    addPan(brightTrack, SLIDER_TAG);
    overlay.addSubview_(brightTrack);

    brightFill = UIView.alloc().init();
    brightFill.setBackgroundColor_(accentColor(1));
    brightFill.setUserInteractionEnabled_(false);
    brightTrack.addSubview_(brightFill);

    mediaLabel = makeLabel("", 13, th.muted, 0.2);
    overlay.addSubview_(mediaLabel);

    addPan(overlay, DISMISS_TAG);
    layoutOverlay();
    log("LineageQS overlay window ready");
    return true;
  } catch (e) {
    log("LineageQS overlay window err: " + e);
    overlayWin = null;
    overlay = null;
    return false;
  }
}

function showOverlay() {
  if (!ensureOverlayWindow()) {
    setStockHidden(false);
    return false;
  }
  try {
    layoutOverlay();
    overlayWin.setHidden_(0);
    overlayWin.setAlpha_(1);
    overlayShown = true;
    paintTiles();
    setStockHidden(true);
    return true;
  } catch (e) {
    log("LineageQS showOverlay: " + e);
    hideOverlayWindow();
    return false;
  }
}

function syncOverlay() {
  if (!active) {
    hideOverlayWindow();
    return;
  }
  if (ccPresented() || holdingCC()) {
    if (!overlayShown) showOverlay();
    else {
      try { overlayWin.setHidden_(0); } catch (e) {}
      const rgb = accentRGB().join(",");
      if (rgb !== lastAccent || isDark() !== lastDark) {
        lastAccent = rgb;
        lastDark = isDark();
        layoutOverlay();
      }
      paintTiles();
      if (!stockHidden) setStockHidden(true);
    }
  } else if (overlayShown) {
    hideOverlayWindow();
  }
}

function onTileTap(i) {
  const spec = TILES[i];
  if (!spec) return;
  if (spec.id === "cell") holdCC(2400);
  tileSet(spec.id, !tileOn(spec.id));
  after(0.05, paintTiles);
  after(0.35, paintTiles);
  after(0.9, paintTiles);
}

function onTileHold(i) {
  const spec = TILES[i];
  if (spec && spec.settings) openSettings(spec.settings);
}

function onBrightPan(sender) {
  try {
    const loc = sender.locationInView_(brightTrack);
    const w = brightTrack.frame()[2];
    setBrightness(loc[0] / Math.max(1, w));
    updateBrightFill();
  } catch (e) {}
}

function onDismissPan(sender) {
  try {
    const t = sender.translationInView_(overlay);
    const state = Number(sender.state());
    if ((state === 3 || state === 4) && t && t[1] < -70) dismissCC();
  } catch (e) {}
}

function setupGestures() {
  if (gesturesReady) return;
  gesturesReady = true;

  hook("UIView", "updateUserActivityState:", (self, orig, sender) => {
    try {
      const tag = Number(self.tag());
      if (tag >= TILE_TAG0 && tag < TILE_TAG0 + TILES.length) {
        onTileTap(tag - TILE_TAG0);
        return;
      }
      if (tag === SLIDER_TAG) {
        onBrightPan(sender);
        return;
      }
      if (tag === DISMISS_TAG || tag === OVERLAY_TAG) {
        onDismissPan(sender);
        return;
      }
    } catch (e) {
      log("LineageQS tap: " + e);
    }
    orig();
  });

  hook("UIView", "buildMenuWithBuilder:", (self, orig, sender) => {
    try {
      const tag = Number(self.tag());
      if (tag >= TILE_TAG0 && tag < TILE_TAG0 + TILES.length) {
        let state = 1;
        try { state = Number(sender.state()); } catch (e) {}
        if (state === 1) onTileHold(tag - TILE_TAG0);
        return;
      }
    } catch (e) {}
    orig();
  });
}

function setupDismissGuard() {
  const skip = (self, orig) => {
    if (holdingCC()) {
      log("LineageQS blocked CC dismiss (mobile data)");
      after(2.3, syncOverlay);
      return;
    }
    orig();
    after(0.05, syncOverlay);
  };
  for (const sel of ["dismissAnimated:", "dismissAnimated:completion:", "dismissAnimated:withCompletion:"]) {
    try { hook("SBControlCenterController", sel, skip); } catch (e) {}
  }
}

function setupCCHooks() {
  if (hooksReady) return;
  hooksReady = true;
  const onPresent = (self, orig) => {
    orig();
    after(0.03, syncOverlay);
    after(0.16, syncOverlay);
  };
  for (const sel of ["presentAnimated:", "presentAnimated:completion:", "_didPresent", "_willPresent"]) {
    try { hook("SBControlCenterController", sel, onPresent); } catch (e) {}
  }
  try {
    hook("CCUIMainViewController", "viewDidAppear:", (self, orig, animated) => {
      orig();
      after(0.02, syncOverlay);
    });
  } catch (e) {}
  try {
    hook("CCUIModularControlCenterOverlayViewController", "_didPresent", (self, orig) => {
      orig();
      after(0.02, syncOverlay);
    });
  } catch (e) {}
}

function start() {
  setupGestures();
  setupDismissGuard();
  setupCCHooks();
  if (stopPoll) stopPoll();
  stopPoll = every(0.25, () => {
    if (!active) return;
    syncOverlay();
  });
  log("LineageQS 1.1 ready, accent=" + pref("accentColor"));
}

onPrefs(() => {
  lastAccent = "";
  if (overlayShown) {
    layoutOverlay();
    paintTiles();
  }
});

onSwitch((on) => {
  active = !!on;
  if (!active) hideOverlayWindow();
  else syncOverlay();
});

try {
  start();
} catch (e) {
  log("LineageQS start: " + e);
}
