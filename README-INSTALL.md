# DetailVision · Audi A4 B8 integration

Новая версия использует исходную скачанную Sketchfab glTF-модель из `audi_a4_b8.zip`.

## Установка поверх DetailVision v0.4 или v0.4.1

1. Скопировать ZIP с обновлением в ~/Downloads.
2. Выполнить:

```bash
cd ~/Projects/detailvision
cp -R src ../detailvision-src-before-audi
unzip -o ~/Downloads/detailvision-audi-update.zip -d ~/Projects/detailvision
npm run build
npm run dev
```

Открыть адрес Vite, затем «Открыть студию».

## Что изменено

- `public/models/audi-a4-b8/`: исходные scene.gltf, scene.bin, 7 текстур и license.txt
- `src/components/CarModel.tsx`: загрузка реальной Audi, материал `primary` -> цвет/фактура плёнки
- `src/components/CarScene.tsx`: нейтральное освещение, ракурсы и повороты сохранены
- `src/App.tsx`: обновлены формулировки и добавлено авторство модели
- `src/audi-integration.css`: атрибуция и устранение наложения нижней кнопки на подпись
- `MODEL-LICENSE.md`: полный кредит модели

Проверять: переключение цвета кузова (колёса и стёкла сохраняются), покрытия, 4 ракурса, вращение мышкой/свайпом, «до/после», сохранение JSON.

Предупреждение: предварительная интеграция проверена на структуре glTF и исходном коде, но ещё требует проверки WebGL в браузере пользователя. Производительность на телефоне может потребовать оптимизации геометрии и текстур.
