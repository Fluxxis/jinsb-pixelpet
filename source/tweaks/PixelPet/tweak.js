// PixelPet tweak.js v1.3 for 34306/jinsb (iOS 27)
// All 24 characters + 7 FX icons are embedded offline as base64 PNGs.
// Repo: https://github.com/Fluxxis/jinsb-pixelpet

// __EMBEDDED_ASSETS__ (filled by Tools/build_jinsb_source.py)
const CHARS_B64 = {};
const FX_B64 = {};
const CHAR_ORDER = [];

const PET_TAG = 904721;
const NEAREST = "nearest";
const PREF_POS_X = "com.fluxxis.pixelpet.savedX";
const PREF_POS_Y = "com.fluxxis.pixelpet.savedY";
const PREF_CHAR = "com.fluxxis.pixelpet.savedChar";

const UIApplication = cls("UIApplication");
const UIWindow = cls("UIWindow");
const UIWindowScene = cls("UIWindowScene");
const UIViewController = cls("UIViewController");
const UIImageView = cls("UIImageView");
const UIImage = cls("UIImage");
const UILabel = cls("UILabel");
const UIColor = cls("UIColor");
const UIFont = cls("UIFont");
const UIScreen = cls("UIScreen");
const NSData = cls("NSData");
const NSDate = cls("NSDate");
const NSCalendar = cls("NSCalendar");
const NSUserDefaults = cls("NSUserDefaults");
const UIDevice = cls("UIDevice");
const SBMediaController = cls("SBMediaController");
const SBApp = cls("SpringBoard");

let petWin = null;
let rootVC = null;
let bodyView = null;
let fxView = null;
let fallbackLabel = null;

let imgCache = {};
let fxCache = {};
let loadedChar = "";
let activeCharId = "animal_cat";
let currentFx = "";
let active = true;
let tickCount = 0;
let stopLoop = null;
let stopPhysics = null;

let baseX = 300;
let baseY = 140;
let winW = 64;
let winH = 104;
let fxTopPad = 28;
let fxWidth = 36;
let fxHeight = 27;
let facingLeft = false;

let lastPrefChar = "";
let lastPrefPosX = null;
let lastPrefPosY = null;

// Gesture & physics state
let isDragging = false;
let isAnimatingFlight = false;
let dragMoved = false;
let dragStartTouchX = 0;
let dragStartTouchY = 0;
let dragStartWinX = 0;
let dragStartWinY = 0;
let lastMoveX = 0;
let lastMoveY = 0;
let lastMoveAt = 0;
let velX = 0;
let velY = 0;
let lastTapAt = 0;
let tapUntil = 0;
let notifyUntil = 0;
let silentHookState = null;

