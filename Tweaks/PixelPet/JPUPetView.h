#import <UIKit/UIKit.h>
#import "JPUPetTypes.h"

NS_ASSUME_NONNULL_BEGIN

@interface JPUPetView : UIView

@property (nonatomic, assign, readonly) JPUPetState currentState;

- (void)configureWithCharacterId:(NSString *)characterId scale:(CGFloat)scale;
- (void)applyState:(JPUPetState)state paused:(BOOL)paused;
- (void)setFacingLeft:(BOOL)facingLeft;
- (void)updateDragVelocityX:(CGFloat)velocityX;

@end

NS_ASSUME_NONNULL_END
