// NoLiquidGlass 1.1 for 34306/jinsb (iOS 27)
// Puts the iOS 18 frosted materials back wherever Liquid Glass was added.

const ICONS = ["SBIconImageView", "SBLiveIconImageView", "SBHClockApplicationIconImageView", "SBFolderIconImageView"];
const LIGHTS = ["_sdfElementView", "_keyFillHighlightSDFView", "_diffuseHighlightSDFView", "_darklightSDFView"];
const SURFACES = [
  "SBDockView", "SBFloatingDockPlatterView", "SBFloatingDockView",
  "SBFolderBackgroundView", "SBFolderControllerBackgroundView",
  "SBHWidgetContainerView", "SBIconBlurryBackgroundView"
];
const BLUR_TAG = 0x4E4C47;
const PREFS = [
  ["SBDisableGlassDock", true],
  ["SBDisallowGlassTime", true],
  ["SBDisableSpecularEverywhereUsingLSSAssertion", true],
  ["SolariumDisableOuterRefraction", true]
];

const say = (...a) => log("NoLiquidGlass:", ...a);
const attempt = (what, fn, otherwise) => { try { return fn(); } catch (e) { say(what, e); return otherwise; } };
const has = (o, sel) => { try { return !!(o && o.respondsToSelector_(sel)); } catch (e) { return false; } };
const prefOn = (key, fallback) => { const v = pref(key); return v === null || v === undefined ? fallback : !!v; };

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

let on = true;
let sweepStop = null;
let noGlass = null;
let noRim = null;

function wantIcons() { return on && prefOn("icons", true); }
function wantDock() { return on && prefOn("dock", true); }
function wantSurfaces() { return on && prefOn("surfaces", true); }

function writePrefs(enable) {
  attempt("prefs", () => {
    const d = cls("NSUserDefaults").standardUserDefaults();
    for (const [key, value] of PREFS) {
      if (enable) d.setBool_forKey_(value, key);
      else d.removeObjectForKey_(key);
    }
    d.synchronize();
  });
}

function className(obj) {
  return String(attempt("class", () => obj.call("class"), "") || "");
}

function isIconish(view) {
  return /IconImageView|SBIconView|SBIconBadgeView|SBFolderIcon/.test(className(view));
}

function underIcon(view) {
  let cur = view, depth = 0;
  while (cur && depth < 8) {
    if (isIconish(cur)) return true;
    try { cur = cur.superview(); } catch (e) { break; }
    depth++;
  }
  return false;
}

function blurEffect() {
  const B = cls("UIBlurEffect");
  for (const style of [7, 3, 2]) {
    const effect = attempt("blur style " + style, () => B.effectWithStyle_(style), null);
    if (effect) return effect;
  }
  return null;
}

function isGlassEffect(effect) {
  if (!effect) return false;
  return /Glass/i.test(className(effect));
}

function replaceVisualGlass(view) {
  if (!view || underIcon(view) || !has(view, "effect") || !has(view, "setEffect:")) return false;
  try {
    if (!isGlassEffect(view.effect())) return false;
    const blur = blurEffect();
    if (!blur) return false;
    view.setEffect_(blur);
    return true;
  } catch (e) {
    return false;
  }
}

function clearViewGlass(view) {
  if (!view || !has(view, "_glassEffect") || !has(view, "_setGlassEffect:")) return false;
  try {
    if (!view._glassEffect()) return false;
    view._setGlassEffect_(null);
    return true;
  } catch (e) {
    return false;
  }
}

function ensureBlur(host) {
  if (!host || isIconish(host) || !has(host, "viewWithTag:") || !has(host, "insertSubview:atIndex:")) return;
  attempt("frost", () => {
    let frost = host.viewWithTag_(BLUR_TAG);
    if (!frost) {
      const effect = blurEffect();
      if (!effect) return;
      frost = cls("UIVisualEffectView").alloc().initWithEffect_(effect);
      frost.setTag_(BLUR_TAG);
      frost.setUserInteractionEnabled_(false);
      frost.setAutoresizingMask_(18);
      try {
        const radius = Number(host.layer().cornerRadius() || 0);
        if (radius > 0) {
          frost.layer().setCornerRadius_(radius);
          frost.setClipsToBounds_(true);
        }
      } catch (e) {}
      host.insertSubview_atIndex_(frost, 0);
    }
    frost.setHidden_(false);
    frost.setFrame_(host.bounds());
    whenGone(frost, "setHidden:", 1);
  });
}

