# qennnt

Источник твиков для [`34306/jinsb`](https://github.com/34306/jinsb) на iOS 27. В приложении источник называется **qennnt**.

## Подключение в jinsb

Вкладка **Sources** → добавьте одну из ссылок:

- **GitHub Pages:** `https://fluxxis.github.io/jinsb-pixelpet/repo.json`
- **Raw GitHub:** `https://raw.githubusercontent.com/Fluxxis/jinsb-pixelpet/main/public/repo.json`

После этого пакеты появятся в каталоге. Для твиков SpringBoard: Tweaks → включить → Inject. Hide Telegram Plaque ставится через **Apps** → Telegram → Inject. OP About Phone тоже SpringBoard-твик: откройте Настройки → Основные → Об этом устройстве.

## Пакеты

| Твик | Версия | Раздел | Что делает |
| --- | --- | --- | --- |
| AppData | 1.1.1 | Home Screen | Зажмите иконку или свайпните вверх: версия, папки, bundle ID, бейдж, кэш, настройки |
| CloseMultitâche | 1.8 | App Switcher | Стеклянная кнопка в App Switcher закрывает все приложения сразу |
| DockPlus | 1.1 | Dock | Прячет фон дока, до 8 иконок; можно скрыть подписи. Не для iPad и iPhone Duo |
| FlexClock | 0.9 | Lock Screen | Часы на локскрине из картинок: Базовый, Pixel, CRT, Sakura |
| GlassBadge | 2.0 | Utilities | Стеклянный бейдж с цифрами или скрытие бейджей |
| Hide Telegram Plaque | 1.0 | Apps | Прячет верхнюю плашку Telegram |
| Island Glow | 0.2 | SpringBoard | Цветное свечение вокруг Dynamic Island |
| Island Topo | 3.6 | Island | Топографические линии в Dynamic Island |
| LineageQS | 1.5 | Control Center | Android-панель вместо Control Center; плитки не закрывают панель |
| Notisland | 1.0 | System | Уведомления внутри Dynamic Island |
| NoLiquidGlass | 2.6 | SpringBoard | Возвращает вид без Liquid Glass: порт noglass от meowfox |
| GlassDump | 1.7 | SpringBoard | Только читает Liquid Glass на текущем экране SpringBoard и пишет его во вкладку Log |
| PhoshHome | 1.0 | Home Screen | Телефонный Linux: панель, часы, избранное, шторка приложений свайпом вверх |
| OP About Phone | 1.1 | Settings | Страница «Об этом устройстве» в стиле OxygenOS: имя, iOS, память, чип, батарея, RAM и камеры |
| PixelPet | 1.3 | Home Screen | Плавающий пиксель-питомец, 24 персонажа |
| Qennnt Windows | 1.11 | SpringBoard | Долгое нажатие на карточку в App Switcher открывает приложение в окне |

## Структура

```text
jinsb-pixelpet/
├── public/                 # Готовый источник для Sources (repo.json, packages/, icons/)
├── source/                 # Исходники: source.json + tweaks/<Name>/
├── Resources/PixelPet/     # PNG персонажей PixelPet и FX-иконки
├── Tweaks/PixelPet/        # Нативный Objective-C модуль PixelPet (опционально)
└── Tools/                  # build_jinsb_source.py и скрипты ассетов
```

## Пересборка источника

```bash
python Tools/build_jinsb_source.py
```

Скрипт собирает `public/repo.json` и пакеты из `source/tweaks/`. GitHub Pages публикует папку `public/` при пуше в `main`.

## PixelPet (нативный модуль)

Опционально, только если собираете форк `34306/jinsb` (`arm64e`):

1. Скопируйте `Tweaks/PixelPet/` в исходники форка.
2. Скопируйте `Resources/PixelPet/` в ресурсы бандла (или в `Documents/jinsb/Pets/`).
3. В точке старта SpringBoard вызовите `[[JPUPetManager shared] start];`.
4. В меню настроек jinsb откройте `JPUPetSettingsViewController`.
