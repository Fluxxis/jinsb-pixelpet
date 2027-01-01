// PixelPet tweak.js v2.2 for 34306/jinsb (iOS 27)
// VSync CADisplayLink throw physics (with timer fallback) + GPU CoreAnimation articulated rig.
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
const NSRunLoop = cls("NSRunLoop");
const UIDevice = cls("UIDevice");
const SBMediaController = cls("SBMediaController");
const SBApp = cls("SpringBoard");
const CABasicAnimation = cls("CABasicAnimation");
const CAKeyframeAnimation = cls("CAKeyframeAnimation");
const CAMediaTimingFunction = cls("CAMediaTimingFunction");
const CADisplayLink = cls("CADisplayLink");

let petWin = null;
let rootVC = null;
let flipView = null;
let rigContainer = null;
let shadowView = null;
let fxView = null;

let partNodes = {};
let imgCache = {};
let fxCache = {};
let loadedChar = "";
let activeCharId = "animal_cat";
let currentFx = "";
let active = true;

let stateTimer = null;
let physicsTimer = null;
let displayLink = null;
let displayTarget = null;
let fxTick = 0;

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
let appliedFacingLeft = false;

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

// Glide / flight state
let glideTarget = null;
let glideStart = null;
let glideStartAt = 0;
let glideDurMs = 280;

// Cached system state
let currentAnimState = "";
let cachedSilent = false;
let cachedMusic = false;
let cachedCharging = false;
let cachedLowBat = false;
let cachedNight = false;

// Wander state
let wanderDir = 1;
let wanderActiveUntil = 0;
let nextWanderAt = 0;
let wanderLastStepAt = 0;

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
  } catch (e) {}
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

