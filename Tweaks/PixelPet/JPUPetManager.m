#import "JPUPetManager.h"
#import "JPUPetPrefs.h"
#import "JPUPetWindow.h"
#import "JPUPetView.h"
#import "JPUPetStateMachine.h"
#import "JPUPetSystemObserver.h"
#import "JPUPetTypes.h"
#import <UIKit/UIKit.h>

@interface JPUPetManager () <JPUPetSystemObserverDelegate>
@property (nonatomic, strong, nullable) JPUPetWindow *window;
@property (nonatomic, strong, nullable) JPUPetView *petView;
@property (nonatomic, strong) JPUPetStateMachine *stateMachine;
@property (nonatomic, strong) JPUPetSystemObserver *observer;
@property (nonatomic, strong, nullable) NSTimer *wanderTimer;
@property (nonatomic, assign) BOOL screenLocked;
@property (nonatomic, assign) BOOL started;
@end

@implementation JPUPetManager

+ (instancetype)shared {
    static JPUPetManager *instance = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        instance = [[JPUPetManager alloc] init];
    });
    return instance;
}

- (instancetype)init {
    self = [super init];
    if (self) {
        _stateMachine = [[JPUPetStateMachine alloc] init];
        _observer = [[JPUPetSystemObserver alloc] init];
        _observer.delegate = self;
    }
    return self;
}

- (void)start {
    if (self.started) return;
    self.started = YES;

    dispatch_async(dispatch_get_main_queue(), ^{
        [[NSNotificationCenter defaultCenter] addObserver:self
                                                 selector:@selector(applyPrefs)
                                                     name:JPUPetPrefsDidChangeNotification
                                                   object:nil];
        [[NSNotificationCenter defaultCenter] addObserver:self
                                                 selector:@selector(resetPosition)
                                                     name:JPUPetResetPositionNotification
                                                   object:nil];
        [self ensureOverlayCreated];
        [self.observer startObserving];
        [self applyPrefs];
        [self scheduleWanderTimer];
    });
}

- (void)stop {
    if (!self.started) return;
    self.started = NO;

    [self.observer stopObserving];
    [self.wanderTimer invalidate];
    self.wanderTimer = nil;
    [[NSNotificationCenter defaultCenter] removeObserver:self];

    self.window.hidden = YES;
    self.window = nil;
    self.petView = nil;
}

- (void)setScreenLocked:(BOOL)locked {
    _screenLocked = locked;
    dispatch_async(dispatch_get_main_queue(), ^{
        [self updateVisibilityAndAnimation];
    });
}

- (void)handleIncomingNotification {
    [self.observer triggerExternalNotificationEvent];
}

- (void)ensureOverlayCreated {
    if (self.window) return;

    CGRect bounds = [UIScreen mainScreen].bounds;
    self.window = [[JPUPetWindow alloc] initWithFrame:bounds];
    self.petView = [[JPUPetView alloc] initWithFrame:CGRectMake(0, 0, 56, 94)];
    self.window.interactivePetView = self.petView;
    [self.window.rootViewController.view addSubview:self.petView];

    UITapGestureRecognizer *doubleTap = [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(handleDoubleTap)];
    doubleTap.numberOfTapsRequired = 2;
    [self.petView addGestureRecognizer:doubleTap];

    UITapGestureRecognizer *singleTap = [[UITapGestureRecognizer alloc] initWithTarget:self action:@selector(handleSingleTap)];
    singleTap.numberOfTapsRequired = 1;
    [singleTap requireGestureRecognizerToFail:doubleTap];
    [self.petView addGestureRecognizer:singleTap];

    UIPanGestureRecognizer *pan = [[UIPanGestureRecognizer alloc] initWithTarget:self action:@selector(handlePan:)];
    [self.petView addGestureRecognizer:pan];

    [self.window setHidden:NO];
}

