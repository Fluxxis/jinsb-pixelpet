#import "JPUPetCatalog.h"

@implementation JPUPetCharacter
@end

@implementation JPUPetCategory
@end

@interface JPUPetCatalog ()
@property (nonatomic, copy, readwrite) NSArray<JPUPetCategory *> *categories;
@property (nonatomic, copy, readwrite) NSArray<JPUPetCharacter *> *characters;
@property (nonatomic, copy, readwrite) NSString *defaultCharacterId;
@property (nonatomic, copy) NSString *resourcesRoot;
@property (nonatomic, strong) NSCache<NSString *, UIImage *> *imageCache;
@end

@implementation JPUPetCatalog

+ (instancetype)shared {
    static JPUPetCatalog *instance = nil;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        instance = [[JPUPetCatalog alloc] init];
    });
    return instance;
}

- (instancetype)init {
    self = [super init];
    if (self) {
        _imageCache = [[NSCache alloc] init];
        _imageCache.countLimit = 48;
        _categories = @[];
        _characters = @[];
        _defaultCharacterId = @"animal_cat";
        _resourcesRoot = [self resolveResourcesRoot];
        [self loadCatalog];
    }
    return self;
}

- (NSString *)resolveResourcesRoot {
    NSFileManager *fm = [NSFileManager defaultManager];

    // 1. User-replaceable folder in Files / jinsb container
    NSArray<NSString *> *docs = NSSearchPathForDirectoriesInDomains(NSDocumentDirectory, NSUserDomainMask, YES);
    if (docs.firstObject) {
        NSString *userDir = [docs.firstObject stringByAppendingPathComponent:@"jinsb/Pets"];
        if ([fm fileExistsAtPath:[userDir stringByAppendingPathComponent:@"catalog.json"]]) {
            return userDir;
        }
    }

    // 2. App bundle Resources/PixelPet
    NSString *bundlePath = [[[NSBundle mainBundle] resourcePath] stringByAppendingPathComponent:@"PixelPet"];
    if (bundlePath && [fm fileExistsAtPath:[bundlePath stringByAppendingPathComponent:@"catalog.json"]]) {
        return bundlePath;
    }

    // 3. Fallback directly in bundle root
    NSString *fallback = [[NSBundle mainBundle] pathForResource:@"catalog" ofType:@"json"];
    if (fallback) {
        return [fallback stringByDeletingLastPathComponent];
    }

    return bundlePath ?: @"";
}

- (void)loadCatalog {
    NSString *jsonPath = [self.resourcesRoot stringByAppendingPathComponent:@"catalog.json"];
    NSData *data = [NSData dataWithContentsOfFile:jsonPath];
    if (!data) {
        return;
    }

    NSDictionary *root = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
    if (![root isKindOfClass:[NSDictionary class]]) {
        return;
    }

    NSString *defId = root[@"defaultCharacterId"];
    if ([defId isKindOfClass:[NSString class]] && defId.length > 0) {
        self.defaultCharacterId = defId;
    }

    NSMutableArray<JPUPetCategory *> *cats = [NSMutableArray array];
    for (NSDictionary *d in root[@"categories"]) {
        if (![d isKindOfClass:[NSDictionary class]]) continue;
        JPUPetCategory *cat = [[JPUPetCategory alloc] init];
        cat.categoryId = d[@"id"] ?: @"";
        cat.title = d[@"title"] ?: cat.categoryId;
        [cats addObject:cat];
    }
    self.categories = cats;

    NSMutableArray<JPUPetCharacter *> *chars = [NSMutableArray array];
    for (NSDictionary *d in root[@"characters"]) {
        if (![d isKindOfClass:[NSDictionary class]]) continue;
        JPUPetCharacter *ch = [[JPUPetCharacter alloc] init];
        ch.characterId = d[@"id"] ?: @"";
        ch.name = d[@"name"] ?: ch.characterId;
        ch.category = d[@"category"] ?: @"";
        ch.relativeImagePath = d[@"image"] ?: [NSString stringWithFormat:@"characters/%@/base.png", ch.characterId];
        NSNumber *ratio = d[@"aspectRatio"];
        ch.aspectRatio = ratio ? MAX(0.25, [ratio doubleValue]) : 0.6;
        [chars addObject:ch];
    }
    self.characters = chars;
}

- (nullable JPUPetCharacter *)characterWithId:(NSString *)characterId {
    for (JPUPetCharacter *ch in self.characters) {
        if ([ch.characterId isEqualToString:characterId]) {
            return ch;
        }
    }
    return self.characters.firstObject;
}

- (NSArray<JPUPetCharacter *> *)charactersInCategory:(NSString *)categoryId {
    NSMutableArray<JPUPetCharacter *> *filtered = [NSMutableArray array];
    for (JPUPetCharacter *ch in self.characters) {
        if ([ch.category isEqualToString:categoryId]) {
            [filtered addObject:ch];
        }
    }
    return filtered;
}

- (nullable UIImage *)loadImageAtRelativePath:(NSString *)relativePath {
    if (relativePath.length == 0) return nil;
    UIImage *cached = [self.imageCache objectForKey:relativePath];
    if (cached) return cached;

    NSString *fullPath = [self.resourcesRoot stringByAppendingPathComponent:relativePath];
    UIImage *img = [UIImage imageWithContentsOfFile:fullPath];
    if (img) {
        [self.imageCache setObject:img forKey:relativePath];
    }
    return img;
}

- (nullable UIImage *)baseImageForCharacterId:(NSString *)characterId {
    JPUPetCharacter *ch = [self characterWithId:characterId];
    if (!ch) return nil;
    return [self loadImageAtRelativePath:ch.relativeImagePath];
}

- (nullable UIImage *)overrideImageForCharacterId:(NSString *)characterId stateKey:(NSString *)stateKey {
    if (characterId.length == 0 || stateKey.length == 0) return nil;
    NSString *rel = [NSString stringWithFormat:@"characters/%@/%@.png", characterId, stateKey];
    return [self loadImageAtRelativePath:rel];
}

- (nullable UIImage *)fxImageNamed:(NSString *)name {
    if (name.length == 0) return nil;
    NSString *rel = [NSString stringWithFormat:@"fx/%@.png", name];
    return [self loadImageAtRelativePath:rel];
}

@end
