// PixelPet tweak.js v2.0 for 34306/jinsb (iOS 27)
// Full 60 FPS multi-part articulated rig animation engine across all 24 characters.
// Repo: https://github.com/Fluxxis/jinsb-pixelpet

// __EMBEDDED_ASSETS__ (filled by Tools/build_jinsb_source.py)
const CHARS_RIG = {};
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
const UIView = cls("UIView");
const UIImageView = cls("UIImageView");
const UIImage = cls("UIImage");
const UIColor = cls("UIColor");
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
let rigContainer = null;
let shadowView = null;
let fxView = null;

// { partName: { view: UIImageView, baseRect: [x,y,w,h], ax: 0.5, ay: 0.5 } }
let partNodes = {};
let imgCache = {};
let fxCache = {};
let loadedChar = "";
let activeCharId = "animal_cat";
let currentFx = "";
let active = true;

let animTimer = null;
let stateTimer = null;
let baseX = 300;
let baseY = 140;
let winW = 64;
let winH = 112;
let charW = 64;
let charH = 76;
let fxTopPad = 30;
let fxWidth = 38;
let fxHeight = 28;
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

// Cached system state (polled every 0.35s so 60fps loop stays ultra-light)
let cachedState = "idle";
let cachedSilent = false;
let cachedMusic = false;
let cachedCharging = false;
let cachedLowBat = false;
let cachedNight = false;

// Wander sub-state
let wanderOffset = 0;
let wanderDir = 1;
let wanderActiveUntil = 0;
let nextWanderAt = 0;
let animTick = 0;

function screenSize() {
  try {
    if (UIScreen) {
      const b = UIScreen.mainScreen().bounds();
      if (b && b[2] > 0 && b[3] > 0) return [b[2], b[3]];
    }
  } catch (e) {}
  return [device.width || 390, device.height || 844];
}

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

// Build a CGAffineTransform around pivot (ax, ay) + local offset (dx, dy) + scale (sx, sy) + rotation (ang)
function posePart(name, dx, dy, ang, sx, sy) {
  const node = partNodes[name];
  if (!node) return;
  const v = node.view;
  const br = node.baseRect;
  const pw = br[2];
  const ph = br[3];
  // Offset from layer center (0.5, 0.5) to pivot (ax, ay)
  const px = (node.ax - 0.5) * pw;
  const py = (node.ay - 0.5) * ph;

  // Set center + bounds directly instead of resetting transform, keeping crisp bounds
  v.setCenter_([br[0] + pw * 0.5 + dx, br[1] + ph * 0.5 + dy]);

  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const a = c * sx;
  const b = s * sx;
  const cc = -s * sy;
  const d = c * sy;
  // T(px, py) * M * T(-px, -py) translation part:
  const tx = px - (a * px + cc * py);
  const ty = py - (b * px + d * py);
  v.setTransform_([a, b, cc, d, tx, ty]);
}

function resetAllParts() {
  for (const name of Object.keys(partNodes)) {
    posePart(name, 0, 0, 0, 1, 1);
  }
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

    // Soft pixel ground shadow
    shadowView = UIView.alloc().initWithFrame_([8, winH - 6, winW - 16, 6]);
    shadowView.setBackgroundColor_(UIColor.colorWithWhite_alpha_(0.0, 0.28));
    shadowView.setUserInteractionEnabled_(false);
    try { shadowView.layer().setCornerRadius_(3); } catch (e) {}
    rootVC.view().addSubview_(shadowView);

    rigContainer = UIView.alloc().initWithFrame_([0, fxTopPad, winW, charH]);
    rigContainer.setBackgroundColor_(UIColor.clearColor());
    rigContainer.setUserInteractionEnabled_(false);
    rigContainer.setClipsToBounds_(false);
    rootVC.view().addSubview_(rigContainer);

    fxView = UIImageView.alloc().initWithFrame_([0, 0, fxWidth, fxHeight]);
    fxView.setContentMode_(1);
    fxView.setHidden_(true);
    fxView.setUserInteractionEnabled_(false);
    setNearest(fxView);
    rootVC.view().addSubview_(fxView);

    petWin.setHidden_(false);
    whenGone(petWin, "setHidden:", 1);
    log("PixelPet v2.0 articulated rig window ready");
    return true;
  } catch (e) {
    log("PixelPet ensureWindow err: " + e);
    petWin = null;
    return false;
  }
}

