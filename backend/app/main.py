"""DetailVision API — orders, authentication, synthetic-data analytics & ML."""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import random
import secrets
import uuid
import httpx
from collections import Counter, defaultdict
from contextlib import contextmanager, asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Annotated, Literal

import jwt
import numpy as np
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, create_engine, func, select
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

load_dotenv(Path(__file__).resolve().parents[2] / '.env')
ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DB = f"sqlite:///{ROOT / 'data' / 'detailvision.db'}"
DATABASE_URL = os.getenv('DATABASE_URL', DEFAULT_DB)
JWT_SECRET = os.getenv('JWT_SECRET', 'detailvision-local-dev-only-change-before-publishing')
DEMO_SEED = os.getenv('DEMO_SEED', 'true').lower() == 'true'
DEMO_PASSWORD = os.getenv('DEMO_PASSWORD', 'Demo2026!')
ADMIN_PASSWORD = os.getenv('ADMIN_PASSWORD', 'Admin2026!')
# Payment provider: demo (local sandbox) or yookassa (real hosted checkout).
PAYMENT_PROVIDER = os.getenv('PAYMENT_PROVIDER', 'demo').lower()
APP_ENV = os.getenv('APP_ENV', 'development').lower()
YOOKASSA_SHOP_ID = os.getenv('YOOKASSA_SHOP_ID', '')
YOOKASSA_SECRET_KEY = os.getenv('YOOKASSA_SECRET_KEY', '')
PUBLIC_SITE_URL = os.getenv('PUBLIC_SITE_URL', 'http://localhost:5173').rstrip('/')
if PAYMENT_PROVIDER not in {'demo', 'yookassa'}:
    raise RuntimeError('PAYMENT_PROVIDER must be demo or yookassa')
if APP_ENV == 'production' and PAYMENT_PROVIDER == 'demo':
    raise RuntimeError('Production cannot use demo payments')


if DATABASE_URL.startswith('sqlite'):
    (ROOT / 'data').mkdir(parents=True, exist_ok=True)
engine = create_engine(DATABASE_URL, pool_pre_ping=True, connect_args={'check_same_thread': False} if DATABASE_URL.startswith('sqlite') else {})
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(180), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(256))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    orders: Mapped[list[Order]] = relationship(back_populates='user')

class Order(Base):
    __tablename__ = 'orders'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id'), index=True)
    car_id: Mapped[str] = mapped_column(String(32))
    finish: Mapped[str] = mapped_column(String(24))
    color: Mapped[str] = mapped_column(String(10))
    service_id: Mapped[str] = mapped_column(String(40))
    price: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(30), default='new')
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    comment: Mapped[str] = mapped_column(Text, default='')
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    user: Mapped[User] = relationship(back_populates='orders')

class Payment(Base):
    __tablename__ = 'payments'
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey('orders.id'), index=True)
    provider: Mapped[str] = mapped_column(String(24))
    provider_payment_id: Mapped[str | None] = mapped_column(String(100), unique=True, nullable=True)
    idempotency_key: Mapped[str] = mapped_column(String(64), unique=True)
    amount_kopeks: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(30), default='pending')
    checkout_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

CARS = {
    'audi-a4-b8': {'name':'Audi A4 B8','group':'sedan','factor':1.0,'model':'Audi A4 B8'},
    'hypercar': {'name':'Hypercar Concept','group':'coupe','factor':1.35,'model':'Hypercar Concept'},
    'wedge': {'name':'Wedge GT Concept','group':'coupe','factor':1.15,'model':'Wedge GT Concept'},
    'rally': {'name':'Rally-Raid Concept','group':'suv','factor':1.50,'model':'Rally-Raid Concept'},
}
SERVICES = {
    'full-wrap': {'name':'Полная оклейка кузова', 'base':120000},
    'partial-wrap': {'name':'Частичная оклейка', 'base':45000},
    'ppf': {'name':'Защитная PPF-плёнка', 'base':175000},
    'detail-care': {'name':'Детейлинг и подготовка', 'base':22000},
}
STATUSES = {'new':'Новый','confirmed':'Подтверждён','in_progress':'В работе','done':'Выполнен','cancelled':'Отменён'}
FINISHES = {'gloss','satin','matte'}

