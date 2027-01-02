// NoLiquidGlass 1.0 for 34306/jinsb (iOS 27)
// Strips Liquid Glass from SpringBoard surfaces and the glass shine on icons.

const ICONS = ["SBIconImageView", "SBLiveIconImageView", "SBHClockApplicationIconImageView", "SBFolderIconImageView"];
const LIGHTS = ["_sdfElementView", "_keyFillHighlightSDFView", "_diffuseHighlightSDFView", "_darklightSDFView"];
const PREFS = [
  ["SBDisableGlassDock", true],
  ["SBDisallowGlassTime", true],
  ["SBDisableSpecularEverywhereUsingLSSAssertion", true],
  ["SolariumDisableOuterRefraction", true],
  ["UISolariumForceFallback", true],
  ["SolariumForceFallback", true]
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

function stripGlass(view) {
  if (!view) return false;
  let changed = false;
  if (has(view, "sbh_hasGlass") && has(view, "sbh_removeGlass")) {
    try {
      if (view.sbh_hasGlass()) { view.sbh_removeGlass(); changed = true; }
    } catch (e) {}
  }
  if (has(view, "backgroundView")) {
    try { if (stripGlass(view.backgroundView())) changed = true; } catch (e) {}
  }
  return changed;
}

function flattenIcon(view) {
  if (!view || !wantIcons()) return;
  attempt("icon", () => {
    if (has(view, "setPrefersFlatImageLayers:")) view.setPrefersFlatImageLayers_(true);
    if (has(view, "setAllowsGlassGrouping:")) view.setAllowsGlassGrouping_(false);
    if (has(view, "setOverlayAlpha:")) view.setOverlayAlpha_(0);
    if (has(view, "pauseLightAngleUpdates")) view.pauseLightAngleUpdates();
    const fx = has(view, "effectView") ? view.effectView() : null;
    if (fx) {
      fx.setHidden_(true);
      whenGone(fx, "setHidden:", 0);
    }
    stripGlass(view);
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
  const name = String(attempt("class", () => view.call("class"), "") || "");
  if (wantSurfaces() || wantDock()) stripGlass(view);
  if (/IconImageView/.test(name)) flattenIcon(view);
  if (name === "SBSwitcherGenieEffectView") hideZoomLights(view);
  if (wantSurfaces() && name === "SBFolderBackgroundView" && has(view, "setEffect:")) {
    attempt("folder", () => view.setEffect_(0));
  }
  for (const sub of asList(attempt("subs", () => view.subviews(), []))) walk(sub, depth + 1);
}

function windows() {
  const app = cls("UIApplication").sharedApplication();
  let list = [];
  try {
    if (has(app, "windows")) list = asList(app.windows());
  } catch (e) {}
  try {
    if (has(cls("UIWindow"), "allWindowsIncludingInternalWindows:onlyVisibleWindows:")) {
      list = list.concat(asList(cls("UIWindow").allWindowsIncludingInternalWindows_onlyVisibleWindows_(true, false)));
    }
  } catch (e) {}
  return list;
}

function sweep() {
  if (!on) return 0;
  let n = 0;
  for (const name of ICONS) {
    try { for (const view of views(name)) { flattenIcon(view); n++; } } catch (e) {}
  }
  if (wantDock()) {
    for (const name of ["SBDockView", "SBFloatingDockPlatterView", "SBFloatingDockView"]) {
      try {
        for (const view of views(name)) {
          stripGlass(view);
          if (has(view, "backgroundView")) stripGlass(view.backgroundView());
          n++;
        }
      } catch (e) {}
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

function restoreIcons() {
  for (const name of ICONS) {
    try {
      for (const view of views(name)) {
        if (has(view, "setPrefersFlatImageLayers:")) view.setPrefersFlatImageLayers_(false);
        if (has(view, "setOverlayAlpha:")) view.setOverlayAlpha_(1);
        const fx = has(view, "effectView") ? view.effectView() : null;
        if (fx) fx.setHidden_(false);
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

  safeHook("SBIconImageView", "applyGlass", (self, orig) => { if (!wantIcons()) orig(); });
  safeHook("SBIconImageView", "applyOrRemoveGlassIfNecessary", (self, orig) => {
    if (wantIcons()) flattenIcon(self); else orig();
  });
  safeHook("SBIconImageView", "setIcon:location:animated:", (self, orig, icon, loc, anim) => {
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

  const restripDock = (self, orig) => {
    orig();
    if (wantDock()) {
      stripGlass(self);
      if (has(self, "backgroundView")) stripGlass(self.backgroundView());
    }
  };
  safeHook("SBDockView", "_applyGlass", (self, orig) => { if (!wantDock()) orig(); else restripDock(self, () => {}); });
  safeHook("SBDockView", "_updateBackgroundUserInterfaceStyle", restripDock);

  let folding = false;
  safeHook("SBFolderBackgroundView", "setEffect:", (self, orig) => {
    orig();
    if (!wantSurfaces() || folding || !has(self, "setEffect:")) return;
    folding = true;
    try { if (Number(self.effect()) !== 0) self.setEffect_(0); } finally { folding = false; }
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

say("1.0");
if (!attempt("boot", boot, false)) {
  say("waiting for SpringBoard");
  const stop = every(2, () => { if (booted || attempt("boot", boot, false)) stop(); });
}