function rebuildRigLayers(charId) {
  if (!rigContainer) return;
  const rig = CHARS_RIG[charId] || CHARS_RIG[CHAR_ORDER[0]];
  if (!rig) return;

  // Clear existing part views
  for (const k of Object.keys(partNodes)) {
    try { partNodes[k].view.removeFromSuperview(); } catch (e) {}
  }
  partNodes = {};

  for (const p of rig.parts) {
    const px = p.x * charW;
    const py = p.y * charH;
    const pw = Math.max(4, p.w * charW);
    const ph = Math.max(4, p.h * charH);

    const iv = UIImageView.alloc().initWithFrame_([px, py, pw, ph]);
    iv.setContentMode_(0); // exact frame fill so overlaps stay pixel-aligned
    iv.setUserInteractionEnabled_(false);
    setNearest(iv);

    const cacheKey = charId + ":" + p.n;
    const img = decodeImage(p.b64, imgCache, cacheKey);
    if (img) iv.setImage_(img);

    rigContainer.addSubview_(iv);
    partNodes[p.n] = {
      view: iv,
      baseRect: [px, py, pw, ph],
      ax: p.ax,
      ay: p.ay,
    };
  }

  loadedChar = charId;
  activeCharId = charId;
}

function applyPrefs() {
  if (!ensureWindow()) return;

  const prefChar = pref("character") || "animal_cat";
  if (prefChar !== lastPrefChar) {
    lastPrefChar = prefChar;
    activeCharId = CHARS_RIG[prefChar] ? prefChar : activeCharId;
  }

  const rig = CHARS_RIG[activeCharId] || CHARS_RIG[CHAR_ORDER[0]];
  const ar = rig ? rig.ar : 0.6;
  const size = Number(pref("size") || 76);
  const opacity = Number(pref("opacity") || 100) / 100.0;
  const pxPct = Number(pref("posX") || 86) / 100.0;
  const pyPct = Number(pref("posY") || 22) / 100.0;

  charH = size;
  charW = Math.max(44, Math.round(size * ar));
  fxWidth = Math.max(32, Math.min(48, Math.round(charW * 0.72)));
  fxHeight = Math.round(fxWidth * 0.75);
  fxTopPad = fxHeight + 4;
  winW = charW;
  winH = charH + fxTopPad + 4;

  const sz = screenSize();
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
  rigContainer.setFrame_([0, fxTopPad, charW, charH]);
  shadowView.setFrame_([Math.round(charW * 0.16), winH - 6, Math.round(charW * 0.68), 6]);

  const fxX = Math.max(0, Math.round((winW - fxWidth) * 0.5) + 4);
  fxView.setFrame_([fxX, 2, fxWidth, fxHeight]);

  // Rebuild parts for new size or new character
  loadedChar = "";
  rebuildRigLayers(activeCharId);
  petWin.setHidden_(!active);
}

// ---------------- Flight / Glide Physics ----------------
function stopFlightAnimation() {
  isAnimatingFlight = false;
  velX = 0;
  velY = 0;
}

let glideTarget = null;
let glideStart = null;
let glideStartAt = 0;
let glideDurMs = 260;

function startGlideTo(tx, ty, durSec) {
  isAnimatingFlight = true;
  glideStart = [baseX, baseY];
  glideTarget = [tx, ty];
  glideStartAt = Date.now();
  glideDurMs = Math.max(120, durSec * 1000);
}

function startThrowPhysics(ivx, ivy) {
  glideTarget = null;
  isAnimatingFlight = true;
  velX = Math.max(-3400, Math.min(3400, ivx * 1.18));
  velY = Math.max(-3400, Math.min(3400, ivy * 1.18));
  lastMoveAt = Date.now();
}

