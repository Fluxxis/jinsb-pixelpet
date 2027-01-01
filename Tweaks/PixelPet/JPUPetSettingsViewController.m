#import "JPUPetSettingsViewController.h"
#import "JPUPetCatalog.h"
#import "JPUPetPrefs.h"
#import <QuartzCore/QuartzCore.h>

typedef NS_ENUM(NSInteger, JPUSection) {
    JPUSectionGeneral = 0,
    JPUSectionAppearance,
    JPUSectionCharacters,
    JPUSectionActions,
    JPUSectionCount
};

@interface JPUPetSettingsViewController ()
@property (nonatomic, copy) NSString *activeCategoryId;
@property (nonatomic, copy) NSArray<JPUPetCharacter *> *visibleCharacters;
@end

@implementation JPUPetSettingsViewController

- (instancetype)init {
    self = [super initWithStyle:UITableViewStyleInsetGrouped];
    if (self) {
        self.title = @"Pixel Pet";
        _activeCategoryId = [[[JPUPetCatalog shared] categories] firstObject].categoryId ?: @"boys";
        [self reloadCategoryCharacters];
    }
    return self;
}

- (void)reloadCategoryCharacters {
    self.visibleCharacters = [[JPUPetCatalog shared] charactersInCategory:self.activeCategoryId];
}

#pragma mark - UITableViewDataSource

- (NSInteger)numberOfSectionsInTableView:(UITableView *)tableView {
    return JPUSectionCount;
}

- (NSString *)tableView:(UITableView *)tableView titleForHeaderInSection:(NSInteger)section {
    switch (section) {
        case JPUSectionGeneral: return @"Основное";
        case JPUSectionAppearance: return @"Внешний вид";
        case JPUSectionCharacters: return @"Персонаж (24)";
        case JPUSectionActions: return @"Действия";
        default: return nil;
    }
}

- (NSInteger)tableView:(UITableView *)tableView numberOfRowsInSection:(NSInteger)section {
    switch (section) {
        case JPUSectionGeneral: return 4;
        case JPUSectionAppearance: return 2;
        case JPUSectionCharacters: return 1 + self.visibleCharacters.count;
        case JPUSectionActions: return 1;
        default: return 0;
    }
}

- (UITableViewCell *)tableView:(UITableView *)tableView cellForRowAtIndexPath:(NSIndexPath *)indexPath {
    JPUPetPrefs *prefs = [JPUPetPrefs shared];

    if (indexPath.section == JPUSectionGeneral) {
        UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:nil];
        cell.selectionStyle = UITableViewCellSelectionStyleNone;
        UISwitch *sw = [[UISwitch alloc] init];
        sw.tag = indexPath.row;
        [sw addTarget:self action:@selector(handleToggle:) forControlEvents:UIControlEventValueChanged];

        if (indexPath.row == 0) {
            cell.textLabel.text = @"Включить Pixel Pet";
            sw.on = prefs.enabled;
        } else if (indexPath.row == 1) {
            cell.textLabel.text = @"Прилипать к краю экрана";
            sw.on = prefs.snapToEdge;
        } else if (indexPath.row == 2) {
            cell.textLabel.text = @"Скрывать на экране блокировки";
            sw.on = prefs.hideOnLockScreen;
        } else {
            cell.textLabel.text = @"Обида на беззвучке (...)";
            sw.on = prefs.silentReaction;
        }
        cell.accessoryView = sw;
        return cell;
    }

    if (indexPath.section == JPUSectionAppearance) {
        UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:nil];
        cell.selectionStyle = UITableViewCellSelectionStyleNone;
        UISlider *slider = [[UISlider alloc] initWithFrame:CGRectMake(0, 0, 160, 32)];
        slider.tag = indexPath.row;
        [slider addTarget:self action:@selector(handleSlider:) forControlEvents:UIControlEventValueChanged];

        if (indexPath.row == 0) {
            cell.textLabel.text = @"Размер";
            slider.minimumValue = 0.75f;
            slider.maximumValue = 2.0f;
            slider.value = (float)prefs.scale;
        } else {
            cell.textLabel.text = @"Прозрачность";
            slider.minimumValue = 0.30f;
            slider.maximumValue = 1.0f;
            slider.value = (float)prefs.opacity;
        }
        cell.accessoryView = slider;
        return cell;
    }

    if (indexPath.section == JPUSectionCharacters) {
        if (indexPath.row == 0) {
            UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:nil];
            cell.selectionStyle = UITableViewCellSelectionStyleNone;
            NSArray<JPUPetCategory *> *cats = [JPUPetCatalog shared].categories;
            NSMutableArray<NSString *> *titles = [NSMutableArray array];
            NSInteger selectedIdx = 0;
            for (NSInteger i = 0; i < cats.count; i++) {
                [titles addObject:cats[i].title];
                if ([cats[i].categoryId isEqualToString:self.activeCategoryId]) {
                    selectedIdx = i;
                }
            }
            UISegmentedControl *seg = [[UISegmentedControl alloc] initWithItems:titles];
            seg.selectedSegmentIndex = selectedIdx;
            [seg addTarget:self action:@selector(handleCategoryChange:) forControlEvents:UIControlEventValueChanged];
            seg.translatesAutoresizingMaskIntoConstraints = NO;
            [cell.contentView addSubview:seg];
            [NSLayoutConstraint activateConstraints:@[
                [seg.leadingAnchor constraintEqualToAnchor:cell.contentView.leadingAnchor constant:16],
                [seg.trailingAnchor constraintEqualToAnchor:cell.contentView.trailingAnchor constant:-16],
                [seg.topAnchor constraintEqualToAnchor:cell.contentView.topAnchor constant:8],
                [seg.bottomAnchor constraintEqualToAnchor:cell.contentView.bottomAnchor constant:-8],
            ]];
            return cell;
        }

        JPUPetCharacter *ch = self.visibleCharacters[indexPath.row - 1];
        UITableViewCell *cell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:nil];
        cell.textLabel.text = ch.name;
        cell.imageView.image = [[JPUPetCatalog shared] baseImageForCharacterId:ch.characterId];
        cell.imageView.contentMode = UIViewContentModeScaleAspectFit;
        cell.imageView.layer.magnificationFilter = kCAFilterNearest;
        cell.imageView.layer.minificationFilter = kCAFilterNearest;
        cell.accessoryType = [ch.characterId isEqualToString:prefs.selectedCharacterId]
            ? UITableViewCellAccessoryCheckmark
            : UITableViewCellAccessoryNone;
        return cell;
    }

    UITableViewCell *resetCell = [[UITableViewCell alloc] initWithStyle:UITableViewCellStyleDefault reuseIdentifier:nil];
    resetCell.textLabel.text = @"Сбросить позицию и показать";
    resetCell.textLabel.textAlignment = NSTextAlignmentCenter;
    resetCell.textLabel.textColor = [UIColor systemBlueColor];
    return resetCell;
}

