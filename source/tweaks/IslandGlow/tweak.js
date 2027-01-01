// Island Glow for jinsb (iOS 27), after the Dynamic Island glow of Larp (AGPL-3.0): the island's own shadow gets a color and a size.
// A paused animation holds it, so that iOS cannot switch it off or fade it; size and shape stay the system's.
const HOST = "SBSystemApertureContainerView", KEY = "local.islandglow";
const COLORS = { Blue: "#2E8BFF", Purple: "#A24BFF", Pink: "#FF4FA3", Red: "#FF3B30", Orange: "#FF9500", Green: "#34E07A", Cyan: "#32E6E2", White: "#FFFFFF" };
const say = (...a) => log("IslandGlow:", ...a);
const attempt = (what, fn, otherwise) => { try { return fn(); } catch (e) { say(what, "failed:", String(e)); return otherwise; } };
const num = (key, lo, hi, d) => { const v = pref(key); return Math.min(hi, Math.max(lo, typeof v === "number" && isFinite(v) ? v : d)); };
const flag = (key, d) => { const v = pref(key); return v === null || v === undefined ? d : !!v; };
let set = {}, hooked = false, known = null;
function readSettings() {
  const own = String(pref("own") || "").trim().replace(/^#?/, "#"), picked = String(pref("color") || "Blue");
  const hex = picked === "Own" && /^#[0-9a-fA-F]{6}$/.test(own) ? own : COLORS[picked] || COLORS.Blue;
  set = { on: flag("enabled", true), rgb: [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255), radius: num("radius", 1, 40, 14), alpha: num("strength", 0, 1, 1), breathe: flag("breathe", false) };
}
function shadow(host) {                                           // a private variable of the view: asked for only once it is known to be there
  if (known === null) { known = !!host.respondsToSelector_("_ivarDescription") && String(host.call("_ivarDescription")).indexOf("_shadowView") >= 0; if (!known) say("this iOS has no _shadowView"); }
  return known ? host.call("valueForKey:", "shadowView") : null;
}
function held(path, value) { const a = cls("CABasicAnimation").call("animationWithKeyPath:", path); a.call("setFromValue:", value); a.call("setToValue:", value); a.call("setDuration:", 1); return a; }
function glow(host, again) {
  const view = shadow(host); if (!view) return false; const layer = view.layer();
  if (!set.on) { layer.call("removeAnimationForKey:", KEY); layer.call("removeAnimationForKey:", KEY + ".breath"); return false; }
  if (!again && layer.call("animationForKey:", KEY)) return false;
  // the CGColor as an object: a layer hands it out by its key (performSelector: would crash jinsb, which runs it on its own side)
  const paint = cls("CALayer").call("layer"); paint.call("setShadowColor:", cls("UIColor").call("colorWithRed:green:blue:alpha:", set.rgb[0], set.rgb[1], set.rgb[2], 1).CGColor());
  const color = paint.call("valueForKey:", "shadowColor"); if (!color) throw new Error("no color");
  const list = [held("hidden", 0), held("shadowColor", color), held("shadowRadius", set.radius), held("shadowOffset", cls("NSValue").call("valueWithCGSize:", [0, 0]))]; if (!set.breathe) list.push(held("shadowOpacity", set.alpha));
  const g = cls("CAAnimationGroup").call("animation"); g.call("setAnimations:", list); g.call("setDuration:", 1); g.call("setSpeed:", 0); g.call("setTimeOffset:", 0.5); g.call("setRemovedOnCompletion:", false); g.call("setFillMode:", "both");
  layer.call("addAnimation:forKey:", g, KEY); layer.call("removeAnimationForKey:", KEY + ".breath");
  if (set.breathe) { const b = cls("CABasicAnimation").call("animationWithKeyPath:", "shadowOpacity"); b.call("setFromValue:", set.alpha); b.call("setToValue:", set.alpha * 0.25); b.call("setDuration:", 1.8); b.call("setAutoreverses:", true); b.call("setRepeatCount:", 1e9); b.call("setRemovedOnCompletion:", false);
    b.call("setTimingFunction:", cls("CAMediaTimingFunction").call("functionWithName:", "easeInEaseOut")); layer.call("addAnimation:forKey:", b, KEY + ".breath"); }
  return true;
}
function all(again) { let n = 0; for (const v of views(HOST)) attempt("island", () => { if (glow(v, again)) n++; }); return n; }
function boot() {
  if (!cls("UIApplication")) return false; if (!cls(HOST)) { say("no", HOST); return true; } readSettings();
  if (!hooked) { hooked = true; hook(HOST, "didMoveToWindow", (self, orig) => { orig(); after(0, () => attempt("new island", () => { if (set.on && self.window()) glow(self, false); })); }); }
  all(true); say("ready,", device.model, device.system, views(HOST).length, "islands"); return true;
}
const tryBoot = () => attempt("start", boot, false);
if (!tryBoot()) { say("waiting for SpringBoard"); const stop = every(3, () => { if (tryBoot()) stop(); }); }
every(8, () => attempt("look", () => { if (hooked && set.on) all(false); }));
onPrefs(() => attempt("settings", () => { if (hooked) { readSettings(); all(true); } }));
onSwitch(on => attempt("switch", () => { if (!hooked) return; readSettings(); if (!on) set.on = false; all(true); }));
