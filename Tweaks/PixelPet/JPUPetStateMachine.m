#import "JPUPetStateMachine.h"

@implementation JPUPetStateMachine

- (instancetype)init {
    self = [super init];
    if (self) {
        _silentReactionEnabled = YES;
    }
    return self;
}

- (JPUPetState)resolvedState {
    if (self.isDragging) return JPUPetStateDragging;
    if (self.isTapActive) return JPUPetStateTap;
    if (self.isNotifyActive) return JPUPetStateNotify;
    if (self.isSilentMode && self.silentReactionEnabled) return JPUPetStateSilentPout;
    if (self.isMusicPlaying) return JPUPetStateMusic;
    if (self.isCharging) return JPUPetStateCharge;
    if (self.isLowBattery) return JPUPetStateLowBattery;
    if (self.isNightTime) return JPUPetStateSleep;
    if (self.isWandering) return JPUPetStateWalk;
    return JPUPetStateIdle;
}

@end
