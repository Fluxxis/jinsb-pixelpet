# PixelPet для `34306/jinsb` (iOS 27)

Плавающий пиксель-арт питомец с **24 персонажами** (6 парней, 6 животных, 12 девушек) и реакциями на зарядку, низкий заряд (`<=20%`), музыку, ночное время (`00:00–07:00`) и беззвучный режим (анимация обиды с пузырём `...`).

## Подключение как источник в `jinsb` (Sources)

Вставьте одну из ссылок во вкладку **Sources** приложения `jinsb`:

- **GitHub Pages (основная):** `https://fluxxis.github.io/jinsb-pixelpet/repo.json`
- **Raw GitHub (запасная):** `https://raw.githubusercontent.com/Fluxxis/jinsb-pixelpet/main/public/repo.json`

## Структура репозитория

```text
jinsb-pixelpet/
├── public/                   # Готовый источник (repo.json + packages/ + icons/) для вкладки Sources в jinsb
├── source/                   # Исходник пакета (source.json + tweaks/PixelPet/package.json + tweak.js)
├── Resources/PixelPet/       # Все 24 прозрачных PNG + catalog.json + 7 пиксельных FX-иконок
├── Tweaks/PixelPet/          # Нативный Objective-C модуль (для форка 34306/jinsb)
└── Tools/                    # slice_pets.py, generate_fx.py, build_jinsb_source.py
```

## Нативный Objective-C модуль (опционально для форка `34306/jinsb`)

1. Скопируйте `Tweaks/PixelPet/` в исходники форка `jinsb` (`arm64e`).
2. Скопируйте `Resources/PixelPet/` в ресурсы бандла (или в `Documents/jinsb/Pets/`).
3. В точке старта SpringBoard вызовите `[[JPUPetManager shared] start];`.
4. В меню настроек `jinsb` откройте `JPUPetSettingsViewController`.

## Пересборка источника

```bash
python Tools/build_jinsb_source.py
```
