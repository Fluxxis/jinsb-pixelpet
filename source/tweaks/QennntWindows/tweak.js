// Qennnt Windows 1.1 for 34306/jinsb (iOS 27)
// Two fingers move inward from opposite edges or corners to keep the open app in a small live window.

const TAG = 0x51574E;
const BAR_H = 36;
const GRIP = 28;
const DOWN = "updateUserActivityState:";
const HOLD = "buildMenuWithBuilder:";
const windows = {};
let active = true;
let keepStop = null;
let pinchStop = null;
let hooked = false;
let systemPinch = null;
let gestureSink = null;
let pinchTrack = null;
let pinchFiredAt = 0;
let sawTwoFingers = false;

function say(...a) { log("QennntWindows:", ...a); }
function attempt(what, fn, otherwise) {
  try { return fn(); } catch (e) { say(what, e); return otherwise; }
}
function has(o, sel) {
  try { return !!(o && o.respondsToSelector_(sel)); } catch (e) { return false; }
}
function asList(obj) {
  if (!obj) return [];
  if (Array.isArray(obj)) return obj;
  try {
    if (typeof obj.allObjects === "function") return asList(obj.allObjects());
  } catch (e) {}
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
    if (b && b[2] > 0) return [b[2], b[3]];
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
function color(r, g, b, a) {
  return cls("UIColor").colorWithRed_green_blue_alpha_(r, g, b, a);
}
function defaults() {
  return cls("NSUserDefaults").standardUserDefaults();
}
function savePos(bid, x, y) {
  attempt("save", () => {
    const d = defaults();
    d.setObject_forKey_(cls("NSNumber").numberWithDouble_(x), "qw.x." + bid);
    d.setObject_forKey_(cls("NSNumber").numberWithDouble_(y), "qw.y." + bid);
  });
}
function loadPos(bid) {
  return attempt("load", () => {
    const d = defaults();
    const x = d.objectForKey_("qw.x." + bid);
    const y = d.objectForKey_("qw.y." + bid);
    if (!x || !y) return null;
    return [Number(x.doubleValue()), Number(y.doubleValue())];
  }, null);
}

function frontBundle() {
  const sb = cls("UIApplication").sharedApplication();
  for (const sel of ["_accessibilityFrontMostApplication", "frontMostApplication"]) {
    const app = attempt(sel, () => has(sb, sel) ? sb.call(sel) : null, null);
    if (app && has(app, "bundleIdentifier")) {
      const bid = String(app.bundleIdentifier() || "");
      if (bid && bid !== "com.apple.springboard") return bid;
    }
  }
  try {
    const ws = cls("SBMainWorkspace") && cls("SBMainWorkspace").sharedInstance();
    if (ws && has(ws, "currentApplication")) {
      const app = ws.currentApplication();
      if (app && has(app, "bundleIdentifier")) {
        const bid = String(app.bundleIdentifier() || "");
        if (bid && bid !== "com.apple.springboard") return bid;
      }
    }
  } catch (e) {}
  return null;
}
function appFor(bid) {
  return attempt("app", () => cls("SBApplicationController").sharedInstance().applicationWithBundleIdentifier_(bid), null);
}
function sceneFromApp(app) {
  if (!app) return null;
  for (const sel of ["mainScene", "defaultScene", "scene"]) {
    const scene = attempt(sel, () => has(app, sel) ? app.call(sel) : null, null);
    if (scene) return scene;
  }
  const scenes = attempt("scenes", () => has(app, "scenes") ? asList(app.scenes()) : [], []);
  if (scenes.length) return scenes[0];
  const handle = attempt("handle", () => has(app, "mainSceneHandle") ? app.mainSceneHandle() : (has(app, "sceneHandle") ? app.sceneHandle() : null), null);
  if (handle && has(handle, "scene")) return attempt("handle.scene", () => handle.scene(), null);
  return null;
}
function sceneManager() {
  try {
    const c = cls("SBSceneManagerCoordinator");
    if (c) return c.mainDisplaySceneManager();
  } catch (e) {}
  try {
    const ws = cls("SBMainWorkspace") && cls("SBMainWorkspace").sharedInstance();
    if (ws && has(ws, "sceneManager")) return ws.sceneManager();
  } catch (e) {}
  try {
    const fb = cls("FBSceneManager");
    if (fb) return fb.sharedInstance();
  } catch (e) {}
  return null;
}
function sceneFor(bid) {
  const fromApp = sceneFromApp(appFor(bid));
  if (fromApp) return fromApp;
  const mgr = sceneManager();
  if (!mgr) return null;
  if (has(mgr, "sceneWithIdentifier:")) {
    const direct = attempt("sceneWithIdentifier", () => mgr.sceneWithIdentifier_(bid), null);
    if (direct) return direct;
  }
  const scenes = attempt("allScenes", () => has(mgr, "allScenes") ? asList(mgr.allScenes()) : [], []);
  for (const scene of scenes) {
    const sid = attempt("sid", () => has(scene, "identifier") ? String(scene.identifier() || "") : "", "");
    if (sid && sid.indexOf(bid) >= 0) return scene;
  }
  return null;
}
function mutableSettings(scene) {
  if (!scene) return null;
  if (has(scene, "settings")) {
    const s = scene.settings();
    if (s && has(s, "mutableCopy")) return s.mutableCopy();
  }
  if (has(scene, "mutableSettings")) return scene.mutableSettings();
  return null;
}
function pushSettings(scene, settings) {
  if (!scene || !settings) return;
  if (has(scene, "updateSettings:withTransitionContext:")) scene.updateSettings_withTransitionContext_(settings, null);
  else if (has(scene, "updateSettings:withTransitionContext:completion:")) scene.updateSettings_withTransitionContext_completion_(settings, null, null);
}
function setSceneLive(scene, on, size) {
  attempt("live", () => {
    const settings = mutableSettings(scene);
    if (!settings) return;
    if (has(settings, "setForeground:")) settings.setForeground_(on ? 1 : 0);
    if (has(settings, "setBackgrounded:")) settings.setBackgrounded_(on ? 0 : 1);
    if (on && size && has(settings, "setFrame:")) settings.setFrame_([0, 0, size[0], size[1]]);
    pushSettings(scene, settings);
  });
}
function hostViewFor(scene) {
  if (!scene) return null;
  const makers = [
    ["_UISceneLayerHostContainerView", (C) => {
      const v = C.alloc();
      if (C.instancesRespondToSelector_("initWithScene:debugDescription:")) return v.initWithScene_debugDescription_(scene, "QennntWindows");
      if (C.instancesRespondToSelector_("initWithScene:")) return v.initWithScene_(scene);
      return null;
    }],
    ["_UIScenePresentationView", (C) => {
      if (!C.instancesRespondToSelector_("initWithScene:")) return null;
      return C.alloc().initWithScene_(scene);
    }]
  ];
  for (const [name, make] of makers) {
    const C = cls(name);
    if (!C) continue;
    const view = attempt(name, () => make(C), null);
    if (!view) continue;
    attempt("layers", () => {
      const hosted = has(view, "scene") ? view.scene() : scene;
      if (!hosted || !has(hosted, "layerManager") || !has(view, "_createHostViewForLayer:")) return;
      const layers = asList(hosted.layerManager().layers());
      for (const layer of layers) {
        const host = view._createHostViewForLayer_(layer);
        if (host) view.addSubview_(host);
      }
    });
    return view;
  }
  return null;
}
function goHome() {
  try {
    const c = cls("SBUIController") && cls("SBUIController").sharedInstance();
    if (c && has(c, "clickedMenuButton")) { c.clickedMenuButton(); return; }
  } catch (e) {}
  const sb = cls("UIApplication").sharedApplication();
  if (has(sb, "_simulateHomeButtonPress")) attempt("home", () => sb._simulateHomeButtonPress());
}
function dismissSwitcher() {
  attempt("switcher", () => {
    const sw = cls("SBMainSwitcherViewController") && cls("SBMainSwitcherViewController").sharedInstance();
    const layout = cls("SBAppLayout");
    if (!sw || !layout) return;
    if (has(sw, "_dismissSwitcherNoninteractivelyToAppLayout:dismissFloatingSwitcher:animated:")) {
      sw._dismissSwitcherNoninteractivelyToAppLayout_dismissFloatingSwitcher_animated_(layout.homeScreenAppLayout(), 1, 1);
    }
  });
}
function killApp(bid) {
  const app = appFor(bid);
  if (!app) return;
  if (has(app, "killWithReason:description:")) {
    attempt("kill", () => app.killWithReason_description_(1, "QennntWindows"));
    return;
  }
  attempt("terminate", () => {
    const sb = cls("UIApplication").sharedApplication();
    if (has(sb, "terminateApplicationWithBundleID:")) sb.terminateApplicationWithBundleID_(bid);
  });
}
function openApp(bid) {
  attempt("open", () => {
    const ws = cls("LSApplicationWorkspace").defaultWorkspace();
    if (ws && has(ws, "openApplicationWithBundleID:")) ws.openApplicationWithBundleID_(bid);
  });
}

function winSize() {
  const sz = screenSize();
  const pct = Math.max(48, Math.min(92, Number(pref("width") || 72))) / 100;
  const w = Math.round(sz[0] * pct);
  const h = Math.round(Math.min(sz[1] * 0.72, w * (sz[1] / sz[0]) * 0.92));
  return [w, h];
}
function clampPos(x, y, w, h) {
  const sz = screenSize();
  return [
    Math.max(6, Math.min(sz[0] - Math.min(w, 80), x)),
    Math.max(48, Math.min(sz[1] - Math.min(h, 48), y))
  ];
}
function mark(view, bid) {
  view.setAccessibilityIdentifier_("qw:" + bid);
}
function bidOf(view) {
  let v = view;
  for (let i = 0; i < 8 && v; i++) {
    const id = attempt("aid", () => String(v.accessibilityIdentifier() || ""), "");
    if (id.indexOf("qw:") === 0) return id.slice(3);
    v = attempt("super", () => v.superview(), null);
  }
  return null;
}
function itemOf(sender) {
  const view = attempt("gview", () => sender.view(), null);
  const bid = bidOf(view);
  return bid ? windows[bid] : null;
}

function layoutItem(item) {
  const w = item.w;
  const h = item.minimized ? BAR_H : item.h;
  item.win.setFrame_([item.x, item.y, w, h]);
  item.root.setFrame_([0, 0, w, h]);
  item.bar.setFrame_([0, 0, w, BAR_H]);
  item.title.setFrame_([78, 0, Math.max(40, w - 90), BAR_H]);
  item.close.setFrame_([10, 11, 14, 14]);
  item.min.setFrame_([30, 11, 14, 14]);
  item.full.setFrame_([50, 11, 14, 14]);
  item.grip.setFrame_([w - GRIP, h - GRIP, GRIP, GRIP]);
  item.grip.setHidden_(item.minimized ? 1 : 0);
  if (!item.content) return;
  item.content.setHidden_(item.minimized ? 1 : 0);
  if (item.minimized) return;
  const cw = w, ch = Math.max(1, h - BAR_H);
  if (item.reflow) {
    item.content.setTransform_([1, 0, 0, 1, 0, 0]);
    item.content.setFrame_([0, BAR_H, cw, ch]);
    setSceneLive(item.scene, true, [cw, ch]);
  } else {
    const sz = screenSize();
    const sx = cw / sz[0], sy = ch / sz[1];
    item.content.setBounds_([0, 0, sz[0], sz[1]]);
    item.content.setCenter_([cw / 2, BAR_H + ch / 2]);
    attempt("scale", () => item.content.setTransform_([sx, 0, 0, sy, 0, 0]), () => {
      item.content.setFrame_([0, BAR_H, cw, ch]);
    });
  }
}
function bringFront(item) {
  try { item.win.setWindowLevel_(1200 + Object.keys(windows).length); } catch (e) {}
  try { item.win.makeKeyAndVisible(); } catch (e) { item.win.setHidden_(0); }
}
function makeDot(parent, bid, rgb, tag) {
  const v = cls("UIView").alloc().initWithFrame_([0, 0, 14, 14]);
  v.setBackgroundColor_(color(rgb[0], rgb[1], rgb[2], 1));
  v.layer().setCornerRadius_(7);
  v.setUserInteractionEnabled_(1);
  v.setTag_(tag);
  mark(v, bid);
  const tap = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(v, DOWN);
  v.addGestureRecognizer_(tap);
  parent.addSubview_(v);
  return v;
}
function bundleFromSceneView(view) {
  let v = view;
  for (let i = 0; i < 6 && v; i++) {
    const handle = attempt("sceneHandle", () => has(v, "sceneHandle") ? v.sceneHandle() : null, null);
    if (handle) {
      const app = attempt("handleApp", () => has(handle, "application") ? handle.application() : null, null);
      if (app && has(app, "bundleIdentifier")) {
        const bid = String(app.bundleIdentifier() || "");
        if (bid) return bid;
      }
    }
    if (has(v, "application")) {
      const app = attempt("viewApp", () => v.application(), null);
      if (app && has(app, "bundleIdentifier")) {
        const bid = String(app.bundleIdentifier() || "");
        if (bid) return bid;
      }
    }
    v = attempt("super", () => v.superview(), null);
  }
  return frontBundle();
}

function createWindow(bid, fromSwitcher) {
  if (!active || !bid || bid === "com.apple.springboard") return;
  if (windows[bid]) {
    bringFront(windows[bid]);
    if (fromSwitcher) dismissSwitcher();
    return;
  }
  const maxN = Math.max(1, Number(pref("maxWindows") || 3));
  if (Object.keys(windows).length >= maxN) { say("window limit"); return; }

  const scene = sceneFor(bid);
  if (!scene) { say("no scene for", bid); return; }
  const content = hostViewFor(scene);
  if (!content) { say("no host view for", bid); return; }

  const size = winSize();
  const saved = loadPos(bid);
  const n = Object.keys(windows).length;
  const pos = clampPos(saved ? saved[0] : 16 + n * 18, saved ? saved[1] : 96 + n * 22, size[0], size[1]);
  const uiScene = findScene();
  const empty = cls("UIWindow").alloc();
  const win = uiScene ? empty.initWithWindowScene_(uiScene) : empty.initWithFrame_([pos[0], pos[1], size[0], size[1]]);
  win.setFrame_([pos[0], pos[1], size[0], size[1]]);
  win.setWindowLevel_(1200);
  win.setBackgroundColor_(cls("UIColor").clearColor());
  win.setOpaque_(0);
  win.setClipsToBounds_(0);

  const rootVC = cls("UIViewController").alloc().init();
  const root = rootVC.view();
  root.setBackgroundColor_(color(0.08, 0.09, 0.12, 0.96));
  root.layer().setCornerRadius_(22);
  root.layer().setMasksToBounds_(1);
  root.setClipsToBounds_(1);
  mark(root, bid);
  win.setRootViewController_(rootVC);

  const bar = cls("UIView").alloc().initWithFrame_([0, 0, size[0], BAR_H]);
  bar.setBackgroundColor_(color(0.14, 0.15, 0.18, 0.98));
  bar.setUserInteractionEnabled_(1);
  bar.setTag_(TAG + 1);
  mark(bar, bid);
  const pan = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(bar, DOWN);
  bar.addGestureRecognizer_(pan);
  const raise = cls("UITapGestureRecognizer").alloc().initWithTarget_action_(bar, HOLD);
  bar.addGestureRecognizer_(raise);

  const title = cls("UILabel").alloc().init();
  title.setTextAlignment_(1);
  title.setTextColor_(cls("UIColor").whiteColor());
  title.setFont_(cls("UIFont").systemFontOfSize_(13));
  let name = bid;
  try { name = String(appFor(bid).displayName() || bid); } catch (e) {}
  title.setText_(name);
  title.setUserInteractionEnabled_(0);

  const grip = cls("UIView").alloc().initWithFrame_([0, 0, GRIP, GRIP]);
  grip.setBackgroundColor_(color(1, 1, 1, 0.16));
  grip.layer().setCornerRadius_(8);
  grip.setUserInteractionEnabled_(1);
  grip.setTag_(TAG + 5);
  mark(grip, bid);
  const resize = cls("UIPanGestureRecognizer").alloc().initWithTarget_action_(grip, DOWN);
  grip.addGestureRecognizer_(resize);

  content.setUserInteractionEnabled_(1);
  mark(content, bid);
  root.addSubview_(content);
  root.addSubview_(bar);
  bar.addSubview_(title);
  const close = makeDot(bar, bid, [1, 0.35, 0.35], TAG + 2);
  const min = makeDot(bar, bid, [1, 0.8, 0.25], TAG + 3);
  const full = makeDot(bar, bid, [0.3, 0.82, 0.4], TAG + 4);
  root.addSubview_(grip);

  const settings = mutableSettings(scene);
  const reflow = !!(settings && has(settings, "setFrame:"));
  const item = {
    bid, scene, content, win, root, bar, title, close, min, full, grip,
    x: pos[0], y: pos[1], w: size[0], h: size[1], minimized: false, reflow
  };
  windows[bid] = item;
  setSceneLive(scene, true, reflow ? [size[0], size[1] - BAR_H] : screenSize());
  layoutItem(item);
  win.setHidden_(0);
  try { win.makeKeyAndVisible(); } catch (e) {}
  if (fromSwitcher) dismissSwitcher();
  else goHome();
  say("window", bid, reflow ? "reflow" : "scale");
}

function closeWindow(bid, kill) {
  const item = windows[bid];
  if (!item) return;
  try { item.win.setHidden_(1); } catch (e) {}
  try { item.win.setRootViewController_(null); } catch (e) {}
  setSceneLive(item.scene, false);
  delete windows[bid];
  if (kill) killApp(bid);
  say("closed", bid);
}
function expandWindow(bid) {
  closeWindow(bid, false);
  openApp(bid);
}
function minimizeWindow(bid) {
  const item = windows[bid];
  if (!item) return;
  item.minimized = !item.minimized;
  layoutItem(item);
}
function collapseFront() {
  const bid = frontBundle();
  if (!bid) { say("no foreground app"); return; }
  createWindow(bid, false);
}

function onPan(sender) {
  const item = itemOf(sender);
  if (!item) return;
  const view = sender.view();
  const resizing = view && Number(view.tag()) === TAG + 5;
  const t = sender.translationInView_(null);
  if (resizing && !item.minimized) {
    const sz = screenSize();
    item.w = Math.max(180, Math.min(sz[0] - 12, item.w + t[0]));
    item.h = Math.max(160, Math.min(sz[1] - 60, item.h + t[1]));
    layoutItem(item);
  } else {
    const next = clampPos(item.x + t[0], item.y + t[1], item.w, item.minimized ? BAR_H : item.h);
    item.x = next[0];
    item.y = next[1];
    layoutItem(item);
  }
  sender.setTranslation_inView_([0, 0], null);
  if (Number(sender.state()) >= 3) savePos(item.bid, item.x, item.y);
}
function onTap(sender) {
  const item = itemOf(sender);
  if (!item) return;
  const view = sender.view();
  const tag = view ? Number(view.tag()) : 0;
  bringFront(item);
  if (tag === TAG + 2) closeWindow(item.bid, true);
  else if (tag === TAG + 3) minimizeWindow(item.bid);
  else if (tag === TAG + 4) expandWindow(item.bid);
  else if (item.minimized) minimizeWindow(item.bid);
}
function pointOf(raw) {
  if (!raw) return null;
  return [Number(raw[0]), Number(raw[1])];
}
function dist(a, b) {
  const dx = a[0] - b[0], dy = a[1] - b[1];
  return Math.sqrt(dx * dx + dy * dy);
}
function nearer(point, a, b) {
  return dist(point, a) <= dist(point, b) ? 0 : 1;
}
function pinchPointsFromGesture(sender) {
  try {
    if (Number(sender.numberOfTouches()) < 2) return null;
    const a = pointOf(sender.locationOfTouch_inView_(0, null));
    const b = pointOf(sender.locationOfTouch_inView_(1, null));
    if (!a || !b) return null;
    return [a, b];
  } catch (e) { return null; }
}
function activeTouchPoints(event) {
  const out = [];
  try {
    if (!event || !has(event, "allTouches")) return out;
    if (has(event, "type") && Number(event.type()) !== 0) return out;
    for (const touch of asList(event.allTouches())) {
      const phase = Number(touch.phase());
      if (phase === 3 || phase === 4) continue;
      const loc = pointOf(touch.locationInView_(null));
      if (loc) out.push(loc);
    }
  } catch (e) {}
  return out;
}
function beginPinch(points) {
  if (!points || points.length < 2) return;
  const a = points[0], b = points[1];
  pinchTrack = {
    a, b,
    mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    start: dist(a, b)
  };
}
function inwardPinch(points) {
  if (!pinchTrack || !points || points.length < 2) return false;
  const start = pinchTrack.start;
  if (start < 88) return false;
  const now = dist(points[0], points[1]);
  if (now > start * 0.74) return false;
  const map = nearer(points[0], pinchTrack.a, pinchTrack.b) === 0 ? [points[0], points[1]] : [points[1], points[0]];
  const mid = pinchTrack.mid;
  const aIn = dist(map[0], mid) <= dist(pinchTrack.a, mid) - 22;
  const bIn = dist(map[1], mid) <= dist(pinchTrack.b, mid) - 22;
  return aIn && bIn;
}
function finishPinch() {
  pinchTrack = null;
  sawTwoFingers = false;
}
function collapseFromPinch() {
  const now = Date.now();
  if (now - pinchFiredAt < 900) return;
  pinchFiredAt = now;
  const bid = frontBundle();
  say("inward pinch", bid || "none");
  if (!bid) return;
  createWindow(bid, false);
}
function trackPinchPoints(points, ended) {
  if (!active) return;
  if (!points || points.length < 2) {
    if (ended) finishPinch();
    return;
  }
  if (!sawTwoFingers) {
    sawTwoFingers = true;
    say("two fingers");
  }
  if (!pinchTrack) beginPinch(points);
  if (inwardPinch(points)) collapseFromPinch();
  if (ended) finishPinch();
}
function onPinch(sender) {
  try {
    const state = Number(sender.state());
    const points = pinchPointsFromGesture(sender);
    if (state === 1 || state === 2) {
      if (points) trackPinchPoints(points, false);
      else if (Number(sender.scale()) > 0 && Number(sender.scale()) < 0.74) collapseFromPinch();
    } else if (state >= 3) {
      if (points) trackPinchPoints(points, true);
      else if (Number(sender.scale()) < 0.74) collapseFromPinch();
      finishPinch();
    }
  } catch (e) { say("pinch", e); }
}
function observeEvent(event) {
  const points = activeTouchPoints(event);
  let ended = points.length < 2;
  try {
    for (const touch of asList(event.allTouches())) {
      const phase = Number(touch.phase());
      if (phase === 3 || phase === 4) ended = true;
    }
  } catch (e) {}
  trackPinchPoints(points, ended && points.length < 2);
}
function displayIdentity() {
  return attempt("display", () => {
    const screen = cls("UIScreen").mainScreen();
    if (has(screen, "displayConfiguration")) {
      const cfg = screen.displayConfiguration();
      if (cfg && has(cfg, "identity")) return cfg.identity();
    }
    if (has(screen, "displayIdentity")) return screen.displayIdentity();
    return null;
  }, null);
}
function gestureManagers() {
  const out = [];
  for (const name of ["_UISystemGestureManager", "FBSystemGestureManager", "SBSystemGestureManager"]) {
    const C = cls(name);
    if (!C) continue;
    const mgr = attempt(name, () => C.sharedInstance(), null);
    if (mgr) out.push(mgr);
  }
  return out;
}
function installSystemPinch() {
  if (systemPinch) return;
  gestureSink = cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]);
  systemPinch = cls("UIPinchGestureRecognizer").alloc().initWithTarget_action_(gestureSink, HOLD);
  systemPinch.setCancelsTouchesInView_(0);
  systemPinch.setDelaysTouchesBegan_(0);
  try { systemPinch.setDelaysTouchesEnded_(0); } catch (e) {}
  const identity = displayIdentity();
  let added = false;
  for (const mgr of gestureManagers()) {
    try {
      if (identity && has(mgr, "addGestureRecognizer:toDisplayWithIdentity:")) {
        mgr.addGestureRecognizer_toDisplayWithIdentity_(systemPinch, identity);
        added = true;
        break;
      }
    } catch (e) { say("add pinch", e); }
  }
  say(added ? "system pinch ready" : "system pinch manager missing");
}
function removeSystemPinch() {
  if (!systemPinch) return;
  const identity = displayIdentity();
  for (const mgr of gestureManagers()) {
    try {
      if (identity && has(mgr, "removeGestureRecognizer:toDisplayWithIdentity:")) {
        mgr.removeGestureRecognizer_toDisplayWithIdentity_(systemPinch, identity);
      }
    } catch (e) {}
  }
  systemPinch = null;
}
function bundleFromSwitcher(view) {
  let v = view;
  for (let i = 0; i < 8 && v; i++) {
    const layout = attempt("layout", () => has(v, "appLayout") ? v.appLayout() : null, null);
    if (layout) {
      const items = attempt("items", () => has(layout, "allItems") ? asList(layout.allItems()) : [], []);
      for (const it of items) {
        if (has(it, "bundleIdentifier")) {
          const bid = String(it.bundleIdentifier() || "");
          if (bid) return bid;
        }
      }
    }
    for (const sel of ["bundleIdentifier", "applicationBundleIdentifier"]) {
      if (has(v, sel)) {
        const bid = String(v.call(sel) || "");
        if (bid) return bid;
      }
    }
    v = attempt("super", () => v.superview(), null);
  }
  return null;
}
function attachPinch(view) {
  if (!view || !active) return;
  try {
    if (bidOf(view)) return;
    if (view.viewWithTag_(TAG)) return;
    const pinch = cls("UIPinchGestureRecognizer").alloc().initWithTarget_action_(view, HOLD);
    pinch.setCancelsTouchesInView_(0);
    pinch.setDelaysTouchesBegan_(0);
    view.addGestureRecognizer_(pinch);
    const markView = cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]);
    markView.setTag_(TAG);
    markView.setHidden_(1);
    markView.setUserInteractionEnabled_(0);
    view.addSubview_(markView);
  } catch (e) {}
}
function attachHold(view) {
  if (!view) return;
  try {
    if (view.viewWithTag_(TAG + 9)) return;
    const lp = cls("UILongPressGestureRecognizer").alloc().initWithTarget_action_(view, HOLD);
    lp.setMinimumPressDuration_(0.45);
    view.addGestureRecognizer_(lp);
    const markView = cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]);
    markView.setTag_(TAG + 9);
    markView.setHidden_(1);
    view.addSubview_(markView);
  } catch (e) {}
}
function scanGestures() {
  if (!active) return;
  for (const name of ["SBDeviceApplicationSceneView", "_SBDeviceApplicationSceneView", "SBApplicationSceneView", "_UISceneHostingView", "_UIScenePresentationView"]) {
    if (!cls(name)) continue;
    for (const v of views(name)) attachPinch(v);
  }
  for (const name of ["SBFluidSwitcherItemContainer", "SBAppSwitcherPageView", "SBDeckSwitcherItemContainer"]) {
    if (!cls(name)) continue;
    for (const v of views(name)) attachHold(v);
  }
}
function keepAlive() {
  if (!active) return;
  for (const bid of Object.keys(windows)) {
    const item = windows[bid];
    const size = item.reflow && !item.minimized ? [item.w, Math.max(1, item.h - BAR_H)] : screenSize();
    setSceneLive(item.scene, true, size);
  }
}

