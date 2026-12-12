# DetailVision — архитектура v0.6

## Модули

- **Frontend:** React 19 + TypeScript + Vite + React Three Fiber + Three.js.
- **Backend:** FastAPI (Python 3.12), SQLAlchemy 2, JWT access tokens.
- **Data:** PostgreSQL 17 в Docker; SQLite как локальный fallback.
- **ML:** scikit-learn `StandardScaler + LogisticRegression`, обучается на синтетических исторических заказах, 75/25 train/test.

## Сущности БД

```mermaid
erDiagram
    USERS ||--o{ ORDERS : creates
    USERS {
       int id PK
       string name
       string email UK
       string password_hash
       boolean is_admin
       datetime created_at
    }
    ORDERS {
       int id PK
       int user_id FK
       string car_id
       string service_id
       string finish
       string color
       int price
       string status
       datetime scheduled_at
       datetime created_at
       string comment
       boolean is_demo
    }
```

Поля `car_id` и `service_id` валидируются сервером по каталогам. В следующей версии каталоги можно вынести в отдельные таблицы и добавить миграции Alembic.

## Бизнес-процесс

Посетитель → 3D-студия → выбор автомобиля/плёнки → личный кабинет → регистрация/вход → заказ → цена рассчитывается сервером → заказ `new` → администратор меняет статус → выполненный заказ добавляется в выручку.

Статусы: `new → confirmed → in_progress → done`; можно перейти в `cancelled` при отмене.

## Ограничения

- Авторизация есть, но отсутствуют e-mail verification, HttpOnly cookie и rate limiting; для открытого интернета требуется доработка.
- ML работает на синтетике, прогноз не отражает реальное поведение потребителей.
- Цены демонстрационные, на сайте нет платежей.
