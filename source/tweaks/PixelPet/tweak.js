// PixelPet tweak.js for 34306/jinsb (iOS 27)
// Repo: https://github.com/Fluxxis/jinsb-pixelpet

const BASE_RAW = "https://raw.githubusercontent.com/Fluxxis/jinsb-pixelpet/main/Resources/PixelPet/";
const NEAREST = "nearest";

const UIWindow = cls("UIWindow");
const UIViewController = cls("UIViewController");
const UIImageView = cls("UIImageView");
const UIImage = cls("UIImage");
const UIColor = cls("UIColor");
const NSURL = cls("NSURL");
const NSData = cls("NSData");
const NSDate = cls("NSDate");
const NSCalendar = cls("NSCalendar");
const UIDevice = cls("UIDevice");
const SBMediaController = cls("SBMediaController");
const SBApp = cls("SpringBoard");

let petWin = null;
let bodyView = null;
let fxView = null;
let imgCache = {};
let fxCache = {};
let loadedChar = "";
let currentFx = "";
let active = true;
let tickCount = 0;
let stopLoop = null;
let baseX = 0;
let baseY = 0;
let facingLeft = false;

function loadImage(relPath, cache) {
  if (cache[relPath]) return cache[relPath];
  try {
    const url = NSURL.URLWithString_(BASE_RAW + relPath);
    if (!url) return null;
    const data = NSData.dataWithContentsOfURL_(url);
    if (!data) return null;
    const img = UIImage.imageWithData_(data);
    if (img) cache[relPath] = img;
    return img;
  } catch (e) {
    log("PixelPet loadImage err: " + e);
    return null;
  }
}

function setNearest(view) {
  try {
    const layer = view.layer();
    if (layer) {
      layer.setMagnificationFilter_(NEAREST);
      layer.setMinificationFilter_(NEAREST);
    }
  } catch (e) {}
}

function ensureWindow() {
  if (petWin) return;
  const w = device.width || 390;
  const h = device.height || 844;
  petWin = UIWindow.alloc().initWithFrame_([0, 0, w, h]);
  petWin.setBackgroundColor_(UIColor.clearColor());
  petWin.setOpaque_(0);
  petWin.setUserInteractionEnabled_(0); // full pass-through so apps are never blocked
  petWin.setWindowLevel_(2050);

  const vc = UIViewController.alloc().init();
  vc.view().setBackgroundColor_(UIColor.clearColor());
  vc.view().setUserInteractionEnabled_(0);
  petWin.setRootViewController_(vc);

  bodyView = UIImageView.alloc().initWithFrame_([0, 12, 60, 76]);
  bodyView.setContentMode_(1); // UIViewContentModeScaleAspectFit
  setNearest(bodyView);
  vc.view().addSubview_(bodyView);

  fxView = UIImageView.alloc().initWithFrame_([40, 0, 26, 26]);
  fxView.setContentMode_(1);
  fxView.setHidden_(1);
  setNearest(fxView);
  vc.view().addSubview_(fxView);

  petWin.setHidden_(0);
  whenGone(petWin, "setHidden:", 1);
}

function applyPrefs() {
  ensureWindow();
  const charId = pref("character") || "animal_cat";
  const size = Number(pref("size") || 76);
  const opacity = Number(pref("opacity") || 100) / 100.0;
  const pxPct = Number(pref("posX") || 86) / 100.0;
  const pyPct = Number(pref("posY") || 20) / 100.0;

  const w = device.width || 390;
  const h = device.height || 844;
  const viewW = Math.max(40, Math.round(size * 0.72));
  const viewH = size;

  baseX = Math.max(4, Math.min(w - viewW - 4, Math.round(w * pxPct - viewW * 0.5)));
  baseY = Math.max(44, Math.min(h - viewH - 28, Math.round(h * pyPct - viewH * 0.5)));

  bodyView.setFrame_([baseX, baseY + 12, viewW, viewH]);
  bodyView.setAlpha_(opacity);

  const fxSize = Math.max(20, Math.min(34, Math.round(viewW * 0.48)));
  fxView.setFrame_([baseX + viewW - fxSize + 4, baseY - 2, fxSize, fxSize]);
  fxView.setAlpha_(opacity);

  if (charId !== loadedChar) {
    const img = loadImage("characters/" + charId + "/base.png", imgCache);
    if (img) {
      bodyView.setImage_(img);
      loadedChar = charId;
    }
  }

  petWin.setHidden_(active ? 0 : 1);
}

