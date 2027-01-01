#import "JPUPetView.h"
#import "JPUPetAnimator.h"
#import "JPUPetCatalog.h"
#import <QuartzCore/QuartzCore.h>

@interface JPUPetView ()
@property (nonatomic, strong) UIImageView *bodyView;
@property (nonatomic, strong) UIImageView *fxView;
@property (nonatomic, copy) NSString *characterId;
@property (nonatomic, assign, readwrite) JPUPetState currentState;
@property (nonatomic, assign) BOOL facingLeft;
@end

@implementation JPUPetView

- (instancetype)initWithFrame:(CGRect)frame {
    self = [super initWithFrame:frame];
    if (self) {
        self.backgroundColor = [UIColor clearColor];
        self.userInteractionEnabled = YES;

        _bodyView = [[UIImageView alloc] initWithFrame:self.bounds];
        _bodyView.contentMode = UIViewContentModeScaleAspectFit;
        _bodyView.layer.magnificationFilter = kCAFilterNearest;
        _bodyView.layer.minificationFilter = kCAFilterNearest;
        _bodyView.userInteractionEnabled = NO;
        [self addSubview:_bodyView];

        _fxView = [[UIImageView alloc] initWithFrame:CGRectZero];
        _fxView.contentMode = UIViewContentModeScaleAspectFit;
        _fxView.layer.magnificationFilter = kCAFilterNearest;
        _fxView.layer.minificationFilter = kCAFilterNearest;
        _fxView.hidden = YES;
        _fxView.userInteractionEnabled = NO;
        [self addSubview:_fxView];
    }
    return self;
}

- (void)layoutSubviews {
    [super layoutSubviews];
    CGFloat fxW = MAX(28.0, MIN(44.0, self.bounds.size.width * 0.68));
    CGFloat fxH = round(fxW * 0.75);
    CGFloat topPad = fxH + 2.0;
    self.bodyView.frame = CGRectMake(0, topPad, self.bounds.size.width, MAX(20, self.bounds.size.height - topPad));
    CGFloat fxX = MAX(0.0, round((self.bounds.size.width - fxW) * 0.5) + 4.0);
    self.fxView.frame = CGRectMake(fxX, 0, fxW, fxH);
}

- (void)configureWithCharacterId:(NSString *)characterId scale:(CGFloat)scale {
    self.characterId = characterId ?: [[JPUPetCatalog shared] defaultCharacterId];
    JPUPetCharacter *meta = [[JPUPetCatalog shared] characterWithId:self.characterId];
    CGFloat ratio = meta ? meta.aspectRatio : 0.6;
    CGFloat targetHeight = 82.0 * MAX(0.75, MIN(2.0, scale));
    CGFloat targetWidth = MAX(48.0, round(targetHeight * ratio));
    CGFloat fxW = MAX(28.0, MIN(44.0, targetWidth * 0.68));
    CGFloat topPad = round(fxW * 0.75) + 2.0;

    CGRect bounds = CGRectMake(0, 0, targetWidth, targetHeight + topPad);
    CGPoint center = self.center;
    self.bounds = bounds;
    if (!CGPointEqualToPoint(center, CGPointZero)) {
        self.center = center;
    }

    UIImage *overrideImg = [[JPUPetCatalog shared] overrideImageForCharacterId:self.characterId
                                                                      stateKey:JPUPetStateKey(self.currentState)];
    UIImage *baseImg = [[JPUPetCatalog shared] baseImageForCharacterId:self.characterId];
    self.bodyView.image = overrideImg ?: baseImg;
    [self setNeedsLayout];
}

- (void)applyState:(JPUPetState)state paused:(BOOL)paused {
    self.currentState = state;

    UIImage *overrideImg = [[JPUPetCatalog shared] overrideImageForCharacterId:self.characterId
                                                                      stateKey:JPUPetStateKey(state)];
    UIImage *baseImg = [[JPUPetCatalog shared] baseImageForCharacterId:self.characterId];
    self.bodyView.image = overrideImg ?: baseImg;

    NSString *fxName = [JPUPetAnimator fxIconNameForState:state];
    if (fxName) {
        self.fxView.image = [[JPUPetCatalog shared] fxImageNamed:fxName];
        self.fxView.hidden = (self.fxView.image == nil);
    } else {
        self.fxView.hidden = YES;
        self.fxView.image = nil;
    }

    [JPUPetAnimator applyAnimationForState:state
                               toBodyLayer:self.bodyView.layer
                                   fxLayer:self.fxView.layer
                                    paused:paused];
}

- (void)setFacingLeft:(BOOL)facingLeft {
    _facingLeft = facingLeft;
    self.transform = facingLeft ? CGAffineTransformMakeScale(-1.0, 1.0) : CGAffineTransformIdentity;
    // Keep FX bubble readable (not mirrored)
    self.fxView.transform = facingLeft ? CGAffineTransformMakeScale(-1.0, 1.0) : CGAffineTransformIdentity;
}

- (void)updateDragVelocityX:(CGFloat)velocityX {
    [JPUPetAnimator updateDragTiltForVelocityX:velocityX onLayer:self.bodyView.layer];
}

@end
