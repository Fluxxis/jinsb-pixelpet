#import "JPUPetAnimator.h"
#import <QuartzCore/QuartzCore.h>

static NSString *const kJPUBodyAnimKey = @"com.jinsb.pixelpet.bodyAnim";
static NSString *const kJPUFxAnimKey = @"com.jinsb.pixelpet.fxAnim";

@implementation JPUPetAnimator

+ (nullable NSString *)fxIconNameForState:(JPUPetState)state {
    switch (state) {
        case JPUPetStateDragging: return @"fx_dizzy";
        case JPUPetStateSleep: return @"fx_zzz";
        case JPUPetStateCharge: return @"fx_bolt";
        case JPUPetStateLowBattery: return @"fx_lowbat";
        case JPUPetStateMusic: return @"fx_note";
        case JPUPetStateSilentPout: return @"fx_mute_bubble";
        case JPUPetStateNotify: return @"fx_alert";
        case JPUPetStateTap: return @"fx_heart";
        default: return nil;
    }
}

+ (void)updateDragTiltForVelocityX:(CGFloat)velocityX onLayer:(CALayer *)bodyLayer {
    CGFloat maxAngle = 0.24; // ~14 deg
    CGFloat angle = MAX(-maxAngle, MIN(maxAngle, velocityX / 1400.0));
    [CATransaction begin];
    [CATransaction setDisableActions:YES];
    bodyLayer.transform = CATransform3DMakeRotation(angle, 0, 0, 1);
    [CATransaction commit];
}

