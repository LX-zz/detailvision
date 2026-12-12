# DetailVision — Android и оплата

## Что реализовано в этом обновлении

- Подготовлена оболочка **Capacitor 8** для Android без переписывания React и Three.js.
- В FastAPI добавлена таблица `payments` (новая таблица создаётся автоматически при старте).
- В кабинете клиента заказ получает кнопку **«Предоплата 20%»** только после статуса **«Подтверждён»**.
- Сумма предоплаты рассчитывается **на сервере**, а не принимается из браузера.
- Для реальной оплаты: создание hosted checkout ЮKassa, получение URL, вебхук, проверка суммы и платежа **через API ЮKassa**. Возврат на сайт после оплаты **не является подтверждением**.
- Для учебной проверки: отдельный `PAYMENT_PROVIDER=demo`, тестовое подтверждение (только `APP_ENV=development`). Реальные деньги не списываются.
- Синтетические заказы запрещено оплачивать. Заказ и платёж имеют **разные статусы**.

## Что установить на Mac с Apple Silicon

1. VS Code — редактирование проекта.
2. Android Studio с официального сайта: https://developer.android.com/studio — выбрать **Mac with Apple chip**, затем установить Android SDK и эмулятор через Setup Wizard.
3. Docker Desktop — PostgreSQL + FastAPI.
4. Node.js и npm уже используются текущим DetailVision.

## Установить файлы поверх существующего проекта

Перед заменой сделай резервную копию проекта. **Не удаляй Docker volume БД**.

```bash
cd ~/Projects/detailvision
cp -R src ../detailvision-src-before-android
unzip -o ~/Downloads/DetailVision_Android_Payments_Update.zip -d .
npm install
```

## Запуск сайта и backend (без Android)

Терминал 1:

```bash
cd ~/Projects/detailvision
docker compose up -d --build
docker compose ps
```

Терминал 2:

```bash
cd ~/Projects/detailvision
npm run dev
```

На `http://localhost:5173` войди как клиент. Создай новый заказ, затем как администратор выставь статус **«Подтверждён»**. Вернись под клиентом — появится **«Предоплата 20%»**. Тестовое подтверждение не списывает реальные деньги. Демо-заказы из синтетики оплатить нельзя.

## Запуск на Android-эмуляторе через Android Studio (первый раз)

Android Studio → **Device Manager** → **Create Virtual Device** → выбрать Pixel → рекомендованный **ARM64 system image** → запустить эмулятор.

Терминал 1: запусти backend:

```bash
cd ~/Projects/detailvision
docker compose up -d --build
```

Терминал 2: запусти Vite **на фиксированном порту** для Android-эмулятора:

```bash
cd ~/Projects/detailvision
npm run dev -- --host 0.0.0.0 --port 5173 --strictPort
```

Терминал 3: **только один раз** создай Android-проект:

```bash
cd ~/Projects/detailvision
npm run build
npx cap add android
npm run android:dev
```

После этого Android Studio открывает Android-проект. Нажми зелёную кнопку **Run** с выбранным эмулятором.

> `android:dev` включает временное соединение с локальным Vite-сервером `http://10.0.2.2:5173`. Это адрес **только Android-эмулятора** к Mac; не используй этот режим для публикации. Все запросы к API проходят через Vite proxy → `http://127.0.0.1:8000`.

Для следующих запусков в режиме эмулятора достаточно `npm run android:dev`, при работающих Vite и backend.

## Android APK для реального телефона

При публикации Android WebView не сможет обращаться к `localhost` на твоём Mac. Нужен **развернутый backend по HTTPS** и публичная база PostgreSQL.

1. Разверни FastAPI и PostgreSQL на сервере с HTTPS.
2. Создай файл `.env.android` (не добавляй в Git):

```bash
cd ~/Projects/detailvision
cp .env.android.example .env.android
```

3. В `.env.android` замени домен на **настоящий HTTPS-адрес backend без `/api`**, например `VITE_API_BASE_URL=https://api.example.ru`.
4. Пересобери Android без debug-сервера:

```bash
npm run android:sync
npx cap open android
```

5. В Android Studio: **Build → Build APK(s)** для локальной проверки, либо **Build → Generate Signed App Bundle / APK** для публикации.

Не используй тестовые JWT, пароли и `DEMO_SEED=true` на публичном сервере.

## Онлайн-оплата настоящими деньгами — ЮKassa

Нужен официально подключенный магазин и его реквизиты (`shopId`, секретный ключ). Ключи указываются **только в backend**, в `.env` или в серверных секретах. Не помещай их в React или Android.

Пример серверных параметров:

```dotenv
APP_ENV=production
PAYMENT_PROVIDER=yookassa
YOOKASSA_SHOP_ID=ВАШ_SHOP_ID
YOOKASSA_SECRET_KEY=ВАШ_СЕКРЕТНЫЙ_КЛЮЧ
PUBLIC_SITE_URL=https://ваш-сайт.example
DEMO_SEED=false
JWT_SECRET=случайный_длинный_секрет
POSTGRES_PASSWORD=сильный_пароль_к_базе
```

Публичный HTTPS-webhook в кабинете ЮKassa: `https://api.ваш-домен.example/api/payments/yookassa/notification`.

**Важно перед реальным приёмом денег:** этот код — интеграционный MVP, а не готовая к продаже платёжная система. Проверь условия подключения магазина, фискализацию/чеки, НДС, политику возвратов, пользовательские соглашения, политику ПДн, работу с изменением/отменой заказа, повторными запросами и защиту от двойной оплаты. Для боевого режима нужны интеграционные тесты на тестовом магазине ЮKassa, HTTPS и безопасное хранение токенов. Сборку Android и платежи с настоящим провайдером в этой среде запустить нельзя.

## Как работает платёж

1. Клиент создаёт заказ.
2. Администратор проверяет заказ и меняет статус на `confirmed`.
3. FastAPI создаёт запись `payments` и считает 20% предоплаты из **серверной** цены.
4. ЮKassa создаёт платёж и возвращает ссылку. На Android она открывается во внешнем браузере.
5. После оплаты провайдер присылает уведомление.
6. FastAPI запрашивает реальный статус у ЮKassa, сверяет сумму, ID платежа, заказ и метаданные.
7. Статус платежа становится `succeeded` независимо от статуса работ. Клиент может нажать «Обновить статусы оплаты».

## Тесты

```bash
cd ~/Projects/detailvision
python -m pip install -r backend/requirements.txt pytest
PYTHONPATH=backend python -m pytest -q backend/tests/test_api.py backend/tests/test_payments.py
```

Проверено в среде подготовки: оба backend теста проходят. Полный React build / Android SDK здесь не запускались: npm не смог получить пакеты из сети. Сборку проверим у тебя на Mac.

## Следующие улучшения

- Переработка мобильного UX для небольших экранов, оптимизация WebGL-моделей.
- Отдельная админ-панель финансов, возвраты и документы по оплате.
- Push-уведомления о смене статуса и оплате.
- Выбор и бронирование свободного времени, а не только пожелание по дате.
- Ввод реальных моделей дополнительных марок с проверкой лицензий.
- Публикация Android App Bundle в Google Play или другом магазине приложений после выполнения требований площадки.