function restyleSurface(view) {
  if (!view || isIconish(view)) return false;
  let changed = replaceVisualGlass(view);
  if (clearViewGlass(view)) {
    ensureBlur(view);
    changed = true;
  }
  if (has(view, "sbh_hasGlass") && has(view, "sbh_removeGlass")) {
    try {
      if (view.sbh_hasGlass()) {
        view.sbh_removeGlass();
        ensureBlur(view);
        changed = true;
      }
    } catch (e) {}
  }
  if (has(view, "backgroundView")) {
    try { if (restyleSurface(view.backgroundView())) changed = true; } catch (e) {}
  }
  return changed;
}

function frostIfBare(view) {
  if (!view || isIconish(view)) return;
  const glassLeft = attempt("glass left", () => has(view, "sbh_hasGlass") && view.sbh_hasGlass(), false);
  if (glassLeft) return;
  if (has(view, "viewWithTag:") && view.viewWithTag_(BLUR_TAG)) return;
  const visual = attempt("visual", () => has(view, "effect") && view.effect(), null);
  if (visual && !isGlassEffect(visual)) return;
  ensureBlur(view);
}

function flatAppearance() {
  return attempt("appearance", () => {
    const C = cls("SBHIconImageAppearance");
    if (!C) return null;
    let dark = false;
    try {
      dark = Number(cls("UIScreen").mainScreen().traitCollection().userInterfaceStyle()) === 2;
    } catch (e) {}
    if (dark && has(C, "darkAppearance")) return C.darkAppearance();
    if (has(C, "lightAppearance")) return C.lightAppearance();
    return null;
  }, null);
}

function flattenIcon(view) {
  if (!view || !wantIcons()) return;
  attempt("icon", () => {
    if (has(view, "setPrefersFlatImageLayers:")) view.setPrefersFlatImageLayers_(true);
    if (has(view, "setAllowsGlassGrouping:")) view.setAllowsGlassGrouping_(false);
    if (has(view, "setOverlayAlpha:")) view.setOverlayAlpha_(0);
    if (has(view, "pauseLightAngleUpdates")) view.pauseLightAngleUpdates();
    const iconView = has(view, "iconView") ? view.iconView() : null;
    const appearance = flatAppearance();
    if (iconView && appearance && has(iconView, "setOverrideIconImageAppearance:")) {
      iconView.setOverrideIconImageAppearance_(appearance);
    }
    clearViewGlass(view);
    const fx = has(view, "effectView") ? view.effectView() : null;
    if (fx) clearViewGlass(fx);
  });
}

function hideZoomLights(zoom) {
  if (!zoom || !wantIcons()) return;
  for (const name of LIGHTS) {
    attempt("light", () => zoom.call("setValue:forKeyPath:", true, name + ".hidden"));
  }
}

function walk(view, depth) {
  if (!view || depth > 14) return;
  const name = className(view);
  if (wantSurfaces() || wantDock()) {
    replaceVisualGlass(view);
    if (!underIcon(view) && (SURFACES.indexOf(name) >= 0 || /Platter|FolderBackground|Widget|Material|Glass/.test(name))) {
      restyleSurface(view);
    } else if (!underIcon(view) && (wantSurfaces() || wantDock())) {
      if (clearViewGlass(view)) ensureBlur(view);
    }
  }
  if (/IconImageView/.test(name)) flattenIcon(view);
  if (name === "SBSwitcherGenieEffectView") hideZoomLights(view);
  for (const sub of asList(attempt("subs", () => view.subviews(), []))) walk(sub, depth + 1);
}

function windows() {
  const app = cls("UIApplication").sharedApplication();
  let list = [];
  try { if (has(app, "windows")) list = asList(app.windows()); } catch (e) {}
  try {
    if (has(cls("UIWindow"), "allWindowsIncludingInternalWindows:onlyVisibleWindows:")) {
      list = list.concat(asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false)));
    }
  } catch (e) {}
  return list;
}

function restyleDock(view) {
  if (!view || !wantDock()) return;
  restyleSurface(view);
  const back = has(view, "backgroundView") ? view.backgroundView() : null;
  if (back) {
    restyleSurface(back);
    frostIfBare(back);
  } else {
    frostIfBare(view);
  }
}

function sweep() {
  if (!on) return 0;
  let n = 0;
  for (const name of ICONS) {
    try { for (const view of views(name)) { flattenIcon(view); n++; } } catch (e) {}
  }
  if (wantDock()) {
    for (const name of ["SBDockView", "SBFloatingDockPlatterView", "SBFloatingDockView"]) {
      try { for (const view of views(name)) { restyleDock(view); n++; } } catch (e) {}
    }
  }
  if (wantSurfaces()) {
    for (const win of windows()) walk(win, 0);
  }
  if (wantIcons()) {
    try { for (const zoom of views("SBSwitcherGenieEffectView")) hideZoomLights(zoom); } catch (e) {}
  }
  return n;
}

