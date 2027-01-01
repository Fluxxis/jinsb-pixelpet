#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>

NS_ASSUME_NONNULL_BEGIN

@interface JPUPetCharacter : NSObject
@property (nonatomic, copy) NSString *characterId;
@property (nonatomic, copy) NSString *name;
@property (nonatomic, copy) NSString *category;
@property (nonatomic, copy) NSString *relativeImagePath;
@property (nonatomic, assign) CGFloat aspectRatio;
@end

@interface JPUPetCategory : NSObject
@property (nonatomic, copy) NSString *categoryId;
@property (nonatomic, copy) NSString *title;
@end

@interface JPUPetCatalog : NSObject

@property (nonatomic, copy, readonly) NSArray<JPUPetCategory *> *categories;
@property (nonatomic, copy, readonly) NSArray<JPUPetCharacter *> *characters;
@property (nonatomic, copy, readonly) NSString *defaultCharacterId;

+ (instancetype)shared;
- (nullable JPUPetCharacter *)characterWithId:(NSString *)characterId;
- (NSArray<JPUPetCharacter *> *)charactersInCategory:(NSString *)categoryId;
- (nullable UIImage *)baseImageForCharacterId:(NSString *)characterId;
- (nullable UIImage *)overrideImageForCharacterId:(NSString *)characterId stateKey:(NSString *)stateKey;
- (nullable UIImage *)fxImageNamed:(NSString *)name;

@end

NS_ASSUME_NONNULL_END
