#import <Foundation/Foundation.h>

typedef NS_ENUM(NSInteger, JPUPetState) {
    JPUPetStateIdle = 0,
    JPUPetStateWalk,
    JPUPetStateSleep,
    JPUPetStateLowBattery,
    JPUPetStateCharge,
    JPUPetStateMusic,
    JPUPetStateSilentPout,
    JPUPetStateNotify,
    JPUPetStateTap,
    JPUPetStateDragging
};

NS_ASSUME_NONNULL_BEGIN

static inline NSString *JPUPetStateKey(JPUPetState state) {
    switch (state) {
        case JPUPetStateIdle: return @"idle";
        case JPUPetStateWalk: return @"walk";
        case JPUPetStateSleep: return @"sleep";
        case JPUPetStateLowBattery: return @"low_battery";
        case JPUPetStateCharge: return @"charge";
        case JPUPetStateMusic: return @"music";
        case JPUPetStateSilentPout: return @"silent_pout";
        case JPUPetStateNotify: return @"notify";
        case JPUPetStateTap: return @"tap";
        case JPUPetStateDragging: return @"drag";
    }
    return @"idle";
}

extern NSNotificationName const JPUPetPrefsDidChangeNotification;
extern NSNotificationName const JPUPetResetPositionNotification;

NS_ASSUME_NONNULL_END