function hideFrostTree(view, depth) {
  if (!view || depth > 14) return;
  if (has(view, "viewWithTag:")) {
    const frost = view.viewWithTag_(BLUR_TAG);
    if (frost) frost.setHidden_(true);
  }
  for (const sub of asList(attempt("subs", () => view.subviews(), []))) hideFrostTree(sub, depth + 1);
}

function restoreIcons() {
  for (const name of ICONS) {
    try {
      for (const view of views(name)) {
        if (has(view, "setPrefersFlatImageLayers:")) view.setPrefersFlatImageLayers_(false);
        if (has(view, "setOverlayAlpha:")) view.setOverlayAlpha_(1);
        const iconView = has(view, "iconView") ? view.iconView() : null;
        if (iconView && has(iconView, "setOverrideIconImageAppearance:")) {
          iconView.setOverrideIconImageAppearance_(null);
        }
        if (has(view, "applyOrRemoveGlassIfNecessary")) view.applyOrRemoveGlassIfNecessary();
      }
    } catch (e) {}
  }
}

function apply() {
  writePrefs(on);
  if (typeof noGlass === "function") noGlass(wantIcons());
  if (typeof noRim === "function") noRim(wantIcons());
  if (!on) {
    restoreIcons();
    try { for (const win of windows()) hideFrostTree(win, 0); } catch (e) {}
    try {
      for (const dock of views("SBDockView")) if (has(dock, "_applyGlass")) dock._applyGlass();
    } catch (e) {}
    try {
      for (const platter of views("SBFloatingDockPlatterView")) {
        if (has(platter, "sbh_applyDockGlass")) platter.sbh_applyDockGlass();
      }
    } catch (e) {}
    return;
  }
  sweep();
}

function safeHook(name, sel, fn) {
  if (!cls(name)) { say("no class", name); return; }
  attempt("hook " + name + " " + sel, () => hook(name, sel, fn));
}

function hooks() {
  noGlass = attempt("always glass", () => always("SBIconImageView", "shouldHaveGlass", 0), null);
  noRim = attempt("always rim", () => always("SBSwitcherGenieEffectView", "_setGlassHighlight:", 0), null);

  safeHook("SBIconImageView", "applyGlass", (self, orig) => { if (!wantIcons()) orig(); else flattenIcon(self); });
  safeHook("SBIconImageView", "applyOrRemoveGlassIfNecessary", (self, orig) => {
    if (wantIcons()) flattenIcon(self); else orig();
  });
  safeHook("SBIconImageView", "setIcon:location:animated:", (self, orig) => {
    orig();
    if (wantIcons()) flattenIcon(self);
  });
  safeHook("SBIconImageView", "_updateIconEffect", (self, orig) => {
    orig();
    if (wantIcons()) flattenIcon(self);
  });
  safeHook("SBIconImageView", "_updateOverlayAlpha", (self, orig) => {
    if (wantIcons()) { if (has(self, "setOverlayAlpha:")) self.setOverlayAlpha_(0); }
    else orig();
  });

  const restyleAfter = (self, orig) => {
    orig();
    if (wantDock()) restyleDock(self);
  };
  safeHook("SBDockView", "_applyGlass", restyleAfter);
  safeHook("SBDockView", "_updateBackgroundUserInterfaceStyle", restyleAfter);
  safeHook("SBFloatingDockPlatterView", "sbh_applyDockGlass", restyleAfter);

  safeHook("UIVisualEffectView", "setEffect:", (self, orig, effect) => {
    if (on && isGlassEffect(effect) && !underIcon(self) && (wantSurfaces() || wantDock())) {
      orig(blurEffect() || effect);
    } else orig();
  });

  safeHook("UIView", "_setGlassEffect:", (self, orig, effect) => {
    if (!on || !effect) { orig(); return; }
    if (underIcon(self)) {
      if (wantIcons()) orig(null);
      else orig();
      return;
    }
    if (wantSurfaces() || wantDock()) {
      orig(null);
      ensureBlur(self);
    } else orig();
  });
}

let booted = false;
function boot() {
  if (!cls("UIApplication") || !cls("UIApplication").sharedApplication()) return false;
  hooks();
  onSwitch(state => { on = !!state; apply(); });
  onPrefs(() => apply());
  apply();
  booted = true;
  if (!sweepStop) sweepStop = every(2, () => { if (on) sweep(); });
  say("ready");
  return true;
}

say("1.1");
if (!attempt("boot", boot, false)) {
  say("waiting for SpringBoard");
  const stop = every(2, () => { if (booted || attempt("boot", boot, false)) stop(); });
}
