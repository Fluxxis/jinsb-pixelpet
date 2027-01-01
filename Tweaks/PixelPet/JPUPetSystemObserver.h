#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

@protocol JPUPetSystemObserverDelegate <NSObject>
- (void)petObserverDidUpdateBatteryCharging:(BOOL)charging lowBattery:(BOOL)lowBattery;
- (void)petObserverDidUpdateSilentMode:(BOOL)silent;
- (void)petObserverDidUpdateMusicPlaying:(BOOL)playing;
- (void)petObserverDidUpdateNightTime:(BOOL)isNight;
- (void)petObserverDidReceiveNotifyEvent;
@end

@interface JPUPetSystemObserver : NSObject

@property (nonatomic, weak, nullable) id<JPUPetSystemObserverDelegate> delegate;

- (void)startObserving;
- (void)stopObserving;
- (void)triggerExternalNotificationEvent;

@end

NS_ASSUME_NONNULL_END
