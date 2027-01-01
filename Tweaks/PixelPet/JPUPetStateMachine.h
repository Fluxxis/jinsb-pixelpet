#import <Foundation/Foundation.h>
#import "JPUPetTypes.h"

NS_ASSUME_NONNULL_BEGIN

@interface JPUPetStateMachine : NSObject

@property (nonatomic, assign) BOOL isDragging;
@property (nonatomic, assign) BOOL isTapActive;
@property (nonatomic, assign) BOOL isNotifyActive;
@property (nonatomic, assign) BOOL isSilentMode;
@property (nonatomic, assign) BOOL silentReactionEnabled;
@property (nonatomic, assign) BOOL isMusicPlaying;
@property (nonatomic, assign) BOOL isCharging;
@property (nonatomic, assign) BOOL isLowBattery;
@property (nonatomic, assign) BOOL isNightTime;
@property (nonatomic, assign) BOOL isWandering;

- (JPUPetState)resolvedState;

@end

NS_ASSUME_NONNULL_END