#pragma mark - UITableViewDelegate

- (CGFloat)tableView:(UITableView *)tableView heightForRowAtIndexPath:(NSIndexPath *)indexPath {
    if (indexPath.section == JPUSectionCharacters && indexPath.row > 0) {
        return 56.0;
    }
    return UITableViewAutomaticDimension;
}

- (void)tableView:(UITableView *)tableView didSelectRowAtIndexPath:(NSIndexPath *)indexPath {
    [tableView deselectRowAtIndexPath:indexPath animated:YES];
    if (indexPath.section == JPUSectionCharacters && indexPath.row > 0) {
        JPUPetCharacter *ch = self.visibleCharacters[indexPath.row - 1];
        JPUPetPrefs *prefs = [JPUPetPrefs shared];
        prefs.selectedCharacterId = ch.characterId;
        prefs.hiddenByDoubleTap = NO;
        [prefs save];
        [tableView reloadSections:[NSIndexSet indexSetWithIndex:JPUSectionCharacters] withRowAnimation:UITableViewRowAnimationNone];
    } else if (indexPath.section == JPUSectionActions) {
        [[JPUPetPrefs shared] resetPosition];
    }
}

#pragma mark - Controls

- (void)handleToggle:(UISwitch *)sw {
    JPUPetPrefs *prefs = [JPUPetPrefs shared];
    if (sw.tag == 0) prefs.enabled = sw.on;
    else if (sw.tag == 1) prefs.snapToEdge = sw.on;
    else if (sw.tag == 2) prefs.hideOnLockScreen = sw.on;
    else if (sw.tag == 3) prefs.silentReaction = sw.on;
    [prefs save];
}

- (void)handleSlider:(UISlider *)slider {
    JPUPetPrefs *prefs = [JPUPetPrefs shared];
    if (slider.tag == 0) prefs.scale = slider.value;
    else if (slider.tag == 1) prefs.opacity = slider.value;
    [prefs save];
}

- (void)handleCategoryChange:(UISegmentedControl *)seg {
    NSArray<JPUPetCategory *> *cats = [JPUPetCatalog shared].categories;
    if (seg.selectedSegmentIndex >= 0 && seg.selectedSegmentIndex < cats.count) {
        self.activeCategoryId = cats[seg.selectedSegmentIndex].categoryId;
        [self reloadCategoryCharacters];
        [self.tableView reloadSections:[NSIndexSet indexSetWithIndex:JPUSectionCharacters] withRowAnimation:UITableViewRowAnimationFade];
    }
}

@end
