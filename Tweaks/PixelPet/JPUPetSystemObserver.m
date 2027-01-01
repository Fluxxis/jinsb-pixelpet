#import "JPUPetSystemObserver.h"
#import <UIKit/UIKit.h>
#import <notify.h>
#import <dlfcn.h>

typedef void (*MRRegisterFn)(dispatch_queue_t queue);
typedef void (*MRGetIsPlayingFn)(dispatch_queue_t queue, void (^completion)(Boolean isPlaying));

@interface JPUPetSystemObserver ()
@property (nonatomic, assign) int ringerToken;
@property (nonatomic, assign) int lockToken;
@property (nonatomic, strong, nullable) NSTimer *nightTimer;
@property (nonatomic, strong, nullable) NSTimer *musicPollTimer;
@property (nonatomic, assign) NSTimeInterval lastNotifyTimestamp;
@property (nonatomic, assign) MRGetIsPlayingFn mrGetIsPlaying;
@property (nonatomic, assign) BOOL observing;
@end

@implementation JPUPetSystemObserver

- (instancetype)init {
    self = [super init];
    if (self) {
        _ringerToken = NOTIFY_TOKEN_INVALID;
        _lockToken = NOTIFY_TOKEN_INVALID;
    }
    return self;
}

- (void)dealloc {
    [self stopObserving];
}

- (void)startObserving {
    if (self.observing) return;
    self.observing = YES;

    // 1. Battery & charging
    [UIDevice currentDevice].batteryMonitoringEnabled = YES;
    NSNotificationCenter *nc = [NSNotificationCenter defaultCenter];
    [nc addObserver:self selector:@selector(handleBatteryChange) name:UIDeviceBatteryStateDidChangeNotification object:nil];
    [nc addObserver:self selector:@selector(handleBatteryChange) name:UIDeviceBatteryLevelDidChangeNotification object:nil];
    [self handleBatteryChange];

    // 2. Volume changes (mapped to brief notify bounce)
    [nc addObserver:self
           selector:@selector(handleVolumeChange)
               name:@"AVSystemController_SystemVolumeDidChangeNotification"
             object:nil];

    // 3. Silent mode via notifyd
    __weak typeof(self) weakSelf = self;
    notify_register_dispatch("com.apple.springboard.ringerstate",
                             &_ringerToken,
                             dispatch_get_main_queue(),
                             ^(int token) {
        uint64_t state = 1;
        notify_get_state(token, &state);
        // On iOS, ringerstate == 0 typically means silent / muted
        [weakSelf.delegate petObserverDidUpdateSilentMode:(state == 0)];
    });
    if (_ringerToken != NOTIFY_TOKEN_INVALID) {
        uint64_t initial = 1;
        notify_get_state(_ringerToken, &initial);
        [self.delegate petObserverDidUpdateSilentMode:(initial == 0)];
    }

    // Fallback: query SpringBoard ringerControl (_accessibilityIsRingerMuted) on iOS 27
    @try {
        id app = [UIApplication sharedApplication];
        SEL rcSel = NSSelectorFromString(@"ringerControl");
        if ([app respondsToSelector:rcSel]) {
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Warc-performSelector-leaks"
            id rc = [app performSelector:rcSel];
            SEL mutedSel = NSSelectorFromString(@"_accessibilityIsRingerMuted");
            if (rc && [rc respondsToSelector:mutedSel]) {
                BOOL muted = ((BOOL (*)(id, SEL))[rc methodForSelector:mutedSel])(rc, mutedSel);
                [self.delegate petObserverDidUpdateSilentMode:muted];
            }
#pragma clang diagnostic pop
        }
    } @catch (NSException *ignored) {}

    // 4. Music / NowPlaying via MediaRemote (safely dynamically loaded)
    [self setupMediaRemote];

    // 5. Night check every 5 minutes
    [self checkNightTime];
    self.nightTimer = [NSTimer scheduledTimerWithTimeInterval:300.0
                                                       target:self
                                                     selector:@selector(checkNightTime)
                                                     userInfo:nil
                                                      repeats:YES];
}

- (void)stopObserving {
    if (!self.observing) return;
    self.observing = NO;

    [[NSNotificationCenter defaultCenter] removeObserver:self];
    [self.nightTimer invalidate];
    self.nightTimer = nil;
    [self.musicPollTimer invalidate];
    self.musicPollTimer = nil;

    if (self.ringerToken != NOTIFY_TOKEN_INVALID) {
        notify_cancel(self.ringerToken);
        self.ringerToken = NOTIFY_TOKEN_INVALID;
    }
    if (self.lockToken != NOTIFY_TOKEN_INVALID) {
        notify_cancel(self.lockToken);
        self.lockToken = NOTIFY_TOKEN_INVALID;
    }
}

- (void)handleBatteryChange {
    UIDevice *dev = [UIDevice currentDevice];
    BOOL charging = (dev.batteryState == UIDeviceBatteryStateCharging || dev.batteryState == UIDeviceBatteryStateFull);
    float level = dev.batteryLevel;
    BOOL low = (!charging && level >= 0.0f && level <= 0.20f);
    [self.delegate petObserverDidUpdateBatteryCharging:charging lowBattery:low];
}

- (void)handleVolumeChange {
    [self triggerExternalNotificationEvent];
}

- (void)triggerExternalNotificationEvent {
    NSTimeInterval now = [NSDate date].timeIntervalSince1970;
    if (now - self.lastNotifyTimestamp < 2.2) {
        return; // debounce bursts
    }
    self.lastNotifyTimestamp = now;
    [self.delegate petObserverDidReceiveNotifyEvent];
}

- (void)setupMediaRemote {
    void *handle = dlopen("/System/Library/PrivateFrameworks/MediaRemote.framework/MediaRemote", RTLD_LAZY);
    if (!handle) return;

    MRRegisterFn registerFn = (MRRegisterFn)dlsym(handle, "MRMediaRemoteRegisterForNowPlayingNotifications");
    self.mrGetIsPlaying = (MRGetIsPlayingFn)dlsym(handle, "MRMediaRemoteGetNowPlayingApplicationIsPlaying");
    if (registerFn) {
        registerFn(dispatch_get_main_queue());
    }
    if (self.mrGetIsPlaying) {
        [[NSNotificationCenter defaultCenter] addObserver:self
                                                 selector:@selector(pollMusicState)
                                                     name:@"kMRMediaRemoteNowPlayingApplicationIsPlayingDidChangeNotification"
                                                   object:nil];
        [self pollMusicState];
        self.musicPollTimer = [NSTimer scheduledTimerWithTimeInterval:6.0
                                                               target:self
                                                             selector:@selector(pollMusicState)
                                                             userInfo:nil
                                                              repeats:YES];
    }
}

- (void)pollMusicState {
    if (!self.mrGetIsPlaying) return;
    __weak typeof(self) weakSelf = self;
    self.mrGetIsPlaying(dispatch_get_main_queue(), ^(Boolean isPlaying) {
        [weakSelf.delegate petObserverDidUpdateMusicPlaying:(isPlaying != 0)];
    });
}

- (void)checkNightTime {
    NSInteger hour = [[NSCalendar currentCalendar] component:NSCalendarUnitHour fromDate:[NSDate date]];
    BOOL isNight = (hour >= 0 && hour < 7);
    [self.delegate petObserverDidUpdateNightTime:isNight];
}

@end