def price_for(car_id:str, service_id:str, finish:str)->int:
    if car_id not in CARS or service_id not in SERVICES or finish not in FINISHES:
        raise HTTPException(422,'Неизвестный автомобиль, услуга или тип плёнки')
    extra={'gloss':1.0,'satin':1.10,'matte':1.14}[finish]
    return int(round(SERVICES[service_id]['base']*CARS[car_id]['factor']*extra / 100)*100)

def secure_hash(password:str)->str:
    salt=secrets.token_bytes(16)
    digest=hashlib.pbkdf2_hmac('sha256',password.encode(),salt,260_000)
    return f'pbkdf2_sha256$260000${salt.hex()}${digest.hex()}'

def verify_password(password:str, stored:str)->bool:
    try:
        algo,n,salt,digest=stored.split('$')
        if algo!='pbkdf2_sha256': return False
        actual=hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),int(n))
        return hmac.compare_digest(actual,bytes.fromhex(digest))
    except (ValueError,TypeError):return False

def issue_token(user:User)->str:
    return jwt.encode({'sub':str(user.id),'role':'admin' if user.is_admin else 'client','exp':datetime.now(timezone.utc)+timedelta(hours=12)},JWT_SECRET,algorithm='HS256')

bearer = HTTPBearer(auto_error=False)

def get_db():
    with SessionLocal() as db:
        yield db

def current_user(credentials:Annotated[HTTPAuthorizationCredentials | None,Depends(bearer)],db:Annotated[Session,Depends(get_db)])->User:
    if not credentials:raise HTTPException(401,'Необходимо войти в личный кабинет')
    try:
        payload=jwt.decode(credentials.credentials,JWT_SECRET,algorithms=['HS256'])
        user=db.get(User,int(payload['sub']))
        if not user:raise ValueError('Missing user')
        return user
    except (jwt.PyJWTError,ValueError,KeyError):raise HTTPException(401,'Сессия истекла, войдите снова')

def admin_user(user:Annotated[User,Depends(current_user)])->User:
    if not user.is_admin:raise HTTPException(403,'Только для администратора')
    return user

class RegisterBody(BaseModel):
    name:str=Field(min_length=2,max_length=120)
    email:str=Field(min_length=5,max_length=180)
    password:str=Field(min_length=8,max_length=128)

class LoginBody(BaseModel):
    email:str
    password:str

class OrderBody(BaseModel):
    car_id:str
    finish:Literal['gloss','satin','matte']
    color:str=Field(pattern=r'^#[a-fA-F0-9]{6}$')
    service_id:str
    scheduled_at:datetime
    comment:str=Field(default='',max_length=600)

class StatusBody(BaseModel):
    status:Literal['new','confirmed','in_progress','done','cancelled']

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if DEMO_SEED: seed_demo()
    yield

app=FastAPI(title='DetailVision API',version='0.5.0',lifespan=lifespan)
app.add_middleware(CORSMiddleware,allow_origins=['http://localhost:5173','http://localhost:5174','http://127.0.0.1:5173','http://127.0.0.1:5174','http://localhost','https://localhost','capacitor://localhost'],allow_credentials=True,allow_methods=['*'],allow_headers=['*'])

@app.get('/api/health')
def health():return {'status':'ok','service':'detailvision-api','database':'connected'}

@app.get('/api/catalog')
def catalog():return {'cars':[{'id':k,**v} for k,v in CARS.items()],'services':[{'id':k,**v} for k,v in SERVICES.items()],'finishes':sorted(FINISHES)}

@app.post('/api/auth/register',status_code=201)
def register(body:RegisterBody,db:Annotated[Session,Depends(get_db)]):
    email=body.email.strip().lower()
    if '@' not in email or '.' not in email.rsplit('@',1)[-1]:raise HTTPException(422,'Некорректный email')
    if db.scalar(select(User).where(User.email==email)):raise HTTPException(409,'Email уже зарегистрирован')
    user=User(name=body.name.strip(),email=email,password_hash=secure_hash(body.password),is_admin=False)
    db.add(user);db.commit();db.refresh(user)
    return {'access_token':issue_token(user),'user':serialize_user(user)}

