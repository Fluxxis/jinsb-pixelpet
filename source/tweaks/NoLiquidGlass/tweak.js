// NoLiquidGlass 2.6 for 34306/jinsb (iOS 27)
// Port of noglass 0.1 by meowfox: https://jinsb.meowfox.net  https://x.com/themeowfox
// 1.4 restores the 1.2 hooks after 1.3 froze SpringBoard with layout and glass-tree walks.
// 1.5 strips glass from PLPlatterCustomContentView and shows the old MTMaterialView blur.
// 1.6 leaves the lock-screen clock spacer transparent.
// 1.7 keeps the classic notification look off the lock-screen layout path.
// 1.8 keeps older notifications matte and reapplies after the wake glass pass.
// 1.9 blocks glass again whenever a notification platter is reconfigured.
// 2.0 clears iOS 27 _glassEffect on search, folders, Control Center and keyboard.
// 2.1 restores classic blur on lock-screen flashlight and camera buttons.
// 2.2 keeps the lock-screen clock clear and puts a round blur on the two buttons.
// 2.3 sizes that blur to the inner 58 pt circle, not the 94 pt hit area.
// 2.4 keeps both lock-screen glyphs white and frosts the notification clear button.
// 2.5 uses the iOS 27 clear-control classes, because the old names are gone.
// 2.6 keeps both lock-screen glyphs white after _updateStyle and frosts small notification controls.
// Only change how SpringBoard draws the keyboard.
function installKeyboard18(install) {
 const switches = [];
 let enabled = false, installed = false;
 function classic(name, selector) {
 if (!cls(name)) return;
 // Use always() when available to avoid calling JS on every render.
 if (typeof always === "function") {
 try {
 const toggle = always(name, selector, false);
 if (typeof toggle === "function") {
 switches.push(toggle);
 return;
 }
 } catch (e) { log("noglass keyboard " + selector + " " + String(e)); }
 }
 install(name, selector, (_, orig) => enabled ? false : orig());
 }
 return function refreshKeyboard(on) {
 enabled = !!on;
 if (!installed && enabled) {
 installed = true;
 // 24A435 uses this for both config selection and the glass backdrop.
 // UIKit keeps the original light/dark choice, blur and accessibility rules.
 classic("UIKeyboardPreferencesController", "colorAdaptiveKeyboardEnabled");
 // UIKit may have cached defaultConfig and darkConfig before the tweak loaded.
 classic("UIKBRenderConfig", "colorAdaptiveBackground");
 classic("UIKBRenderConfig", "usesCompactKeycapsFont");

 // The dynamic phone renderer ignores colorAdaptiveBackground for radius.
 // Only its regular phone path returns 8. Leave grid and CarPlay alone.
 install("UIKBDynamicRenderFactory", "keyCornerRadius", (_, orig) => {
 const radius = orig();
 return enabled && radius === 8 ? 5 : radius;
 });
 }
 for (const toggle of switches) toggle(enabled);
 };
}
(() => {
 // UIKit in 24A435 accepts UIVisualEffect as a UIView background material.
 // Assign it before layout, including for zero-sized animation views.
 const ultraThin = 6, thin = 7, thick = 9, ccDark = 16;
 const glass = cls("_UIViewGlass");
 const glassGroup = cls("_UIViewGlassGroup");
 const glassViewType = cls("UIVisualEffectView");
 const effectClasses = ["UIGlassEffect", "UIGlassContainerEffect"].map(n => cls(n)).filter(Boolean);
 const empty = cls("UIColor").clearColor();
 const effects = new Map();
 const saved = cls("NSMapTable").weakToStrongObjectsMapTable();
 const warned = new Set(), installed = new Set();
 const observed = new Set();
 function traceOnce(label) {
 if (!pref("inspect") || observed.has(label)) return;
 observed.add(label);
 log("noglass 0.1 " + label);
 }
 let active = true, updating = false;
 const on = key => active && !!pref(key) && (key !== "custom" || !!pref("tiles"));
 const is = (view, type) => !!(view && type && view.isKindOfClass_(type));
 const isEffect = effect => effect && effectClasses.some(c => is(effect, c));
 const style = key => {
 if (key === "dock") return pref("thick") ? thick : ultraThin;
 if (key === "tiles" || key === "custom") return ccDark;
 if (key === "keyboard") return thin;
 return key === "notifications" ? thin : ultraThin;
 };
 function blur(n) {
 if (!effects.has(n)) effects.set(n, cls("UIBlurEffect").effectWithStyle_(n));
 return effects.get(n);
 }
 function warn(id, error) {
 if (warned.has(id)) return;
 warned.add(id);
 log("noglass 0.1 " + id + " " + String(error));
 }
 function install(name, selector, fn) {
 const id = name + " " + selector;
 if (installed.has(id) || !cls(name)) return;
 try {
 if (hook(name, selector, fn) !== false) installed.add(id);
 else warn(id, "unavailable");
 } catch (e) { warn(id, e); }
 }
 function each(name, fn) {
 if (!cls(name)) return;
 try { for (const view of views(name)) fn(view); }
 catch (e) { warn(name, e); }
 }

 // The weak keys avoid retaining discarded folders, controllers and cards.
 // Only restore an assignment while the view is still using our material.
 const matches = (current, value) => value ? current && current.isEqual_(value) : !current;
 function assign(view, key, clear = false, channel = "background") {
 if (!view || !on(key) || updating) return;
 updating = true;
 try {
 const current = channel === "effect" ? view.effect() : view.call("_background");
 const next = channel === "panel" ? null : blur(style(key));
 const prev = saved.objectForKey_(view);
 const ours = prev && matches(current,prev.applied);
 const color = clear && view.backgroundColor();
 if (ours && prev.channel === channel && matches(current,next) && (!color || color.isEqual_(empty))) return;
 const record = {
 key, channel, applied: next || false, original: ours ? prev.original : (current || false),
 color: (prev && prev.color) || color || false
 };
 saved.setObject_forKey_(record,view);
 if (color && !color.isEqual_(empty)) view.setBackgroundColor_(empty);
 if (channel === "effect") view.setEffect_(next);
 else if (current || next) view.call("_setBackground:",next);
 } finally { updating = false; }
 }
 function reconcile() {
 updating = true;
 try {
 for (const view of saved.keyEnumerator().allObjects()) {
 const record = saved.objectForKey_(view);
 if (!record) continue;
 const asEffect = record.channel === "effect";
 const now = asEffect ? view.effect() : view.call("_background");
 const enabled = on(record.key);
 const ours = matches(now,record.applied);
 if (ours) {
 const value = enabled ? (record.channel === "panel" ? null : blur(style(record.key))) : record.original || null;
 if (!matches(now,value)) {
 if (asEffect) view.setEffect_(value);
 else view.call("_setBackground:",value);
 }
 if (enabled) {
 record.applied = value || false;
 saved.setObject_forKey_(record,view);
 }
 }
 if (!enabled || !ours) {
 if (record.color && view.backgroundColor() && view.backgroundColor().isEqual_(empty))
 view.setBackgroundColor_(record.color);
 saved.removeObjectForKey_(view);
 }
 }
 } finally { updating = false; }
 }

 const podTag = 18180624, pillTag = 18180625, menuTag = 18180626;
 const tileTag = 18180628, customTag = 18180629;
 const panelKeys = new Map([[podTag,"folders"],[pillTag,"spotlight"],[menuTag,"custom"],
 [tileTag,"tiles"],[customTag,"custom"]]);
 // Keep the effect inside the dedicated background. SpringBoard retains
 // ownership of transforms, clipping and the icon/label foreground.
 function panelIn(host, tag, visible, effect, tint, radius, factory, foreground) {
 let panel = host.subviews().find(v => v.tag() === tag);
 if (!visible) {
 if (panel) panel.removeFromSuperview();
 return;
 }
 const rect = host.bounds(), fresh = !panel;
 if (fresh) {
 panel = factory && factory();
 if (!panel) {
 panel = glassViewType.alloc().initWithEffect_(blur(effect));
 if (tint) panel.contentView().setBackgroundColor_(tint);
 }
 panel.setTag_(tag);
 panel.setUserInteractionEnabled_(false);
 panel.setClipsToBounds_(true);
 panel.setAutoresizingMask_(18);
 panel.layer().setCornerCurve_("continuous");
 }
 const old = fresh ? null : panel.frame();
 if (!old || rect.some((n,i) => n !== old[i])) panel.setFrame_(rect);
 const layer = panel.layer();
 if (layer.cornerRadius() !== radius) layer.setCornerRadius_(radius);
 if (foreground) {
 const children = host.subviews();
 const index = children.findIndex(child => child.isEqual_(foreground));
 if (index >= 0 && (fresh || index === 0 || !panel.isEqual_(children[index-1])))
 host.insertSubview_belowSubview_(panel,foreground);
 } else if (fresh) host.insertSubview_atIndex_(panel,0);
 if (fresh) whenGone(panel,"removeFromSuperview",0);
 }
 const white = (w,a) => cls("UIColor").colorWithWhite_alpha_(w,a);
 const homeTint = white(1,0.12);
 function material(recipe) {
 const mt = cls("MTMaterialView");
 return mt && mt.materialViewWithRecipe_(recipe);
 }
 const replacedPods = cls("NSMapTable").weakToStrongObjectsMapTable();
 function restorePod(bg) {
 const record = replacedPods.objectForKey_(bg);
 if (!record) return;
 if (record.panel.superview()) record.panel.removeFromSuperview();
 if (bg.isHidden()) bg.setHidden_(false);
 replacedPods.removeObjectForKey_(bg);
 }
 function homePanel(bg, tag) {
 const key = panelKeys.get(tag);
 if (!bg || !on(key) || updating) return;
 const rect = bg.bounds();
 const size = Math.min(rect[2],rect[3]);
 const radius = tag === pillTag ? size/2 : bg.layer().cornerRadius() || size*0.2;
 const stack = tag === podTag && bg.superview();
 if (is(stack,cls("SBHLibraryCategoryStackView")) &&
 (is(bg,cls(pod)) || is(bg,cls("SBHLibraryCategoryPodBackgroundView")))) {
 // The old material can render solid black even with a clear UIColor.
 // Replace only the dedicated background, outside its compositing tree.
 let record = replacedPods.objectForKey_(bg);
 if (record && !stack.isEqual_(record.panel.superview())) {
 restorePod(bg);
 record = null;
 }
 if (!record && (bg.isHidden() || size <= 0)) return;
 const panel = record ? record.panel : glassViewType.alloc().initWithEffect_(blur(ultraThin));
 if (!record) {
 panel.setTag_(tag);
 panel.setUserInteractionEnabled_(false);
 panel.setClipsToBounds_(true);
 panel.layer().setCornerCurve_("continuous");
 panel.contentView().setBackgroundColor_(homeTint);
 }
 const frame = bg.frame(), old = panel.frame();
 if (frame.some((n,i) => n !== old[i])) panel.setFrame_(frame);
 if (panel.layer().cornerRadius() !== radius) panel.layer().setCornerRadius_(radius);
 if (panel.alpha() !== bg.alpha()) panel.setAlpha_(bg.alpha());
 if (!record) {
 stack.insertSubview_aboveSubview_(panel,bg);
 replacedPods.setObject_forKey_({panel},bg);
 whenGone(panel,"removeFromSuperview",0);
 whenGone(bg,"setHidden:",0);
 }
 if (!bg.isHidden()) bg.setHidden_(true);
 return;
 }
 if (tag === podTag && is(bg,cls(pod)) && !stack) return;
 if (is(bg,glassViewType)) return assign(bg,key,true,"effect");
 assign(bg,key,true,"panel");
 panelIn(bg,tag,true,ultraThin,homeTint,radius);
 }

 // Catch all overloads, including the no-argument call from the inner
 // folder animator. Never inspect a private ivar or hide an icon container.
 function intercept(selectors, key, clear = false) {
 for (const selector of selectors) install("UIView",selector,(view,orig) => {
 if (updating || !on(key)) return orig();
 assign(view,key,clear);
 });
 }
 intercept(["sbh_applyDockGlass","sbh_applyDockGlassWithGrouping:",
 "sbh_applyDockGlassWithUserInterfaceStyle:","sbh_applyDockGlassWithGrouping:userInterfaceStyle:"],"dock",true);
 intercept(["sbh_applyFolderGlass","sbh_applyFolderGlassWithGrouping:",
 "sbh_applyFolderGlassWithGrouping:userInterfaceStyle:"],"folders",true);
 intercept(["sbh_applyAppLibrarySearchGlassWithGrouping:"],"spotlight",true);
 for (const [selector,tag] of [["sbh_applyAppLibraryPodGlass",podTag],
 ["sbh_applyAppLibraryPodGlassWithGrouping:",podTag],
 ["sbh_applySearchPillGlassWithUserInterfaceStyle:grouping:",pillTag]]) {
 install("UIView",selector,(view,orig) => {
 if (updating || !on(panelKeys.get(tag))) return orig();
 homePanel(view,tag);
 });
 }

 // These are decoration requests, not a request to change the icon image.
 intercept(["sbh_applyGlass","sbh_applyClearGlass","sbh_applyClearGlassWithGrouping:",
 "sbh_applyCloseBoxGlass","sbh_applyCloseBoxFauxGlassRim","sbh_applyGlassWithTintColor:",
 "sbh_applyAppIconGlass","sbh_applyAppIconGlassWithGrouping:","sbh_applyAppIconGlassWithTintColor:",
 "sbh_applyAppIconGlassWithTintColor:allowingGrouping:",
 "sbh_applyWidgetGlassWithTintColor:userInterfaceStyle:allowingGrouping:boostsWhitePoint:",
 "sbh_applyWidgetGlassWithTintColor:userInterfaceStyle:allowingGrouping:boostsWhitePoint:meshed:"],"system");

 install("SBFolderBackgroundView","updateGlass",(view,orig) => {
 if (!on("folders")) return orig();
 assign(view,"folders",true);
 });
 install("SBDockView","_applyGlass",(view,orig) => {
 const bg = view.backgroundView();
 if (!bg || !on("dock")) return orig();
 assign(bg,"dock",true);
 });
 const pod = "_SBHLibraryCategoryStackViewBackgroundView";
 const categoryList = "SBHLibraryCategoryPodIconListView";
 const categoryController = "SBHLibraryCategoryIconViewController";
 // The main grid uses the controller's plain UIView, independently of
 // SBHLibraryCategoryStackView. Put the blur immediately below the icon list.
 function categoryPanel(list, radius) {
 if (!on("folders") || updating || !is(list,cls(categoryList))) return;
 const host = list.superview();
 if (!host) return;
 const rect = host.bounds();
 const r = radius || host.layer().cornerRadius() || Math.min(rect[2],rect[3])*0.2;
 assign(host,"folders",true,"panel");
 assign(list,"folders",true,"panel");
 panelIn(host,podTag,true,ultraThin,homeTint,r,null,list);
 traceOnce("Applied blur to App Library folders");
 }
 for (const selector of ["viewDidLoad","viewWillAppear:","categoryDidUpdate:"]) {
 install(categoryController,selector,(controller,orig) => {
 orig();
 if (!on("folders") || !controller.isViewLoaded()) return;
 categoryPanel(controller.iconListView(),controller.continuousCornerRadius());
 });
 }
 const simpleSearch = "SBHLibrarySearchSimplifiedBackgroundView";
 install("SBHVisualStylingView","_updateVisualStyling",(view,orig) => {
 orig();
 if (is(view,cls(simpleSearch))) assign(view,"spotlight",true);
 else if (is(view,cls("SBHLibraryCategoryPodBackgroundView"))) homePanel(view,podTag);
 });
 install("SBHLibraryCategoryStackView","_removeLastPodBackgroundView",(stack,orig) => {
 const old = stack.subviews().filter(v => is(v,cls(pod)) || is(v,cls("SBHLibraryCategoryPodBackgroundView")));
 orig();
 for (const bg of old) if (!bg.superview()) restorePod(bg);
 });
 install("SBHLibraryCategoryStackView","layoutSubviews",(view,orig) => {
 orig();
 if (!on("folders")) return;
 for (const bg of view.subviews()) {
 if (is(bg,cls(pod)) || is(bg,cls("SBHLibraryCategoryPodBackgroundView"))) homePanel(bg,podTag);
 }
 });
 function searchPill(view) {
 if (!on("spotlight")) return;
 stripGlass(view,"spotlight");
 // 24A435 setBackgroundView: sends sbh_applySearchPillGlass... to self.
 // The provider may return a detached MTMaterialView for transitions.
 homePanel(view,pillTag);
 const ref = view.searchAffordanceReferenceBackgroundView();
 if (ref && ref.superview() && !ref.isEqual_(view)) homePanel(ref,pillTag);
 }
 for (const selector of ["setBackgroundView:","layoutSubviews","_updateBackgroundViewUserInterfaceStyle"]) {
 install("SBHSearchPillView",selector,(view,orig) => {
 orig();
 searchPill(view);
 });
 }
 // The home screen swaps between the search label and page indicators.
 // Both share a platter owned by UIPageControl, which can be replaced
 // without another layout pass on SBHSearchPillView.
 const accessory = "SBFolderScrollAccessoryView";
 let settling = 0;
 function refreshAccessory(view) {
 if (!on("spotlight") || updating) return;
 const aux = view.auxiliaryView();
 if (is(aux,cls("SBHSearchPillView"))) searchPill(aux);
 else if (!aux || !is(view.folder(),cls("SBRootFolder"))) return;
 const content = view.call("_pageControlContentView");
 const control = view.pageControl();
 const platter = control && control.call("_platterBackgroundView");
 if (content && platter && !content.isEqual_(aux) && !content.isEqual_(platter)) {
 assign(content,"spotlight",true,"panel");
 panelIn(content,pillTag,false);
 }
 if (platter && !platter.isEqual_(aux)) {
 homePanel(platter,pillTag);
 traceOnce("Updated the Home Screen search background");
 }
 else if (!platter && content && !content.isEqual_(aux)) homePanel(content,pillTag);
 }
 function settleSearch() {
 if (!on("spotlight")) return;
 const ticket = ++settling;
 after(0.35,() => {
 if (ticket !== settling || !on("spotlight")) return;
 each("SBHSearchPillView",searchPill);
 each(accessory,refreshAccessory);
 });
 }
 for (const selector of ["_updateGlassBackgroundAllowingGrouping:","_applyCurrentMode","layoutSubviews"]) {
 install(accessory,selector,(view,orig) => {
 orig();
 refreshAccessory(view);
 if (selector === "_applyCurrentMode") settleSearch();
 });
 }
 install("SBRootFolderView","_cleanUpAfterScrolling",(view,orig) => {
 orig();
 settleSearch();
 });
 const spotlight = "SBSpotlightPresentableViewController";
 for (const selector of ["_setUpSearchBackground","viewDidAppear:"]) {
 install(spotlight,selector,(controller,orig) => {
 orig();
 if (!on("spotlight") || !controller.isViewLoaded()) return;
 const bg = controller.searchBackgroundView();
 if (is(bg,glassViewType)) assign(bg,"spotlight",false,"effect");
 else if (!bg || !bg.call("_background") || is(bg.call("_background"),glass))
 assign(bg || controller.view(),"spotlight");
 });
 }

 // Keep the native material recipe, shadow and grouping used by PlatterKit.
 // PLPlatterView tests this before it removes its own background views.
 // iOS 27 leaves that material hidden and puts UIGlassEffect on the content view.
 const classicNotes = cls("NSMapTable").weakToStrongObjectsMapTable();
 const frostedCards = cls("NSMapTable").weakToStrongObjectsMapTable();
 const blurEffect = cls("UIBlurEffect");
 const shortLook = cls("NCNotificationShortLookView");
 const longLook = cls("NCNotificationLongLookView");
 const listCell = cls("NCNotificationListCell");
 const listView = cls("NCNotificationListView");
 const spacerHost = cls("NCNotificationListSupplementaryHostingView");
 const platterType = cls("NCPlatterView");
 let pendingNotes = false, pendingSoon = false;
 function isNotificationHost(view) {
 if (!view) return false;
 try { if (shortLook && view.isKindOfClass_(shortLook)) return true; } catch (e) {}
 try { if (longLook && view.isKindOfClass_(longLook)) return true; } catch (e) {}
 return false;
 }
 function isClockSpacerCard(card) {
 try { return !!(spacerHost && card && card.superview() && card.superview().isKindOfClass_(spacerHost)); }
 catch (e) { return false; }
 }
 function ancestorMatch(view, depth) {
 let cur = view;
 for (let i = 0; i < depth && cur; i++) {
 if (isNotificationHost(cur) || is(cur, listCell) || is(cur, listView) || is(cur, platterType)) return true;
 try { cur = cur.superview(); } catch (e) { return false; }
 }
 return false;
 }
 function isNotificationCard(card) {
 if (!card || isClockSpacerCard(card)) return false;
 try { if (platterType && card.isKindOfClass_(platterType)) return true; } catch (e) {}
 try { if (isNotificationHost(card.superview())) return true; } catch (e) {}
 return ancestorMatch(card, 6);
 }
 function isNotificationContent(view) {
 try {
 const host = view && view.superview();
 if (isClockSpacerCard(host)) return false;
 return isNotificationCard(host);
 } catch (e) { return false; }
 }
 function scheduleNotificationRefresh() {
 if (!on("notifications")) return;
 if (!pendingSoon) {
 pendingSoon = true;
 after(0.05, () => {
 pendingSoon = false;
 refreshNotifications();
 });
 }
 if (pendingNotes) return;
 pendingNotes = true;
 after(1.0, () => {
 pendingNotes = false;
 refreshNotifications();
 });
 }
 function rememberMaterial(material) {
 if (!material || classicNotes.objectForKey_(material)) return;
 try {
 classicNotes.setObject_forKey_({
 hidden: !!material.isHidden(),
 alpha: Number(material.alpha())
 }, material);
 } catch (e) { warn("notification material", e); }
 }
 function showMaterial(material) {
 if (!material) return false;
 rememberMaterial(material);
 try { if (material.isHidden()) material.setHidden_(false); } catch (e) {}
 try { if (Number(material.alpha()) === 0) material.setAlpha_(1); } catch (e) {}
 return true;
 }
 function contentHasGlass(content) {
 if (!content) return false;
 try { if (content.call("_glassEffect")) return true; } catch (e) {}
 try {
 const bg = content.call("_background");
 if (bg && (is(bg, glass) || isEffect(bg) || is(bg, blurEffect))) return true;
 } catch (e) {}
 return false;
 }
 function clearContentGlass(content) {
 if (!content || updating || !contentHasGlass(content)) return;
 updating = true;
 try {
 try { if (content.call("_glassEffect")) content.call("_setGlassEffect:", null); } catch (e) {}
 try {
 const bg = content.call("_background");
 if (bg && (is(bg, glass) || isEffect(bg) || is(bg, blurEffect)))
 content.call("_setBackground:", null);
 } catch (e) {}
 } finally { updating = false; }
 }
 function alreadyClassic(card, content) {
 if (!frostedCards.objectForKey_(card)) return false;
 try {
 const material = card.call("backgroundMaterialView") || card.call("backgroundView");
 if (material && (material.isHidden() || Number(material.alpha()) === 0)) return false;
 } catch (e) {}
 return !contentHasGlass(content);
 }
 function classicNotificationCard(card) {
 if (!card || !on("notifications") || updating || !isNotificationCard(card)) return;
 let content = null;
 try { content = card.customContentView(); } catch (e) {}
 if (alreadyClassic(card, content)) return;
 let shown = false;
 try { shown = showMaterial(card.call("backgroundMaterialView")) || shown; } catch (e) {}
 try { shown = showMaterial(card.call("backgroundView")) || shown; } catch (e) {}
 if (content) {
 clearContentGlass(content);
 if (!shown) assign(content, "notifications", true);
 }
 frostedCards.setObject_forKey_(true, card);
 }
 function restoreClassicNotes() {
 updating = true;
 try {
 for (const material of classicNotes.keyEnumerator().allObjects()) {
 const record = classicNotes.objectForKey_(material);
 if (!record) continue;
 try { material.setHidden_(record.hidden); } catch (e) {}
 try { material.setAlpha_(record.alpha); } catch (e) {}
 classicNotes.removeObjectForKey_(material);
 }
 for (const card of frostedCards.keyEnumerator().allObjects())
 frostedCards.removeObjectForKey_(card);
 } finally { updating = false; }
 }
 function dropClearPanels(view, depth) {
 if (!view || depth > 8) return;
 dropQuickPanel(view);
 try {
 for (const kid of view.subviews() || []) dropClearPanels(kid, depth + 1);
 } catch (e) {}
 }
 function refreshNotifications() {
 if (!on("notifications")) {
 restoreClassicNotes();
 each("NCGlassGroupView", group => dropClearPanels(group, 0));
 each("NCNotificationStructuredListView", list => dropClearPanels(list, 0));
 return;
 }
 each("NCPlatterView", classicNotificationCard);
 each("NCNotificationListCoalescingControlsView", classicClearButton);
 each("NCNotificationListCountIndicatorButton", classicClearButton);
 each("NCSymbolButton", classicClearButton);
 each("NCInsetGroupedButton", classicClearButton);
 each("NCNotificationAppSectionListHeaderOptionsButton", classicClearButton);
 each("NCToggleControl", classicClearButton);
 each("NCToggleControlPair", classicClearButton);
 frostSmallNotificationControls();
 }
 install("PLPlatterView","_shouldConfigureGlass",(card,orig) => {
 if (on("notifications") && is(card,cls("NCPlatterView")) && !isClockSpacerCard(card)) return false;
 return orig();
 });
 install("NCPlatterView","_configureGlassIfNecessary",(card,orig) => {
 const result = orig();
 if (on("notifications") && !isClockSpacerCard(card)) classicNotificationCard(card);
 return result;
 });
 install("NCPlatterView","didMoveToWindow",(card,orig) => {
 orig();
 if (!card.window()) return;
 classicNotificationCard(card);
 scheduleNotificationRefresh();
 });
 install("NCNotificationListCell","didMoveToWindow",(cell,orig) => {
 orig();
 if (!cell.window() || !on("notifications")) return;
 scheduleNotificationRefresh();
 });
 install("PLPlatterCustomContentView","_setGlassEffect:",(view,orig,effect) => {
 if (!on("notifications") || updating || !effect || !isNotificationContent(view)) return orig();
 orig(null);
 classicNotificationCard(view.superview());
 });
 install("PLPlatterCustomContentView","_setBackground:",(view,orig,material) => {
 if (!on("notifications") || updating || !material || !isNotificationContent(view)) return orig();
 if (is(material, glass) || isEffect(material)) {
 orig(null);
 classicNotificationCard(view.superview());
 return;
 }
 return orig();
 });
 install("NCPlatterView","_setGlassEffect:",(view,orig,effect) => {
 if (!on("notifications") || updating || !effect || !isNotificationCard(view)) return orig();
 orig(null);
 classicNotificationCard(view);
 });
 install("CSCoverSheetViewController","_shouldAllowGlassCoverSheet",(controller,orig) =>
 on("notifications") ? false : orig());
 install("CSCoverSheetViewController","viewDidAppear:",(controller,orig) => {
 orig();
 refreshQuickActions();
 if (!on("notifications")) return;
 refreshNotifications();
 scheduleNotificationRefresh();
 });
 for (const name of ["NCNotificationListCoalescingControlsView","NCNotificationListCountIndicatorButton","NCSymbolButton","NCInsetGroupedButton","NCNotificationAppSectionListHeaderOptionsButton","NCToggleControl","NCToggleControlPair"]) {
 install(name, "didMoveToWindow", (view, orig) => {
 orig();
 if (view.window()) classicClearButton(view);
 });
 install(name, "_updateStyle", (view, orig) => {
 orig();
 if (view.window()) classicClearButton(view);
 });
 }
 install("CSProminentButtonsView", "didMoveToWindow", (view, orig) => {
 orig();
 if (view.window()) classicProminentButtons(view);
 });
 install("UIView","nc_configureGlassWithGlassConfiguration:",(view,orig,config) => {
 if (!config || !on("notifications") || updating) return orig();
 try { if (isClockSpacerCard(view) || isClockSpacerCard(view.superview())) return orig(); } catch (e) {}
 try {
 if (smallNotificationControl(view)) {
 classicClearButton(view);
 return;
 }
 if (isNotificationContent(view) || isNotificationCard(view) || ancestorMatch(view, 6)) {
 assign(view,"notifications");
 classicNotificationCard(is(view, platterType) ? view : view.superview());
 return;
 }
 } catch (e) {}
 return orig();
 });

 // iOS 27 stores Liquid Glass on _glassEffect / _UIViewGlass. Clearing only
 // the older sbh_apply*Glass path leaves the new material in place.
 function viewHasGlass(view) {
 if (!view) return false;
 try { if (isEffect(view.call("_glassEffect"))) return true; } catch (e) {}
 try { if (view.call("_glassContainerEffect")) return true; } catch (e) {}
 try { if (glass && is(view.call("_background"), glass)) return true; } catch (e) {}
 try { if (glassGroup && is(view.call("_background"), glassGroup)) return true; } catch (e) {}
 try { if (is(view, glassViewType) && isEffect(view.effect())) return true; } catch (e) {}
 return false;
 }
 function nearClockSpacer(view) {
 let cur = view;
 for (let i = 0; i < 6 && cur; i++) {
 if (isClockSpacerCard(cur)) return true;
 try { if (spacerHost && cur.isKindOfClass_(spacerHost)) return true; } catch (e) {}
 try { cur = cur.superview(); } catch (e) { return false; }
 }
 return false;
 }
 function wideView(view) {
 try {
 const box = view.bounds();
 return box[2] >= 300 && box[3] >= 300;
 } catch (e) { return false; }
 }
 function onCoverSheet(view) {
 let cur = view;
 for (let i = 0; i < 10 && cur; i++) {
 try {
 const name = String(cur.call("class"));
 if (name === "CSCoverSheetView" || name === "CSCoverSheetWindow" || name === "SBCoverSheetWindow" ||
 name === "NCGlassGroupView" || name === "NCNotificationStructuredListView") return true;
 } catch (e) {}
 try { cur = cur.superview(); } catch (e) { return false; }
 }
 return false;
 }
 function smallControl(view) {
 try {
 const box = view.bounds();
 const w = box[2], h = box[3];
 return w >= 20 && h >= 20 && w <= 160 && h <= 80;
 } catch (e) { return false; }
 }
 function smallNotificationControl(view) {
 if (!view || nearClockSpacer(view) || !smallControl(view)) return false;
 try {
 if (isNotificationCard(view) || isNotificationContent(view) || isClockSpacerCard(view)) return false;
 } catch (e) {}
 return ancestorMatch(view, 8) || onCoverSheet(view);
 }
 function skipSystemGlass(view) {
 if (nearClockSpacer(view)) return true;
 if (wideView(view) && onCoverSheet(view)) return true;
 try {
 const name = String(view.call("class"));
 if (name === "UIKBBackdropView" || name === "UIKBVisualEffectView" || name === "NCGlassGroupView") return true;
 } catch (e) {}
 try {
 if (smallNotificationControl(view)) return false;
 if (on("notifications") && (isNotificationContent(view) || isNotificationCard(view) || ancestorMatch(view, 6)))
 return true;
 } catch (e) {}
 return false;
 }
 function stripGlass(view, key, channel) {
 if (!view || !on(key) || updating || nearClockSpacer(view) || !viewHasGlass(view)) return;
 updating = true;
 try {
 try {
 if (view.respondsToSelector_("_setGlassEffect:") && view.call("_glassEffect"))
 view.call("_setGlassEffect:", null);
 } catch (e) {}
 try {
 if (view.respondsToSelector_("_setGlassContainerEffect:") && view.call("_glassContainerEffect"))
 view.call("_setGlassContainerEffect:", null);
 } catch (e) {}
 } finally { updating = false; }
 if (channel === "effect" || is(view, glassViewType)) assign(view, key, false, "effect");
 else assign(view, key, channel === "clear");
 }
 function hookGlassHost(name, key, channel) {
 install(name, "_setGlassEffect:", (view, orig, effect) => {
 orig();
 if (!effect || updating || !on(key)) return;
 if (key === "system" && skipSystemGlass(view)) return;
 stripGlass(view, key, channel);
 });
 install(name, "_setBackground:", (view, orig, material) => {
 if (updating || !material || !on(key)) return orig();
 if (!is(material, glass) && !(glassGroup && is(material, glassGroup))) return orig();
 if (key === "system" && skipSystemGlass(view)) return orig();
 orig(channel === "clear" ? null : blur(style(key)));
 });
 }
 hookGlassHost("SBFolderIconImageView", "folders");
 hookGlassHost("SBHSearchPillView", "spotlight");
 hookGlassHost("SBHSearchTextField", "spotlight");
 hookGlassHost("CCUIContentModuleContentContainerView", "tiles");
 hookGlassHost("UIKBBackdropView", "keyboard", "effect");
 hookGlassHost("UIKBVisualEffectView", "keyboard", "effect");
 hookGlassHost("UIVisualEffectView", "system", "effect");
 hookGlassHost("CSQuickActionsButton", "system");
 hookGlassHost("CSCoverSheetButton", "system");
 hookGlassHost("UICoverSheetButton", "system");
 const quickTag = 18180630;
 install("CSQuickActionsButton", "didMoveToWindow", (button, orig) => {
 orig();
 if (button.window()) classicQuickAction(button);
 });
 install("CSQuickActionsButton", "_updateStyle", (button, orig) => {
 orig();
 if (button.window()) classicQuickAction(button);
 });
 install("CSProminentButtonControl", "_updateStyle", (button, orig) => {
 orig();
 if (button.window()) classicQuickAction(button);
 });
 install("CSQuickActionImageGlyphView", "layoutSubviews", (glyph, orig) => {
 orig();
 if (on("system")) tintQuickGlyphs(glyph, 0);
 });
 function dropQuickPanel(host) {
 try {
 const panel = (host.subviews() || []).find(v => v.tag() === quickTag);
 if (panel) panel.removeFromSuperview();
 } catch (e) {}
 }
 function innerQuickCircle(button) {
 let best = null;
 let kids = [];
 try { kids = button.subviews() || []; } catch (e) { return null; }
 for (const kid of kids) {
 try { if (kid.tag() === quickTag) continue; } catch (e) {}
 let name = "";
 try { name = String(kid.call("class")); } catch (e) {}
 if (name.indexOf("Shadow") >= 0) continue;
 let box = [0,0,0,0];
 try { box = kid.bounds(); } catch (e) { continue; }
 const side = Math.min(box[2], box[3]);
 if (side < 36 || side > 80) continue;
 if (viewHasGlass(kid) || name === "UIView" || is(kid, glassViewType)) best = kid;
 }
 return best;
 }
 let stylingQuick = false;
 function classicQuickAction(button) {
 if (!button || !on("system") || updating || stylingQuick) return;
 stylingQuick = true;
 try {
 classicQuickActionBody(button);
 } finally { stylingQuick = false; }
 }
 function classicQuickActionBody(button) {
 dropQuickPanel(button);
 updating = true;
 try {
 try {
 if (button.respondsToSelector_("_setGlassEffect:")) button.call("_setGlassEffect:", null);
 } catch (e) {}
 } finally { updating = false; }
 const circle = innerQuickCircle(button);
 if (circle) {
 dropQuickPanel(circle);
 updating = true;
 try {
 try {
 if (circle.respondsToSelector_("_setGlassEffect:") && circle.call("_glassEffect"))
 circle.call("_setGlassEffect:", null);
 } catch (e) {}
 } finally { updating = false; }
 if (is(circle, glassViewType)) assign(circle, "system", false, "effect");
 else assign(circle, "system");
 try { circle.setClipsToBounds_(true); } catch (e) {}
 try {
 const box = circle.bounds();
 const radius = Math.min(box[2], box[3]) / 2;
 circle.layer().setCornerCurve_("continuous");
 if (circle.layer().cornerRadius() !== radius) circle.layer().setCornerRadius_(radius);
 } catch (e) {}
 panelIn(circle, quickTag, true, ultraThin, null, Math.min(...circle.bounds().slice(2)) / 2);
 }
 try {
 if (button.respondsToSelector_("setUsesGlassMaterial:")) button.setUsesGlassMaterial_(false);
 } catch (e) {}
 try {
 const effectView = button.respondsToSelector_("backgroundEffectView") ? button.backgroundEffectView() : null;
 if (effectView) {
 if (is(effectView, glassViewType)) assign(effectView, "system", false, "effect");
 else stripGlass(effectView, "system");
 }
 } catch (e) {}
 try { button.setTintColor_(cls("UIColor").whiteColor()); } catch (e) {}
 try {
 if (button.respondsToSelector_("glyphView")) tintQuickGlyphs(button.glyphView(), 0);
 } catch (e) {}
 tintQuickGlyphs(button, 0);
 }
 function tintQuickGlyphs(view, depth) {
 if (!view || depth > 6) return;
 const white = cls("UIColor").whiteColor();
 try { view.setTintColor_(white); } catch (e) {}
 try {
 if (view.respondsToSelector_("image") && view.respondsToSelector_("setImage:")) {
 const image = view.image();
 if (image && image.respondsToSelector_("imageWithRenderingMode:") && Number(image.renderingMode()) !== 2)
 view.setImage_(image.imageWithRenderingMode_(2));
 }
 } catch (e) {}
 try {
 if (view.respondsToSelector_("setTintColor:")) view.setTintColor_(white);
 } catch (e) {}
 try {
 for (const kid of view.subviews() || []) tintQuickGlyphs(kid, depth + 1);
 } catch (e) {}
 }
 function classicProminentButtons(view) {
 if (!view || !on("system") || updating) return;
 updating = true;
 try {
 try {
 if (view.respondsToSelector_("_setGlassContainerEffect:"))
 view.call("_setGlassContainerEffect:", null);
 } catch (e) {}
 try {
 if (view.respondsToSelector_("_setGlassEffect:")) view.call("_setGlassEffect:", null);
 } catch (e) {}
 try {
 if (view.respondsToSelector_("_setBackground:")) view.call("_setBackground:", null);
 } catch (e) {}
 } finally { updating = false; }
 }
 function stripGlassDeep(view, key, depth) {
 if (!view || depth > 5) return;
 try {
 if (view.respondsToSelector_("_setGlassEffect:")) view.call("_setGlassEffect:", null);
 } catch (e) {}
 try {
 if (view.respondsToSelector_("_setGlassContainerEffect:")) view.call("_setGlassContainerEffect:", null);
 } catch (e) {}
 stripGlass(view, key, is(view, glassViewType) ? "effect" : undefined);
 if (is(view, glassViewType)) assign(view, key, false, "effect");
 try {
 for (const kid of view.subviews() || []) stripGlassDeep(kid, key, depth + 1);
 } catch (e) {}
 }
 function classicClearButton(view) {
 if (!view || !on("notifications") || updating) return;
 stripGlassDeep(view, "notifications", 0);
 try { view.setTintColor_(cls("UIColor").whiteColor()); } catch (e) {}
 tintQuickGlyphs(view, 0);
 try {
 const box = view.bounds();
 const side = Math.min(box[2], box[3]);
 if (side >= 24 && side <= 80 && Math.abs(box[2] - box[3]) <= 8) {
 try { view.setClipsToBounds_(true); } catch (e) {}
 try {
 view.layer().setCornerCurve_("continuous");
 view.layer().setCornerRadius_(side / 2);
 } catch (e) {}
 panelIn(view, quickTag, true, thin, null, side / 2);
 }
 } catch (e) {}
 }
 function frostSmallNotificationControls() {
 if (!on("notifications")) return;
 const seen = [];
 function walk(view, depth) {
 if (!view || depth > 8 || seen.length > 80) return;
 seen.push(view);
 try {
 if (smallNotificationControl(view)) {
 let name = "";
 try { name = String(view.call("class")); } catch (e) {}
 if (viewHasGlass(view) || is(view, glassViewType) || /Button|Symbol|Toggle|Clear|Count|Control/.test(name))
 classicClearButton(view);
 }
 } catch (e) {}
 try {
 for (const kid of view.subviews() || []) walk(kid, depth + 1);
 } catch (e) {}
 }
 each("NCGlassGroupView", group => walk(group, 0));
 each("NCNotificationStructuredListView", list => walk(list, 0));
 }
 function refreshQuickActions() {
 if (!on("system")) {
 each("CSQuickActionsButton", button => {
 dropQuickPanel(button);
 try {
 for (const kid of button.subviews() || []) dropQuickPanel(kid);
 } catch (e) {}
 });
 return;
 }
 each("CSQuickActionsButton", classicQuickAction);
 each("CSQuickActionsView", view => {
 try { classicQuickAction(view.flashlightButton()); } catch (e) {}
 try { classicQuickAction(view.cameraButton()); } catch (e) {}
 });
 each("CSProminentButtonsView", classicProminentButtons);
 if (on("notifications")) {
 each("NCNotificationListCoalescingControlsView", classicClearButton);
 each("NCNotificationListCountIndicatorButton", classicClearButton);
 each("NCSymbolButton", classicClearButton);
 each("NCInsetGroupedButton", classicClearButton);
 each("NCNotificationAppSectionListHeaderOptionsButton", classicClearButton);
 each("NCToggleControl", classicClearButton);
 each("NCToggleControlPair", classicClearButton);
 frostSmallNotificationControls();
 }
 }
 function refreshGlassHosts() {
 if (on("folders")) each("SBFolderIconImageView", view => stripGlass(view, "folders"));
 if (on("spotlight")) {
 each("SBHSearchPillView", view => stripGlass(view, "spotlight"));
 each("SBHSearchTextField", view => stripGlass(view, "spotlight"));
 }
 if (on("tiles")) each("CCUIContentModuleContentContainerView", view => stripGlass(view, "tiles"));
 if (on("keyboard")) {
 each("UIKBBackdropView", view => stripGlass(view, "keyboard", "effect"));
 each("UIKBVisualEffectView", view => stripGlass(view, "keyboard", "effect"));
 }
 if (on("system")) each("UIVisualEffectView", view => {
 if (!skipSystemGlass(view)) stripGlass(view, "system", "effect");
 });
 refreshQuickActions();
 }
 function restoreSkippedCover() {
 updating = true;
 try {
 for (const view of saved.keyEnumerator().allObjects()) {
 let restore = nearClockSpacer(view) || (wideView(view) && onCoverSheet(view));
 try { if (String(view.call("class")) === "NCGlassGroupView") restore = true; } catch (e) {}
 if (!restore) continue;
 const record = saved.objectForKey_(view);
 if (!record) continue;
 try {
 if (record.channel === "effect") view.setEffect_(record.original || null);
 else view.call("_setBackground:", record.original || null);
 } catch (e) {}
 try {
 if (record.color) view.setBackgroundColor_(record.color);
 } catch (e) {}
 saved.removeObjectForKey_(view);
 }
 } finally { updating = false; }
 }

 // Preserve UIKit's own transforms, clipping and animation timing. Type
 // checks exclude ordinary blur, color, vibrancy and structural glass groups.
 install("UIView","_setBackground:",(view,orig,material) => {
 if (updating || !material || !on("system") || !is(material,glass) || skipSystemGlass(view)) return orig();
 return orig(blur(ultraThin));
 });
 for (const selector of ["setEffect:","initWithEffect:"]) {
 install("UIVisualEffectView",selector,(view,orig,effect) =>
 !updating && on("system") && isEffect(effect) && !skipSystemGlass(view) ? orig(blur(ultraThin)) : orig());
 }

 const tile = "CCUIContentModuleContentContainerView";
 const module = "CCUIContentModuleContainerViewController";
 const sliderContent = "_CCUIBaseSliderContentView";
 const media = "_TtC13MediaControls33MediaControlsModuleBackgroundView";
 const cc = "CCUIMainViewController";
 const overlayTag = 18180612;
 // 22G100 used _moduleBackgroundMaterialView (recipe 8). The public
 // factory calls _blankMaterialView in 24A435, but the original still exists.
 function moduleMaterial() {
 const type = cls("CCUIControlCenterMaterialView");
 return (type && type.call("_moduleBackgroundMaterialView")) || material(8);
 }
 function modulePanel(host,tag,radius) {
 const key = panelKeys.get(tag);
 if (!host || !on(key) || updating) return;
 if (is(host,glassViewType)) return assign(host,key,true,"effect");
 assign(host,key,true,"panel");
 panelIn(host,tag,true,ccDark,null,radius || host.layer().cornerRadius(),moduleMaterial);
 }
 // 24A435 applies filters to the Swift background and places the crossfade
 // image inside it. Insert a sibling so the filters don't tint our blur.
 const mediaTag = 18180623;
 const session = "_TtC13MediaControls30MediaControlsModuleSessionView";
 const crossfade = "MRUCrossfadeImageView";
 function playerBackground(view, imageOverride) {
 const parent = view.superview();
 if (!is(parent,cls(session))) return;
 const siblings = parent.subviews();
 let panel = siblings.find(v => v.tag() === mediaTag);
 const frame = view.frame();
 const expanded = Math.min(frame[2],frame[3]) >= 200 && Math.max(frame[2],frame[3]) >= 300;
 const artwork = expanded && view.subviews().find(v => is(v,cls(crossfade)));
 const playingArt = imageOverride === undefined ? artwork && artwork.image() : imageOverride;
 if (!on("custom") || !expanded || playingArt) {
 if (panel) panel.removeFromSuperview();
 return;
 }
 const fresh = !panel;
 if (fresh) {
 panel = glassViewType.alloc().initWithEffect_(blur(2));
 panel.setTag_(mediaTag);
 panel.setUserInteractionEnabled_(false);
 panel.setClipsToBounds_(true);
 panel.contentView().setBackgroundColor_(cls("UIColor").colorWithWhite_alpha_(0,0.42));
 }
 const previous = fresh ? null : panel.frame();
 if (!previous || frame.some((n,i) => n !== previous[i])) panel.setFrame_(frame);
 const radius = view.layer().cornerRadius() || parent.layer().cornerRadius() || 36;
 const layer = panel.layer();
 if (fresh || layer.cornerRadius() !== radius) layer.setCornerRadius_(radius);
 if (fresh) {
 parent.insertSubview_aboveSubview_(panel,view);
 whenGone(panel,"removeFromSuperview",0);
 if (pref("inspect")) log("noglass idle player size " + frame.slice(2).join("x"));
 }
 }
 function refreshPlayer(view) {
 platter(view);
 playerBackground(view);
 }
 function platter(view) {
 if (!is(view,cls("UIView"))) return;
 // CCUI applies the current radius to elasticContentView and the fill
 // together. A nested material view keeps its compact radius on expansion.
 if (is(view,cls(sliderContent)) || is(view,cls(media))) assign(view,"custom",true);
 else modulePanel(view,customTag);
 }
 function applyModule(controller) {
 if (!on("custom") || !controller.contentModuleProvidesOwnPlatter()) return;
 for (const view of controller.containerViewPlatters() || []) platter(view);
 }
 function applyTile(view) {
 stripGlass(view,"tiles");
 if (!view.moduleProvidesOwnPlatter()) modulePanel(view,tileTag);
 else panelIn(view,tileTag,false);
 }
 const labeled = "CCUILabeledRoundButton";
 const roundButtons = cls("NSMapTable").weakToStrongObjectsMapTable();
 function roundBackground(label) {
 if (!on("custom")) return;
 const button = label.buttonView();
 if (!button || button.suppressesBackground()) return;
 // Let _updateHighlightColor use the button's own selected color.
 if (button.useTintedGlassAppearance()) {
 roundButtons.setObject_forKey_(true,button);
 button.setUseTintedGlassAppearance_(false);
 }
 const bg = button.normalStateBackgroundView();
 if (bg) modulePanel(bg,customTag,Math.min(...bg.bounds().slice(2))*0.5);
 }
 function expandedMenu(controller) {
 if (!on("custom") || !controller.isViewLoaded()) return;
 const host = controller.view();
 const visible = controller.isExpanded() || controller.isAlwaysExpanded();
 panelIn(host,menuTag,visible,ccDark,null,visible ? controller.call("_expandedCornerRadius") : 0,moduleMaterial);
 }

 // Keep the system's authenticated presentation and scanning lifecycle.
 // Never resize UIKit's context menus or intercept Bluetooth / other lists.
 const wifi = "CCUIWiFiModuleViewController";
 const menuClass = "CCUIMenuModuleViewController";
 const tapSelector = "_handleActionTapped:";
 const wifiDuration = 0.31;
 let openMenu = null;
 function animateWiFi(state,card,backdrop) {
 // Animate the presentation layers only. The real frame and touch
 // targets stay at their final geometry while scan results update.
 const start = state.tile.convertRect_toView_(state.tile.bounds(),state.plane);
 const end = card.frame();
 const timing = cls("CAMediaTimingFunction").functionWithName_("easeOut");
 function transition(view,key,from,to,duration) {
 if (!Number.isFinite(from) || !Number.isFinite(to) || from === to) return;
 const animation = cls("CABasicAnimation").animationWithKeyPath_(key);
 animation.setFromValue_(from);
 animation.setToValue_(to);
 animation.setTimingFunction_(timing);
 animation.setDuration_(duration);
 view.layer().addAnimation_forKey_(animation,"noglass."+key);
 }
 if (start[2] > 0 && start[3] > 0) {
 const scale = Math.max(0.25,Math.min(1,start[2]/end[2],start[3]/end[3]));
 transition(card,"position.x",start[0]+start[2]/2,end[0]+end[2]/2,wifiDuration);
 transition(card,"position.y",start[1]+start[3]/2,end[1]+end[3]/2,wifiDuration);
 transition(card,"transform.scale",scale,1,wifiDuration);
 }
 transition(card,"opacity",0,1,0.14);
 transition(backdrop,"opacity",0,1,0.24);
 }
 function wireSettingsRow(state,card) {
 if (!state.footer) return;
 // UIKit creates a separate CCUIMenuModuleItem for the pinned footer.
 // Give that control a direct target in addition to the press gesture.
 const type = cls("CCUIMenuModuleItemView");
 const pending = card.subviews().slice();
 // The footer is in the transform view. Check this level before going
 // into the scroll view, whose descendants grow with the network list.
 for (let i=0; i<pending.length && i<48; i++) {
 const view = pending[i];
 if (!is(view,type)) {
 if (!is(view,cls("UIScrollView"))) pending.push(...view.subviews());
 continue;
 }
 const item = view.menuItem();
 if (!item || item.isPlaceholder() || state.actions.has(item.identifier())) continue;
 if (item.title() !== state.footer.title()) continue;
 state.settingsRow = view;
 view.addTarget_action_forControlEvents_(state.menu,tapSelector,64);
 break;
 }
 }
 function endNetworkMenu() {
 const state = openMenu;
 openMenu = null;
 if (!state) return;
 for (const view of state.suppressed) view.setHidden_(false);
 if (state.plane && state.plane.superview()) state.plane.removeFromSuperview();
 }
 function wifiHost(ui) {
 const native = ui && ui.menuView();
 if (!is(native,cls("_UIContextMenuView"))) return null;
 let host = native.superview();
 for (let i=0; host && i<20; i++,host=host.superview()) {
 if (is(host,cls("_UIContextMenuContainerView"))) {
 const bounds = host.bounds();
 return bounds[2] >= 260 && bounds[3] >= 280 ? host : null;
 }
 }
 return null;
 }
 function hideWiFiTransition(state,ui) {
 // The preview and its backdrop can animate independently of the list.
 // Touch only views belonging to this presentation, never the source tile.
 for (const view of [ui.menuView(),ui.platterTransitionView(),ui.contentPlatterView(),ui.backgroundEffectView()]) {
 if (!view || view.isHidden() || view.isEqual_(state.host) ||
 !view.isDescendantOfView_(state.host) || state.tile.isDescendantOfView_(view)) continue;
 if (!state.suppressed.some(v => v.isEqual_(view))) {
 whenGone(view,"setHidden:",0);
 state.suppressed.push(view);
 }
 view.setHidden_(true);
 }
 }
 function populateWiFi(state) {
 const actions = (state.source.contextMenuItems() || []).filter(action =>
 is(action,cls("UIAction")) && !(action.attributes() & 2));
 // Keep the checked item first, as in 22G100. Use distinct identifiers
 // for every update so a stale touch cannot select a different network.
 actions.sort((a,b) => Number(b.state() === 1)-Number(a.state() === 1));
 const generation = ++state.generation;
 const bindings = new Map();
 const items = actions.map((action,i) => {
 const id = "noglass-wifi-" + generation + "-" + i;
 const item = cls("CCUIMenuModuleItem").alloc()
 .initWithTitle_identifier_image_handler_(action.title(),id,action.image(),null);
 item.setSelected_(action.state() === 1);
 bindings.set(id,action);
 return item;
 });
 state.menu.setMenuItems_(items);
 state.actions = bindings;
 const bounds = state.host.bounds();
 const width = Math.min(bounds[2]-32,state.menu.preferredExpandedContentWidth() || bounds[2]*0.81);
 const height = Math.min(bounds[3]-96,state.menu.preferredExpandedContentHeightWithWidth_(width));
 if (!(width > 0 && height > 0)) throw Error("menu geometry");
 state.menu.view().setFrame_([bounds[0]+(bounds[2]-width)/2,bounds[1]+(bounds[3]-height)/2,width,height]);
 state.menu.view().setNeedsLayout();
 }
 function showWiFi(state,ui,host) {
 const context = state.source.contentModuleContext();
 if (!context || !installed.has(menuClass+" "+tapSelector)) throw Error("module unavailable");
 const menu = cls(menuClass).alloc().initWithContentModuleContext_(context);
 if (!menu) throw Error("module unavailable");
 const plane = cls("UIControl").alloc().initWithFrame_(host.bounds());
 Object.assign(state,{menu,plane,host,generation:0});
 plane.setAutoresizingMask_(18);
 plane.setAccessibilityViewIsModal_(true);
 plane.addTarget_action_forControlEvents_(state.interaction,"dismissMenu",64);
 const backdrop = glassViewType.alloc().initWithEffect_(blur(ccDark));
 backdrop.setFrame_(plane.bounds());
 backdrop.setAutoresizingMask_(18);
 backdrop.setUserInteractionEnabled_(false);
 plane.insertSubview_atIndex_(backdrop,0);
 // Original CCUIWiFiModuleViewController.initWithContentModuleContext:
 // sets minimumMenuItems = 6, indentation = 2 and visibleMenuItems = 5.5.
 menu.setMinimumMenuItems_(6);
 menu.setIndentation_(2);
 menu.setVisibleMenuItems_(5.5);
 menu.setTitle_(state.source.call("_displayName") || "Wi-Fi");
 menu.setGlyphImage_(cls("UIImage").systemImageNamed_("wifi"));
 menu.setAlwaysExpanded_(true);
 const card = menu.view();
 if (!card) throw Error("module view unavailable");
 card.setOverrideUserInterfaceStyle_(2);
 card.setClipsToBounds_(true);
 card.layer().setCornerCurve_("continuous");
 card.layer().setCornerRadius_(menu.call("_expandedCornerRadius") || 32);
 plane.insertSubview_atIndex_(card,1);
 const model = state.source.contextMenu();
 const footer = model && model.call("_pinnedFooterElement");
 if (is(footer,cls("UIAction")) && !(footer.attributes() & 2)) {
 state.footer = footer;
 menu.setFooterButtonTitle_handler_(footer.title(),null);
 }
 populateWiFi(state);
 expandedMenu(menu);
 card.layoutIfNeeded();
 try { wireSettingsRow(state,card); }
 catch (e) { warn("Wi-Fi footer",e); }
 // Commit only after the new menu is fully built. Leave the original
 // visible if UIKit can't supply this particular presentation.
 if (openMenu !== state) return;
 hideWiFiTransition(state,ui);
 host.insertSubview_atIndex_(plane,host.subviews().length);
 whenGone(plane,"removeFromSuperview",0);
 state.refreshAfter = Date.now()+wifiDuration*1000;
 state.concealed = true;
 try { animateWiFi(state,card,backdrop); }
 catch (e) { warn("Wi-Fi animation",e); }
 if (pref("inspect")) log("noglass opened the Wi-Fi menu");
 }
 function presentWiFi(presentation,orig) {
 const state = openMenu;
 if (!state || state.presenting || !on("networks")) return orig();
 let ui;
 try {
 if (state.interaction.isEqual_(presentation.delegate())) {
 state.presenting = true;
 ui = presentation.uiController();
 const host = wifiHost(ui);
 if (host) showWiFi(state,ui,host);
 }
 } catch (e) {
 if (openMenu === state) endNetworkMenu();
 warn("Wi-Fi","using the system menu");
 }
 // Keep UIKit's registration, gestures and completion callbacks. Recheck
 // any views it unhid synchronously before the first frame is committed.
 orig();
 if (ui && state === openMenu) {
 try {
 if (state.concealed) hideWiFiTransition(state,ui);
 else {
 // A late attachment is safe only within this same present call.
 const host = wifiHost(ui);
 if (!host) throw Error("presentation unavailable");
 showWiFi(state,ui,host);
 }
 } catch (e) {
 if (openMenu === state) endNetworkMenu();
 warn("Wi-Fi transition","using the system menu");
 }
 }
 }
 function installNetworkMenus() {
 install(menuClass,tapSelector,(menu,orig,row) => {
 const state = openMenu;
 if (!state || !state.menu || !menu.isEqual_(state.menu)) return orig();
 const item = row && row.menuItem();
 if (!item || item.isPlaceholder() || state.selecting) return;
 const id = item.identifier();
 const settings = state.footer && !String(id).startsWith("noglass-wifi-") &&
 ((state.settingsRow && state.settingsRow.isEqual_(row)) || item.title() === state.footer.title());
 const action = settings ? state.footer : state.actions.get(id);
 if (!action || (action.attributes() & 3)) return;
 state.selecting = true;
 try {
 if (settings) {
 // Same module context and URL as 24A435's own pinned footer.
 const url = cls("NSURL").URLWithString_("prefs:root=WIFI");
 const context = state.source.contentModuleContext();
 if (context && url) {
 context.openURL_completionHandler_(url,null);
 traceOnce("Requested Wi-Fi settings");
 } else action.performWithSender_target_(row,null);
 } else action.performWithSender_target_(row,null);
 }
 finally { state.interaction.dismissMenu(); }
 });
 // In 24A435 willDisplay runs before the presentation even exists.
 // present runs after prepareToPresent has installed the menu hierarchy.
 install("_UIContextMenuPresentation","present",presentWiFi);
 install("CCUIControlTemplateView","contextMenuInteraction:willDisplayMenuForConfiguration:animator:",
 (view,orig,interaction) => {
 const source = on("networks") && interaction && view.contextMenuDelegate();
 if (is(source,cls(wifi))) {
 endNetworkMenu();
 openMenu = {source,interaction,tile:view,suppressed:[]};
 }
 orig();
 });
 install("CCUIControlTemplateView","contextMenuInteraction:willEndForConfiguration:animator:",
 (view,orig,interaction) => {
 if (openMenu && openMenu.interaction.isEqual_(interaction)) endNetworkMenu();
 orig();
 });
 install(wifi,"_updateWiFiMenuItems",(source,orig) => {
 orig();
 const state = openMenu;
 if (!state || !state.concealed || !source.isEqual_(state.source) || state.pending) return;
 state.pending = true;
 // Coalesce scan results without moving the card midway through opening.
 after(Math.max(0.08,(state.refreshAfter-Date.now())/1000),() => {
 if (state !== openMenu || state.selecting) return;
 state.pending = false;
 try { populateWiFi(state); }
 catch (e) { endNetworkMenu(); warn("Wi-Fi refresh","using the system menu"); }
 });
 });
 install(wifi,"didEndContextMenuPresentationForControlTemplateView:",(source,orig) => {
 if (openMenu && source.isEqual_(openMenu.source)) endNetworkMenu();
 orig();
 });
 }
 function installCC() {
 // Additional modules and the gallery can request their glass directly.
 // Preserve selected-state colors and the glyph/slider foreground.
 intercept(["ccui_applyGlass","ccui_applyGlassWithGrouping:","ccui_applyClearGlass",
 "ccui_applyGalleryGlass","ccui_applyGalleryGlassWithGrouping:",
 "ccui_applySubduedGlass","ccui_applySubduedGlassWithGrouping:"],"custom");
 install(tile,"_configureGlass",(view,orig) => {
 if (!on("tiles")) return orig();
 if (view.moduleProvidesOwnPlatter()) {
 panelIn(view,tileTag,false);
 return orig();
 }
 applyTile(view);
 });
 install(tile,"layoutSubviews",(view,orig) => {
 orig();
 if (on("tiles")) applyTile(view);
 });
 install(labeled,"layoutSubviews",(view,orig) => {
 orig();
 roundBackground(view);
 });
 for (const selector of ["viewWillLayoutSubviews","didTransitionToExpandedContentMode:"]) {
 install("CCUIMenuModuleViewController",selector,(controller,orig) => {
 orig();
 expandedMenu(controller);
 });
 }
 installNetworkMenus();
 install(module,"_applyTreatmentToContainerView:",(controller,orig,view) => {
 if (!on("custom") || !controller.contentModuleProvidesOwnPlatter()) return orig();
 platter(view);
 });
 install(module,"viewDidAppear:",(controller,orig) => {
 orig();
 applyModule(controller);
 });
 // The full-size media panel is a separate Swift view in 24A435.
 // Keep album art and the crossfade view above its native background.
 install(media,"layoutSubviews",(view,orig) => {
 orig();
 if (on("custom")) refreshPlayer(view);
 });
 install(crossfade,"transitionTo:",(imageView,orig,image) => {
 orig();
 if (!on("custom")) return;
 const bg = imageView.superview();
 if (is(bg,cls(media))) playerBackground(bg,image);
 });
 install(session,"layoutSubviews",(host,orig) => {
 orig();
 if (!on("custom")) return;
 const views = host.subviews();
 const bg = views.find(v => is(v,cls(media)));
 if (bg) playerBackground(bg);
 else {
 const panel = views.find(v => v.tag() === mediaTag);
 if (panel) panel.removeFromSuperview();
 }
 });
 install("UIView","mru_setGlassBackground",(view,orig) => {
 if (!on("custom") || updating) return orig();
 platter(view);
 });
 }
 const overlayRecipes = cls("NSMapTable").weakToStrongObjectsMapTable();
 function restoreOverlay(view) {
 const savedRecipe = overlayRecipes.objectForKey_(view);
 if (!savedRecipe) return;
 overlayRecipes.removeObjectForKey_(view);
 if (view.recipe() === 20) view.setRecipe_(savedRecipe.recipe);
 }
 function updateCC(root, visible) {
 let extra = root.subviews().find(view => view.tag() === overlayTag);
 const overlay = is(root,cls("CCUIOverlayBackgroundView"));
 const base = overlay && root.materialView();
 // Reuse a live material so its weighting follows the native pull gesture.
 if (is(base,cls("MTMaterialView")) && base.superview()) {
 if (visible && on("cc") && pref("dark")) {
 if (extra) extra.removeFromSuperview();
 const recipe = base.recipe();
 if (recipe !== 20) {
 overlayRecipes.setObject_forKey_({recipe},base);
 base.setRecipe_(20);
 }
 return;
 }
 restoreOverlay(base);
 }
 if (!visible || !on("cc")) {
 if (extra) extra.removeFromSuperview();
 return;
 }
 if (extra) return;
 // iPhone branch of +_controlCenterBackgroundRecipe in 22G100.
 extra = pref("dark") && material(20);
 if (!extra) extra = glassViewType.alloc().initWithEffect_(blur(pref("dark") ? 2 : 8));
 extra.setTag_(overlayTag);
 extra.setUserInteractionEnabled_(false);
 extra.setAutoresizingMask_(18);
 extra.setFrame_(root.bounds());
 const index = overlay ? root.subviews().length : 0;
 root.insertSubview_atIndex_(extra,index);
 whenGone(extra,"removeFromSuperview",0);
 }
 function refreshCC() {
 if (!on("tiles")) return;
 each(tile,applyTile);
 if (!on("custom")) return;
 each(media,refreshPlayer);
 each(labeled,roundBackground);
 // Match CCUISliderModuleViewController.containerViewsForPlatterTreatment.
 // The separate backgroundView must not get a second blur.
 each("CCUIBaseSliderView",slider => assign(slider.elasticContentView(),"custom",true));
 }
 let pending = false;
 install(cc,"setPresentationState:",(controller,orig,state) => {
 orig();
 if (controller.isViewLoaded()) updateCC(controller.overlayBackgroundView() || controller.view(),Number(state) !== 0);
 if (!state) endNetworkMenu();
 if (!state || pending || !active) return;
 pending = true;
 after(0.12,() => {
 pending = false;
 if (!active) return;
 installCC();
 refreshCC();
 report("cc");
 });
 });
 installCC();

 function refreshHome() {
 if (on("folders")) {
 for (const name of [pod,"SBHLibraryCategoryPodBackgroundView"])
 each(name,v => homePanel(v,podTag));
 each(categoryList,v => categoryPanel(v));
 each("SBFolderBackgroundView",v => assign(v,"folders",true));
 each("SBFolderIconImageView",view => stripGlass(view,"folders"));
 }
 if (on("dock")) {
 each("SBDockView",v => assign(v.backgroundView(),"dock",true));
 each("SBFloatingDockPlatterView",v => assign(v,"dock",true));
 }
 if (on("spotlight")) {
 each("SBHSearchPillView",searchPill);
 each(accessory,refreshAccessory);
 each(simpleSearch,v => assign(v,"spotlight",true));
 each("SBHSearchTextField",v => stripGlass(v,"spotlight"));
 }
 }
 install("SBHLibraryPodFolderView","didMoveToWindow",(view,orig) => {
 orig();
 if (active && view.window()) after(0.05,refreshHome);
 });

 function report(stage) {
 if (!pref("inspect")) return;
 const counts = {};
 for (const view of saved.keyEnumerator().allObjects()) {
 const entry = saved.objectForKey_(view);
 if (entry) counts[entry.key] = (counts[entry.key] || 0) + 1;
 }
 log("noglass 0.1 " + stage + " hooks=" + installed.size + " materials=" + JSON.stringify(counts));
 }
 const refreshKeyboard = installKeyboard18(install);
 function refresh() {
 refreshKeyboard(on("keyboard"));
 reconcile();
 if (!on("cc") || !pref("dark")) {
 for (const view of overlayRecipes.keyEnumerator().allObjects()) restoreOverlay(view);
 }
 if (!on("networks")) endNetworkMenu();
 for (const bg of replacedPods.keyEnumerator().allObjects()) {
 if (!on("folders") || !bg.superview()) restorePod(bg);
 }
 if (!on("custom")) {
 for (const button of roundButtons.keyEnumerator().allObjects()) {
 roundButtons.removeObjectForKey_(button);
 button.setUseTintedGlassAppearance_(true);
 }
 }
 refreshNotifications();
 restoreSkippedCover();
 refreshGlassHosts();
 function refreshPanel(view) {
 const key = panelKeys.get(view.tag());
 if (key) {
 if (!on(key) && view.superview()) view.removeFromSuperview();
 } else if (view.tag() === mediaTag) {
 if (!on("custom") && view.superview()) view.removeFromSuperview();
 } else if (view.tag() === overlayTag) {
 const host = view.superview();
 if (!host) return;
 view.removeFromSuperview();
 if (on("cc")) updateCC(host,true);
 } else if (on("system") && is(view,glassViewType) && isEffect(view.effect()) && !skipSystemGlass(view)) {
 assign(view,"system",false,"effect");
 }
 }
 each("UIVisualEffectView",refreshPanel);
 each("MTMaterialView",refreshPanel);
 if (!active) return;
 refreshHome();
 refreshCC();
 report("refresh");
 }
 onPrefs(refresh);
 onSwitch(enabled => { active = enabled; refresh(); });
 refresh();
 log("noglass 0.1 loaded, hooks=" + installed.size);
})();