function moveWindowTo(x, y) {
  if (!petWin) return;
  petWin.setFrame_([Math.round(x), Math.round(y), winW, winH]);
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

// ---------------- Native GPU CoreAnimation Helpers ----------------
function addBasicAnim(view, keyPath, fromV, toV, dur, autoreverse, repeat, key) {
  if (!view || !CABasicAnimation) return;
  try {
    const layer = view.layer();
    if (!layer) return;
    const anim = CABasicAnimation.animationWithKeyPath_(keyPath);
    anim.setFromValue_(fromV);
    anim.setToValue_(toV);
    anim.setDuration_(dur);
    anim.setAutoreverses_(!!autoreverse);
    anim.setRepeatCount_(repeat ? 1e9 : 1);
    if (CAMediaTimingFunction) {
      anim.setTimingFunction_(CAMediaTimingFunction.functionWithName_("easeInEaseOut"));
    }
    layer.addAnimation_forKey_(anim, key);
  } catch (e) {
    log("PixelPet anim err (" + key + "): " + e);
  }
}

function addKeyframeAnim(view, keyPath, values, dur, repeat, key) {
  if (!view || !CAKeyframeAnimation) return;
  try {
    const layer = view.layer();
    if (!layer) return;
    const anim = CAKeyframeAnimation.animationWithKeyPath_(keyPath);
    anim.setValues_(values);
    anim.setDuration_(dur);
    anim.setRepeatCount_(repeat ? 1e9 : 1);
    layer.addAnimation_forKey_(anim, key);
  } catch (e) {
    log("PixelPet kf err (" + key + "): " + e);
  }
}

function clearPartAnimations() {
  try { rigContainer.layer().removeAllAnimations(); } catch (e) {}
  try { shadowView.layer().removeAllAnimations(); } catch (e) {}
  for (const k of Object.keys(partNodes)) {
    try { partNodes[k].view.layer().removeAllAnimations(); } catch (e) {}
  }
}

function applyNativeStateAnimation(state) {
  if (!rigContainer) return;
  clearPartAnimations();

  const head = partNodes.head ? partNodes.head.view : null;
  const torso = partNodes.torso ? partNodes.torso.view : null;
  const armL = partNodes.arm_l ? partNodes.arm_l.view : null;
  const armR = partNodes.arm_r ? partNodes.arm_r.view : null;
  const sideL = partNodes.side_l ? partNodes.side_l.view : null;
  const sideR = partNodes.side_r ? partNodes.side_r.view : null;
  const legL = partNodes.leg_l ? partNodes.leg_l.view : null;
  const legR = partNodes.leg_r ? partNodes.leg_r.view : null;

  if (state === "drag") {
    addBasicAnim(rigContainer, "transform.translation.y", -3, 3, 0.14, true, true, "pp_dragY");
    addBasicAnim(head, "transform.rotation.z", -0.18, 0.18, 0.16, true, true, "pp_hRot");
    addBasicAnim(armL, "transform.rotation.z", -0.65, 0.30, 0.13, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", 0.65, -0.30, 0.13, true, true, "pp_aR");
    addBasicAnim(sideL, "transform.rotation.z", -0.22, 0.22, 0.15, true, true, "pp_sL");
    addBasicAnim(sideR, "transform.rotation.z", 0.22, -0.22, 0.15, true, true, "pp_sR");
    addBasicAnim(legL, "transform.rotation.z", -0.44, 0.44, 0.12, true, true, "pp_lL");
    addBasicAnim(legR, "transform.rotation.z", 0.44, -0.44, 0.12, true, true, "pp_lR");
    addBasicAnim(shadowView, "transform.scale.x", 0.40, 0.40, 0.5, false, true, "pp_sh");
  } else if (state === "tap") {
    addKeyframeAnim(rigContainer, "transform.translation.y", [0, -20, 0, -7, 0], 0.65, false, "pp_tapJump");
    addKeyframeAnim(rigContainer, "transform.scale.y", [1.0, 0.85, 1.10, 0.94, 1.0], 0.65, false, "pp_tapSy");
    addKeyframeAnim(rigContainer, "transform.scale.x", [1.0, 1.14, 0.92, 1.05, 1.0], 0.65, false, "pp_tapSx");
    addKeyframeAnim(armL, "transform.rotation.z", [0, -0.75, 0], 0.55, false, "pp_aL");
    addKeyframeAnim(armR, "transform.rotation.z", [0, 0.75, 0], 0.55, false, "pp_aR");
    addKeyframeAnim(head, "transform.rotation.z", [0, -0.14, 0.14, 0], 0.55, false, "pp_hRot");
  } else if (state === "notify") {
    addKeyframeAnim(rigContainer, "transform.translation.y", [0, -12, 0, -6, 0], 0.55, true, "pp_notY");
    addBasicAnim(head, "transform.rotation.z", -0.12, 0.12, 0.18, true, true, "pp_hRot");
    addBasicAnim(armL, "transform.rotation.z", 0, -0.42, 0.25, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", 0, 0.42, 0.25, true, true, "pp_aR");
  } else if (state === "silent_pout") {
    addKeyframeAnim(head, "transform.translation.x", [0, -2.5, 2.5, -2.5, 2.5, 0], 0.28, true, "pp_shiver");
    addBasicAnim(head, "transform.rotation.z", -0.14, 0.14, 0.40, true, true, "pp_hRot");
    addBasicAnim(torso, "transform.scale.y", 0.93, 0.99, 0.52, true, true, "pp_tSy");
    addBasicAnim(armL, "transform.rotation.z", 0.14, 0.26, 0.45, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", -0.14, -0.26, 0.45, true, true, "pp_aR");
    addBasicAnim(sideL, "transform.rotation.z", -0.08, 0.08, 0.40, true, true, "pp_sL");
    addBasicAnim(sideR, "transform.rotation.z", 0.08, -0.08, 0.40, true, true, "pp_sR");
    addKeyframeAnim(legR, "transform.translation.y", [0, -3.5, 0, 0], 0.46, true, "pp_tapFoot");
  } else if (state === "music") {
    addKeyframeAnim(rigContainer, "transform.translation.y", [0, -8, 0, -4, 0], 0.54, true, "pp_musY");
    addBasicAnim(rigContainer, "transform.rotation.z", -0.07, 0.07, 0.54, true, true, "pp_musRot");
    addBasicAnim(head, "transform.rotation.z", -0.15, 0.15, 0.27, true, true, "pp_hRot");
    addBasicAnim(armL, "transform.rotation.z", -0.42, 0.20, 0.27, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", 0.42, -0.20, 0.27, true, true, "pp_aR");
    addBasicAnim(sideL, "transform.rotation.z", -0.16, 0.16, 0.44, true, true, "pp_sL");
    addBasicAnim(sideR, "transform.rotation.z", -0.16, 0.16, 0.44, true, true, "pp_sR");
    addBasicAnim(legL, "transform.rotation.z", 0, 0.20, 0.27, true, true, "pp_lL");
    addBasicAnim(legR, "transform.rotation.z", 0.20, 0, 0.27, true, true, "pp_lR");
  } else if (state === "charge") {
    addBasicAnim(rigContainer, "transform.translation.y", -1, -7, 0.85, true, true, "pp_chgY");
    addBasicAnim(torso, "transform.scale.y", 0.97, 1.04, 0.7, true, true, "pp_tSy");
    addBasicAnim(head, "transform.rotation.z", -0.07, 0.07, 1.0, true, true, "pp_hRot");
    addBasicAnim(armL, "transform.rotation.z", -0.12, -0.32, 0.85, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", 0.12, 0.32, 0.85, true, true, "pp_aR");
    addBasicAnim(shadowView, "transform.scale.x", 0.72, 0.92, 0.85, true, true, "pp_sh");
  } else if (state === "low_battery") {
    addBasicAnim(torso, "transform.scale.y", 0.94, 0.99, 1.4, true, true, "pp_tSy");
    addBasicAnim(head, "transform.rotation.z", 0.08, 0.16, 1.4, true, true, "pp_hRot");
    addBasicAnim(head, "transform.translation.y", 2.0, 4.0, 1.4, true, true, "pp_hY");
  } else if (state === "sleep") {
    addBasicAnim(torso, "transform.scale.y", 0.94, 1.0, 1.8, true, true, "pp_tSy");
    addBasicAnim(head, "transform.rotation.z", 0.08, 0.17, 1.8, true, true, "pp_hRot");
    addBasicAnim(head, "transform.translation.y", 2.0, 4.2, 1.8, true, true, "pp_hY");
  } else if (state === "walk") {
    addKeyframeAnim(rigContainer, "transform.translation.y", [0, -4.5, 0, -4.5, 0], 0.52, true, "pp_wY");
    addBasicAnim(head, "transform.rotation.z", -0.07, 0.07, 0.26, true, true, "pp_hRot");
    addBasicAnim(armL, "transform.rotation.z", -0.34, 0.34, 0.26, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", 0.34, -0.34, 0.26, true, true, "pp_aR");
    addBasicAnim(sideL, "transform.rotation.z", -0.12, 0.12, 0.26, true, true, "pp_sL");
    addBasicAnim(sideR, "transform.rotation.z", 0.12, -0.12, 0.26, true, true, "pp_sR");
    addBasicAnim(legL, "transform.rotation.z", 0.36, -0.36, 0.26, true, true, "pp_lL");
    addBasicAnim(legR, "transform.rotation.z", -0.36, 0.36, 0.26, true, true, "pp_lR");
  } else {
    // Alive idle: visible breathing, head tilt, arm & hair sway
    addBasicAnim(torso, "transform.scale.y", 0.965, 1.02, 1.25, true, true, "pp_tSy");
    addBasicAnim(head, "transform.translation.y", 1.2, -1.6, 1.25, true, true, "pp_hY");
    addBasicAnim(head, "transform.rotation.z", -0.07, 0.07, 2.0, true, true, "pp_hRot");
    addBasicAnim(armL, "transform.rotation.z", -0.02, -0.12, 1.25, true, true, "pp_aL");
    addBasicAnim(armR, "transform.rotation.z", 0.02, 0.12, 1.25, true, true, "pp_aR");
    addBasicAnim(sideL, "transform.rotation.z", -0.07, 0.07, 1.8, true, true, "pp_sL");
    addBasicAnim(sideR, "transform.rotation.z", -0.07, 0.07, 1.8, true, true, "pp_sR");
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

    shadowView = UIView.alloc().initWithFrame_([8, winH - 6, winW - 16, 6]);
    shadowView.setBackgroundColor_(UIColor.colorWithWhite_alpha_(0.0, 0.28));
    shadowView.setUserInteractionEnabled_(false);
    try { shadowView.layer().setCornerRadius_(3); } catch (e) {}
    rootVC.view().addSubview_(shadowView);

    // Separate flip wrapper so horizontal flip never conflicts with rigContainer CoreAnimation!
    flipView = UIView.alloc().initWithFrame_([0, fxTopPad, winW, charH]);
    flipView.setBackgroundColor_(UIColor.clearColor());
    flipView.setUserInteractionEnabled_(false);
    flipView.setClipsToBounds_(false);
    rootVC.view().addSubview_(flipView);

    rigContainer = UIView.alloc().initWithFrame_([0, 0, winW, charH]);
    rigContainer.setBackgroundColor_(UIColor.clearColor());
    rigContainer.setUserInteractionEnabled_(false);
    rigContainer.setClipsToBounds_(false);
    flipView.addSubview_(rigContainer);

    fxView = UIImageView.alloc().initWithFrame_([0, 0, fxWidth, fxHeight]);
    fxView.setContentMode_(1);
    fxView.setHidden_(true);
    fxView.setUserInteractionEnabled_(false);
    setNearest(fxView);
    rootVC.view().addSubview_(fxView);
    addBasicAnim(fxView, "transform.translation.y", -2.0, 2.0, 0.70, true, true, "pp_fxFloat");

    petWin.setHidden_(false);
    whenGone(petWin, "setHidden:", 1);
    log("PixelPet v2.2 ready (dl=" + (typeof newClass === "function" && !!CADisplayLink) + ")");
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
    iv.setContentMode_(0);
    iv.setUserInteractionEnabled_(false);
    setNearest(iv);

    try {
      const layer = iv.layer();
      if (layer) {
        layer.setAnchorPoint_([p.ax, p.ay]);
        layer.setPosition_([px + pw * p.ax, py + ph * p.ay]);
      }
    } catch (e) {}

    const img = decodeImage(p.b64, imgCache, charId + ":" + p.n);
    if (img) iv.setImage_(img);

    rigContainer.addSubview_(iv);
    partNodes[p.n] = { view: iv };
  }

  loadedChar = charId;
  activeCharId = charId;
  currentAnimState = "";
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
  flipView.setFrame_([0, fxTopPad, charW, charH]);
  rigContainer.setFrame_([0, 0, charW, charH]);
  shadowView.setFrame_([Math.round(charW * 0.16), winH - 6, Math.round(charW * 0.68), 6]);

  const fxX = Math.max(0, Math.round((winW - fxWidth) * 0.5) + 4);
  fxView.setFrame_([fxX, 2, fxWidth, fxHeight]);

  rebuildRigLayers(activeCharId);
  petWin.setHidden_(!active);
  updateStateAndFX();
}

// ---------------- VSync CADisplayLink Physics (falls back to timer) ----------------
function ensurePhysicsTimer() {
  if (displayLink || physicsTimer) return;
  if (typeof newClass === "function" && CADisplayLink && NSRunLoop) {
    try {
      if (!displayTarget) {
        const Cls = newClass("JPUPetDisplayTarget", "NSObject", {
          "onStep:": ["v@:@", () => { stepMovement(); }],
        });
        displayTarget = Cls.alloc().init();
      }
      displayLink = CADisplayLink.displayLinkWithTarget_selector_(displayTarget, "onStep:");
      try { displayLink.setPreferredFramesPerSecond_(60); } catch (e) {}
      displayLink.addToRunLoop_forMode_(NSRunLoop.mainRunLoop(), "kCFRunLoopCommonModes");
      return;
    } catch (e) {
      displayLink = null;
    }
  }
  physicsTimer = every(0.016, stepMovement);
}

function stopPhysicsTimer() {
  if (displayLink) {
    try { displayLink.invalidate(); } catch (e) {}
    displayLink = null;
  }
  if (physicsTimer) {
    physicsTimer();
    physicsTimer = null;
  }
}

function resetFlipLean() {
  if (!flipView) return;
  try {
    const sx = facingLeft ? -1 : 1;
    flipView.setTransform_([sx, 0, 0, 1, 0, 0]);
  } catch (e) {}
}

function setFlipAndLean(leanAngle, stretchY) {
  if (!flipView) return;
  try {
    const sx = (facingLeft ? -1 : 1) / stretchY;
    const sy = stretchY;
    const c = Math.cos(leanAngle);
    const s = Math.sin(leanAngle);
    flipView.setTransform_([c * sx, s * sx, -s * sy, c * sy, 0, 0]);
  } catch (e) {}
}

function stopFlightAnimation() {
  isAnimatingFlight = false;
  glideTarget = null;
  velX = 0;
  velY = 0;
  resetFlipLean();
  if (currentAnimState !== "walk") stopPhysicsTimer();
}

function startGlideTo(tx, ty, durSec) {
  isAnimatingFlight = true;
  glideStart = [baseX, baseY];
  glideTarget = [tx, ty];
  glideStartAt = Date.now();
  glideDurMs = Math.max(140, durSec * 1000);
  ensurePhysicsTimer();
}

function startThrowPhysics(ivx, ivy) {
  glideTarget = null;
  isAnimatingFlight = true;
  // Cap at 1950 pt/s so motion arcs across the entire screen visibly without frame-skipping
  velX = Math.max(-1950, Math.min(1950, ivx * 1.05));
  velY = Math.max(-1950, Math.min(1950, ivy * 1.05));
  lastMoveAt = Date.now();
  ensurePhysicsTimer();
  updateStateAndFX();
}

function stepMovement() {
  if (!active || !petWin || isDragging) return;
  const now = Date.now();

  if (isAnimatingFlight) {
    if (glideTarget) {
      const t = Math.min(1, (now - glideStartAt) / glideDurMs);
      const inv = 1 - t;
      const ease = 1 - inv * inv * inv;
      baseX = glideStart[0] + (glideTarget[0] - glideStart[0]) * ease;
      baseY = glideStart[1] + (glideTarget[1] - glideStart[1]) * ease;
      moveWindowTo(baseX, baseY);
      setFlipAndLean((glideTarget[0] - baseX) * 0.0025, 1.0);
      if (t >= 1) {
        baseX = glideTarget[0];
        baseY = glideTarget[1];
        glideTarget = null;
        isAnimatingFlight = false;
        resetFlipLean();
        saveDefaultsPos(baseX, baseY);
        stopPhysicsTimer();
        updateStateAndFX();
      }
      return;
    }

    const dt = Math.min(0.025, Math.max(0.006, (now - lastMoveAt) / 1000.0));
    lastMoveAt = now;

    const sz = screenSize();
    const minX = 4;
    const maxX = Math.max(minX, sz[0] - winW - 4);
    const minY = 48;
    const maxY = Math.max(minY, sz[1] - winH - 28);

    baseX += velX * dt;
    baseY += velY * dt;

    let bounced = false;
    if (baseX < minX) {
      baseX = minX;
      velX = Math.abs(velX) * 0.62;
      bounced = true;
    } else if (baseX > maxX) {
      baseX = maxX;
      velX = -Math.abs(velX) * 0.62;
      bounced = true;
    }
    if (baseY < minY) {
      baseY = minY;
      velY = Math.abs(velY) * 0.62;
      bounced = true;
    } else if (baseY > maxY) {
      baseY = maxY;
      velY = -Math.abs(velY) * 0.62;
      bounced = true;
    }

    // Smooth deceleration (~1.1s long graceful glide across screen)
    const damping = Math.pow(0.09, dt);
    velX *= damping;
    velY *= damping;

    if (Math.abs(velX) > 30) facingLeft = velX < 0;
    const lean = Math.max(-0.34, Math.min(0.34, velX / 1500.0));
    const stretch = bounced ? 0.88 : Math.min(1.10, 1.0 + Math.hypot(velX, velY) / 16000.0);
    setFlipAndLean(lean, stretch);
    moveWindowTo(baseX, baseY);

    if (Math.hypot(velX, velY) < 70) {
      if (pref("snapToEdge")) {
        const mid = sz[0] * 0.5;
        const targetX = (baseX + winW * 0.5 < mid) ? 6 : (sz[0] - winW - 6);
        const clamped = clampOrigin(targetX, baseY);
        startGlideTo(clamped[0], clamped[1], 0.28);
      } else {
        const clamped = clampOrigin(baseX, baseY);
        baseX = clamped[0];
        baseY = clamped[1];
        moveWindowTo(baseX, baseY);
        resetFlipLean();
        isAnimatingFlight = false;
        saveDefaultsPos(baseX, baseY);
        stopPhysicsTimer();
        updateStateAndFX();
      }
    }
    return;
  }

  // Smooth walk step
  if (currentAnimState === "walk" && now < wanderActiveUntil) {
    const dt = Math.min(0.03, Math.max(0.006, (now - wanderLastStepAt) / 1000.0));
    wanderLastStepAt = now;
    const sz = screenSize();
    baseX += wanderDir * 30.0 * dt;
    if (baseX < 6) {
      baseX = 6;
      wanderDir = 1;
      setFacingLeft(false);
    } else if (baseX > sz[0] - winW - 6) {
      baseX = sz[0] - winW - 6;
      wanderDir = -1;
      setFacingLeft(true);
    }
    moveWindowTo(baseX, baseY);
  } else {
    stopPhysicsTimer();
    updateStateAndFX();
  }
}

function setFacingLeft(left) {
  facingLeft = !!left;
  if (facingLeft === appliedFacingLeft || !flipView) return;
  appliedFacingLeft = facingLeft;
  resetFlipLean();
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
        updateStateAndFX();
      } else if (phase === 1) { // Moved
        const dx = screenX - dragStartTouchX;
        const dy = screenY - dragStartTouchY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragMoved = true;

        const moveDist = Math.hypot(screenX - lastMoveX, screenY - lastMoveY);
        const dt = Math.max(0.008, (now - lastMoveAt) / 1000.0);
        if (moveDist >= 1.5) {
          const instVx = (screenX - lastMoveX) / dt;
          const instVy = (screenY - lastMoveY) / dt;
          velX = velX * 0.4 + instVx * 0.6;
          velY = velY * 0.4 + instVy * 0.6;
          lastMoveX = screenX;
          lastMoveY = screenY;
          lastMoveAt = now;
          if (Math.abs(velX) > 45) facingLeft = velX < 0;
        }

        const next = clampOrigin(dragStartWinX + dx, dragStartWinY + dy);
        baseX = next[0];
        baseY = next[1];
        moveWindowTo(baseX, baseY);
        setFlipAndLean(Math.max(-0.26, Math.min(0.26, velX / 1600.0)), 1.04);
      } else if (phase === 3 || phase === 4) { // Ended / Cancelled
        isDragging = false;
        if (now - lastMoveAt > 110) {
          velX *= 0.25;
          velY *= 0.25;
        }

        if (dragMoved) {
          const speed = Math.hypot(velX, velY);
          if (speed > 170) {
            startThrowPhysics(velX, velY);
          } else if (pref("snapToEdge")) {
            const sz = screenSize();
            const mid = sz[0] * 0.5;
            const targetX = (baseX + winW * 0.5 < mid) ? 6 : (sz[0] - winW - 6);
            const snapped = clampOrigin(targetX, baseY);
            startGlideTo(snapped[0], snapped[1], 0.28);
          } else {
            resetFlipLean();
            saveDefaultsPos(baseX, baseY);
            updateStateAndFX();
          }
        } else if (phase === 3) {
          resetFlipLean();
          if (pref("doubleTapNext") && (now - lastTapAt) < 380 && CHAR_ORDER.length > 1) {
            lastTapAt = 0;
            const idx = CHAR_ORDER.indexOf(activeCharId);
            const nextId = CHAR_ORDER[(idx + 1) % CHAR_ORDER.length];
            activeCharId = nextId;
            applyPrefs();
            try { NSUserDefaults.standardUserDefaults().setObject_forKey_(nextId, PREF_CHAR); } catch (e) {}
          } else {
            lastTapAt = now;
          }
          tapUntil = now + 950;
          try {
            const Gen = cls("UIImpactFeedbackGenerator");
            if (Gen) Gen.alloc().initWithStyle_(0).impactOccurred();
          } catch (e) {}
          updateStateAndFX();
        } else {
          resetFlipLean();
          updateStateAndFX();
        }
      }
    } catch (e) {
      isDragging = false;
      resetFlipLean();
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
        updateStateAndFX();
      });
      if (!ok) {
        hook("SBRingerControl", "setRingerMuted:reason:", (self, orig, muted, reason) => {
          orig();
          silentHookState = !!muted;
          updateStateAndFX();
        });
      }
    }
  } catch (e) {}

  try {
    if (cls("SBVolumeControl")) {
      hook("SBVolumeControl", "increaseVolume", (self, orig) => {
        orig();
        notifyUntil = Date.now() + 1300;
        updateStateAndFX();
      });
      hook("SBVolumeControl", "decreaseVolume", (self, orig) => {
        orig();
        notifyUntil = Date.now() + 1300;
        updateStateAndFX();
      });
    }
  } catch (e) {}

  try {
    if (cls("SBNotificationBannerDestination")) {
      hook("SBNotificationBannerDestination", "postNotificationRequest:forCoalescedNotification:", (self, orig, req, c) => {
        orig();
        notifyUntil = Date.now() + 1600;
        updateStateAndFX();
      });
    }
  } catch (e) {}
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

function updateStateAndFX() {
  if (!active || !petWin || !rigContainer) return;
  const now = Date.now();
  const state = resolveState(now);

  if (state !== currentAnimState) {
    currentAnimState = state;
    applyNativeStateAnimation(state);
    if (state === "walk") {
      wanderLastStepAt = now;
      ensurePhysicsTimer();
    }
  }

  const frames = fxFramesForState(state);
  if (frames && frames.length) {
    const key = frames[fxTick % frames.length];
    if (key !== currentFx) {
      currentFx = key;
      const fxImg = decodeImage(FX_B64[key], fxCache, key);
      if (fxImg) {
        fxView.setImage_(fxImg);
        fxView.setHidden_(false);
      }
    }
  } else if (currentFx !== "") {
    currentFx = "";
    fxView.setHidden_(true);
  }
}

function pollSystemState() {
  if (!active || !petWin) return;
  fxTick++;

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

  try {
    const mc = SBMediaController ? SBMediaController.sharedInstance() : null;
    cachedMusic = mc ? !!mc.isPlaying() : false;
  } catch (e) { cachedMusic = false; }

  try {
    const dev = UIDevice.currentDevice();
    dev.setBatteryMonitoringEnabled_(true);
    const st = Number(dev.batteryState());
    const lvl = Number(dev.batteryLevel());
    cachedCharging = (st === 2 || st === 3);
    cachedLowBat = (!cachedCharging && lvl >= 0 && lvl <= 0.20);
  } catch (e) { cachedCharging = false; cachedLowBat = false; }

  try {
    const hr = Number(NSCalendar.currentCalendar().component_fromDate_(32, NSDate.date()));
    cachedNight = (hr >= 0 && hr < 7);
  } catch (e) { cachedNight = false; }

  const now = Date.now();
  if (pref("wander") && !isDragging && !isAnimatingFlight && currentAnimState === "idle") {
    if (now > nextWanderAt) {
      wanderDir = Math.random() < 0.5 ? -1 : 1;
      setFacingLeft(wanderDir < 0);
      wanderActiveUntil = now + 2200;
      nextWanderAt = now + 7000 + Math.random() * 5000;
    }
  }

  updateStateAndFX();
}

function startLoops() {
  if (!stateTimer) {
    pollSystemState();
    stateTimer = every(0.35, pollSystemState);
  }
}

function stopLoops() {
  if (stateTimer) { stateTimer(); stateTimer = null; }
  stopPhysicsTimer();
}

function start() {
  log("PixelPet v2.2 starting");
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
    clearPartAnimations();
  }
});

start();