- (void)applyPrefs {
    JPUPetPrefs *prefs = [JPUPetPrefs shared];
    self.stateMachine.silentReactionEnabled = prefs.silentReaction;

    [self.petView configureWithCharacterId:prefs.selectedCharacterId scale:prefs.scale];
    self.petView.alpha = prefs.opacity;

    if (prefs.hasSavedPosition) {
        self.petView.center = [self clampedCenter:prefs.lastCenter];
    } else {
        [self resetPosition];
    }

    [self updateVisibilityAndAnimation];
}

- (void)resetPosition {
    if (!self.window || !self.petView) return;
    UIEdgeInsets safe = self.window.safeAreaInsets;
    CGRect bounds = self.window.bounds;
    CGFloat x = bounds.size.width - self.petView.bounds.size.width * 0.5 - safe.right - 12.0;
    CGFloat y = safe.top + self.petView.bounds.size.height * 0.5 + 88.0;
    self.petView.center = CGPointMake(x, y);
    [self updateVisibilityAndAnimation];
}

- (void)updateVisibilityAndAnimation {
    JPUPetPrefs *prefs = [JPUPetPrefs shared];
    BOOL shouldHide = !prefs.enabled || prefs.hiddenByDoubleTap || (prefs.hideOnLockScreen && self.screenLocked);
    self.window.hidden = shouldHide;
    self.petView.hidden = shouldHide;

    if (shouldHide) {
        return;
    }

    JPUPetState state = [self.stateMachine resolvedState];
    [self.petView applyState:state paused:self.screenLocked];
}

- (CGPoint)clampedCenter:(CGPoint)point {
    UIEdgeInsets safe = self.window.safeAreaInsets;
    CGRect bounds = self.window.bounds;
    CGFloat hw = self.petView.bounds.size.width * 0.5;
    CGFloat hh = self.petView.bounds.size.height * 0.5;
    CGFloat minX = safe.left + hw + 4.0;
    CGFloat maxX = bounds.size.width - safe.right - hw - 4.0;
    CGFloat minY = safe.top + hh + 4.0;
    CGFloat maxY = bounds.size.height - safe.bottom - hh - 4.0;
    return CGPointMake(MAX(minX, MIN(maxX, point.x)),
                       MAX(minY, MIN(maxY, point.y)));
}

#pragma mark - Gestures

- (void)handleSingleTap {
    UIImpactFeedbackGenerator *gen = [[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleLight];
    [gen impactOccurred];

    self.stateMachine.isTapActive = YES;
    [self updateVisibilityAndAnimation];

    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(0.75 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        self.stateMachine.isTapActive = NO;
        [self updateVisibilityAndAnimation];
    });
}

- (void)handleDoubleTap {
    JPUPetPrefs *prefs = [JPUPetPrefs shared];
    prefs.hiddenByDoubleTap = !prefs.hiddenByDoubleTap;
    [prefs save];
}

