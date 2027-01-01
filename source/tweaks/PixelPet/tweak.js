// PixelPet tweak.js v1.1 for 34306/jinsb (iOS 27)
// Repo: https://github.com/Fluxxis/jinsb-pixelpet
// Pages source: https://fluxxis.github.io/jinsb-pixelpet/repo.json

const BASE_RAW = "https://raw.githubusercontent.com/Fluxxis/jinsb-pixelpet/main/Resources/PixelPet/";
const NEAREST = "nearest";

const UIApplication = cls("UIApplication");
const UIWindow = cls("UIWindow");
const UIViewController = cls("UIViewController");
const UIView = cls("UIView");
const UIImageView = cls("UIImageView");
const UIImage = cls("UIImage");
const UILabel = cls("UILabel");
const UIColor = cls("UIColor");
const UIFont = cls("UIFont");
const NSURL = cls("NSURL");
const NSData = cls("NSData");
const NSDate = cls("NSDate");
const NSCalendar = cls("NSCalendar");
const UIDevice = cls("UIDevice");
const SBMediaController = cls("SBMediaController");
const SBApp = cls("SpringBoard");

let petWin = null;
let containerView = null;
let bodyView = null;
let fallbackLabel = null;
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

function getScreenBounds() {
  try {
    const UIScreen = cls("UIScreen");
    if (UIScreen) {
      const b = UIScreen.mainScreen().bounds();
      if (b && b[2] > 0 && b[3] > 0) return [b[2], b[3]];
    }
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}

function findActiveScene() {
  try {
    if (!UIApplication) return null;
    const app = UIApplication.sharedApplication();
    if (!app) return null;
    const scenes = app.connectedScenes();
    if (!scenes) return null;
    const arr = scenes.allObjects ? scenes.allObjects() : scenes;
    if (!arr || !arr.length) return null;
    let firstScene = null;
    for (let i = 0; i < arr.length; i++) {
      const s = arr[i];
      if (!firstScene) firstScene = s;
      // UISceneActivationStateForegroundActive == 0
      try {
        if (Number(s.activationState()) === 0) return s;
      } catch (e) {}
    }
    return firstScene;
  } catch (e) {
    log("PixelPet scene err: " + e);
  }
  return null;
}

function findHostWindow() {
  try {
    const app = UIApplication ? UIApplication.sharedApplication() : null;
    if (!app) return null;
    const wins = app.windows ? app.windows() : null;
    if (wins && wins.length) {
      let best = null;
      let bestLevel = -1;
      for (let i = 0; i < wins.length; i++) {
        const w = wins[i];
        try {
          if (w.isHidden()) continue;
          const lvl = Number(w.windowLevel());
          if (lvl >= bestLevel && lvl < 2000) {
            bestLevel = lvl;
            best = w;
          }
        } catch (e) {}
      }
      if (best) return best;
    }
  } catch (e) {
    log("PixelPet hostWindow err: " + e);
  }
  return null;
}

function loadImage(relPath, cache) {
  if (cache[relPath]) return cache[relPath];
  try {
    const urlStr = BASE_RAW + relPath;
    const url = NSURL.URLWithString_(urlStr);
    if (!url) {
      log("PixelPet bad URL: " + urlStr);
      return null;
    }
    const data = NSData.dataWithContentsOfURL_(url);
    if (!data || Number(data.length()) === 0) {
      log("PixelPet empty/blocked download: " + relPath);
      return null;
    }
    const img = UIImage.imageWithData_(data);
    if (img) {
      cache[relPath] = img;
      log("PixelPet loaded: " + relPath + " (" + Number(data.length()) + " bytes)");
    } else {
      log("PixelPet decode failed: " + relPath);
    }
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

function ensureOverlay() {
  if (containerView) return true;

  const sz = getScreenBounds();
  const w = sz[0];
  const h = sz[1];
  let parentView = null;

  // Prefer UIWindow attached to active UIWindowScene (required on iOS 13-27)
  try {
    const scene = findActiveScene();
    if (scene && UIWindow.alloc().respondsToSelector_("initWithWindowScene:")) {
      petWin = UIWindow.alloc().initWithWindowScene_(scene);
      petWin.setFrame_([0, 0, w, h]);
      log("PixelPet created UIWindow with active UIWindowScene");
    } else {
      petWin = UIWindow.alloc().initWithFrame_([0, 0, w, h]);
      log("PixelPet created UIWindow without scene (fallback)");
    }
    petWin.setBackgroundColor_(UIColor.clearColor());
    petWin.setOpaque_(0);
    petWin.setUserInteractionEnabled_(0);
    petWin.setWindowLevel_(2050);

    const vc = UIViewController.alloc().init();
    vc.view().setBackgroundColor_(UIColor.clearColor());
    vc.view().setUserInteractionEnabled_(0);
    petWin.setRootViewController_(vc);
    petWin.setHidden_(0);
    whenGone(petWin, "setHidden:", 1);
    parentView = vc.view();
  } catch (e) {
    log("PixelPet UIWindow failed, trying host window: " + e);
    petWin = null;
  }

  // Secondary fallback: attach directly onto visible SpringBoard window
  if (!parentView) {
    const host = findHostWindow();
    if (!host) {
      log("PixelPet: no host window found");
      return false;
    }
    parentView = host;
    log("PixelPet attached directly to host window");
  }

  containerView = UIView.alloc().initWithFrame_([0, 0, 72, 92]);
  containerView.setBackgroundColor_(UIColor.clearColor());
  containerView.setUserInteractionEnabled_(0);
  parentView.addSubview_(containerView);
  whenGone(containerView, "removeFromSuperview", 0);

  bodyView = UIImageView.alloc().initWithFrame_([0, 12, 60, 76]);
  bodyView.setContentMode_(1); // UIViewContentModeScaleAspectFit
  setNearest(bodyView);
  containerView.addSubview_(bodyView);

  // Visible fallback if remote PNG cannot be downloaded in SpringBoard
  fallbackLabel = UILabel.alloc().initWithFrame_([0, 26, 68, 36]);
  fallbackLabel.setText_("(=^o^=)");
  fallbackLabel.setTextAlignment_(1); // center
  fallbackLabel.setTextColor_(UIColor.whiteColor());
  fallbackLabel.setBackgroundColor_(UIColor.colorWithWhite_alpha_(0.12, 0.78));
  fallbackLabel.setFont_(UIFont.monospacedSystemFontOfSize_weight_(13, 0.6));
  try {
    fallbackLabel.layer().setCornerRadius_(10);
    fallbackLabel.layer().setMasksToBounds_(1);
  } catch (e) {}
  fallbackLabel.setHidden_(0);
  containerView.addSubview_(fallbackLabel);

  fxView = UIImageView.alloc().initWithFrame_([40, 0, 26, 26]);
  fxView.setContentMode_(1);
  fxView.setHidden_(1);
  setNearest(fxView);
  containerView.addSubview_(fxView);

  log("PixelPet overlay ready on " + w + "x" + h);
  return true;
}

function applyPrefs() {
  if (!ensureOverlay()) return;

  const charId = pref("character") || "animal_cat";
  const size = Number(pref("size") || 76);
  const opacity = Number(pref("opacity") || 100) / 100.0;
  const pxPct = Number(pref("posX") || 86) / 100.0;
  const pyPct = Number(pref("posY") || 20) / 100.0;

  const sz = getScreenBounds();
  const w = sz[0];
  const h = sz[1];
  const viewW = Math.max(48, Math.round(size * 0.74));
  const viewH = size;

  baseX = Math.max(4, Math.min(w - viewW - 4, Math.round(w * pxPct - viewW * 0.5)));
  baseY = Math.max(48, Math.min(h - viewH - 32, Math.round(h * pyPct - viewH * 0.5)));

  containerView.setFrame_([baseX, baseY, viewW, viewH + 14]);
  containerView.setAlpha_(opacity);
  bodyView.setFrame_([0, 12, viewW, viewH]);
  fallbackLabel.setFrame_([0, Math.round(viewH * 0.3), viewW, 34]);

  const fxSize = Math.max(20, Math.min(34, Math.round(viewW * 0.48)));
  fxView.setFrame_([viewW - fxSize + 4, 0, fxSize, fxSize]);

  if (charId !== loadedChar) {
    const img = loadImage("characters/" + charId + "/base.png", imgCache);
    if (img) {
      bodyView.setImage_(img);
      fallbackLabel.setHidden_(1);
      loadedChar = charId;
    } else {
      fallbackLabel.setHidden_(0);
      fallbackLabel.setText_(charId.indexOf("cat") >= 0 ? "(=^o^=)" : "(•‿•)");
    }
  }

  containerView.setHidden_(active ? 0 : 1);
  if (petWin) petWin.setHidden_(active ? 0 : 1);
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
    return Number(cal.component_fromDate_(32, NSDate.date()));
  } catch (e) {
    return 12;
  }
}

function batteryInfo() {
  try {
    const dev = UIDevice.currentDevice();
    dev.setBatteryMonitoringEnabled_(1);
    const st = Number(dev.batteryState());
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
  if (!active || !containerView) return;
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
  const cf = containerView.frame();
  const cw = cf[2];
  const ch = cf[3];

  if (state === "music") {
    dy = (tickCount % 2 === 0) ? -6 : 0;
  } else if (state === "silent_pout") {
    dx = (tickCount % 4 === 0) ? -3 : (tickCount % 4 === 1 ? 3 : 0);
  } else if (state === "charge") {
    dy = (tickCount % 4 === 0) ? -3 : 0;
  } else if (state === "idle" && pref("wander")) {
    dy = (tickCount % 8 === 0) ? -4 : 0;
    if (tickCount % 16 === 0) facingLeft = !facingLeft;
    dx = facingLeft ? -6 : 0;
  }

  containerView.setFrame_([baseX + dx, baseY + dy, cw, ch]);
}

function start() {
  log("PixelPet v1.1 starting...");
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
  if (containerView) containerView.setHidden_(active ? 0 : 1);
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