function setupHooks() {
  if (hooked) return;
  hooked = true;
  hook("UIView", DOWN, (self, orig, sender) => {
    try {
      const bid = bidOf(self);
      if (bid && windows[bid] && sender) {
        if (has(sender, "translationInView:")) { onPan(sender); return; }
        if (has(sender, "locationInView:")) { onTap(sender); return; }
      }
    } catch (e) { say("touch", e); }
    orig();
  });
  hook("UIApplication", "sendEvent:", (self, orig, event) => {
    try { if (active) observeEvent(event); } catch (e) {}
    orig();
  });
  hook("UIView", HOLD, (self, orig, sender) => {
    try {
      if (sender && has(sender, "scale") && Number(sender.scale()) > 0) {
        onPinch(sender);
        return;
      }
      if (sender && has(sender, "minimumPressDuration") && Number(sender.state()) === 1) {
        const bid = bundleFromSwitcher(self);
        if (bid) { createWindow(bid, true); return; }
      }
      const bid = bidOf(self);
      if (bid && windows[bid]) { bringFront(windows[bid]); if (windows[bid].minimized) minimizeWindow(bid); return; }
    } catch (e) { say("hold", e); }
    orig();
  });
  for (const name of ["SBDeviceApplicationSceneView", "_SBDeviceApplicationSceneView", "SBApplicationSceneView"]) {
    if (!cls(name)) continue;
    hook(name, "didMoveToWindow", (self, orig) => { orig(); attachPinch(self); });
  }
  for (const name of ["SBFluidSwitcherItemContainer", "SBAppSwitcherPageView", "SBDeckSwitcherItemContainer"]) {
    if (!cls(name)) continue;
    hook(name, "didMoveToWindow", (self, orig) => { orig(); attachHold(self); });
  }
}

function startTimers() {
  if (!keepStop) keepStop = every(1.0, keepAlive);
  if (!pinchStop) pinchStop = every(0.8, scanGestures);
}
function stopTimers() {
  if (keepStop) { keepStop(); keepStop = null; }
  if (pinchStop) { pinchStop(); pinchStop = null; }
}

function start() {
  setupHooks();
  installSystemPinch();
  startTimers();
  scanGestures();
  say("1.1 ready");
}

onSwitch((on) => {
  active = !!on;
  if (!on) {
    stopTimers();
    removeSystemPinch();
    finishPinch();
    for (const k of Object.keys(windows)) closeWindow(k, false);
  } else {
    installSystemPinch();
    startTimers();
    scanGestures();
  }
});
onPrefs(() => {
  const size = winSize();
  for (const bid of Object.keys(windows)) {
    windows[bid].w = size[0];
    windows[bid].h = size[1];
    layoutItem(windows[bid]);
  }
});

try { start(); } catch (e) { say("start", e); }
