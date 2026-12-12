# DetailVision — вкладка «Оплата» для Android и сайта

Изменяются только два файла: `src/Dashboard.tsx` и `src/dashboard.css`. База данных и backend не затрагиваются.

## Установка на Mac

```bash
cd ~/Projects/detailvision
cp src/Dashboard.tsx src/Dashboard.tsx.backup-before-payments
cp src/dashboard.css src/dashboard.css.backup-before-payments
unzip -o ~/Downloads/DetailVision_Payments_Visible_Fix.zip -d .
npm run build
npm run android:dev
```

При работающих backend (`docker compose up -d --build`) и Vite (`npm run dev -- --host 0.0.0.0 --port 5173 --strictPort`) в Android Studio нажать **Run** с выбранным Pixel 8.

## Где искать оплату

- Личный кабинет → **Оплата / 20%**.
- Если только синтетические демо-заказы, нажать **Создать заказ**.
- Новый заказ должен быть подтверждён: администратор → **Все заказы** → статус **Подтверждён**.
- Вернуться в **Оплата / 20%** → **Перейти к предоплате** → **Тест: подтвердить оплату**.

Это тестовый платёж; реальное списание по карте не включено. Для ЮKassa нужен магазин и защищённый сервер с ключами и HTTPS.