- (void)handlePan:(UIPanGestureRecognizer *)pan {
    UIView *container = self.window.rootViewController.view;
    if (pan.state == UIGestureRecognizerStateBegan) {
        self.stateMachine.isDragging = YES;
        [self updateVisibilityAndAnimation];
    } else if (pan.state == UIGestureRecognizerStateChanged) {
        CGPoint translation = [pan translationInView:container];
        CGPoint next = CGPointMake(self.petView.center.x + translation.x,
                                   self.petView.center.y + translation.y);
        self.petView.center = [self clampedCenter:next];
        [pan setTranslation:CGPointZero inView:container];

        CGPoint velocity = [pan velocityInView:container];
        [self.petView updateDragVelocityX:velocity.x];
    } else if (pan.state == UIGestureRecognizerStateEnded ||
               pan.state == UIGestureRecognizerStateCancelled ||
               pan.state == UIGestureRecognizerStateFailed) {
        self.stateMachine.isDragging = NO;
        CGPoint velocity = [pan velocityInView:container];
        // Project throw target across the screen when flicked hard
        CGFloat speed = hypot(velocity.x, velocity.y);
        CGFloat throwFactor = (speed > 350.0) ? 0.34 : 0.08;
        CGPoint projected = CGPointMake(self.petView.center.x + velocity.x * throwFactor,
                                        self.petView.center.y + velocity.y * throwFactor);
        CGPoint target = [self clampedCenter:projected];
        JPUPetPrefs *prefs = [JPUPetPrefs shared];

        if (prefs.snapToEdge) {
            UIEdgeInsets safe = self.window.safeAreaInsets;
            CGFloat midX = self.window.bounds.size.width * 0.5;
            CGFloat hw = self.petView.bounds.size.width * 0.5;
            target.x = (target.x < midX)
                ? (safe.left + hw + 6.0)
                : (self.window.bounds.size.width - safe.right - hw - 6.0);
        }

        target = [self clampedCenter:target];
        prefs.hasSavedPosition = YES;
        prefs.lastCenter = target;
        [prefs save];

        NSTimeInterval duration = MIN(0.65, MAX(0.30, speed / 2600.0));
        [UIView animateWithDuration:duration
                              delay:0
             usingSpringWithDamping:0.68
              initialSpringVelocity:MIN(2.5, speed / 600.0)
                            options:UIViewAnimationOptionBeginFromCurrentState
                         animations:^{
            self.petView.center = target;
            [self.petView updateDragVelocityX:0];
        } completion:^(BOOL finished) {
            [self updateVisibilityAndAnimation];
        }];
    }
}

#pragma mark - Wander Timer

- (void)scheduleWanderTimer {
    [self.wanderTimer invalidate];
    self.wanderTimer = [NSTimer scheduledTimerWithTimeInterval:22.0
                                                        target:self
                                                      selector:@selector(performWanderStep)
                                                      userInfo:nil
                                                       repeats:YES];
}

- (void)performWanderStep {
    if (self.screenLocked || self.window.hidden) return;
    if ([self.stateMachine resolvedState] != JPUPetStateIdle) return;

    self.stateMachine.isWandering = YES;
    [self updateVisibilityAndAnimation];

    CGFloat dx = ((arc4random_uniform(2) == 0) ? -1.0 : 1.0) * (18.0 + arc4random_uniform(24));
    CGPoint target = [self clampedCenter:CGPointMake(self.petView.center.x + dx, self.petView.center.y)];
    [self.petView setFacingLeft:(target.x < self.petView.center.x)];

    [UIView animateWithDuration:1.4 animations:^{
        self.petView.center = target;
    } completion:^(BOOL finished) {
        self.stateMachine.isWandering = NO;
        [self updateVisibilityAndAnimation];
    }];
}

#pragma mark - JPUPetSystemObserverDelegate

- (void)petObserverDidUpdateBatteryCharging:(BOOL)charging lowBattery:(BOOL)lowBattery {
    self.stateMachine.isCharging = charging;
    self.stateMachine.isLowBattery = lowBattery;
    [self updateVisibilityAndAnimation];
}

- (void)petObserverDidUpdateSilentMode:(BOOL)silent {
    self.stateMachine.isSilentMode = silent;
    [self updateVisibilityAndAnimation];
}

- (void)petObserverDidUpdateMusicPlaying:(BOOL)playing {
    self.stateMachine.isMusicPlaying = playing;
    [self updateVisibilityAndAnimation];
}

- (void)petObserverDidUpdateNightTime:(BOOL)isNight {
    self.stateMachine.isNightTime = isNight;
    [self updateVisibilityAndAnimation];
}

- (void)petObserverDidReceiveNotifyEvent {
    self.stateMachine.isNotifyActive = YES;
    [self updateVisibilityAndAnimation];

    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, (int64_t)(1.4 * NSEC_PER_SEC)), dispatch_get_main_queue(), ^{
        self.stateMachine.isNotifyActive = NO;
        [self updateVisibilityAndAnimation];
    });
}

@end