@app.post('/api/auth/login')
def login(body:LoginBody,db:Annotated[Session,Depends(get_db)]):
    user=db.scalar(select(User).where(User.email==body.email.strip().lower()))
    if not user or not verify_password(body.password,user.password_hash):raise HTTPException(401,'Неверный email или пароль')
    return {'access_token':issue_token(user),'user':serialize_user(user)}

def serialize_user(u:User):return {'id':u.id,'name':u.name,'email':u.email,'is_admin':u.is_admin}

def serialize_order(o:Order):
    return {'id':o.id,'user_id':o.user_id,'car_id':o.car_id,'car_name':CARS[o.car_id]['name'],'finish':o.finish,'color':o.color,'service_id':o.service_id,'service_name':SERVICES[o.service_id]['name'],'price':o.price,'status':o.status,'status_name':STATUSES[o.status],'scheduled_at':o.scheduled_at.isoformat(),'created_at':o.created_at.isoformat(),'comment':o.comment,'is_demo':o.is_demo,'client_name':o.user.name if o.user else ''}

@app.get('/api/auth/me')
def me(user:Annotated[User,Depends(current_user)]):return serialize_user(user)

@app.post('/api/orders',status_code=201)
def create_order(body:OrderBody,user:Annotated[User,Depends(current_user)],db:Annotated[Session,Depends(get_db)]):
    cost=price_for(body.car_id,body.service_id,body.finish)
    when=body.scheduled_at.replace(tzinfo=timezone.utc) if body.scheduled_at.tzinfo is None else body.scheduled_at
    if when<datetime.now(timezone.utc)-timedelta(days=1):raise HTTPException(422,'Дата записи не должна быть в прошлом')
    o=Order(user_id=user.id,car_id=body.car_id,service_id=body.service_id,finish=body.finish,color=body.color,price=cost,status='new',scheduled_at=when,comment=body.comment)
    db.add(o);db.commit();db.refresh(o)
    return serialize_order(o)

@app.get('/api/orders')
def my_orders(user:Annotated[User,Depends(current_user)],db:Annotated[Session,Depends(get_db)]):
    orders=db.scalars(select(Order).where(Order.user_id==user.id).order_by(Order.created_at.desc())).all()
    return {'orders':[serialize_order(o) for o in orders]}

@app.get('/api/admin/orders')
def admin_orders(admin:Annotated[User,Depends(admin_user)],db:Annotated[Session,Depends(get_db)],status:str|None=None):
    stmt=select(Order).order_by(Order.created_at.desc())
    if status:
        if status not in STATUSES:raise HTTPException(422,'Неизвестный статус')
        stmt=stmt.where(Order.status==status)
    return {'orders':[serialize_order(o) for o in db.scalars(stmt.limit(1500)).all()]}

@app.patch('/api/admin/orders/{order_id}')
def update_order(order_id:int,body:StatusBody,admin:Annotated[User,Depends(admin_user)],db:Annotated[Session,Depends(get_db)]):
    item=db.get(Order,order_id)
    if not item:raise HTTPException(404,'Заказ не найден')
    item.status=body.status;db.commit();db.refresh(item)
    return serialize_order(item)

# ---- Customer deposit payments ----------------------------------------------
# A booking is priced on the server. Charge 20% deposit only after confirmation.
# The order's work status is NOT a payment status. Never trust a browser redirect
# as proof of payment: only the provider's API can confirm a charge.

def serialize_payment(p: Payment) -> dict:
    return {
        'id': p.id, 'order_id': p.order_id, 'provider': p.provider,
        'status': p.status, 'amount_rub': p.amount_kopeks // 100,
        'checkout_url': p.checkout_url,
        'is_test': p.provider == 'demo',
    }

@app.get('/api/payments/my')
def my_payments(user: Annotated[User, Depends(current_user)], db: Annotated[Session, Depends(get_db)]):
    payments = db.scalars(
        select(Payment).join(Order, Payment.order_id == Order.id)
        .where(Order.user_id == user.id).order_by(Payment.created_at.desc())
    ).all()
    return {'payments': [serialize_payment(p) for p in payments]}