function stepPhysics(now) {
  if (!isAnimatingFlight || isDragging) return;

  if (glideTarget) {
    const t = Math.min(1, (now - glideStartAt) / glideDurMs);
    const inv = 1 - t;
    const ease = 1 - inv * inv * inv;
    baseX = glideStart[0] + (glideTarget[0] - glideStart[0]) * ease;
    baseY = glideStart[1] + (glideTarget[1] - glideStart[1]) * ease;
    if (t >= 1) {
      baseX = glideTarget[0];
      baseY = glideTarget[1];
      glideTarget = null;
      isAnimatingFlight = false;
      saveDefaultsPos(baseX, baseY);
    }
    return;
  }

  const dt = Math.min(0.035, Math.max(0.008, (now - lastMoveAt) / 1000.0));
  lastMoveAt = now;

  const sz = screenSize();
  const minX = 4;
  const maxX = Math.max(minX, sz[0] - winW - 4);
  const minY = 48;
  const maxY = Math.max(minY, sz[1] - winH - 28);

  baseX += velX * dt;
  baseY += velY * dt;

  if (baseX < minX) {
    baseX = minX;
    velX = Math.abs(velX) * 0.56;
  } else if (baseX > maxX) {
    baseX = maxX;
    velX = -Math.abs(velX) * 0.56;
  }
  if (baseY < minY) {
    baseY = minY;
    velY = Math.abs(velY) * 0.56;
  } else if (baseY > maxY) {
    baseY = maxY;
    velY = -Math.abs(velY) * 0.56;
  }

  const damping = Math.pow(0.028, dt);
  velX *= damping;
  velY *= damping;

  if (Math.abs(velX) > 30) {
    facingLeft = velX < 0;
  }

  if (Math.hypot(velX, velY) < 75) {
    if (pref("snapToEdge")) {
      const mid = sz[0] * 0.5;
      const targetX = (baseX + winW * 0.5 < mid) ? 6 : (sz[0] - winW - 6);
      const clamped = clampOrigin(targetX, baseY);
      startGlideTo(clamped[0], clamped[1], 0.26);
    } else {
      const clamped = clampOrigin(baseX, baseY);
      baseX = clamped[0];
      baseY = clamped[1];
      isAnimatingFlight = false;
      saveDefaultsPos(baseX, baseY);
    }
  }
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
        wanderOffset = 0;
        wanderActiveUntil = 0;
        dragStartTouchX = screenX;
        dragStartTouchY = screenY;
        dragStartWinX = wf[0];
        dragStartWinY = wf[1];
        lastMoveX = screenX;
        lastMoveY = screenY;
        lastMoveAt = now;
        velX = 0;
        velY = 0;
      } else if (phase === 1) { // Moved
        const dx = screenX - dragStartTouchX;
        const dy = screenY - dragStartTouchY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) dragMoved = true;

        const dt = Math.max(0.006, (now - lastMoveAt) / 1000.0);
        const instVx = (screenX - lastMoveX) / dt;
        const instVy = (screenY - lastMoveY) / dt;
        velX = velX * 0.45 + instVx * 0.55;
        velY = velY * 0.45 + instVy * 0.55;
        lastMoveX = screenX;
        lastMoveY = screenY;
        lastMoveAt = now;
        if (Math.abs(velX) > 40) facingLeft = velX < 0;

        const next = clampOrigin(dragStartWinX + dx, dragStartWinY + dy);
        baseX = next[0];
        baseY = next[1];
        self.setFrame_([Math.round(baseX), Math.round(baseY), winW, winH]);
      } else if (phase === 3 || phase === 4) { // Ended / Cancelled
        isDragging = false;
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
            startGlideTo(snapped[0], snapped[1], 0.26);
          } else {
            saveDefaultsPos(baseX, baseY);
          }
        } else if (phase === 3) {
          if (pref("doubleTapNext") && (now - lastTapAt) < 380 && CHAR_ORDER.length > 1) {
            lastTapAt = 0;
            const idx = CHAR_ORDER.indexOf(activeCharId);
            const nextId = CHAR_ORDER[(idx + 1) % CHAR_ORDER.length];
            activeCharId = nextId;
            rebuildRigLayers(nextId);
            applyPrefs();
            try { NSUserDefaults.standardUserDefaults().setObject_forKey_(nextId, PREF_CHAR); } catch (e) {}
          } else {
            lastTapAt = now;
          }
          tapUntil = now + 1000;
          try {
            const Gen = cls("UIImpactFeedbackGenerator");
            if (Gen) Gen.alloc().initWithStyle_(0).impactOccurred();
          } catch (e) {}
        }
      }
    } catch (e) {
      log("PixelPet touch err: " + e);
      isDragging = false;
    }
  });
}

