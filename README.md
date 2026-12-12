# DetailVision v0.6 — 3D Studio, Client Orders, Admin Dashboard & ML

Полноценное учебное расширение сайта детейлинг-центра:

- React + TypeScript + Three.js: премиальный сайт и 3D-конфигуратор.
- 4 разных 3D-модели: **Audi A4 B8** и 3 оригинальных концепта (**Hypercar Concept / Wedge GT Concept / Rally-Raid Concept**) — все GLB включены в ZIP.
- Клиентский кабинет: регистрация, вход, просмотр истории, создание заказов на покрытие, примерная стоимость.
- Админ-панель: все заказы, смена статуса, KPI и графики.
- FastAPI + SQLAlchemy + PostgreSQL (Docker Compose); без Docker можно использовать SQLite.
- ML: логистическая регрессия для демонстрационной оценки риска отмены, обучение на **360 синтетических заказах**, метрики ROC-AUC и accuracy на отложенной выборке.

## Быстрый запуск на Mac — рекомендуемый способ

Распакуй папку в `~/Projects/detailvision` (или наложи архив обновления поверх существующего проекта) и открой терминал в корне проекта:

Терминал №1 (установлен и запущен Docker Desktop):

```bash
cd ~/Projects/detailvision
docker compose up -d --build
docker compose ps
```

Терминал №2:

```bash
cd ~/Projects/detailvision
npm install
npm run dev
```

Открой адрес Vite — обычно `http://localhost:5173/`, а далее **«Личный кабинет»** / **«Открыть 3D-студию»**. Документация API: `http://localhost:8000/docs`.

**Демо-клиент:** `demo@detailvision.local` / `Demo2026!`.

**Демо-администратор:** `admin@detailvision.local` / `Admin2026!`.

В кабинете есть кнопки, которые заполняют поля входа этими данными. Это только для локального учебного запуска.

## Без Docker (SQLite)

```bash
cd ~/Projects/detailvision/backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

В другом терминале запусти `npm install && npm run dev` в корне проекта. SQLite создастся автоматически в `backend/data/detailvision.db`.

## Структура

```
src/App.tsx                   Главная и 3D-студия
src/Dashboard.tsx             Кабинет, заказы, аналитика
src/dashboard.css             Стили кабинета
src/cars.ts                   Каталог машин
src/components/CarModel.tsx   Подгрузка 3D моделей и материалы
src/components/CarScene.tsx   Камера, свет, 3D-сцена
public/models/               Audi, 3 концепт-модели
backend/app/main.py           FastAPI, БД, авторизация, CRUD, аналитика, ML
backend/tests/test_api.py     API-тест
compose.yaml                 PostgreSQL + API
```

## Что реально делает ML

Генератор формирует 360 **синтетических** заявок с датами, автомобилями, услугами, ценами и исходом. Метка `cancelled` формируется по искусственной вероятности, связанной со сроком записи, видом услуги и классом машины. Модель `StandardScaler → LogisticRegression` обучается только на завершённых синтетических заказах и проверяется через `train_test_split(test_size=0.25, stratify=y, random_state=42)`. Для открытых заказов показывает примерный **учебный** риск отмены. Этот результат **не является реальным прогнозом поведения покупателей**. Метрики нужны для демонстрации разделения на train/test и оценки классификатора.

Формула цены серверная: базовая цена услуги × коэффициент класса автомобиля × коэффициент покрытия. Финальная цена согласуется менеджером — на сайте она предварительная. Статистика выручки включает только заказы со статусом `done` (включая помеченные демо-заказы).

## Проверка

Backend:

```bash
cd ~/Projects/detailvision/backend
python -m pip install pytest httpx
pytest -q
```

Frontend:

```bash
cd ~/Projects/detailvision
npm run build
```

## Машины и лицензии

- **Audi A4 B8** — glTF модель Ruletă (Sketchfab), CC BY 4.0: https://sketchfab.com/3d-models/audi-a4-b8-70f0688e077b4933a740150e9d946642
- **Три концепт-автомобиля в архиве** — оригинальные демонстрационные процедурные модели (не BMW/Porsche, а distinct 3D shapes), код генератора в `scripts/generate_concept_cars.py`. Они позволяют проверять смену автомобиля без дополнительных загрузок.
- **Опционально:** можно заменить эти 3 модели более детализированными GLB из открытого репозитория `drcollect/collect-cars`, лицензия CC BY 4.0. На Mac: `zsh scripts/download-licensed-concepts.sh`. Три внешних GLB будут скачаны в те же пути. Нужно сохранить credit автора; проверь выбор материала кузова, если модель после замены не перекрашивается. Источник: https://github.com/drcollect/collect-cars

## Безопасность и ограничения

Это **локальный учебный прототип**, а не готовый публичный сервис. В production необходимо сменить JWT_SECRET и пароли (см. `.env.example`), отключить DEMO_SEED, ограничить CORS, включить HTTPS, добавить rate limiting, HttpOnly cookie с CSRF-защитой и миграции Alembic. Сейчас токен временно хранится в sessionStorage. Не вводи реальные клиентские данные, пока сервис не подготовлен к публичному запуску.

Для сохранения существующих PostgreSQL-данных **не запускай** `docker compose down -v`. Обычный `docker compose down` данные не удаляет.
