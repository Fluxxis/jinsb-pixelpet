#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>

NS_ASSUME_NONNULL_BEGIN

@interface JPUPetPrefs : NSObject

@property (nonatomic, assign) BOOL enabled;
@property (nonatomic, copy) NSString *selectedCharacterId;
@property (nonatomic, assign) CGFloat scale;              // 0.75 .. 2.0
@property (nonatomic, assign) CGFloat opacity;            // 0.30 .. 1.0
@property (nonatomic, assign) BOOL snapToEdge;
@property (nonatomic, assign) BOOL hideOnLockScreen;
@property (nonatomic, assign) BOOL silentReaction;
@property (nonatomic, assign) BOOL hiddenByDoubleTap;
@property (nonatomic, assign) CGPoint lastCenter;
@property (nonatomic, assign) BOOL hasSavedPosition;

+ (instancetype)shared;
- (void)reload;
- (void)save;
- (void)resetPosition;

@end

NS_ASSUME_NONNULL_END
