#import "JPUPetWindow.h"

@implementation JPUPetWindow

- (instancetype)initWithFrame:(CGRect)frame {
    self = [super initWithFrame:frame];
    if (self) {
        self.backgroundColor = [UIColor clearColor];
        self.opaque = NO;
        self.windowLevel = UIWindowLevelAlert + 50.0;
        self.rootViewController = [[UIViewController alloc] init];
        self.rootViewController.view.backgroundColor = [UIColor clearColor];
        self.rootViewController.view.userInteractionEnabled = YES;
    }
    return self;
}

- (UIView *)hitTest:(CGPoint)point withEvent:(UIEvent *)event {
    UIView *pet = self.interactivePetView;
    if (!pet || pet.hidden || pet.alpha < 0.05) {
        return nil;
    }
    CGPoint petPoint = [self convertPoint:point toView:pet];
    if ([pet pointInside:petPoint withEvent:event]) {
        return [pet hitTest:petPoint withEvent:event];
    }
    return nil;
}

@end
