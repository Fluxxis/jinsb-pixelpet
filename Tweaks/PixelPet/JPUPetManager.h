#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@interface JPUPetManager : NSObject

+ (instancetype)shared;
- (void)start;
- (void)stop;
- (void)setScreenLocked:(BOOL)locked;
- (void)handleIncomingNotification;

@end

NS_ASSUME_NONNULL_END