+ (void)applyAnimationForState:(JPUPetState)state
                   toBodyLayer:(CALayer *)bodyLayer
                       fxLayer:(CALayer *)fxLayer
                        paused:(BOOL)paused {
    [bodyLayer removeAnimationForKey:kJPUBodyAnimKey];
    [fxLayer removeAnimationForKey:kJPUFxAnimKey];
    bodyLayer.transform = CATransform3DIdentity;
    bodyLayer.opacity = 1.0f;

    if (paused) {
        return;
    }

    switch (state) {
        case JPUPetStateIdle: {
            CABasicAnimation *breath = [CABasicAnimation animationWithKeyPath:@"transform.scale.y"];
            breath.fromValue = @(0.975);
            breath.toValue = @(1.025);
            breath.duration = 1.45;
            breath.autoreverses = YES;
            breath.repeatCount = HUGE_VALF;
            breath.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseInEaseOut];
            [bodyLayer addAnimation:breath forKey:kJPUBodyAnimKey];
            break;
        }
        case JPUPetStateWalk: {
            CAKeyframeAnimation *hop = [CAKeyframeAnimation animationWithKeyPath:@"transform.translation.y"];
            hop.values = @[@0, @(-5), @0, @(-4), @0];
            hop.duration = 0.72;
            hop.repeatCount = HUGE_VALF;
            [bodyLayer addAnimation:hop forKey:kJPUBodyAnimKey];
            break;
        }
        case JPUPetStateSleep: {
            bodyLayer.opacity = 0.84f;
            CABasicAnimation *slowBreath = [CABasicAnimation animationWithKeyPath:@"transform.scale.y"];
            slowBreath.fromValue = @(0.95);
            slowBreath.toValue = @(1.01);
            slowBreath.duration = 2.4;
            slowBreath.autoreverses = YES;
            slowBreath.repeatCount = HUGE_VALF;
            [bodyLayer addAnimation:slowBreath forKey:kJPUBodyAnimKey];

            [self applyFloatFX:fxLayer distance:12.0 duration:2.0];
            break;
        }
        case JPUPetStateLowBattery: {
            CAKeyframeAnimation *droop = [CAKeyframeAnimation animationWithKeyPath:@"transform.rotation.z"];
            droop.values = @[@(-0.04), @(0.04), @(-0.04)];
            droop.duration = 2.6;
            droop.repeatCount = HUGE_VALF;
            [bodyLayer addAnimation:droop forKey:kJPUBodyAnimKey];

            [self applyPulseFX:fxLayer minScale:0.85 maxScale:1.08 duration:1.6];
            break;
        }
        case JPUPetStateCharge: {
            CABasicAnimation *glow = [CABasicAnimation animationWithKeyPath:@"transform.scale"];
            glow.fromValue = @(0.98);
            glow.toValue = @(1.05);
            glow.duration = 0.9;
            glow.autoreverses = YES;
            glow.repeatCount = HUGE_VALF;
            [bodyLayer addAnimation:glow forKey:kJPUBodyAnimKey];

            [self applyPulseFX:fxLayer minScale:0.82 maxScale:1.18 duration:0.8];
            break;
        }
        case JPUPetStateMusic: {
            CAKeyframeAnimation *bounce = [CAKeyframeAnimation animationWithKeyPath:@"transform.translation.y"];
            bounce.values = @[@0, @(-7), @0, @(-4), @0];
            bounce.duration = 0.56;
            bounce.repeatCount = HUGE_VALF;

            CAKeyframeAnimation *tilt = [CAKeyframeAnimation animationWithKeyPath:@"transform.rotation.z"];
            tilt.values = @[@(-0.06), @(0.06), @(-0.06)];
            tilt.duration = 1.12;
            tilt.repeatCount = HUGE_VALF;

            CAAnimationGroup *group = [CAAnimationGroup animation];
            group.animations = @[bounce, tilt];
            group.duration = 1.12;
            group.repeatCount = HUGE_VALF;
            [bodyLayer addAnimation:group forKey:kJPUBodyAnimKey];

            [self applyFloatFX:fxLayer distance:10.0 duration:0.95];
            break;
        }
        case JPUPetStateSilentPout: {
            // Sulking shake + puffing squeeze + muted "..." bubble
            CAKeyframeAnimation *sulking = [CAKeyframeAnimation animationWithKeyPath:@"transform.translation.x"];
            sulking.values = @[@0, @(-3), @(3), @(-2), @(2), @0, @0, @0];
            sulking.duration = 1.8;
            sulking.repeatCount = HUGE_VALF;

            CAKeyframeAnimation *puff = [CAKeyframeAnimation animationWithKeyPath:@"transform.scale.y"];
            puff.values = @[@1.0, @(0.92), @(0.96), @(0.90), @1.0];
            puff.duration = 1.8;
            puff.repeatCount = HUGE_VALF;

            CAAnimationGroup *group = [CAAnimationGroup animation];
            group.animations = @[sulking, puff];
            group.duration = 1.8;
            group.repeatCount = HUGE_VALF;
            [bodyLayer addAnimation:group forKey:kJPUBodyAnimKey];

            [self applyPulseFX:fxLayer minScale:0.9 maxScale:1.14 duration:1.0];
            break;
        }
        case JPUPetStateNotify: {
            CAKeyframeAnimation *pop = [CAKeyframeAnimation animationWithKeyPath:@"transform.translation.y"];
            pop.values = @[@0, @(-12), @0, @(-6), @0];
            pop.duration = 0.65;
            pop.repeatCount = 2;
            [bodyLayer addAnimation:pop forKey:kJPUBodyAnimKey];

            [self applyPulseFX:fxLayer minScale:0.75 maxScale:1.25 duration:0.45];
            break;
        }
        case JPUPetStateTap: {
            CAKeyframeAnimation *jump = [CAKeyframeAnimation animationWithKeyPath:@"transform.translation.y"];
            jump.values = @[@0, @(-14), @0];
            jump.duration = 0.36;

            CAKeyframeAnimation *sx = [CAKeyframeAnimation animationWithKeyPath:@"transform.scale.x"];
            sx.values = @[@1.0, @(1.12), @(0.92), @1.0];
            sx.duration = 0.36;

            CAKeyframeAnimation *sy = [CAKeyframeAnimation animationWithKeyPath:@"transform.scale.y"];
            sy.values = @[@1.0, @(0.88), @(1.12), @1.0];
            sy.duration = 0.36;

            CAAnimationGroup *group = [CAAnimationGroup animation];
            group.animations = @[jump, sx, sy];
            group.duration = 0.36;
            [bodyLayer addAnimation:group forKey:kJPUBodyAnimKey];

            [self applyFloatFX:fxLayer distance:16.0 duration:0.75];
            break;
        }
        case JPUPetStateDragging: {
            [self applyPulseFX:fxLayer minScale:0.9 maxScale:1.15 duration:0.45];
            break;
        }
    }
}

+ (void)applyFloatFX:(CALayer *)fxLayer distance:(CGFloat)dist duration:(CFTimeInterval)dur {
    CABasicAnimation *move = [CABasicAnimation animationWithKeyPath:@"transform.translation.y"];
    move.fromValue = @(0);
    move.toValue = @(-dist);

    CABasicAnimation *fade = [CABasicAnimation animationWithKeyPath:@"opacity"];
    fade.fromValue = @(1.0);
    fade.toValue = @(0.2);

    CAAnimationGroup *group = [CAAnimationGroup animation];
    group.animations = @[move, fade];
    group.duration = dur;
    group.repeatCount = HUGE_VALF;
    group.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseOut];
    [fxLayer addAnimation:group forKey:kJPUFxAnimKey];
}

+ (void)applyPulseFX:(CALayer *)fxLayer minScale:(CGFloat)minS maxScale:(CGFloat)maxS duration:(CFTimeInterval)dur {
    CABasicAnimation *pulse = [CABasicAnimation animationWithKeyPath:@"transform.scale"];
    pulse.fromValue = @(minS);
    pulse.toValue = @(maxS);
    pulse.duration = dur;
    pulse.autoreverses = YES;
    pulse.repeatCount = HUGE_VALF;
    pulse.timingFunction = [CAMediaTimingFunction functionWithName:kCAMediaTimingFunctionEaseInEaseOut];
    [fxLayer addAnimation:pulse forKey:kJPUFxAnimKey];
}

@end
