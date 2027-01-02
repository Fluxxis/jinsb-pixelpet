// NoLiquidGlass 0.1 for 34306/jinsb (iOS 27)
// Empty placeholder: no hooks and no visual changes yet.

const say = (...a) => log("NoLiquidGlass:", ...a);

onSwitch((on) => {
  say(on ? "on" : "off");
});

say("0.1 placeholder, nothing to apply");
