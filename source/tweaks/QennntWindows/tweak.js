// Qennnt Windows 1.8 for 34306/jinsb (iOS 27)
// Hold an app card in the switcher to open that app in a small live window.

const TAG = 0x51574E;
const BAR_H = 36;
const GRIP = 28;
const WIN_LEVEL = 1000000;
const DOWN = "updateUserActivityState:";
const HOLD = "buildMenuWithBuilder:";
const windows = {};
let active = true;
let keepStop = null;
let scanStop = null;
let hooked = false;
let press = null;
let pressGen = 0;
const SWITCHER = ["SBFluidSwitcherItemContainer", "SBReusableSnapshotItemContainer", "SBAppSwitcherPageView", "SBDeckSwitcherItemContainer", "SBAppSwitcherReusableSnapshotView"];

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

function appFor(bid) {
  return attempt("app", () => cls("SBApplicationController").sharedInstance().applicationWithBundleIdentifier_(bid), null);
}
function kvc(obj, key) {
  if (!obj) return null;
  try { return obj.valueForKey_(key); } catch (e) { return null; }
}
function looksLikeScene(obj) {
  return !!(obj && (has(obj, "layerManager") || (has(obj, "settings") && has(obj, "identifier"))));
}
function unwrapScene(obj) {
  if (!obj) return null;
  if (looksLikeScene(obj)) return obj;
  if (has(obj, "scene")) {
    const scene = attempt("unwrap", () => obj.scene(), null);
    if (looksLikeScene(scene)) return scene;
  }
  return null;
}
function sceneFromApp(app) {
  if (!app) return null;
  for (const sel of ["mainScene", "defaultScene", "scene"]) {
    const scene = unwrapScene(attempt(sel, () => has(app, sel) ? app.call(sel) : null, null));
    if (scene) return scene;
  }
  const scenes = attempt("scenes", () => has(app, "scenes") ? asList(app.scenes()) : [], []);
  for (const item of scenes) {
    const scene = unwrapScene(item);
    if (scene) return scene;
  }
  for (const sel of ["mainSceneHandle", "sceneHandle", "_mainSceneHandle"]) {
    const handle = attempt(sel, () => has(app, sel) ? app.call(sel) : kvc(app, sel), null);
    const scene = unwrapScene(handle);
    if (scene) return scene;
  }
  return unwrapScene(kvc(app, "_mainScene")) || unwrapScene(kvc(app, "_scene"));
}
function mapEntries(map) {
  const out = [];
  if (!map) return out;
  if (Array.isArray(map)) {
    for (const value of map) out.push(["", value]);
    return out;
  }
  const keys = [];
  try { if (typeof map.allKeys === "function") keys.push(...asList(map.allKeys())); } catch (e) {}
  if (!keys.length) {
    try { for (const key of Object.keys(map)) keys.push(key); } catch (e) {}
  }
  for (const key of keys) {
    let value = null;
    try { value = typeof map.objectForKey_ === "function" ? map.objectForKey_(key) : map[key]; } catch (e) { value = map[key]; }
    out.push([String(key), value]);
  }
  if (!out.length) {
    try { if (typeof map.allValues === "function") for (const value of asList(map.allValues())) out.push(["", value]); } catch (e) {}
  }
  return out;
}
function sceneMatches(obj, key, bid) {
  if (key && key.indexOf(bid) >= 0) return true;
  const sid = sceneIdOf(obj) || attempt("sid", () => has(obj, "sceneIdentifier") ? String(obj.sceneIdentifier() || "") : "", "");
  if (sid && sid.indexOf(bid) >= 0) return true;
  const app = has(obj, "application") ? attempt("happ", () => obj.application(), null) : null;
  return !!(app && has(app, "bundleIdentifier") && String(app.bundleIdentifier() || "") === bid);
}
function sceneInMap(map, bid) {
  if (!map || !bid) return null;
  for (const [key, value] of mapEntries(map)) {
    if (!sceneMatches(value, key, bid) && !(key && key.indexOf(bid) >= 0)) continue;
    const scene = unwrapScene(value);
    if (scene) return scene;
  }
  return null;
}
function nativeScene(bid) {
  const helper = cls("MWSceneHelper");
  if (!helper) return null;
  try { helper.wakeUpScene_(bid); } catch (e) {}
  return unwrapScene(attempt("mwScene", () => helper.getFBScene_(bid), null));
}
function nativeHost(bid) {
  const helper = cls("MWSceneHelper");
  if (!helper) return null;
  return attempt("mwHost", () => helper.createLayerHostView_(bid), null);
}
function sceneFromView(view) {
  let v = view;
  for (let i = 0; i < 12 && v; i++) {
    const direct = unwrapScene(v);
    if (direct) return direct;
    for (const sel of ["scene", "sceneHandle", "_sceneHandle"]) {
      if (!has(v, sel)) continue;
      const scene = unwrapScene(attempt(sel, () => v.call(sel), null));
      if (scene) return scene;
    }
    v = attempt("super", () => v.superview(), null);
  }
  return null;
}
function sceneFromLiveViews(bid) {
  for (const name of ["SBDeviceApplicationSceneView", "_SBDeviceApplicationSceneView", "SBApplicationSceneView", "_UISceneLayerHostContainerView", "_UISceneHostingView", "_UIScenePresentationView"]) {
    if (!cls(name)) continue;
    for (const view of views(name)) {
      const scene = sceneFromView(view);
      if (!scene) continue;
      const sid = sceneIdOf(scene);
      if (sid && sid.indexOf(bid) >= 0) return scene;
      const handle = attempt("liveHandle", () => has(view, "sceneHandle") ? view.sceneHandle() : null, null);
      const app = handle && has(handle, "application") ? attempt("liveApp", () => handle.application(), null) : null;
      if (app && has(app, "bundleIdentifier") && String(app.bundleIdentifier()) === bid) return scene;
    }
  }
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
function sceneIdOf(scene) {
  if (!scene) return "";
  for (const sel of ["identifier", "sceneIdentifier", "identity"]) {
    if (!has(scene, sel)) continue;
    const value = attempt(sel, () => scene.call(sel), null);
    if (!value) continue;
    if (typeof value === "string") return value;
    if (has(value, "identifier")) return String(value.identifier() || "");
    return String(value);
  }
  return "";
}
function sceneFor(bid) {
  const native = nativeScene(bid);
  if (native) return native;
  const live = sceneFromLiveViews(bid);
  if (live) return live;
  const fromApp = sceneFromApp(appFor(bid));
  if (fromApp) return fromApp;
  const mgr = sceneManager();
  if (!mgr) return null;
  for (const key of ["_scenesByID", "_scenes", "_persistentMapSceneIdentityToSceneHandle", "_transientMapSceneIdentityToSceneHandle"]) {
    const found = sceneInMap(kvc(mgr, key), bid);
    if (found) return found;
  }
  const workspace = kvc(mgr, "_workspace");
  for (const key of ["_allScenesByID", "_scenesByIdentifier", "_scenesByID"]) {
    const found = sceneInMap(kvc(workspace, key), bid);
    if (found) return found;
  }
  for (const sel of ["sceneWithIdentifier:", "sceneFromIdentity:", "existingSceneWithIdentifier:"]) {
    if (!has(mgr, sel)) continue;
    const direct = attempt(sel, () => mgr.call(sel, bid), null);
    const scene = unwrapScene(direct);
    if (scene) return scene;
  }
  if (has(mgr, "existingSceneHandleForSceneIdentifier:")) {
    const handle = attempt("handleId", () => mgr.existingSceneHandleForSceneIdentifier_(bid), null);
    if (handle && has(handle, "scene") && handle.scene()) return handle.scene();
  }
  const rawScenes = attempt("allScenes", () => has(mgr, "allScenes") ? mgr.allScenes() : [], []);
  const scenes = Array.isArray(rawScenes) ? rawScenes : asList(rawScenes);
  for (const scene of scenes) {
    const sid = sceneIdOf(scene);
    if (sid && sid.indexOf(bid) >= 0) return scene;
    const handle = attempt("sceneHandle", () => has(scene, "sceneHandle") ? scene.sceneHandle() : null, null);
    const app = handle && has(handle, "application") ? attempt("handleApp", () => handle.application(), null) : null;
    if (app && has(app, "bundleIdentifier") && String(app.bundleIdentifier()) === bid) return scene;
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
function prepareHost(view) {
  if (!view) return null;
  attempt("present", () => {
    if (!has(view, "_setPresentationContext:")) return;
    const C = cls("UIScenePresentationContext");
    if (!C) return;
    const ctx = C.alloc()._initWithDefaultValues();
    if (ctx) view._setPresentationContext_(ctx);
  });
  attempt("rebuild", () => {
    if (has(view, "_rebuildLayersForReason:")) view._rebuildLayersForReason_("QennntWindows");
  });
  attempt("layers", () => {
    const hosted = has(view, "scene") ? view.scene() : null;
    if (!hosted || !has(hosted, "layerManager") || !has(view, "_createHostViewForLayer:")) return;
    const layers = asList(hosted.layerManager().layers());
    for (const layer of layers) {
      const host = view._createHostViewForLayer_(layer);
      if (host) view.addSubview_(host);
    }
  });
  return view;
}
function hostViewFor(scene, bid) {
  const ready = nativeHost(bid);
  if (ready) { say("host", "MWSceneHelper"); return prepareHost(ready); }
  scene = unwrapScene(scene);
  if (!scene) return null;
  const makers = [
    ["_UISceneLayerHostContainerView", (C) => {
      try { return C.alloc().initWithScene_debugDescription_(scene, "QennntWindows"); } catch (e) {}
      try { return C.alloc().initWithScene_(scene); } catch (e) { say("host init", e); }
      return null;
    }],
    ["_UIScenePresentationView", (C) => {
      try { return C.alloc().initWithScene_(scene); } catch (e) { return null; }
    }]
  ];
  for (const [name, make] of makers) {
    const C = cls(name);
    if (!C) continue;
    const view = prepareHost(attempt(name, () => make(C), null));
    if (view) { say("host", name); return view; }
  }
  const hosted = attempt("hostManager", () => {
    if (!has(scene, "hostManager")) return null;
    const hm = scene.hostManager();
    if (!hm) return null;
    if (has(hm, "enableHostingForRequester:orderFront:")) hm.enableHostingForRequester_orderFront_("QennntWindows", 1);
    if (has(hm, "hostViewForRequester:enableAndOrderFront:")) return hm.hostViewForRequester_enableAndOrderFront_("QennntWindows", 1);
    return null;
  }, null);
  if (hosted) { say("host", "hostManager"); return hosted; }
  say("host failed", sceneIdOf(scene) || "scene");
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
  fitContent(item, cw, ch);
}
function fitContent(item, cw, ch) {
  if (!item.content) return;
  if (!item.live) {
    item.content.setFrame_([0, BAR_H, cw, ch]);
    try { item.content.setContentMode_(0); } catch (e) {}
    try { item.content.setClipsToBounds_(1); } catch (e) {}
    return;
  }
  const sz = screenSize();
  const sx = cw / sz[0], sy = ch / sz[1];
  item.content.setBounds_([0, 0, sz[0], sz[1]]);
  item.content.setCenter_([cw / 2, BAR_H + ch / 2]);
  try {
    item.content.setTransform_([sx, 0, 0, sy, 0, 0]);
  } catch (e) {
    item.content.setFrame_([0, BAR_H, cw, ch]);
  }
  if (item.sceneVC) {
    attempt("scene size", () => {
      if (has(item.sceneVC, "setContentReferenceSize:withContentOrientation:andContainerOrientation:")) {
        item.sceneVC.setContentReferenceSize_withContentOrientation_andContainerOrientation_(sz, 1, 1);
      }
    });
  }
}
function bringFront(item) {
  try { item.win.setWindowLevel_(WIN_LEVEL + Object.keys(windows).length); } catch (e) {}
  try { item.win.setHidden_(0); } catch (e) {}
}
function ourWindow(win) {
  try { return !!(win && Number(win.tag()) === TAG); } catch (e) { return false; }
}
function sceneHandleFor(scene) {
  const mgr = sceneManager();
  if (!mgr || !scene || !has(mgr, "existingSceneHandleForScene:")) return null;
  return attempt("sceneHandle", () => mgr.existingSceneHandleForScene_(scene), null);
}
function paintSceneView(view, size) {
  if (!view) return;
  try { view.setFrame_([0, 0, size[0], size[1]]); } catch (e) {}
  try { if (has(view, "setActive:")) view.setActive_(1); } catch (e) {}
  try { if (has(view, "setVisible:")) view.setVisible_(1); } catch (e) {}
  try { if (has(view, "setOcclusionState:inSteadyState:")) view.setOcclusionState_inSteadyState_(0, 1); } catch (e) {}
  try { if (has(view, "_updateReferenceSize:andOrientation:")) view._updateReferenceSize_andOrientation_(size, 1); } catch (e) {}
  try { if (has(view, "setDisplayMode:animationFactory:completion:")) view.setDisplayMode_animationFactory_completion_(4, null, null); } catch (e) {}
  try { if (has(view, "_refresh")) view._refresh(); } catch (e) {}
}
function sceneViewFor(scene, size) {
  const handle = sceneHandleFor(scene);
  if (!handle || !has(handle, "newSceneViewController")) return null;
  const vc = attempt("sceneVC", () => handle.newSceneViewController(), null);
  if (!vc) return null;
  attempt("sceneVC setup", () => {
    if (has(vc, "setContentReferenceSize:withContentOrientation:andContainerOrientation:")) {
      vc.setContentReferenceSize_withContentOrientation_andContainerOrientation_(size, 1, 1);
    }
    if (has(vc, "setSceneResizesHostedContext:")) vc.setSceneResizesHostedContext_(1);
    if (has(vc, "setDisplayMode:animationFactory:completion:")) vc.setDisplayMode_animationFactory_completion_(4, null, null);
  });
  const view = attempt("sceneVC view", () => vc.view(), null);
  if (!view) return null;
  paintSceneView(view, size);
  const inner = attempt("scene inner", () => has(vc, "_sceneView") ? vc._sceneView() : null, null);
  if (inner && inner !== view) paintSceneView(inner, size);
  say("host", "sceneView");
  return { vc, view };
}
function markExternal(scene, on) {
  const mgr = sceneManager();
  const handle = sceneHandleFor(scene);
  if (!mgr || !handle) return;
  const sel = on ? "_addReportedForegroundExternalApplicationSceneHandle:" : "_removeReportedForegroundExternalApplicationSceneHandle:";
  try { if (has(mgr, sel)) mgr.call(sel, handle); } catch (e) { say("external", e); }
  for (const key of ["_externalApplicationSceneHandles", "_externalForegroundApplicationSceneHandles"]) {
    const set = kvc(mgr, key);
    if (!set) continue;
    try {
      if (on && typeof set.addObject_ === "function") set.addObject_(handle);
      if (!on && typeof set.removeObject_ === "function") set.removeObject_(handle);
    } catch (e) {}
  }
}
function deferKeyboard(item) {
  try {
    const scene = item.scene;
    const ext = cls("_UISceneEventDeferringExtension");
    const hostCls = cls("_UISceneEventDeferringHostComponent");
    if (!scene || !ext || !hostCls || !item.rootVC) return;
    if (has(scene, "conformsToExtension:") && !scene.conformsToExtension_(ext) && has(scene, "addExtension:")) scene.addExtension_(ext);
    if (!has(scene, "componentForExtension:ofClass:")) return;
    const component = scene.componentForExtension_ofClass_(ext, hostCls);
    if (!component) return;
    component.setValue_forKey_(item.rootVC, "_firstResponderTrackingSelectionPath");
    if (has(component, "sceneDidActivate:")) component.sceneDidActivate_(scene);
    say("keyboard", item.bid);
  } catch (e) { say("keyboard", e); }
}
function attachKeyboard(item) {
  if (!item || !item.scene || item.keyboard) return;
  markExternal(item.scene, true);
  deferKeyboard(item);
  item.keyboard = true;
}
function detachKeyboard(item) {
  if (!item || !item.scene) return;
  markExternal(item.scene, false);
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
function placeholder(bid, w, h) {
  const label = cls("UILabel").alloc().initWithFrame_([12, BAR_H + 16, Math.max(40, w - 24), 48]);
  label.setTextAlignment_(1);
  label.setTextColor_(cls("UIColor").whiteColor());
  label.setNumberOfLines_(2);
  label.setText_("Opening " + bid);
  label.setTag_(TAG + 8);
  return label;
}
function attachContent(item, content) {
  if (!item || !content) return;
  const previous = item.content;
  item.content = content;
  content.setUserInteractionEnabled_(1);
  mark(content, item.bid);
  if (previous && previous !== content) {
    try { previous.removeFromSuperview(); } catch (e) {}
  }
  item.root.insertSubview_atIndex_(content, 0);
  const wait = item.root.viewWithTag_(TAG + 8);
  if (wait) wait.removeFromSuperview();
  layoutItem(item);
}
function retryHost(bid, left) {
  const item = windows[bid];
  if (!item || item.live || left <= 0) return;
  if (!item.scene) item.scene = sceneFor(bid);
  if (item.scene) setSceneLive(item.scene, true, screenSize());
  const hosted = item.scene ? sceneViewFor(item.scene, screenSize()) : null;
  const content = hosted ? hosted.view : hostViewFor(item.scene, bid);
  if (!content && !item.scene) say("retry no scene", bid);
  if (content) {
    if (hosted) item.sceneVC = hosted.vc;
    attachContent(item, content);
    item.live = true;
    try { attachKeyboard(item); } catch (e) { say("keyboard", e); }
    say("host ready", bid);
    return;
  }
  after(0.25, () => retryHost(bid, left - 1));
}
function snapshotCard(view) {
  let v = view;
  for (let i = 0; i < 10 && v; i++) {
    if (switcherClass(v) || (has(v, "appLayout") && v.appLayout())) {
      const snap = attempt("snap", () => v.snapshotViewAfterScreenUpdates_(0), null);
      if (snap) return snap;
    }
    v = attempt("super", () => v.superview(), null);
  }
  return null;
}
function createWindow(bid, fromSwitcher, knownScene, card) {
  try {
    return openWindow(bid, fromSwitcher, knownScene, card);
  } catch (e) {
    say("create", bid, e);
    return false;
  }
}
function openWindow(bid, fromSwitcher, knownScene, card) {
  if (!active || !bid || bid === "com.apple.springboard") return false;
  if (windows[bid]) {
    bringFront(windows[bid]);
    if (fromSwitcher) dismissSwitcher();
    return true;
  }
  const maxN = Math.max(1, Number(pref("maxWindows") || 3));
  if (Object.keys(windows).length >= maxN) { say("window limit"); return false; }

  const scene = unwrapScene(knownScene) || sceneFor(bid);
  if (!scene) say("no scene for", bid);
  else say("scene", bid, sceneIdOf(scene) || "yes");
  const size = winSize();
  let content = snapshotCard(card);
  let live = false;
  if (!content) say("no host view yet", bid);
  else say("card snapshot", bid);

  const saved = loadPos(bid);
  const n = Object.keys(windows).length;
  const pos = clampPos(saved ? saved[0] : 16 + n * 18, saved ? saved[1] : 96 + n * 22, size[0], size[1]);
  const uiScene = findScene();
  const empty = cls("UIWindow").alloc();
  const win = uiScene ? empty.initWithWindowScene_(uiScene) : empty.initWithFrame_([pos[0], pos[1], size[0], size[1]]);
  win.setFrame_([pos[0], pos[1], size[0], size[1]]);
  win.setTag_(TAG);
  win.setWindowLevel_(WIN_LEVEL);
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

  if (content) {
    content.setUserInteractionEnabled_(1);
    mark(content, bid);
    root.addSubview_(content);
  } else {
    root.addSubview_(placeholder(bid, size[0], size[1]));
  }
  root.addSubview_(bar);
  bar.addSubview_(title);
  const close = makeDot(bar, bid, [1, 0.35, 0.35], TAG + 2);
  const min = makeDot(bar, bid, [1, 0.8, 0.25], TAG + 3);
  const full = makeDot(bar, bid, [0.3, 0.82, 0.4], TAG + 4);
  root.addSubview_(grip);

  const settings = scene ? mutableSettings(scene) : null;
  const reflow = !!(settings && has(settings, "setFrame:"));
  const item = {
    bid, scene, content, win, root, rootVC, bar, title, close, min, full, grip,
    sceneVC: null,
    x: pos[0], y: pos[1], w: size[0], h: size[1], minimized: false, reflow, live
  };
  windows[bid] = item;
  layoutItem(item);
  win.setHidden_(0);
  say("window", bid, content ? "shown" : "waiting");
  after(0.05, () => retryHost(bid, 12));
  if (fromSwitcher) after(0.35, dismissSwitcher);
  else goHome();
  return true;
}

function closeWindow(bid, kill) {
  const item = windows[bid];
  if (!item) return;
  detachKeyboard(item);
  try { item.win.setHidden_(1); } catch (e) {}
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
function bidFromText(text) {
  const all = String(text || "").match(/[A-Za-z][A-Za-z0-9-]*(?:\.[A-Za-z0-9-]+)+/g) || [];
  for (const bid of all) {
    if (bid === "com.apple.springboard") continue;
    if (appFor(bid)) return bid;
  }
  return null;
}
function itemBundle(item) {
  if (!item) return null;
  for (const sel of ["bundleIdentifier", "displayIdentifier"]) {
    if (!has(item, sel)) continue;
    const bid = String(item.call(sel) || "");
    if (bid && bid !== "com.apple.springboard") return bid;
  }
  return null;
}
function bundleFromLayout(layout) {
  if (!layout) return null;
  const items = [];
  if (has(layout, "allItems")) items.push(...asList(layout.allItems()));
  if (has(layout, "centerItem")) items.push(layout.centerItem());
  if (has(layout, "itemForLayoutRole:")) {
    for (const role of [1, 2, 3]) items.push(attempt("role", () => layout.itemForLayoutRole_(role), null));
  }
  if (has(layout, "rolesToLayoutItemsMap")) {
    const map = layout.rolesToLayoutItemsMap();
    if (map && has(map, "allValues")) items.push(...asList(map.allValues()));
  }
  for (const item of items) {
    const bid = itemBundle(item);
    if (bid) return bid;
  }
  return bidFromText(attempt("layoutText", () => layout.description(), ""));
}
function switcherClass(view) {
  const n = attempt("class", () => String(view.call("class") || ""), "");
  return /Switcher|AppSwitcher/.test(n);
}
function bundleFromSwitcher(view) {
  let v = view;
  let card = false;
  for (let i = 0; i < 10 && v; i++) {
    if (switcherClass(v)) card = true;
    const layout = attempt("layout", () => has(v, "appLayout") ? v.appLayout() : null, null);
    if (layout) card = true;
    const fromLayout = bundleFromLayout(layout);
    if (fromLayout) return fromLayout;
    if (card) {
      const fromText = bidFromText(attempt("viewText", () => v.description(), ""));
      if (fromText) return fromText;
    }
    if (has(v, "displayItem")) {
      const bid = itemBundle(attempt("displayItem", () => v.displayItem(), null));
      if (bid) return bid;
    }
    for (const sel of ["bundleIdentifier", "applicationBundleIdentifier"]) {
      if (has(v, sel)) {
        const bid = String(v.call(sel) || "");
        if (bid && bid !== "com.apple.springboard") return bid;
      }
    }
    v = attempt("super", () => v.superview(), null);
  }
  return null;
}
function attachHold(view) {
  if (!view || !active) return;
  try {
    if (view.viewWithTag_(TAG + 9)) return;
    view.setUserInteractionEnabled_(1);
    const lp = cls("UILongPressGestureRecognizer").alloc().initWithTarget_action_(view, HOLD);
    lp.setMinimumPressDuration_(0.45);
    lp.setAllowableMovement_(18);
    lp.setCancelsTouchesInView_(1);
    view.addGestureRecognizer_(lp);
    const markView = cls("UIView").alloc().initWithFrame_([0, 0, 0, 0]);
    markView.setTag_(TAG + 9);
    markView.setHidden_(1);
    markView.setUserInteractionEnabled_(0);
    view.addSubview_(markView);
  } catch (e) { say("hold attach", e); }
}
function scanGestures() {
  if (!active) return;
  for (const name of SWITCHER) {
    if (!cls(name)) continue;
    for (const v of views(name)) attachHold(v);
  }
}
function openHeldCard(view) {
  const bid = bundleFromSwitcher(view);
  say("hold card", bid || "unknown");
  if (!bid) return false;
  return createWindow(bid, true, sceneFromView(view), view);
}
function cancelPress() {
  press = null;
  pressGen += 1;
}
function watchSwitcherTouch(win, event) {
  if (!active || !event || !has(event, "allTouches")) return;
  const touches = asList(event.allTouches());
  if (touches.length !== 1) { if (press) cancelPress(); return; }
  const touch = touches[0];
  const phase = Number(touch.phase());
  const loc = touch.locationInView_(win);
  const x = Number(loc[0]), y = Number(loc[1]);
  if (phase === 0) {
    const hit = attempt("hit", () => win.hitTest_withEvent_(loc, event), null);
    const bid = bundleFromSwitcher(hit);
    if (!bid) { cancelPress(); return; }
    const gen = ++pressGen;
    press = { bid, x, y, gen, hit };
    say("card touch", bid);
    after(0.42, () => {
      if (!press || press.gen !== gen) return;
      const held = press.bid;
      const hitView = press.hit;
      press = null;
      say("held", held);
      createWindow(held, true, sceneFromView(hitView) || sceneFromLiveViews(held), hitView);
    });
  } else if (press && phase === 1) {
    if (Math.abs(x - press.x) > 18 || Math.abs(y - press.y) > 18) cancelPress();
  } else if (phase === 3 || phase === 4) {
    cancelPress();
  }
}
function keepAlive() {
  if (!active) return;
  for (const bid of Object.keys(windows)) {
    const item = windows[bid];
    if (!item.live) retryHost(bid, 1);
    setSceneLive(item.scene, true, null);
    if (item.live && !item.keyboard) attachKeyboard(item);
  }
}

function setupHooks() {
  if (hooked) return;
  hook("UIWindow", "sendEvent:", (self, orig, event) => {
    try { watchSwitcherTouch(self, event); } catch (e) { say("touch watch", e); }
    orig();
  });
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
  const onHold = (self, orig, sender) => {
    try {
      if (active && sender && has(sender, "minimumPressDuration") && Number(sender.state()) === 1) {
        if (openHeldCard(self)) return;
      }
      const bid = bidOf(self);
      if (bid && windows[bid]) { bringFront(windows[bid]); if (windows[bid].minimized) minimizeWindow(bid); return; }
    } catch (e) { say("hold", e); }
    orig();
  };
  hook("UIView", HOLD, onHold);
  const keepKeyboard = (self, orig, window) => {
    if (ourWindow(window)) return 0;
    return orig();
  };
  try {
    if (cls("SBKeyboardFocusCoordinator")) hook("SBKeyboardFocusCoordinator", "shouldAllowInteractionTrackingKeyboardFocusUpdateForWindow:", keepKeyboard);
    if (cls("SpringBoard")) hook("SpringBoard", "_systemShellAllowsInteractionTrackingKeyboardFocusUpdateForWindow:", keepKeyboard);
  } catch (e) { say("keyboard hook", e); }
  for (const name of SWITCHER) {
    if (!cls(name)) continue;
    hook(name, HOLD, onHold);
    hook(name, "didMoveToWindow", (self, orig) => { orig(); attachHold(self); });
    hook(name, "layoutSubviews", (self, orig) => { orig(); attachHold(self); });
    hook(name, "initWithFrame:", (self, orig) => {
      const view = orig();
      attachHold(view || self);
      return view;
    });
  }
  hooked = true;
}

function startTimers() {
  if (!keepStop) keepStop = every(1.0, keepAlive);
  if (!scanStop) scanStop = every(0.8, scanGestures);
}
function stopTimers() {
  if (keepStop) { keepStop(); keepStop = null; }
  if (scanStop) { scanStop(); scanStop = null; }
}

function start() {
  setupHooks();
  startTimers();
  scanGestures();
  say("1.8 ready", cls("SBFluidSwitcherItemContainer") ? "switcher" : "no switcher class", cls("_UISceneLayerHostContainerView") ? "host" : "no host class");
}

onSwitch((on) => {
  active = !!on;
  if (!on) {
    stopTimers();
    for (const k of Object.keys(windows)) closeWindow(k, false);
  } else {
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