function screenSize() {
  try {
    if (UIScreen) {
      const b = UIScreen.mainScreen().bounds();
      if (b && b[2] > 0 && b[3] > 0) return [b[2], b[3]];
    }
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}

// Proven scene selector from 34306/jinsb/tweak_sources/NetHUD/stay.js
function findScene() {
  let best = null;
  let most = -1;
  try {
    const app = UIApplication ? UIApplication.sharedApplication() : null;
    if (!app) return null;
    for (const s of app.connectedScenes().allObjects()) {
      if (UIWindowScene && !s.isKindOfClass_(UIWindowScene)) continue;
      let score = 0;
      try { if (Number(s.activationState()) === 0) score += 1; } catch (e) {}
      try { if (s.session().role() === "UIWindowSceneSessionRoleApplication") score += 2; } catch (e) {}
      if (score > most) {
        most = score;
        best = s;
      }
    }
  } catch (e) {
    log("PixelPet findScene err: " + e);
  }
  return best;
}

function decodeImage(b64, cache, key) {
  if (!b64) return null;
  if (cache[key]) return cache[key];
  try {
    const data = NSData.alloc().initWithBase64EncodedString_options_(b64, 0);
    if (!data) return null;
    const img = UIImage.imageWithData_(data);
    if (img) cache[key] = img;
    return img;
  } catch (e) {
    log("PixelPet decode err (" + key + "): " + e);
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

function clampOrigin(x, y) {
  const sz = screenSize();
  const minX = 4;
  const maxX = Math.max(minX, sz[0] - winW - 4);
  const minY = 48;
  const maxY = Math.max(minY, sz[1] - winH - 28);
  return [
    Math.max(minX, Math.min(maxX, x)),
    Math.max(minY, Math.min(maxY, y)),
  ];
}

function saveDefaultsPos(x, y) {
  try {
    const ud = NSUserDefaults.standardUserDefaults();
    ud.setDouble_forKey_(Math.round(x), PREF_POS_X);
    ud.setDouble_forKey_(Math.round(y), PREF_POS_Y);
  } catch (e) {}
}

function loadDefaultsPos() {
  try {
    const ud = NSUserDefaults.standardUserDefaults();
    const obj = ud.objectForKey_(PREF_POS_X);
    if (obj) {
      return [Number(ud.doubleForKey_(PREF_POS_X)), Number(ud.doubleForKey_(PREF_POS_Y))];
    }
  } catch (e) {}
  return null;
}

function setBodyTransform(angle, sx, sy) {
  try {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const flip = facingLeft ? -1 : 1;
    bodyView.setTransform_([c * sx * flip, s * sx * flip, -s * sy, c * sy, 0, 0]);
  } catch (e) {}
}

function stopFlightAnimation() {
  if (stopPhysics) {
    stopPhysics();
    stopPhysics = null;
  }
  isAnimatingFlight = false;
}

function animateGlideTo(targetX, targetY, durationSec) {
  stopFlightAnimation();
  isAnimatingFlight = true;
  const startX = baseX;
  const startY = baseY;
  const startAt = Date.now();
  const durMs = Math.max(120, durationSec * 1000);

  stopPhysics = every(0.016, () => {
    if (!petWin || isDragging) {
      stopFlightAnimation();
      return;
    }
    const t = Math.min(1, (Date.now() - startAt) / durMs);
    // Ease-out back (subtle spring overshoot)
    const inv = 1 - t;
    const ease = 1 - inv * inv * inv;
    baseX = startX + (targetX - startX) * ease;
    baseY = startY + (targetY - startY) * ease;
    petWin.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);
    setBodyTransform((targetX - baseX) * 0.004, 1.0, 1.0);

    if (t >= 1) {
      baseX = targetX;
      baseY = targetY;
      petWin.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);
      setBodyTransform(0, 1.0, 1.0);
      saveDefaultsPos(baseX, baseY);
      stopFlightAnimation();
    }
  });
}

function startThrowPhysics(initVx, initVy) {
  stopFlightAnimation();
  isAnimatingFlight = true;

  let pvx = Math.max(-3200, Math.min(3200, initVx * 1.15));
  let pvy = Math.max(-3200, Math.min(3200, initVy * 1.15));
  let lastT = Date.now();

  const sz = screenSize();
  const minX = 4;
  const maxX = Math.max(minX, sz[0] - winW - 4);
  const minY = 48;
  const maxY = Math.max(minY, sz[1] - winH - 28);

  stopPhysics = every(0.016, () => {
    if (!petWin || isDragging) {
      stopFlightAnimation();
      return;
    }
    const now = Date.now();
    const dt = Math.min(0.04, Math.max(0.008, (now - lastT) / 1000.0));
    lastT = now;

    baseX += pvx * dt;
    baseY += pvy * dt;

    // Bounce off screen walls with energy loss
    let bounced = false;
    if (baseX < minX) {
      baseX = minX;
      pvx = Math.abs(pvx) * 0.55;
      bounced = true;
    } else if (baseX > maxX) {
      baseX = maxX;
      pvx = -Math.abs(pvx) * 0.55;
      bounced = true;
    }
    if (baseY < minY) {
      baseY = minY;
      pvy = Math.abs(pvy) * 0.55;
      bounced = true;
    } else if (baseY > maxY) {
      baseY = maxY;
      pvy = -Math.abs(pvy) * 0.55;
      bounced = true;
    }

    // Air drag (exponential damping)
    const damping = Math.pow(0.025, dt);
    pvx *= damping;
    pvy *= damping;

    facingLeft = pvx < -20 ? true : (pvx > 20 ? false : facingLeft);
    const tilt = Math.max(-0.42, Math.min(0.42, pvx / 1400.0));
    const stretch = bounced ? 0.88 : Math.min(1.12, 1.0 + Math.hypot(pvx, pvy) / 18000.0);
    setBodyTransform(tilt, 1.0 / stretch, stretch);
    petWin.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);

    if (Math.hypot(pvx, pvy) < 75) {
      if (pref("snapToEdge")) {
        const mid = sz[0] * 0.5;
        const targetX = (baseX + winW * 0.5 < mid) ? 6 : (sz[0] - winW - 6);
        const clamped = clampOrigin(targetX, baseY);
        animateGlideTo(clamped[0], clamped[1], 0.28);
      } else {
        const clamped = clampOrigin(baseX, baseY);
        baseX = clamped[0];
        baseY = clamped[1];
        petWin.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);
        setBodyTransform(0, 1.0, 1.0);
        saveDefaultsPos(baseX, baseY);
        stopFlightAnimation();
      }
    }
  });
}