function isMusicPlaying() {
  try {
    if (!SBMediaController) return false;
    const mc = SBMediaController.sharedInstance();
    return mc ? !!mc.isPlaying() : false;
  } catch (e) {
    return false;
  }
}

function isSilentMode() {
  try {
    if (!SBApp) return false;
    const app = SBApp.sharedApplication();
    if (!app) return false;
    const rc = app.ringerControl ? app.ringerControl() : null;
    if (rc && rc.isRingerMuted) return !!rc.isRingerMuted();
  } catch (e) {}
  return false;
}

function currentHour() {
  try {
    const cal = NSCalendar.currentCalendar();
    return Number(cal.component_fromDate_(32, NSDate.date())); // NSCalendarUnitHour = 1 << 5 = 32
  } catch (e) {
    return 12;
  }
}

function batteryInfo() {
  try {
    const dev = UIDevice.currentDevice();
    dev.setBatteryMonitoringEnabled_(1);
    const st = Number(dev.batteryState()); // 2 = charging, 3 = full
    const lvl = Number(dev.batteryLevel());
    return {
      charging: st === 2 || st === 3,
      low: !(st === 2 || st === 3) && lvl >= 0 && lvl <= 0.20,
    };
  } catch (e) {
    return { charging: false, low: false };
  }
}

function resolveState() {
  if (pref("silentPout") && isSilentMode()) return "silent_pout";
  if (isMusicPlaying()) return "music";
  const bat = batteryInfo();
  if (bat.charging) return "charge";
  if (bat.low) return "low_battery";
  const hr = currentHour();
  if (hr >= 0 && hr < 7) return "sleep";
  return "idle";
}

function fxForState(state) {
  if (state === "silent_pout") return "fx_mute_bubble";
  if (state === "music") return "fx_note";
  if (state === "charge") return "fx_bolt";
  if (state === "low_battery") return "fx_lowbat";
  if (state === "sleep") return "fx_zzz";
  return "";
}

function tick() {
  if (!active || !petWin || !bodyView) return;
  tickCount++;

  const state = resolveState();
  const fxName = fxForState(state);

  if (fxName !== currentFx) {
    currentFx = fxName;
    if (fxName) {
      const fxImg = loadImage("fx/" + fxName + ".png", fxCache);
      if (fxImg) {
        fxView.setImage_(fxImg);
        fxView.setHidden_(0);
      } else {
        fxView.setHidden_(1);
      }
    } else {
      fxView.setHidden_(1);
    }
  }

  let dy = 0;
  let dx = 0;
  const f = bodyView.frame();
  const viewW = f[2];
  const viewH = f[3];

  if (state === "music") {
    dy = (tickCount % 2 === 0) ? -6 : 0;
  } else if (state === "silent_pout") {
    dx = (tickCount % 4 === 0) ? -3 : (tickCount % 4 === 1 ? 3 : 0);
  } else if (state === "charge") {
    dy = (tickCount % 4 === 0) ? -3 : 0;
  } else if (state === "idle" && pref("wander")) {
    dy = (tickCount % 8 === 0) ? -4 : 0;
    if (tickCount % 16 === 0) {
      facingLeft = !facingLeft;
    }
    dx = facingLeft ? -6 : 0;
  }

  bodyView.setFrame_([baseX + dx, baseY + 12 + dy, viewW, viewH]);

  if (fxName) {
    const fxF = fxView.frame();
    const fxDy = (tickCount % 2 === 0) ? -3 : 0;
    fxView.setFrame_([baseX + dx + viewW - fxF[2] + 4, baseY - 2 + fxDy, fxF[2], fxF[3]]);
  }
}

function start() {
  applyPrefs();
  if (!stopLoop) {
    stopLoop = every(0.45, tick);
  }
}

onPrefs(() => {
  applyPrefs();
});

onSwitch((on) => {
  active = !!on;
  if (petWin) petWin.setHidden_(active ? 0 : 1);
  if (active) {
    applyPrefs();
    if (!stopLoop) stopLoop = every(0.45, tick);
  } else if (stopLoop) {
    stopLoop();
    stopLoop = null;
  }
});

start();
