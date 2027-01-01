#import <UIKit/UIKit.h>
#import "JPUPetTypes.h"

NS_ASSUME_NONNULL_BEGIN

@interface JPUPetAnimator : NSObject
+ (void)applyAnimationForState:(JPUPetState)state
                   toBodyLayer:(CALayer *)bodyLayer
                       fxLayer:(CALayer *)fxLayer
                        paused:(BOOL)paused;
+ (nullable NSString *)fxIconNameForState:(JPUPetState)state;
+ (void)updateDragTiltForVelocityX:(CGFloat)velocityX onLayer:(CALayer *)bodyLayer;
@end

NS_ASSUME_NONNULL_END