function ensureWindow() {
  if (petWin) return true;
  try {
    const first = findScene();
    const empty = UIWindow.alloc();
    petWin = first ? empty.initWithWindowScene_(first) : empty.initWithFrame_([baseX, baseY, winW, winH]);
    petWin.setTag_(PET_TAG);
    petWin.setFrame_([baseX, baseY, winW, winH]);
    petWin.setWindowLevel_(1000000);
    petWin.setBackgroundColor_(UIColor.clearColor());
    petWin.setOpaque_(0);
    petWin.setUserInteractionEnabled_(true);
    petWin.setClipsToBounds_(false);

    rootVC = UIViewController.alloc().init();
    rootVC.view().setBackgroundColor_(UIColor.clearColor());
    rootVC.view().setUserInteractionEnabled_(true);
    rootVC.view().setClipsToBounds_(false);
    petWin.setRootViewController_(rootVC);

    bodyView = UIImageView.alloc().initWithFrame_([0, 16, winW, winH - 16]);
    bodyView.setContentMode_(1); // UIViewContentModeScaleAspectFit
    bodyView.setUserInteractionEnabled_(false);
    setNearest(bodyView);
    rootVC.view().addSubview_(bodyView);

    fallbackLabel = UILabel.alloc().initWithFrame_([0, 26, winW, 30]);
    fallbackLabel.setText_("(=^o^=)");
    fallbackLabel.setTextAlignment_(1);
    fallbackLabel.setTextColor_(UIColor.whiteColor());
    fallbackLabel.setBackgroundColor_(UIColor.colorWithWhite_alpha_(0.12, 0.78));
    fallbackLabel.setFont_(UIFont.monospacedSystemFontOfSize_weight_(12, 0.6));
    fallbackLabel.setHidden_(true);
    rootVC.view().addSubview_(fallbackLabel);

    fxView = UIImageView.alloc().initWithFrame_([winW - 26, 0, 26, 26]);
    fxView.setContentMode_(1);
    fxView.setHidden_(true);
    fxView.setUserInteractionEnabled_(false);
    setNearest(fxView);
    rootVC.view().addSubview_(fxView);

    petWin.setHidden_(false);
    whenGone(petWin, "setHidden:", 1);
    log("PixelPet v1.3 window ready (scene=" + (first ? "yes" : "no") + ")");
    return true;
  } catch (e) {
    log("PixelPet ensureWindow err: " + e);
    petWin = null;
    return false;
  }
}

function setCharacterImage(charId) {
  if (!bodyView) return;
  if (charId === loadedChar) return;
  const img = decodeImage(CHARS_B64[charId], imgCache, charId);
  if (img) {
    bodyView.setImage_(img);
    fallbackLabel.setHidden_(true);
    loadedChar = charId;
    activeCharId = charId;
  } else {
    fallbackLabel.setHidden_(false);
  }
}

