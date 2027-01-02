// OP About Phone 1.1 for 34306/jinsb (iOS 27)
// OxygenOS-style About page, rewritten for SpringBoard. Settings itself is not injected.
// The overlay starts below the real Settings navigation bar, so the system Back button stays usable.

const PREFS = "com.apple.Preferences";

const say = (...a) => log("OPAboutPhone:", ...a);
const attempt = (what, fn, otherwise) => { try { return fn(); } catch (e) { say(what, e); return otherwise; } };
const has = (o, sel) => { try { return !!(o && o.respondsToSelector_(sel)); } catch (e) { return false; } };

const PHONES = {
  "iPhone8,1": ["iPhone 6s", "A9", 1715, "Front 5MP", "Rear 12MP"],
  "iPhone8,2": ["iPhone 6s Plus", "A9", 2750, "Front 5MP", "Rear 12MP"],
  "iPhone8,4": ["iPhone SE", "A9", 1624, "Front 1.2MP", "Rear 12MP"],
  "iPhone9,1": ["iPhone 7", "A10 Fusion", 1960, "Front 7MP", "Rear 12MP"],
  "iPhone9,3": ["iPhone 7", "A10 Fusion", 1960, "Front 7MP", "Rear 12MP"],
  "iPhone9,2": ["iPhone 7 Plus", "A10 Fusion", 2900, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone9,4": ["iPhone 7 Plus", "A10 Fusion", 2900, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone10,1": ["iPhone 8", "A11 Bionic", 1821, "Front 7MP", "Rear 12MP"],
  "iPhone10,4": ["iPhone 8", "A11 Bionic", 1821, "Front 7MP", "Rear 12MP"],
  "iPhone10,2": ["iPhone 8 Plus", "A11 Bionic", 2691, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone10,5": ["iPhone 8 Plus", "A11 Bionic", 2691, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone10,3": ["iPhone X", "A11 Bionic", 2716, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone10,6": ["iPhone X", "A11 Bionic", 2716, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone11,8": ["iPhone XR", "A12 Bionic", 2942, "Front 7MP", "Rear 12MP"],
  "iPhone11,2": ["iPhone XS", "A12 Bionic", 2658, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone11,4": ["iPhone XS Max", "A12 Bionic", 3174, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone11,6": ["iPhone XS Max", "A12 Bionic", 3174, "Front 7MP", "Rear 12MP+12MP"],
  "iPhone12,1": ["iPhone 11", "A13 Bionic", 3110, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone12,3": ["iPhone 11 Pro", "A13 Bionic", 3046, "Front 12MP", "Rear 12MP+12MP+12MP"],
  "iPhone12,5": ["iPhone 11 Pro Max", "A13 Bionic", 3969, "Front 12MP", "Rear 12MP+12MP+12MP"],
  "iPhone12,8": ["iPhone SE (2nd)", "A13 Bionic", 1821, "Front 7MP", "Rear 12MP"],
  "iPhone13,1": ["iPhone 12 mini", "A14 Bionic", 2227, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone13,2": ["iPhone 12", "A14 Bionic", 2815, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone13,3": ["iPhone 12 Pro", "A14 Bionic", 2815, "Front 12MP", "Rear 12MP+12MP+12MP"],
  "iPhone13,4": ["iPhone 12 Pro Max", "A14 Bionic", 3687, "Front 12MP", "Rear 12MP+12MP+12MP"],
  "iPhone14,4": ["iPhone 13 mini", "A15 Bionic", 2406, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone14,5": ["iPhone 13", "A15 Bionic", 3227, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone14,2": ["iPhone 13 Pro", "A15 Bionic", 3095, "Front 12MP", "Rear 12MP+12MP+12MP"],
  "iPhone14,3": ["iPhone 13 Pro Max", "A15 Bionic", 4352, "Front 12MP", "Rear 12MP+12MP+12MP"],
  "iPhone14,6": ["iPhone SE (3rd)", "A15 Bionic", 2018, "Front 7MP", "Rear 12MP"],
  "iPhone14,7": ["iPhone 14", "A15 Bionic", 3279, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone14,8": ["iPhone 14 Plus", "A15 Bionic", 4325, "Front 12MP", "Rear 12MP+12MP"],
  "iPhone15,2": ["iPhone 14 Pro", "A16 Bionic", 3200, "Front 12MP", "Rear 48MP+12MP+12MP"],
  "iPhone15,3": ["iPhone 14 Pro Max", "A16 Bionic", 4323, "Front 12MP", "Rear 48MP+12MP+12MP"],
  "iPhone15,4": ["iPhone 15", "A16 Bionic", 3349, "Front 12MP", "Rear 48MP+12MP"],
  "iPhone15,5": ["iPhone 15 Plus", "A16 Bionic", 4383, "Front 12MP", "Rear 48MP+12MP"],
  "iPhone16,1": ["iPhone 15 Pro", "A17 Pro", 3274, "Front 12MP", "Rear 48MP+12MP+12MP"],
  "iPhone16,2": ["iPhone 15 Pro Max", "A17 Pro", 4422, "Front 12MP", "Rear 48MP+12MP+12MP"],
  "iPhone17,3": ["iPhone 16", "A18", 3561, "Front 12MP", "Rear 48MP+12MP"],
  "iPhone17,4": ["iPhone 16 Plus", "A18", 4674, "Front 12MP", "Rear 48MP+12MP"],
  "iPhone17,1": ["iPhone 16 Pro", "A18 Pro", 3582, "Front 12MP", "Rear 48MP+48MP+12MP"],
  "iPhone17,2": ["iPhone 16 Pro Max", "A18 Pro", 4685, "Front 12MP", "Rear 48MP+48MP+12MP"],
  "iPhone17,5": ["iPhone 16e", "A18", 3961, "Front 12MP", "Rear 48MP"],
  "iPhone18,3": ["iPhone 17", "A19", 3692, "Front 18MP", "Rear 48MP+48MP"],
  "iPhone18,4": ["iPhone Air", "A19 Pro", 3149, "Front 18MP", "Rear 48MP"],
  "iPhone18,1": ["iPhone 17 Pro", "A19 Pro", 3988, "Front 18MP", "Rear 48MP+48MP+48MP"],
  "iPhone18,2": ["iPhone 17 Pro Max", "A19 Pro", 4823, "Front 18MP", "Rear 48MP+48MP+48MP"]
};

const WORDS = {
  en: { about: "About", back: "Back", storage: "Storage", name: "Device name", cpu: "Processor", battery: "Battery", ram: "RAM", cameras: "Cameras", model: "Model number", build: "Build", chip: "Mobile Platform", cell: "lithium-ion battery" },
  ru: { about: "Об этом устройстве", back: "Назад", storage: "Память", name: "Имя устройства", cpu: "Процессор", battery: "Батарея", ram: "RAM", cameras: "Камеры", model: "Номер модели", build: "Сборка", chip: "Mobile Platform", cell: "литий-ионная батарея" },
  uk: { about: "Про цей пристрій", back: "Назад", storage: "Пам'ять", name: "Ім'я пристрою", cpu: "Процесор", battery: "Батарея", ram: "RAM", cameras: "Камери", model: "Номер моделі", build: "Збірка", chip: "Mobile Platform", cell: "літій-іонна батарея" },
  pl: { about: "To urządzenie", back: "Ogólne", storage: "Storage", name: "Device name", cpu: "Procesor", battery: "Bateria", ram: "RAM", cameras: "Aparaty", model: "Numer modelu", build: "Build", chip: "Mobile Platform", cell: "bateria litowo-jonowa" }
};

const ABOUT_TITLES = [
  "about", "about this iphone", "about this ipad",
  "об этом устройстве", "про цей пристрій", "пра гэта прылада",
  "to urządzenie", "informacje", "über dieses iphone",
  "à propos", "informazioni", "acerca de", "sobre este iphone",
  "关于本机", "關於本機", "このデバイスについて", "このiphoneについて"
];
const ABOUT_MARKERS = [
  "serial number", "серийный номер", "серійний номер", "numer seryjny",
  "model name", "имя модели", "название модели", "model number", "номер модели",
  "ios version", "версия ios", "версия по",
  "imei", "meid", "iccid", "carrier lock", "coverage",
  "parts and service", "certificate trust", "legal & regulatory",
  "серийный", "seryjny", "序列号", "シリアル番号"
];

let on = true;
let hooked = false;
let front = "";
let pageWin = null;
let pageOpen = false;
let watchStop = null;
let lastDetectLog = 0;
let visionReady = false;
let missCount = 0;

function prefOn(key, fallback) {
  const v = pref(key);
  return v === null || v === undefined ? fallback : !!v;
}
function prefText(key) {
  const v = pref(key);
  return v === null || v === undefined ? "" : String(v).trim();
}
function prefNum(key, fallback) {
  const v = Number(pref(key));
  return isFinite(v) ? v : fallback;
}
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
function findScene() {
  let best = null, most = -1;
  try {
    for (const s of asList(cls("UIApplication").sharedApplication().connectedScenes().allObjects())) {
      if (!s.isKindOfClass_(cls("UIWindowScene"))) continue;
      let score = 0;
      try { if (Number(s.activationState()) === 0) score += 1; } catch (e) {}
      try { if (String(s.session().role()) === "UIWindowSceneSessionRoleApplication") score += 2; } catch (e) {}
      if (score > most) { most = score; best = s; }
    }
  } catch (e) { say("scene", e); }
  return best;
}
function rgb(r, g, b, a) { return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a); }
function white(a) { return cls("UIColor").colorWithWhite_alpha_(1, a == null ? 1 : a); }
function black(a) { return cls("UIColor").colorWithWhite_alpha_(0, a == null ? 1 : a); }
function isDark() {
  return attempt("style", () => Number(cls("UIScreen").mainScreen().traitCollection().userInterfaceStyle()) !== 1, true);
}
function lang() {
  return attempt("lang", () => {
    const list = cls("NSLocale").preferredLanguages();
    const first = String(list.objectAtIndex_(0) || "en").toLowerCase();
    const code = first.split("-")[0];
    return WORDS[code] ? code : "en";
  }, "en");
}
function t(key) { return (WORDS[lang()] || WORDS.en)[key] || WORDS.en[key]; }
function sysctl(name) {
  return attempt("sysctl " + name, () => {
    const proc = cls("NSProcessInfo").processInfo();
    if (has(proc, "environment")) {
      const env = proc.environment();
      if (env && env.objectForKey_(name)) return String(env.objectForKey_(name));
    }
    return "";
  }, "");
}
function machineId() {
  const fromDevice = String(device.model || "");
  if (PHONES[fromDevice]) return fromDevice;
  const guesses = [
    attempt("hw", () => String(cls("UIDevice").currentDevice().valueForKey_("_machine") || ""), ""),
    attempt("machine", () => {
      const d = cls("UIDevice").currentDevice();
      return has(d, "machine") ? String(d.machine() || "") : "";
    }, ""),
    sysctl("SIMULATOR_MODEL_IDENTIFIER")
  ];
  for (const g of guesses) if (PHONES[g]) return g;
  const marketing = marketingFromUi();
  for (const id of Object.keys(PHONES)) if (PHONES[id][0] === marketing) return id;
  return fromDevice;
}
function marketingFromUi() {
  return attempt("localizedModel", () => {
    const d = cls("UIDevice").currentDevice();
    if (has(d, "localizedModel") && d.localizedModel()) return String(d.localizedModel());
    return String(d.model() || "iPhone");
  }, "iPhone");
}
function phoneInfo() {
  const id = machineId();
  const row = PHONES[id];
  if (row) return { id: id, name: row[0], chip: row[1], mah: row[2], front: row[3], rear: row[4] };
  return { id: id, name: marketingFromUi(), chip: "Apple Silicon", mah: 0, front: "Front camera", rear: "Rear camera" };
}
function plistVersion() {
  return attempt("plist", () => {
    const dict = cls("NSDictionary").dictionaryWithContentsOfFile_("/System/Library/CoreServices/SystemVersion.plist");
    if (!dict) return { version: "", build: "" };
    return {
      version: String(dict.objectForKey_("ProductVersion") || ""),
      build: String(dict.objectForKey_("ProductBuildVersion") || "")
    };
  }, { version: "", build: "" });
}
function deviceName() {
  return attempt("name", () => {
    const n = cls("UIDevice").currentDevice().name();
    return n ? String(n) : phoneInfo().name;
  }, phoneInfo().name);
}
function ramText() {
  return attempt("ram", () => {
    const bytes = Number(cls("NSProcessInfo").processInfo().physicalMemory());
    if (!(bytes > 0)) return "—";
    return (Math.round((bytes / 1073741824) * 10) / 10).toFixed(1) + " GB";
  }, "—");
}
function storagePair() {
  return attempt("storage", () => {
    const attrs = cls("NSFileManager").defaultManager().attributesOfFileSystemForPath_error_("/var/mobile", null);
    if (!attrs) return { used: 0, total: 0, text: "—" };
    const total = Number(attrs.objectForKey_("NSFileSystemSize").unsignedLongLongValue());
    const free = Number(attrs.objectForKey_("NSFileSystemFreeSize").unsignedLongLongValue());
    const totalGB = total / 1000000000;
    const usedGB = Math.max(0, (total - free) / 1000000000);
    const shownTotal = totalGB >= 100 ? Math.round(totalGB) : Math.round(totalGB * 10) / 10;
    return { used: usedGB, total: totalGB, text: Math.round(usedGB) + " GB / " + shownTotal + " GB" };
  }, { used: 0, total: 1, text: "—" });
}
function modelNumber() {
  return attempt("modelno", () => {
    const d = cls("UIDevice").currentDevice();
    if (has(d, "valueForKey:")) {
      const v = d.valueForKey_("_productType") || d.valueForKey_("model");
      if (v && String(v).indexOf("iPhone") !== 0) return String(v);
    }
    return phoneInfo().id || "iPhone";
  }, phoneInfo().id || "iPhone");
}
function wallpaper() {
  const paths = [
    "/var/mobile/Library/SpringBoard/HomeBackgroundThumbnail.jpg",
    "/var/mobile/Library/SpringBoard/LockBackgroundThumbnail.jpg"
  ];
  for (const p of paths) {
    const img = attempt("wall " + p, () => cls("UIImage").imageWithContentsOfFile_(p), null);
    if (img) return img;
  }
  return null;
}
function symbol(name, size) {
  return attempt("symbol " + name, () => {
    const UIImage = cls("UIImage");
    if (!has(UIImage, "systemImageNamed:")) return null;
    let img = UIImage.systemImageNamed_(name);
    if (img && has(UIImage, "systemImageNamed:withConfiguration:") && cls("UIImageSymbolConfiguration")) {
      const cfg = cls("UIImageSymbolConfiguration").configurationWithPointSize_weight_(size || 16, 0.3);
      img = UIImage.systemImageNamed_withConfiguration_(name, cfg) || img;
    }
    return img;
  }, null);
}

function makeWindow(frame, level) {
  const empty = cls("UIWindow").alloc();
  const scene = findScene();
  const win = scene ? empty.initWithWindowScene_(scene) : empty.initWithFrame_(frame);
  if (!win) return null;
  win.setFrame_(frame);
  win.setWindowLevel_(level);
  win.setBackgroundColor_(cls("UIColor").clearColor());
  const vc = cls("UIViewController").alloc().init();
  win.setRootViewController_(vc);
  return win;
}
function rootOf(win) {
  try { return win.rootViewController().view(); } catch (e) { return win; }
}
function clearView(view) {
  if (!view) return;
  for (const sub of asList(view.subviews())) attempt("clear", () => sub.removeFromSuperview());
  attempt("layers", () => {
    const layers = asList(view.layer().sublayers());
    for (const layer of layers) {
      try { if (String(layer.class()).indexOf("CAGradientLayer") >= 0) layer.removeFromSuperlayer(); } catch (e) {}
    }
  });
}
function addGradient(view, frame, colors, start, end) {
  const g = cls("CAGradientLayer").layer();
  g.setFrame_(frame);
  const cg = [];
  for (const c of colors) cg.push(c.CGColor());
  g.setColors_(cg);
  g.setStartPoint_(start || [0, 0]);
  g.setEndPoint_(end || [1, 1]);
  view.layer().insertSublayer_atIndex_(g, 0);
  return g;
}
function label(parent, frame, text, size, weight, color, align) {
  const l = cls("UILabel").alloc().initWithFrame_(frame);
  l.setText_(text);
  l.setFont_(cls("UIFont").systemFontOfSize_weight_(size, weight));
  l.setTextColor_(color);
  l.setTextAlignment_(align == null ? 0 : align);
  l.setUserInteractionEnabled_(false);
  parent.addSubview_(l);
  return l;
}
function navHeight() {
  const [, H] = screenSize();
  try {
    const insets = cls("UIApplication").sharedApplication().windows().firstObject().safeAreaInsets();
    if (insets && insets[0] > 20) return Math.round(insets[0] + 52);
  } catch (e) {}
  return H >= 800 ? 108 : 96;
}

function collectInfo() {
  const phone = phoneInfo();
  const sys = plistVersion();
  const store = storagePair();
  const version = prefText("versionOverride") || sys.version || String(device.system || "");
  const build = prefText("buildOverride") || sys.build || "";
  const marketing = prefText("modelOverride") || phone.name;
  return {
    marketing: marketing,
    version: version,
    build: build,
    deviceName: deviceName(),
    chip: phone.chip,
    ram: ramText(),
    battery: phone.mah ? (phone.mah + " mAh") : "—",
    camerasMain: phone.front,
    camerasSub: phone.rear,
    model: modelNumber(),
    storage: store
  };
}

function closePage() {
  pageOpen = false;
  missCount = 0;
  if (pageWin) {
    pageWin.setHidden_(true);
    pageWin.setUserInteractionEnabled_(false);
  }
}

function specRow(parent, y, w, icon, title, value, sub, dark) {
  const rowH = sub ? 62 : 52;
  const iv = symbol(icon, 16);
  if (iv) {
    const img = cls("UIImageView").alloc().initWithFrame_([18, y + 16, 20, 20]);
    img.setImage_(iv);
    img.setTintColor_(dark ? white(0.92) : black(0.82));
    img.setContentMode_(1);
    parent.addSubview_(img);
  }
  label(parent, [iv ? 48 : 18, y + 8, w - 66, 18], title, 13, 0.2, dark ? white(0.55) : black(0.45), 0);
  label(parent, [iv ? 48 : 18, y + 26, w - 66, 20], value, 16, 0.35, dark ? white(0.96) : black(0.92), 0);
  if (sub) label(parent, [iv ? 48 : 18, y + 44, w - 66, 16], sub, 12, 0.1, dark ? white(0.42) : black(0.4), 0);
  return rowH;
}

function buildPage() {
  const [W, H] = screenSize();
  const dark = isDark();
  const info = collectInfo();
  const top = navHeight();
  if (!pageWin) pageWin = makeWindow([0, top, W, H - top], 1400);
  if (!pageWin) return;
  pageWin.setFrame_([0, top, W, H - top]);
  const root = rootOf(pageWin);
  clearView(root);
  root.setBackgroundColor_(dark ? black(1) : rgb(0.95, 0.95, 0.97, 1));

  const scroll = cls("UIScrollView").alloc().initWithFrame_([0, 0, W, H - top]);
  scroll.setAlwaysBounceVertical_(true);
  scroll.setShowsVerticalScrollIndicator_(false);
  root.addSubview_(scroll);

  const pad = 16;
  const inner = W - pad * 2;
  let y = 8;
  const heroH = Math.round(inner * 0.72);
  const hero = cls("UIView").alloc().initWithFrame_([pad, y, inner, heroH]);
  hero.layer().setCornerRadius_(28);
  hero.layer().setMasksToBounds_(true);
  scroll.addSubview_(hero);

  const style = String(pref("heroStyle") || "Gradient");
  const wall = style === "Wallpaper" ? wallpaper() : null;
  if (wall) {
    const iv = cls("UIImageView").alloc().initWithFrame_([0, 0, inner, heroH]);
    iv.setImage_(wall);
    iv.setContentMode_(2);
    iv.setClipsToBounds_(true);
    hero.addSubview_(iv);
    if (prefOn("blur", false) && cls("UIBlurEffect")) {
      const blur = cls("UIVisualEffectView").alloc().initWithEffect_(cls("UIBlurEffect").effectWithStyle_(2));
      blur.setFrame_([0, 0, inner, heroH]);
      blur.setAlpha_(Math.max(0.15, prefNum("blurAmount", 50) / 100));
      hero.addSubview_(blur);
    }
  } else {
    addGradient(hero, [0, 0, inner, heroH], [
      rgb(0.72, 0.12, 0.16, 1),
      rgb(0.98, 0.42, 0.12, 1),
      rgb(0.99, 0.78, 0.18, 1),
      rgb(0.86, 0.22, 0.55, 1)
    ], [0, 0], [1, 1]);
  }
  if (prefOn("dim", false) || wall) {
    const dim = cls("UIView").alloc().initWithFrame_([0, 0, inner, heroH]);
    dim.setBackgroundColor_(black(prefOn("dim", false) ? prefNum("dimAmount", 35) / 100 : (wall ? 0.28 : 0)));
    dim.setUserInteractionEnabled_(false);
    hero.addSubview_(dim);
  }

  label(hero, [16, 22, inner - 32, 22], info.marketing, 16, 0.3, white(0.95), 1);
  label(hero, [16, heroH * 0.28, inner - 32, 64], "iOS", 56, 0.7, white(1), 1);
  label(hero, [16, heroH * 0.28 + 62, inner - 32, 28], info.version, 22, 0.4, white(0.96), 1);
  if (info.build) {
    const pillW = Math.min(inner - 48, 18 + info.build.length * 9 + 54);
    const pill = cls("UIView").alloc().initWithFrame_( [Math.round((inner - pillW) / 2), heroH * 0.28 + 100, pillW, 28] );
    pill.setBackgroundColor_(white(0.22));
    pill.layer().setCornerRadius_(14);
    pill.layer().setMasksToBounds_(true);
    hero.addSubview_(pill);
    label(pill, [0, 0, pillW, 28], t("build") + " " + info.build, 13, 0.35, white(1), 1);
  }
  const bar = cls("UIView").alloc().initWithFrame_([inner * 0.28, heroH - 22, inner * 0.44, 5]);
  bar.layer().setCornerRadius_(2.5);
  bar.layer().setMasksToBounds_(true);
  hero.addSubview_(bar);
  addGradient(bar, [0, 0, inner * 0.44, 5], [rgb(0.35, 0.55, 1, 1), rgb(0.95, 0.45, 0.2, 1), rgb(0.95, 0.85, 0.25, 1)], [0, 0.5], [1, 0.5]);

  y += heroH + 22;
  const storeH = 78;
  const store = cls("UIView").alloc().initWithFrame_([pad, y, inner, storeH]);
  scroll.addSubview_(store);
  const drive = symbol("internaldrive", 18);
  if (drive) {
    const img = cls("UIImageView").alloc().initWithFrame_([4, 8, 22, 22]);
    img.setImage_(drive);
    img.setTintColor_(dark ? white(0.9) : black(0.8));
    store.addSubview_(img);
  }
  label(store, [drive ? 32 : 4, 8, inner * 0.45, 22], t("storage"), 16, 0.3, dark ? white(0.95) : black(0.9), 0);
  label(store, [inner * 0.42, 8, inner * 0.58 - 4, 22], info.storage.text, 16, 0.35, dark ? white(0.95) : black(0.9), 2);
  const track = cls("UIView").alloc().initWithFrame_([4, 46, inner - 8, 8]);
  track.setBackgroundColor_(dark ? white(0.12) : black(0.08));
  track.layer().setCornerRadius_(4);
  track.layer().setMasksToBounds_(true);
  store.addSubview_(track);
  const frac = info.storage.total > 0 ? Math.min(1, Math.max(0.04, info.storage.used / info.storage.total)) : 0.4;
  const fill = cls("UIView").alloc().initWithFrame_([0, 0, (inner - 8) * frac, 8]);
  fill.layer().setCornerRadius_(4);
  fill.layer().setMasksToBounds_(true);
  track.addSubview_(fill);
  addGradient(fill, [0, 0, (inner - 8) * frac, 8], [rgb(0.35, 0.55, 1, 1), rgb(0.98, 0.55, 0.18, 1)], [0, 0.5], [1, 0.5]);

  y += storeH + 8;
  const rows = [
    ["iphone", t("name"), info.deviceName, ""],
    ["cpu", t("cpu"), info.chip, t("chip")],
    ["battery.100", t("battery"), info.battery, t("cell")],
    ["memorychip", t("ram"), info.ram, ""],
    ["camera", t("cameras"), info.camerasMain, info.camerasSub],
    ["number", t("model"), info.model, ""]
  ];
  for (let i = 0; i < rows.length; i++) {
    const h = specRow(scroll, y, W, rows[i][0], rows[i][1], rows[i][2], rows[i][3], dark);
    y += h;
    if (i < rows.length - 1) {
      const sep = cls("UIView").alloc().initWithFrame_([48, y, W - 64, 0.5]);
      sep.setBackgroundColor_(dark ? white(0.12) : black(0.08));
      scroll.addSubview_(sep);
    }
  }
  y += 36;
  scroll.setContentSize_([W, y]);
}

function openPage() {
  if (!on) return;
  buildPage();
  if (!pageWin) return;
  pageOpen = true;
  missCount = 0;
  pageWin.setHidden_(false);
  pageWin.setUserInteractionEnabled_(true);
  say("opened", collectInfo().marketing, collectInfo().version);
}

function settingsFront() {
  if (front === PREFS) return true;
  return attempt("front", () => {
    const app = cls("UIApplication").sharedApplication();
    if (has(app, "_accessibilityFrontMostApplication")) {
      const fa = app._accessibilityFrontMostApplication();
      if (fa && has(fa, "bundleIdentifier")) return String(fa.bundleIdentifier() || "") === PREFS;
    }
    return false;
  }, false);
}

function pushText(out, value) {
  if (value === null || value === undefined) return;
  const text = String(value).trim();
  if (text) out.push(text);
}
function walkAX(obj, out, depth) {
  if (!obj || depth > 10 || out.length > 80) return;
  attempt("ax", () => {
    if (has(obj, "accessibilityLabel")) pushText(out, obj.accessibilityLabel());
    if (has(obj, "accessibilityValue")) pushText(out, obj.accessibilityValue());
    if (has(obj, "text")) pushText(out, obj.text());
    if (has(obj, "title")) pushText(out, obj.title());
  });
  attempt("ax kids", () => {
    if (has(obj, "accessibilityElements")) {
      for (const el of asList(obj.accessibilityElements())) walkAX(el, out, depth + 1);
    }
  });
  attempt("ax views", () => {
    if (has(obj, "subviews")) {
      for (const sub of asList(obj.subviews())) walkAX(sub, out, depth + 1);
    }
  });
}
function axTexts() {
  const out = [];
  const names = ["_UIScenePresentationView", "_UISceneHostingView", "_UISceneLayerHostContainerView", "FBSceneHostView", "_UIRemoteView"];
  for (const name of names) {
    if (!cls(name)) continue;
    try { for (const view of views(name)) walkAX(view, out, 0); } catch (e) {}
  }
  return out;
}
function joined(list) {
  return list.join(" | ").toLowerCase();
}
function hasMarker(list) {
  const text = joined(list);
  for (const marker of ABOUT_MARKERS) if (text.indexOf(marker) >= 0) return true;
  return false;
}
function titleLooksAbout(list) {
  for (const raw of list) {
    const text = String(raw).trim().toLowerCase();
    for (const title of ABOUT_TITLES) {
      if (text === title || text.indexOf(title) === 0) return true;
    }
  }
  return false;
}
function ensureVision() {
  if (visionReady || cls("VNRecognizeTextRequest")) return (visionReady = !!cls("VNRecognizeTextRequest"));
  try {
    if (typeof T !== "undefined" && T.C && T.mem) {
      try { T.C("dlopen", T.mem("/System/Library/Frameworks/Vision.framework/Vision"), 1n); }
      catch (e) { T.C("dlopen", T.mem("/System/Library/Frameworks/Vision.framework/Vision"), 1); }
    }
  } catch (e) { say("vision", e); }
  visionReady = !!cls("VNRecognizeTextRequest");
  return visionReady;
}
function captureScreen() {
  try {
    if (typeof T !== "undefined" && T.C) {
      for (const name of ["_UICreateScreenUIImage", "_UICreateScreenUIImageWithRotation"]) {
        let p = 0;
        try { p = T.C(name, 1n); } catch (e) { try { p = T.C(name, 1); } catch (e2) { continue; } }
        if (!p) continue;
        try { return T.wrap(T.nativeAt(p)); } finally { try { T.C("objc_release", p); } catch (e) {} }
      }
    }
  } catch (e) {}
  return attempt("scene snap", () => {
    const scene = prefsScene();
    if (!scene) return null;
    let snap = null;
    if (has(scene, "createSnapshot")) snap = scene.createSnapshot();
    if (!snap && has(scene, "snapshotContext") && has(scene, "createSnapshotWithContext:")) snap = scene.createSnapshotWithContext_(scene.snapshotContext());
    if (!snap) return null;
    if (has(snap, "capture")) try { snap.capture(); } catch (e) {}
    if (has(snap, "CGImage") && snap.CGImage()) return cls("UIImage").imageWithCGImage_(snap.CGImage());
    return null;
  }, null);
}
function prefsScene() {
  return attempt("prefs scene", () => {
    const helper = cls("MWSceneHelper");
    if (helper && has(helper, "getFBScene:")) {
      const scene = helper.getFBScene_(PREFS);
      if (scene) return scene;
    }
    const mgr = cls("FBSceneManager") && cls("FBSceneManager").sharedInstance();
    if (mgr && has(mgr, "sceneWithIdentifier:")) return mgr.sceneWithIdentifier_(PREFS);
    return null;
  }, null);
}
function ocrTexts(image) {
  if (!image || !ensureVision()) return [];
  return attempt("ocr", () => {
    const req = cls("VNRecognizeTextRequest").alloc().init();
    try { req.setRecognitionLevel_(1); } catch (e) {}
    const handler = cls("VNImageRequestHandler").alloc().initWithCGImage_options_(image.CGImage(), null);
    handler.performRequests_error_([req], null);
    const out = [];
    for (const item of asList(req.results())) {
      try {
        const top = item.topCandidates_(1);
        const first = asList(top)[0];
        if (first && has(first, "string")) pushText(out, first.string());
      } catch (e) {}
    }
    return out;
  }, []);
}
function aboutVisible() {
  const ax = axTexts();
  if (hasMarker(ax)) return true;
  const image = captureScreen();
  if (!image) return pageOpen && settingsFront() && missCount < 3;
  const texts = ocrTexts(image);
  if (hasMarker(texts)) return true;
  if (pageOpen && titleLooksAbout(texts.slice(0, 5))) return true;
  const now = Date.now();
  if (now - lastDetectLog > 4000) {
    lastDetectLog = now;
    say("scan", "ax", ax.length, "ocr", texts.length, texts.slice(0, 6).join(" / "));
  }
  return false;
}

function watch() {
  if (!on) return;
  const nowFront = settingsFront() ? PREFS : (front === PREFS ? "" : front);
  if (nowFront === PREFS) front = PREFS;
  else if (front === PREFS && !settingsFront()) front = "";
  if (front !== PREFS) {
    if (pageOpen) closePage();
    return;
  }
  const visible = aboutVisible();
  if (visible) {
    missCount = 0;
    if (!pageOpen) openPage();
    else if (pageWin) {
      const [W, H] = screenSize();
      const top = navHeight();
      pageWin.setFrame_([0, top, W, H - top]);
    }
  } else if (pageOpen) {
    missCount += 1;
    if (missCount >= 2) closePage();
  }
}

function setupHooks() {
  if (hooked) return;
  hooked = true;
  hook("SpringBoard", "frontDisplayDidChange:", (self, orig, display) => {
    orig();
    front = display && has(display, "bundleIdentifier") ? String(display.bundleIdentifier() || "") : "";
    after(0.05, watch);
  });
}

function boot() {
  if (!cls("UIApplication") || !cls("UIApplication").sharedApplication()) return false;
  setupHooks();
  onSwitch(state => {
    on = state;
    if (!on) closePage();
    else watch();
  });
  onPrefs(() => { if (pageOpen) buildPage(); });
  if (!watchStop) watchStop = every(0.55, watch);
  watch();
  say("1.1 ready", machineId(), phoneInfo().name);
  return true;
}

say("1.1");
if (!attempt("boot", boot, false)) {
  say("waiting for SpringBoard");
  const stop = every(1.5, () => { if (attempt("boot", boot, false)) stop(); });
}
