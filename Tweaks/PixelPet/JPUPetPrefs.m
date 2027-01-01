#import "JPUPetPrefs.h"
#import "JPUPetTypes.h"

NSNotificationName const JPUPetPrefsDidChangeNotification = @"com.jinsb.pixelpet.prefsDidChange";
NSNotificationName const JPUPetResetPositionNotification = @"com.jinsb.pixelpet.resetPosition";

static NSString *const kJPUPetSuiteName = @"com.34306.jinsb.pixelpet";

static NSString *const kKeyEnabled = @"enabled";
static NSString *const kKeyCharId = @"selectedCharacterId";
static NSString *const kKeyScale = @"scale";
static NSString *const kKeyOpacity = @"opacity";
static NSString *const kKeySnapToEdge = @"snapToEdge";
static NSString *const kKeyHideOnLock = @"hideOnLockScreen";
static NSString *const kKeySilentReaction = @"silentReaction";
static NSString *const kKeyHiddenDoubleTap = @"hiddenByDoubleTap";
static NSString *const kKeyPosX = @"posX";
static NSString *const kKeyPosY = @"posY";
static NSString *const kKeyHasPos = @"hasSavedPosition";

@interface JPUPetPrefs ()
@property (nonatomic, strong) NSUserDefaults *defaults;
@end

@implementation JPUPetPrefs

+ (instancetype)shared {
    static JPUPetPrefs *instance = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        instance = [[JPUPetPrefs alloc] init];
    });
    return instance;
}

- (instancetype)init {
    self = [super init];
    if (self) {
        _defaults = [[NSUserDefaults alloc] initWithSuiteName:kJPUPetSuiteName] ?: [NSUserDefaults standardUserDefaults];
        [self reload];
    }
    return self;
}

- (void)reload {
    NSDictionary *defaultsMap = @{
        kKeyEnabled: @YES,
        kKeyCharId: @"animal_cat",
        kKeyScale: @1.0,
        kKeyOpacity: @1.0,
        kKeySnapToEdge: @YES,
        kKeyHideOnLock: @NO,
        kKeySilentReaction: @YES,
        kKeyHiddenDoubleTap: @NO,
        kKeyHasPos: @NO,
    };
    [self.defaults registerDefaults:defaultsMap];

    self.enabled = [self.defaults boolForKey:kKeyEnabled];
    self.selectedCharacterId = [self.defaults stringForKey:kKeyCharId] ?: @"animal_cat";
    self.scale = MAX(0.75, MIN(2.0, [self.defaults doubleForKey:kKeyScale]));
    self.opacity = MAX(0.30, MIN(1.0, [self.defaults doubleForKey:kKeyOpacity]));
    self.snapToEdge = [self.defaults boolForKey:kKeySnapToEdge];
    self.hideOnLockScreen = [self.defaults boolForKey:kKeyHideOnLock];
    self.silentReaction = [self.defaults boolForKey:kKeySilentReaction];
    self.hiddenByDoubleTap = [self.defaults boolForKey:kKeyHiddenDoubleTap];
    self.hasSavedPosition = [self.defaults boolForKey:kKeyHasPos];
    self.lastCenter = CGPointMake([self.defaults doubleForKey:kKeyPosX],
                                  [self.defaults doubleForKey:kKeyPosY]);
}

- (void)save {
    [self.defaults setBool:self.enabled forKey:kKeyEnabled];
    [self.defaults setObject:(self.selectedCharacterId ?: @"animal_cat") forKey:kKeyCharId];
    [self.defaults setDouble:MAX(0.75, MIN(2.0, self.scale)) forKey:kKeyScale];
    [self.defaults setDouble:MAX(0.30, MIN(1.0, self.opacity)) forKey:kKeyOpacity];
    [self.defaults setBool:self.snapToEdge forKey:kKeySnapToEdge];
    [self.defaults setBool:self.hideOnLockScreen forKey:kKeyHideOnLock];
    [self.defaults setBool:self.silentReaction forKey:kKeySilentReaction];
    [self.defaults setBool:self.hiddenByDoubleTap forKey:kKeyHiddenDoubleTap];
    [self.defaults setBool:self.hasSavedPosition forKey:kKeyHasPos];
    [self.defaults setDouble:self.lastCenter.x forKey:kKeyPosX];
    [self.defaults setDouble:self.lastCenter.y forKey:kKeyPosY];
    [self.defaults synchronize];

    [[NSNotificationCenter defaultCenter] postNotificationName:JPUPetPrefsDidChangeNotification object:self];
}

- (void)resetPosition {
    self.hasSavedPosition = NO;
    self.hiddenByDoubleTap = NO;
    self.lastCenter = CGPointZero;
    [self save];
    [[NSNotificationCenter defaultCenter] postNotificationName:JPUPetResetPositionNotification object:self];
}

@end