function applyPrefs() {
  if (!ensureWindow()) return;

  const prefChar = pref("character") || "animal_cat";
  const size = Number(pref("size") || 76);
  const opacity = Number(pref("opacity") || 100) / 100.0;
  const pxPct = Number(pref("posX") || 86) / 100.0;
  const pyPct = Number(pref("posY") || 22) / 100.0;

  const sz = screenSize();
  const viewW = Math.max(48, Math.round(size * 0.74));
  const viewH = size;
  fxWidth = Math.max(30, Math.min(46, Math.round(viewW * 0.68)));
  fxHeight = Math.round(fxWidth * 0.75);
  fxTopPad = fxHeight + 2;
  winW = viewW;
  winH = viewH + fxTopPad;

  const sliderChanged = (lastPrefPosX !== null && (pxPct !== lastPrefPosX || pyPct !== lastPrefPosY));
  lastPrefPosX = pxPct;
  lastPrefPosY = pyPct;

  const saved = !sliderChanged ? loadDefaultsPos() : null;
  const rawX = saved ? saved[0] : (sz[0] * pxPct - winW * 0.5);
  const rawY = saved ? saved[1] : (sz[1] * pyPct - winH * 0.5);
  const clamped = clampOrigin(rawX, rawY);
  baseX = clamped[0];
  baseY = clamped[1];
  if (sliderChanged) saveDefaultsPos(baseX, baseY);

  petWin.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);
  petWin.setAlpha_(opacity);
  rootVC.view().setFrame_([0, 0, winW, winH]);
  bodyView.setFrame_([0, fxTopPad, viewW, viewH]);
  fallbackLabel.setFrame_([0, fxTopPad + Math.round(viewH * 0.35), viewW, 30]);

  const fxX = Math.max(0, Math.round((viewW - fxWidth) * 0.5) + 4);
  fxView.setFrame_([fxX, 2, fxWidth, fxHeight]);

  if (prefChar !== lastPrefChar) {
    lastPrefChar = prefChar;
    setCharacterImage(prefChar);
  } else {
    setCharacterImage(activeCharId);
  }

  petWin.setHidden_(!active);
}

// ---------------- Touch / Drag / Throw / Tap ----------------
function setupTouchHooks() {
  hook("UIWindow", "sendEvent:", (self, orig, event) => {
    if (!petWin || Number(self.tag()) !== PET_TAG) {
      orig();
      return;
    }
    try {
      const touches = event ? event.allTouches() : null;
      const touch = touches ? touches.anyObject() : null;
      if (!touch) {
        orig();
        return;
      }

      const phase = Number(touch.phase());
      const loc = touch.locationInView_(self);
      const wf = self.frame();
      const screenX = wf[0] + loc[0];
      const screenY = wf[1] + loc[1];
      const now = Date.now();

      if (phase === 0) { // Began
        stopFlightAnimation();
        isDragging = true;
        dragMoved = false;
        dragStartTouchX = screenX;
        dragStartTouchY = screenY;
        dragStartWinX = wf[0];
        dragStartWinY = wf[1];
        lastMoveX = screenX;
        lastMoveY = screenY;
        lastMoveAt = now;
        velX = 0;
        velY = 0;
        setBodyTransform(0, 1.06, 1.06);
      } else if (phase === 1) { // Moved
        const dx = screenX - dragStartTouchX;
        const dy = screenY - dragStartTouchY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) {
          dragMoved = true;
        }
        const dt = Math.max(0.006, (now - lastMoveAt) / 1000.0);
        const instVx = (screenX - lastMoveX) / dt;
        const instVy = (screenY - lastMoveY) / dt;
        velX = velX * 0.45 + instVx * 0.55;
        velY = velY * 0.45 + instVy * 0.55;
        lastMoveX = screenX;
        lastMoveY = screenY;
        lastMoveAt = now;

        const next = clampOrigin(dragStartWinX + dx, dragStartWinY + dy);
        baseX = next[0];
        baseY = next[1];
        self.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);

        const tilt = Math.max(-0.28, Math.min(0.28, velX / 1500.0));
        setBodyTransform(tilt, 1.06, 1.06);
      } else if (phase === 3 || phase === 4) { // Ended / Cancelled
        isDragging = false;
        // Decay velocity if finger paused briefly before lift
        if (now - lastMoveAt > 90) {
          velX *= 0.25;
          velY *= 0.25;
        }

        if (dragMoved) {
          const speed = Math.hypot(velX, velY);
          if (speed > 200) {
            startThrowPhysics(velX, velY);
          } else if (pref("snapToEdge")) {
            const sz = screenSize();
            const mid = sz[0] * 0.5;
            const targetX = (baseX + winW * 0.5 < mid) ? 6 : (sz[0] - winW - 6);
            const snapped = clampOrigin(targetX, baseY);
            animateGlideTo(snapped[0], snapped[1], 0.26);
          } else {
            setBodyTransform(0, 1.0, 1.0);
            saveDefaultsPos(baseX, baseY);
          }
        } else if (phase === 3) {
          setBodyTransform(0, 1.0, 1.0);
          if (pref("doubleTapNext") && (now - lastTapAt) < 380 && CHAR_ORDER.length > 1) {
            lastTapAt = 0;
            const idx = CHAR_ORDER.indexOf(activeCharId);
            const nextId = CHAR_ORDER[(idx + 1) % CHAR_ORDER.length];
            setCharacterImage(nextId);
            try { NSUserDefaults.standardUserDefaults().setObject_forKey_(nextId, PREF_CHAR); } catch (e) {}
          } else {
            lastTapAt = now;
          }
          tapUntil = now + 900;
          try {
            const Gen = cls("UIImpactFeedbackGenerator");
            if (Gen) Gen.alloc().initWithStyle_(0).impactOccurred();
          } catch (e) {}
          tick();
        } else {
          setBodyTransform(0, 1.0, 1.0);
        }
      }
    } catch (e) {
      log("PixelPet touch err: " + e);
      isDragging = false;
      setBodyTransform(0, 1.0, 1.0);
    }
  });
}