// ---------------- System State Observers ----------------
function setupSystemHooks() {
  try {
    if (cls("SBRingerControl")) {
      const ok = hook("SBRingerControl", "setRingerMuted:withFeedback:reason:clientType:", (self, orig, muted, fb, reason, ctype) => {
        orig();
        silentHookState = !!muted;
      });
      if (!ok) {
        hook("SBRingerControl", "setRingerMuted:reason:", (self, orig, muted, reason) => {
          orig();
          silentHookState = !!muted;
        });
      }
    }
  } catch (e) {}

  try {
    if (cls("SBVolumeControl")) {
      hook("SBVolumeControl", "increaseVolume", (self, orig) => {
        orig();
        notifyUntil = Date.now() + 1300;
      });
      hook("SBVolumeControl", "decreaseVolume", (self, orig) => {
        orig();
        notifyUntil = Date.now() + 1300;
      });
    }
  } catch (e) {}

  try {
    if (cls("SBNotificationBannerDestination")) {
      hook("SBNotificationBannerDestination", "postNotificationRequest:forCoalescedNotification:", (self, orig, req, c) => {
        orig();
        notifyUntil = Date.now() + 1600;
      });
    }
  } catch (e) {}
}

function pollSystemState() {
  if (!active || !petWin) return;

  // Keep scene alive across lock/unlock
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

  // Silent mode
  if (silentHookState !== null) {
    cachedSilent = silentHookState;
  } else {
    try {
      if (SBApp) {
        const app = SBApp.sharedApplication();
        const rc = (app && app.ringerControl) ? app.ringerControl() : null;
        if (rc) {
          try { cachedSilent = !!rc._accessibilityIsRingerMuted(); }
          catch (e) { try { cachedSilent = !!rc.isRingerMuted(); } catch (e2) {} }
        }
      }
    } catch (e) {}
  }

  // Music
  try {
    const mc = SBMediaController ? SBMediaController.sharedInstance() : null;
    cachedMusic = mc ? !!mc.isPlaying() : false;
  } catch (e) { cachedMusic = false; }

  // Battery
  try {
    const dev = UIDevice.currentDevice();
    dev.setBatteryMonitoringEnabled_(true);
    const st = Number(dev.batteryState());
    const lvl = Number(dev.batteryLevel());
    cachedCharging = (st === 2 || st === 3);
    cachedLowBat = (!cachedCharging && lvl >= 0 && lvl <= 0.20);
  } catch (e) { cachedCharging = false; cachedLowBat = false; }

  // Night time
  try {
    const hr = Number(NSCalendar.currentCalendar().component_fromDate_(32, NSDate.date()));
    cachedNight = (hr >= 0 && hr < 7);
  } catch (e) { cachedNight = false; }

  // Wander timer
  const now = Date.now();
  if (pref("wander") && !isDragging && !isAnimatingFlight && cachedState === "idle") {
    if (now > nextWanderAt) {
      wanderDir = Math.random() < 0.5 ? -1 : 1;
      facingLeft = wanderDir < 0;
      wanderActiveUntil = now + 2200;
      nextWanderAt = now + 7000 + Math.random() * 5000;
    }
  }
}