@app.post('/api/orders/{order_id}/payment', status_code=201)
async def start_payment(order_id: int, user: Annotated[User, Depends(current_user)],
                        db: Annotated[Session, Depends(get_db)]):
    order = db.get(Order, order_id)
    if not order or order.user_id != user.id:
        raise HTTPException(404, 'Заказ не найден')
    if order.is_demo:
        raise HTTPException(409, 'Синтетические заказы нельзя оплачивать')
    if order.status != 'confirmed':
        raise HTTPException(409, 'Предоплата доступна после подтверждения заявки менеджером')
    previous = db.scalars(select(Payment).where(Payment.order_id == order_id)
                          .order_by(Payment.id.desc())).all()
    for p in previous:
        if p.status == 'succeeded':
            raise HTTPException(409, 'Предоплата уже внесена')
        if p.status == 'pending' and p.checkout_url:
            return serialize_payment(p)
        if p.status == 'pending' and p.provider == 'demo':
            return serialize_payment(p)
    deposit_rub = max(1000, (order.price * 20 // 10000) * 100)  # 20%, rounded to ₽100
    # Deposit never exceeds the agreed total.
    deposit_rub = min(deposit_rub, order.price)
    if deposit_rub <= 0:
        raise HTTPException(409, 'Недопустимая сумма заказа')
    if PAYMENT_PROVIDER == 'yookassa':
        if not YOOKASSA_SHOP_ID or not YOOKASSA_SECRET_KEY:
            raise HTTPException(503, 'Магазин ЮKassa пока не подключён')
        if not PUBLIC_SITE_URL.startswith('https://'):
            raise HTTPException(503, 'Для онлайн-оплаты требуется HTTPS-адрес сайта')
    payment = Payment(order_id=order.id, provider=PAYMENT_PROVIDER,
                      amount_kopeks=deposit_rub * 100, status='pending',
                      idempotency_key=str(uuid.uuid4()))
    db.add(payment)
    db.commit()
    db.refresh(payment)
    if PAYMENT_PROVIDER == 'demo':
        return serialize_payment(payment)
    payload = {
        'amount': {'value': f'{deposit_rub}.00', 'currency': 'RUB'},
        'capture': True,
        'confirmation': {'type': 'redirect', 'return_url': f'{PUBLIC_SITE_URL}/#/account'},
        'description': f'DetailVision: предоплата заказа DV-{order.id}',
        'metadata': {'order_id': str(order.id), 'local_payment_id': str(payment.id)},
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                'https://api.yookassa.ru/v3/payments', json=payload,
                auth=(YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY),
                headers={'Idempotence-Key': payment.idempotency_key},
            )
            response.raise_for_status()
            data = response.json()
            payment.provider_payment_id = data['id']
            payment.checkout_url = data['confirmation']['confirmation_url']
            db.commit()
            db.refresh(payment)
            return serialize_payment(payment)
    except (httpx.HTTPError, KeyError, ValueError):
        payment.status = 'failed'
        db.commit()
        raise HTTPException(502, 'Платёжная страница недоступна. Повторите попытку.')

@app.post('/api/payments/{payment_id}/demo-confirm')
def demo_confirm(payment_id: int, user: Annotated[User, Depends(current_user)],
                 db: Annotated[Session, Depends(get_db)]):
    # Test-only confirmation, never available in production / real mode.
    if PAYMENT_PROVIDER != 'demo' or APP_ENV != 'development':
        raise HTTPException(404, 'Недоступно')
    payment = db.get(Payment, payment_id)
    order = db.get(Order, payment.order_id) if payment else None
    if not payment or not order or order.user_id != user.id:
        raise HTTPException(404, 'Платёж не найден')
    if payment.status == 'pending':
        payment.status = 'succeeded'
        db.commit()
        db.refresh(payment)
    return serialize_payment(payment)

@app.post('/api/payments/yookassa/notification')
async def yookassa_notification(request: Request, db: Annotated[Session, Depends(get_db)]):
    if PAYMENT_PROVIDER != 'yookassa' or not YOOKASSA_SHOP_ID or not YOOKASSA_SECRET_KEY:
        raise HTTPException(404, 'Недоступно')
    try:
        event = await request.json()
        provider_id = event['object']['id']
        if event.get('event') not in {'payment.succeeded', 'payment.canceled'}:
            return {'ok': True}
    except (KeyError, ValueError, TypeError):
        raise HTTPException(400, 'Некорректное уведомление')
    # YooKassa webhooks are not authenticated by a signature; fetch the payment
    # directly from the provider. A forged webhook cannot mark an order paid.
    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            response = await client.get(
                f'https://api.yookassa.ru/v3/payments/{provider_id}',
                auth=(YOOKASSA_SHOP_ID, YOOKASSA_SECRET_KEY),
            )
            response.raise_for_status()
        except httpx.HTTPError:
            raise HTTPException(503, 'Провайдер временно недоступен')
    data = response.json()
    payment = db.scalar(select(Payment).where(Payment.provider_payment_id == provider_id))
    if not payment:
        return {'ok': True}
    amount = data.get('amount', {})
    meta = data.get('metadata', {})
    if (str(meta.get('local_payment_id')) != str(payment.id) or
        str(meta.get('order_id')) != str(payment.order_id) or
        amount.get('currency') != 'RUB'):
        raise HTTPException(400, 'Несовпадение идентификаторов платежа')
    from decimal import Decimal, InvalidOperation
    try:
        value = int(Decimal(str(amount['value'])) * 100)
    except (InvalidOperation, KeyError, TypeError, ValueError):
        raise HTTPException(400, 'Некорректная сумма платежа')
    if value != payment.amount_kopeks:
        raise HTTPException(400, 'Несовпадение суммы платежа')
    status = data.get('status')
    if status == 'succeeded' and data.get('paid') is True:
        payment.status = 'succeeded'
    elif status == 'canceled' and payment.status != 'succeeded':
        payment.status = 'canceled'
    db.commit()
    return {'ok': True}

def order_features(o:Order)->list[float]:
    # only fields known at booking time (no information leakage from status)
    created=o.created_at.replace(tzinfo=timezone.utc) if o.created_at.tzinfo is None else o.created_at
    scheduled=o.scheduled_at.replace(tzinfo=timezone.utc) if o.scheduled_at.tzinfo is None else o.scheduled_at
    return [max(0,min(90,(scheduled-created).total_seconds()/86400)),o.price/10000.0,float(scheduled.month),float({'full-wrap':1,'partial-wrap':2,'ppf':3,'detail-care':4}[o.service_id]),float({'sedan':1,'coupe':2,'suv':3}[CARS[o.car_id]['group']])]

@app.get('/api/analytics/summary')
def analytics_summary(admin:Annotated[User,Depends(admin_user)],db:Annotated[Session,Depends(get_db)]):
    records=db.scalars(select(Order).order_by(Order.created_at)).all()
    by_status=Counter(o.status for o in records)
    by_car=Counter(CARS[o.car_id]['name'] for o in records)
    by_service=Counter(SERVICES[o.service_id]['name'] for o in records)
    by_finish=Counter(o.finish for o in records)
    monthly=defaultdict(lambda:{'orders':0,'revenue':0})
    for o in records:
        key=o.created_at.strftime('%Y-%m')
        monthly[key]['orders']+=1
        if o.status=='done':monthly[key]['revenue']+=o.price
    total=sum(o.price for o in records if o.status=='done')
    return {'demo_data':sum(o.is_demo for o in records),'total_orders':len(records),'total_revenue':total,'avg_check':round(total/max(1,by_status['done'])),'conversion_pct':round(100*by_status['done']/max(1,len(records)),1),'by_status':[{'name':STATUSES[k],'code':k,'value':by_status[k]} for k in STATUSES],'by_car':[{'name':k,'value':v} for k,v in by_car.most_common()],'by_finish':[{'name':k,'value':v} for k,v in by_finish.most_common()],'by_service':[{'name':k,'value':v} for k,v in by_service.most_common()],'monthly':[{'month':key,**val} for key,val in sorted(monthly.items())],'demo_only':all(o.is_demo for o in records) if records else True}

@app.get('/api/analytics/ml')
def ml_forecast(admin:Annotated[User,Depends(admin_user)],db:Annotated[Session,Depends(get_db)]):
    # Training labels are known only for finished synthetic demo orders.
    data=db.scalars(select(Order).where(Order.is_demo==True,Order.status.in_(['cancelled','done']))).all() # noqa: E712
    if len(data)<70:raise HTTPException(422,'Недостаточно синтетических завершённых заказов')
    X=np.asarray([order_features(o) for o in data],dtype=float)
    y=np.asarray([1 if o.status=='cancelled' else 0 for o in data])
    if len(set(y.tolist()))<2:raise HTTPException(422,'Требуются оба класса для обучения')
    train_x,test_x,train_y,test_y=train_test_split(X,y,test_size=0.25,random_state=42,stratify=y)
    model=make_pipeline(StandardScaler(),LogisticRegression(max_iter=1000,random_state=42))
    model.fit(train_x,train_y)
    probability=model.predict_proba(test_x)[:,1]
    validation={'accuracy':round(float(accuracy_score(test_y,probability>=.5)),3),'roc_auc':round(float(roc_auc_score(test_y,probability)),3),'train_rows':len(train_x),'test_rows':len(test_x),'positive_rate':round(float(y.mean()),3)}
    current=db.scalars(select(Order).where(Order.status.in_(['new','confirmed','in_progress'])).order_by(Order.created_at.desc()).limit(12)).all()
    risks=[]
    if current:
        current_probs=model.predict_proba(np.asarray([order_features(o) for o in current]))[:,1]
        risks=[{'id':o.id,'car':CARS[o.car_id]['name'],'risk_pct':round(float(p)*100,1),'category':'Высокий' if p>=.55 else 'Средний' if p>=.3 else 'Низкий','is_demo':o.is_demo} for o,p in zip(current,current_probs)]
    return {'algorithm':'LogisticRegression + StandardScaler','target':'Отмена заказа (1) / выполнение (0)','source':'Синтетические заказы, не реальные клиенты','validation':validation,'risk_predictions':risks,'features':['Дней до визита','Цена / 10 000 ₽','Месяц визита','Вид услуги','Класс автомобиля'],'warning':'Учебная модель. Вероятности отражают искусственные закономерности генератора, не применяйте их к настоящим клиентам.'}

def seed_demo():
    with SessionLocal() as db:
        client=db.scalar(select(User).where(User.email=='demo@detailvision.local'))
        admin=db.scalar(select(User).where(User.email=='admin@detailvision.local'))
        if not client:
            client=User(name='Демо-клиент',email='demo@detailvision.local',password_hash=secure_hash(DEMO_PASSWORD),is_admin=False)
            db.add(client);db.flush()
        if not admin:
            admin=User(name='Демо-администратор',email='admin@detailvision.local',password_hash=secure_hash(ADMIN_PASSWORD),is_admin=True)
            db.add(admin);db.flush()
        # Never destroy or overwrite existing orders on server restart.
        exists=db.scalar(select(func.count(Order.id)).where(Order.is_demo==True)) # noqa: E712
        if exists:
            db.commit();return
        rng=random.Random(20261127)
        now=datetime.now(timezone.utc)
        color_opts=['#555d6b','#17191d','#dce1e5','#a32342','#184db9','#7c4ddd']
        for i in range(360):
            car_id=rng.choice(list(CARS.keys()))
            service_id=rng.choices(list(SERVICES.keys()),weights=[4,3,3,2])[0]
            finish=rng.choice(sorted(FINISHES))
            price=price_for(car_id,service_id,finish)
            booked=now-timedelta(days=rng.randint(0,320),hours=rng.randint(0,23))
            lead_days=rng.randint(1,48)
            appointment=booked+timedelta(days=lead_days)
            # Artificial cancellation probabilities, entirely synthetic assumptions.
            score=-2.2+0.040*lead_days+0.000002*price+(0.20 if service_id=='ppf' else 0)+(0.22 if CARS[car_id]['group']=='suv' else 0)+(0.15 if appointment.month in [12,1,2] else 0)
            p_cancel=1/(1+np.exp(-score))
            cancelled=rng.random()<p_cancel
            if appointment>now:status='new' if rng.random()<.70 else 'confirmed'
            else:status='cancelled' if cancelled else 'done'
            db.add(Order(user_id=client.id if i%6==0 else admin.id,car_id=car_id,finish=finish,color=rng.choice(color_opts),service_id=service_id,price=price,status=status,scheduled_at=appointment,created_at=booked,comment='Синтетический тестовый заказ',is_demo=True))
        db.commit()