// ---------------- System State Observers ----------------
function setupSystemHooks() {
  // Exact iOS 27 method from 34306/jinsb/tweak_sources/RealActionButton/Tweak.x
  try {
    if (cls("SBRingerControl")) {
      const ok = hook("SBRingerControl", "setRingerMuted:withFeedback:reason:clientType:", (self, orig, muted, fb, reason, ctype) => {
        orig();
        silentHookState = !!muted;
        log("PixelPet ringer hook -> muted=" + silentHookState);
        tick();
      });
      if (!ok) {
        hook("SBRingerControl", "setRingerMuted:reason:", (self, orig, muted, reason) => {
          orig();
          silentHookState = !!muted;
          tick();
        });
      }
    }
  } catch (e) {
    log("PixelPet ringer hook err: " + e);
  }

  try {
    if (cls("SBVolumeControl")) {
      hook("SBVolumeControl", "increaseVolume", (self, orig) => {
        orig();
        notifyUntil = Date.now() + 1200;
      });
      hook("SBVolumeControl", "decreaseVolume", (self, orig) => {
        orig();
        notifyUntil = Date.now() + 1200;
      });
    }
  } catch (e) {}

  try {
    if (cls("SBNotificationBannerDestination")) {
      hook("SBNotificationBannerDestination", "postNotificationRequest:forCoalescedNotification:", (self, orig, req, c) => {
        orig();
        notifyUntil = Date.now() + 1500;
      });
    }
  } catch (e) {}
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
  if (silentHookState !== null) return silentHookState;
  try {
    if (SBApp) {
      const app = SBApp.sharedApplication();
      if (app && app.ringerControl) {
        const rc = app.ringerControl();
        if (rc) {
          // Exact selector used by 34306/jinsb RealActionButton on iOS 27
          try { return !!rc._accessibilityIsRingerMuted(); } catch (e) {}
          try { return !!rc.isRingerMuted(); } catch (e) {}
        }
      }
    }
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
    dev.setBatteryMonitoringEnabled_(true);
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
  const now = Date.now();
  if (isDragging || isAnimatingFlight) return "drag";
  if (now < tapUntil) return "tap";
  if (now < notifyUntil) return "notify";
  if (pref("silentPout") && isSilentMode()) return "silent_pout";
  if (isMusicPlaying()) return "music";
  const bat = batteryInfo();
  if (bat.charging) return "charge";
  if (bat.low) return "low_battery";
  const hr = currentHour();
  if (hr >= 0 && hr < 7) return "sleep";
  return "idle";
}

function fxFramesForState(state) {
  if (state === "drag") return ["fx_dizzy", "fx_dizzy_1"];
  if (state === "tap") return ["fx_heart", "fx_heart_1"];
  if (state === "notify") return ["fx_alert", "fx_alert_1"];
  if (state === "silent_pout") return ["fx_mute_bubble", "fx_mute_bubble_1", "fx_mute_bubble_2"];
  if (state === "music") return ["fx_note", "fx_note_1"];
  if (state === "charge") return ["fx_bolt", "fx_bolt_1"];
  if (state === "low_battery") return ["fx_lowbat", "fx_lowbat_1"];
  if (state === "sleep") return ["fx_zzz", "fx_zzz_1"];
  return null;
}

function updateEmotionBubble(state) {
  const frames = fxFramesForState(state);
  if (!frames || !frames.length) {
    if (currentFx !== "") {
      currentFx = "";
      fxView.setHidden_(true);
    }
    return;
  }

  const key = frames[tickCount % frames.length];
  if (key !== currentFx) {
    currentFx = key;
    const fxImg = decodeImage(FX_B64[key], fxCache, key);
    if (fxImg) {
      fxView.setImage_(fxImg);
      fxView.setHidden_(false);
    } else {
      fxView.setHidden_(true);
    }
  }

  const fxX = Math.max(0, Math.round((winW - fxWidth) * 0.5) + 4);
  const fxDy = (tickCount % 2 === 0) ? 0 : 2;
  fxView.setFrame_([fxX, fxDy, fxWidth, fxHeight]);
}

function tick() {
  if (!active || !petWin || !bodyView) return;
  tickCount++;

  // Keep window visible in active scene across lock/unlock
  if ((tickCount & 3) === 0) {
    try {
      const s = petWin.windowScene();
      const lost = !s || Number(s.activationState()) === -1;
      const hidden = petWin.isHidden();
      if (lost || hidden) {
        const other = lost ? findScene() : null;
        if (other) petWin.setWindowScene_(other);
        petWin.setHidden_(false);
      }
    } catch (e) {}
  }

  const state = resolveState();
  updateEmotionBubble(state);

  if (isDragging || isAnimatingFlight) return;

  let dy = 0;
  let dx = 0;
  if (state === "tap") {
    dy = (tickCount % 2 === 0) ? -10 : -3;
    setBodyTransform(0, 1.06, 0.94);
  } else if (state === "notify") {
    dy = (tickCount % 2 === 0) ? -8 : 0;
    setBodyTransform(0, 1.0, 1.0);
  } else if (state === "music") {
    dy = (tickCount % 2 === 0) ? -6 : 0;
    setBodyTransform((tickCount % 2 === 0) ? -0.05 : 0.05, 1.0, 1.0);
  } else if (state === "silent_pout") {
    // Expressive silent-mode sulking shiver + puff
    dx = (tickCount % 4 === 0) ? -3 : (tickCount % 4 === 1 ? 3 : 0);
    const puff = (tickCount % 2 === 0) ? 0.92 : 0.98;
    setBodyTransform((tickCount % 2 === 0) ? -0.04 : 0.04, 1.04, puff);
  } else if (state === "charge") {
    dy = (tickCount % 4 === 0) ? -3 : 0;
    setBodyTransform(0, 1.0, 1.0);
  } else if (state === "idle" && pref("wander")) {
    dy = (tickCount % 10 === 0) ? -4 : 0;
    if (tickCount % 24 === 0) facingLeft = !facingLeft;
    dx = facingLeft ? -4 : 0;
    setBodyTransform(0, 1.0, (tickCount % 6 === 0) ? 0.97 : 1.0);
  } else {
    setBodyTransform(0, 1.0, 1.0);
  }

  const next = clampOrigin(baseX + dx, baseY + dy);
  petWin.setFrame_([Math.round(next[0]), Math.round(next[1]), winW, winH]);
}

function start() {
  log("PixelPet v1.3 starting (silent=" + isSilentMode() + ")");
  try {
    const savedChar = NSUserDefaults.standardUserDefaults().stringForKey_(PREF_CHAR);
    if (savedChar && CHARS_B64[savedChar]) activeCharId = savedChar;
    else activeCharId = pref("character") || "animal_cat";
  } catch (e) {
    activeCharId = pref("character") || "animal_cat";
  }
  setupTouchHooks();
  setupSystemHooks();
  applyPrefs();
  if (!stopLoop) {
    stopLoop = every(0.32, tick);
  }
}

onPrefs(() => {
  applyPrefs();
});

onSwitch((on) => {
  active = !!on;
  if (petWin) petWin.setHidden_(!active);
  if (active) {
    applyPrefs();
    if (!stopLoop) stopLoop = every(0.32, tick);
  } else {
    stopFlightAnimation();
    if (stopLoop) {
      stopLoop();
      stopLoop = null;
    }
  }
});

start();