function resolveState(now) {
  if (isDragging || isAnimatingFlight) return "drag";
  if (now < tapUntil) return "tap";
  if (now < notifyUntil) return "notify";
  if (pref("silentPout") && cachedSilent) return "silent_pout";
  if (cachedMusic) return "music";
  if (cachedCharging) return "charge";
  if (cachedLowBat) return "low_battery";
  if (cachedNight) return "sleep";
  if (pref("wander") && now < wanderActiveUntil) return "walk";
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

// ---------------- 60 FPS Articulated Animation Frame ----------------
function animateFrame() {
  if (!active || !petWin || !rigContainer) return;
  animTick++;
  const now = Date.now();
  const t = now / 1000.0;

  if (isAnimatingFlight) {
    stepPhysics(now);
  }

  const state = resolveState(now);
  cachedState = state;

  // 1. Update emotion speech bubble (~3 fps frame swap + smooth float)
  const frames = fxFramesForState(state);
  if (frames && frames.length) {
    const frameIdx = Math.floor(t * 3.2) % frames.length;
    const key = frames[frameIdx];
    if (key !== currentFx) {
      currentFx = key;
      const fxImg = decodeImage(FX_B64[key], fxCache, key);
      if (fxImg) {
        fxView.setImage_(fxImg);
        fxView.setHidden_(false);
      }
    }
    const fxX = Math.max(0, Math.round((winW - fxWidth) * 0.5) + 4);
    const fxBob = Math.sin(t * 5.0) * 2.0;
    fxView.setFrame_([fxX, Math.round(1 + fxBob), fxWidth, fxHeight]);
  } else if (currentFx !== "") {
    currentFx = "";
    fxView.setHidden_(true);
  }

  // 2. Flip container when facing left
  try {
    rigContainer.setTransform_([facingLeft ? -1 : 1, 0, 0, 1, 0, 0]);
  } catch (e) {}

  // 3. Per-part articulated poses (head, torso, arm_l/arm_r, side_l/side_r, leg_l/leg_r)
  let bodyY = 0;
  let headY = 0, headAng = 0, headSx = 1, headSy = 1;
  let torsoY = 0, torsoAng = 0, torsoSx = 1, torsoSy = 1;
  let armLAng = 0, armRAng = 0, armLY = 0, armRY = 0;
  let legLAng = 0, legRAng = 0, legLY = 0, legRY = 0;
  let sideLAng = 0, sideRAng = 0;
  let shadowScale = 1.0;

  if (state === "drag") {
    // Flailing arms & kicking legs + tilted body based on throw velocity
    const spd = Math.sin(t * 22.0);
    const lean = Math.max(-0.35, Math.min(0.35, velX / 1500.0)) * (facingLeft ? -1 : 1);
    bodyY = Math.sin(t * 14.0) * 1.5;
    torsoAng = lean;
    headAng = -lean * 0.4 + Math.sin(t * 18.0) * 0.10;
    armLAng = -0.35 + spd * 0.42;
    armRAng = 0.35 - spd * 0.42;
    sideLAng = lean * 0.5 + spd * 0.16;
    sideRAng = lean * 0.5 - spd * 0.16;
    legLAng = spd * 0.38;
    legRAng = -spd * 0.38;
    shadowScale = 0.45;
  } else if (state === "tap") {
    // Happy squash & stretch jump with raised arms!
    const p = Math.max(0, Math.min(1, (tapUntil - now) / 1000.0));
    const arc = Math.sin((1 - p) * Math.PI);
    bodyY = -arc * 16.0;
    torsoSy = 1.0 - Math.sin((1 - p) * Math.PI * 2.0) * 0.08;
    torsoSx = 2.0 - torsoSy;
    headY = bodyY * 1.05;
    headAng = Math.sin(t * 14.0) * 0.08;
    armLAng = -0.55 * arc;
    armRAng = 0.55 * arc;
    sideLAng = -0.18 * arc;
    sideRAng = 0.18 * arc;
    legLAng = 0.22 * arc;
    legRAng = -0.22 * arc;
    shadowScale = Math.max(0.55, 1.0 - arc * 0.4);
  } else if (state === "notify") {
    // Startled hop + head perk
    const hop = Math.abs(Math.sin(t * 11.0));
    bodyY = -hop * 10.0;
    headY = -hop * 1.5;
    headAng = Math.sin(t * 16.0) * 0.09;
    armLAng = -0.28 * hop;
    armRAng = 0.28 * hop;
    shadowScale = 1.0 - hop * 0.25;
  } else if (state === "silent_pout") {
    // Sulking: trembling head shake, crossed/puffed shoulders, stomping foot
    const tremble = Math.sin(t * 28.0) * 0.05;
    const puff = 0.5 + 0.5 * Math.sin(t * 4.5);
    torsoSy = 0.94 + puff * 0.04;
    torsoSx = 1.04 - puff * 0.02;
    headAng = Math.sin(t * 7.5) * 0.11 + tremble;
    headY = 1.5 - puff * 1.5;
    armLAng = 0.12 + puff * 0.08;
    armRAng = -0.12 - puff * 0.08;
    sideLAng = Math.sin(t * 7.5) * 0.06;
    sideRAng = Math.sin(t * 7.5) * 0.06;
    // Impatient little foot tap on right leg
    legRY = -Math.max(0, Math.sin(t * 9.0)) * 2.5;
  } else if (state === "music") {
    // Grooving beat: rhythmic bounce, head bob, alternating arms & heel tap
    const beat = Math.abs(Math.sin(t * 7.2));
    const sway = Math.sin(t * 3.6);
    bodyY = -beat * 6.5;
    torsoAng = sway * 0.06;
    headAng = sway * 0.11;
    headY = -beat * 1.5;
    armLAng = -0.25 + sway * 0.30;
    armRAng = 0.25 + sway * 0.30;
    sideLAng = sway * 0.14;
    sideRAng = sway * 0.14;
    legLAng = Math.max(0, sway) * 0.15;
    legRAng = Math.min(0, sway) * 0.15;
    shadowScale = 1.0 - beat * 0.2;
  } else if (state === "charge") {
    // Energized float + gentle pulse
    const floatY = Math.sin(t * 4.5) * 2.5;
    const pulse = 1.0 + Math.sin(t * 7.0) * 0.03;
    bodyY = -2.0 + floatY;
    torsoSx = pulse;
    torsoSy = pulse;
    headAng = Math.sin(t * 2.4) * 0.05;
    armLAng = -0.18 + Math.sin(t * 4.5) * 0.10;
    armRAng = 0.18 - Math.sin(t * 4.5) * 0.10;
    sideLAng = Math.sin(t * 4.5) * 0.08;
    sideRAng = -Math.sin(t * 4.5) * 0.08;
    shadowScale = 0.85;
  } else if (state === "low_battery") {
    // Exhausted slump: drooping head, heavy slow breath, dangling arms
    const breath = Math.sin(t * 1.8);
    torsoSy = 0.96 + breath * 0.025;
    torsoAng = 0.04;
    headY = 2.0 + breath * 1.0;
    headAng = 0.09 + breath * 0.03;
    armLAng = 0.06 + breath * 0.03;
    armRAng = -0.06 - breath * 0.03;
  } else if (state === "sleep") {
    // Peaceful sleepy nod + slow deep breathing
    const breath = Math.sin(t * 1.5);
    torsoSy = 0.96 + breath * 0.03;
    torsoSx = 1.02 - breath * 0.015;
    headY = 2.5 + breath * 1.2;
    headAng = 0.10 + Math.sin(t * 0.9) * 0.04;
    sideLAng = breath * 0.03;
    sideRAng = -breath * 0.03;
  } else if (state === "walk") {
    // Articulated walk cycle: stepping legs + swinging arms + hair + bounce!
    const sz = screenSize();
    const walkStep = Math.sin(t * 10.5);
    const bounce = Math.abs(walkStep) * 3.0;
    wanderOffset += wanderDir * 0.45;
    if (baseX + wanderOffset < 6 || baseX + wanderOffset > sz[0] - winW - 6) {
      wanderDir *= -1;
      facingLeft = wanderDir < 0;
    }
    wanderOffset = Math.max(-28, Math.min(28, wanderOffset));

    bodyY = -bounce;
    headAng = walkStep * 0.05;
    torsoAng = walkStep * 0.03;
    armLAng = walkStep * 0.26;
    armRAng = -walkStep * 0.26;
    sideLAng = -walkStep * 0.10;
    sideRAng = walkStep * 0.10;
    legLAng = -walkStep * 0.28;
    legRAng = walkStep * 0.28;
    legLY = Math.max(0, walkStep) * -2.0;
    legRY = Math.max(0, -walkStep) * -2.0;
    shadowScale = 1.0 - bounce * 0.05;
  } else {
    // Idle: alive breathing, subtle head tilt, gentle hair sway
    const breath = Math.sin(t * 2.4);
    const sway = Math.sin(t * 1.4);
    torsoSy = 0.985 + breath * 0.018;
    torsoSx = 1.01 - breath * 0.01;
    headY = -breath * 1.0;
    headAng = sway * 0.045;
    armLAng = -0.04 + breath * 0.04;
    armRAng = 0.04 - breath * 0.04;
    sideLAng = sway * 0.05;
    sideRAng = sway * 0.05;
  }

  // Apply transforms to every present part
  posePart("torso", 0, bodyY + torsoY, torsoAng, torsoSx, torsoSy);
  posePart("head",  0, bodyY + headY,  headAng,  headSx,  headSy);
  posePart("arm_l", 0, bodyY + armLY,  armLAng,  1, 1);
  posePart("arm_r", 0, bodyY + armRY,  armRAng,  1, 1);
  posePart("side_l", 0, bodyY + torsoY * 0.5, sideLAng, 1, 1);
  posePart("side_r", 0, bodyY + torsoY * 0.5, sideRAng, 1, 1);
  posePart("leg_l", 0, bodyY + legLY,  legLAng,  1, 1);
  posePart("leg_r", 0, bodyY + legRY,  legRAng,  1, 1);

  try {
    shadowView.setTransform_([shadowScale, 0, 0, 1, 0, 0]);
  } catch (e) {}

  // Update window origin when wandering or flying
  if (!isDragging) {
    const drawX = isAnimatingFlight ? baseX : (baseX + wanderOffset);
    const clamped = clampOrigin(drawX, baseY);
    petWin.setFrame_([Math.round(clamped[0]), Math.round(clamped[1]), winW, winH]);
  }
}

function startLoops() {
  if (!stateTimer) {
    pollSystemState();
    stateTimer = every(0.35, pollSystemState);
  }
  if (!animTimer) {
    animTimer = every(0.016, animateFrame);
  }
}

function stopLoops() {
  if (stateTimer) { stateTimer(); stateTimer = null; }
  if (animTimer) { animTimer(); animTimer = null; }
}

function start() {
  log("PixelPet v2.0 starting (rigged chars: " + CHAR_ORDER.length + ")");
  nextWanderAt = Date.now() + 4000;
  try {
    const savedChar = NSUserDefaults.standardUserDefaults().stringForKey_(PREF_CHAR);
    if (savedChar && CHARS_RIG[savedChar]) activeCharId = savedChar;
    else activeCharId = pref("character") || "animal_cat";
  } catch (e) {
    activeCharId = pref("character") || "animal_cat";
  }
  setupTouchHooks();
  setupSystemHooks();
  applyPrefs();
  startLoops();
}

onPrefs(() => {
  applyPrefs();
});

onSwitch((on) => {
  active = !!on;
  if (petWin) petWin.setHidden_(!active);
  if (active) {
    applyPrefs();
    startLoops();
  } else {
    stopFlightAnimation();
    stopLoops();
    resetAllParts();
  }
});

start();
