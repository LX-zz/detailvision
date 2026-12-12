import { useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CAR_OPTIONS, carName, type CarId } from './cars'
import type { Finish } from './components/CarModel'
import './dashboard.css'
import { Capacitor } from '@capacitor/core'
import { Browser } from '@capacitor/browser'

type User = { id: number; name: string; email: string; is_admin: boolean }
type Order = { id: number; car_id: CarId; car_name: string; finish: Finish; color: string; service_id: string; service_name: string; price: number; status: string; status_name: string; scheduled_at: string; created_at: string; is_demo: boolean; client_name: string; comment: string }
type AuthResponse = { access_token: string; user: User }
type Payment = { id: number; order_id: number; amount_rub: number; status: string; provider: string; checkout_url: string | null; is_test: boolean }
type Summary = { total_orders: number; total_revenue: number; avg_check: number; conversion_pct: number; demo_data: number; by_status: { name: string; code: string; value: number }[]; by_car: { name: string; value: number }[]; by_service: { name: string; value: number }[]; by_finish: { name: string; value: number }[]; monthly: { month: string; orders: number; revenue: number }[] }
type MLResult = { algorithm: string; source: string; warning: string; validation: { accuracy: number; roc_auc: number; train_rows: number; test_rows: number; positive_rate: number }; risk_predictions: { id: number; car: string; risk_pct: number; category: string; is_demo: boolean }[]; features: string[] }
const TOKEN_KEY = 'dv_access_token'
// Native Android uses an HTTPS API origin; web dev keeps Vite's /api proxy.
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
const STATUSES = [{id:'new',name:'Новый'},{id:'confirmed',name:'Подтверждён'},{id:'in_progress',name:'В работе'},{id:'done',name:'Выполнен'},{id:'cancelled',name:'Отменён'}]
const SERVICES = [
 { id: 'full-wrap', name: 'Полная оклейка кузова', price: 120000 },
 { id: 'partial-wrap', name: 'Частичная оклейка', price: 45000 },
 { id: 'ppf', name: 'Защитная PPF-плёнка', price: 175000 },
 { id: 'detail-care', name: 'Детейлинг и подготовка', price: 22000 },
]
const rub = (v:number) => new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0}).format(v)
const niceDate = (v:string) => new Date(v).toLocaleDateString('ru-RU',{day:'2-digit',month:'short',year:'numeric'})
const depositAmount = (order:Order) => Math.min(order.price, Math.max(1000, Math.floor(order.price * 20 / 10000) * 100))
const finishName = (f:Finish) => ({gloss:'Глянец',satin:'Сатин',matte:'Мат'}[f])

async function call<T>(path:string, init:RequestInit={}):Promise<T> {
  const token=sessionStorage.getItem(TOKEN_KEY)
  const res=await fetch(`${API_BASE}/api${path}`, {
    ...init,
    headers:{ ...(init.body?{'Content-Type':'application/json'}:{}), ...(token?{'Authorization':`Bearer ${token}`} : {}), ...init.headers }
  })
  const data:unknown=await res.json().catch(()=>({detail:'Нет ответа от API. Запусти backend на порту 8000.'}))
  if(!res.ok){
    const detail=(data as {detail?:unknown}).detail
    throw new Error(typeof detail==='string'? detail : `HTTP ${res.status}. Проверь backend.`)
  }
  return data as T
}

function MiniBars({ rows, color='#b6aa98' }: {rows:{name:string;value:number}[];color?:string}){
  const max=Math.max(1,...rows.map(x=>x.value))
  return <div className="dv-bars">{rows.map((r,i)=><div className="dv-bar-row" key={`${r.name}-${i}`}><span title={r.name}>{r.name}</span><div className="dv-bar-track"><div style={{width:`${r.value/max*100}%`,background:color}}/></div><b>{r.value}</b></div>)}</div>
}
function TrendChart({ rows, type }:{rows:Summary['monthly'];type:'orders'|'revenue'}){
  const vals=rows.slice(-10)
  const max=Math.max(1,...vals.map(v=>v[type]))
  const points=vals.map((v,i)=>`${30+i*(680/Math.max(1,vals.length-1))},${186-v[type]/max*145}`).join(' ')
  return <div className="dv-trend"><svg viewBox="0 0 760 235" role="img" aria-label={`График ${type==='orders'?'количества заказов':'выручки'} по месяцам`} preserveAspectRatio="none">
    {[42,90,138,186].map(y=><line key={y} x1="30" x2="735" y1={y} y2={y} stroke="#626365" strokeOpacity=".23" strokeDasharray="4 8"/>) }
    {vals.length>1&&<><polyline points={points} fill="none" stroke="#c5b8a5" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"/>{vals.map((v,i)=><circle key={v.month} cx={30+i*(680/Math.max(1,vals.length-1))} cy={186-v[type]/max*145} r="4" fill="#efe8dd"/>)}</>}
    {vals.map((v,i)=><text key={v.month} x={30+i*(680/Math.max(1,vals.length-1))} y="224" fill="#a0a4ad" fontSize="12" textAnchor="middle">{v.month.slice(5)}</text>)}
  </svg></div>
}

export default function Dashboard({ initialCar, initialFinish, initialColor, openStudio, goHome }:{ initialCar:CarId; initialFinish:Finish; initialColor:string; openStudio:()=>void; goHome:()=>void }){
  const [user,setUser]=useState<User|null>(null)
  const [screen,setScreen]=useState<'login'|'register'>('login')
  const [authName,setAuthName]=useState('')
  const [email,setEmail]=useState('')
  const [password,setPassword]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [tab,setTab]=useState<'orders'|'new'|'payments'|'analytics'|'manage'>('orders')
  const [orders,setOrders]=useState<Order[]>([])
  const [allOrders,setAllOrders]=useState<Order[]>([])
  const [payments,setPayments]=useState<Record<number,Payment>>({})
  const [paymentNotice,setPaymentNotice]=useState('')
  const [summary,setSummary]=useState<Summary|null>(null)
  const [ml,setMl]=useState<MLResult|null>(null)
  const [showRevenue,setShowRevenue]=useState(false)
  const [car,setCar]=useState<CarId>(initialCar)
  const [finish,setFinish]=useState<Finish>(initialFinish)
  const [color,setColor]=useState(initialColor)
  const [service,setService]=useState('full-wrap')
  const [date,setDate]=useState(()=>{ const d=new Date();d.setDate(d.getDate()+5);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}T12:00` })
  const [comment,setComment]=useState('')
  const myStats=useMemo(()=>({total:orders.length,active:orders.filter(o=>['new','confirmed','in_progress'].includes(o.status)).length,spent:orders.filter(o=>o.status==='done').reduce((n,o)=>n+o.price,0)}),[orders])
  const realOrders=useMemo(()=>orders.filter(o=>!o.is_demo),[orders])
  const estimate=useMemo(()=>Math.round((SERVICES.find(s=>s.id===service)?.price??0)*(CAR_OPTIONS.find(c=>c.id===car)?.baseFactor??1)*({gloss:1,satin:1.10,matte:1.14}[finish])/100)*100,[car,service,finish])

  const refreshOrders=useCallback(async()=>{ const result=await call<{orders:Order[]}>('/orders');setOrders(result.orders)},[])
  const refreshPayments=useCallback(async()=>{
    const result=await call<{payments:Payment[]}>('/payments/my')
    const byOrder: Record<number,Payment>={}
    for(const payment of result.payments){ if(!byOrder[payment.order_id])byOrder[payment.order_id]=payment }
    setPayments(byOrder)
  },[])
  const refreshAdmin=useCallback(async()=>{const [a,b,c]=await Promise.all([call<{orders:Order[]}>('/admin/orders'),call<Summary>('/analytics/summary'),call<MLResult>('/analytics/ml')]);setAllOrders(a.orders);setSummary(b);setMl(c)},[])

  useEffect(()=>{
    if(!sessionStorage.getItem(TOKEN_KEY))return
    call<User>('/auth/me').then(setUser).catch(()=>sessionStorage.removeItem(TOKEN_KEY))
  },[])
  useEffect(()=>{
    if(!user)return
    refreshOrders().catch(e=>setError(String(e)))
    refreshPayments().catch(e=>setError(String(e)))
    if(user.is_admin) refreshAdmin().catch(e=>setError(String(e)))
  },[user,refreshOrders,refreshAdmin,refreshPayments])

  async function submitAuth(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError('');setBusy(true)
    try{
      const a=await call<AuthResponse>(screen==='login'?'/auth/login':'/auth/register',{method:'POST',body:JSON.stringify(screen==='login'?{email,password}:{name:authName,email,password})})
      sessionStorage.setItem(TOKEN_KEY,a.access_token);setUser(a.user);setPassword('')
    }catch(err){setError(err instanceof Error?err.message:String(err))}finally{setBusy(false)}
  }
  async function submitOrder(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setBusy(true);setError('')
    try{
      await call('/orders',{method:'POST',body:JSON.stringify({car_id:car,finish,color,service_id:service,scheduled_at:new Date(date).toISOString(),comment})})
      await refreshOrders();if(user?.is_admin)await refreshAdmin();setTab('orders');setComment('')
    }catch(err){setError(err instanceof Error?err.message:String(err))}finally{setBusy(false)}
  }
  async function startCheckout(orderId:number){
    setBusy(true);setError('');setPaymentNotice('')
    try{
      const p=await call<Payment>(`/orders/${orderId}/payment`,{method:'POST'})
      await refreshPayments()
      if(p.checkout_url){
        if(Capacitor.isNativePlatform()) await Browser.open({url:p.checkout_url})
        else window.open(p.checkout_url,'_blank','noopener,noreferrer')
        setPaymentNotice('Открой платёжную страницу. После оплаты нажми «Обновить статусы» — подтверждение поступит от платёжной системы.')
      }else if(p.is_test){setPaymentNotice('Создан тестовый платёж. Деньги не списываются: нажми «Тест: подтвердить» рядом с заказом.')}
    }catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  async function confirmDemoPayment(paymentId:number){
    setBusy(true);setError('')
    try{await call(`/payments/${paymentId}/demo-confirm`,{method:'POST'});await refreshPayments();setPaymentNotice('Тестовая предоплата отмечена успешно. Реальных списаний не было.')}
    catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  async function setStatus(id:number,status:string){
    setBusy(true);setError('')
    try{await call(`/admin/orders/${id}`,{method:'PATCH',body:JSON.stringify({status})});await Promise.all([refreshAdmin(),refreshOrders()])}
    catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
  }
  function logOut(){sessionStorage.removeItem(TOKEN_KEY);setUser(null);setOrders([]);setPayments({});setSummary(null);setMl(null);setTab('orders')}
  return <div className="dv-page">
    <header className="dv-header">
      <button className="dv-logo" onClick={goHome}><b>D/V</b><span>DETAILVISION<small>PRIVATE SERVICE</small></span></button>
      <nav className="dv-topnav"><button onClick={goHome}>Главная</button><button onClick={openStudio}>3D-студия</button><span> / Личный кабинет</span></nav>
      {user&&<button className="dv-outline" onClick={logOut}>Выйти</button>}
    </header>
    {!user ? <main className="dv-auth">
      <div className="dv-auth-image"><div className="dv-kicker">DETAILVISION / CLIENT EXPERIENCE</div><h1>ТВОЙ АВТО.<br/><em>ТВОЙ ВЫБОР.</em></h1><p>Создавай заказы на оклейку, сохраняй параметры плёнки и отслеживай статус работы.</p></div>
      <form className="dv-auth-form dv-panel" onSubmit={submitAuth}>
        <p className="dv-kicker">ЛИЧНОЕ ПРОСТРАНСТВО / 01</p>
        <h2>{screen==='login'?'Войти в кабинет':'Создать аккаунт'}</h2>
        {screen==='register'&&<label>Имя<input required minLength={2} placeholder="Имя" value={authName} onChange={e=>setAuthName(e.target.value)}/></label>}
        <label>Email<input type="email" required placeholder="you@example.com" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
        <label>Пароль<input required minLength={8} type="password" autoComplete={screen==='login'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Не менее 8 символов"/></label>
        {error&&<div className="dv-error" role="alert">{error}</div>}
        <button disabled={busy} className="dv-primary" type="submit">{busy?'Загрузка...':screen==='login'?'Войти':'Зарегистрироваться'} <span>↗</span></button>
        <button type="button" className="dv-textlink" onClick={()=>{setScreen(screen==='login'?'register':'login');setError('')}}>{screen==='login'?'Нет аккаунта? Регистрация':'Уже есть аккаунт? Войти'}</button>
        <div className="dv-demo-accounts"><b>ДЕМО-ДОСТУП</b><button type="button" onClick={()=>{setScreen('login');setEmail('demo@detailvision.local');setPassword('Demo2026!')}}>Клиент / подставить данные</button><button type="button" onClick={()=>{setScreen('login');setEmail('admin@detailvision.local');setPassword('Admin2026!')}}>Администратор / подставить данные</button></div>
        <p className="dv-footnote">Тестовый проект: данные и цены демонстрационные. Сначала запусти API через Docker.</p>
      </form>
    </main>:<main className="dv-dashboard">
      <div className="dv-dash-intro"><div><p className="dv-kicker">PRIVATE DESK / {user.is_admin?'ADMINISTRATOR':'CLIENT'}</p><h1>Здравствуйте, {user.name}.</h1><p>Управление заказами и аналитика детейлинг-центра</p></div><div className="dv-user-circle">{user.name.slice(0,1).toUpperCase()}</div></div>
      <div className="dv-tabs" role="tablist" aria-label="Разделы кабинета">
        <button aria-selected={tab==='orders'} className={tab==='orders'?'active':''} onClick={()=>setTab('orders')}>Мои заказы</button>
        <button aria-selected={tab==='new'} className={tab==='new'?'active':''} onClick={()=>setTab('new')}>Новый заказ +</button>
        <button aria-selected={tab==='payments'} className={tab==='payments'?'active':''} onClick={()=>{setTab('payments');refreshOrders().catch(e=>setError(String(e)));refreshPayments().catch(e=>setError(String(e)))}}>Оплата / 20%</button>
        {user.is_admin&&<><button aria-selected={tab==='analytics'} className={tab==='analytics'?'active':''} onClick={()=>setTab('analytics')}>Аналитика / ML</button><button aria-selected={tab==='manage'} className={tab==='manage'?'active':''} onClick={()=>setTab('manage')}>Все заказы</button></>}
      </div>
      {error&&<div className="dv-error" role="alert">{error}</div>}
      {tab==='orders'&&<section className="dv-panel dv-section"><div className="dv-section-head"><div><p className="dv-kicker">ORDERS / HISTORY</p><h2>История заказов</h2></div><button className="dv-secondary" onClick={()=>setTab('new')}>Оформить заказ ↗</button></div>
        <div className="dv-client-stat-grid"><Stat label="Заказов в истории" value={String(myStats.total)} note="включая демо"/><Stat label="Активные заявки" value={String(myStats.active)} note="ожидают исполнения"/><Stat label="Выполненных на сумму" value={rub(myStats.spent)} note="включая демо"/></div>
        {paymentNotice&&<div className="dv-payment-notice">{paymentNotice}</div>}
        <button type="button" className="dv-outline" disabled={busy} onClick={()=>{refreshOrders();refreshPayments()}}>Обновить статусы оплаты</button>
        <OrderTable orders={orders} payments={payments} busy={busy} onCheckout={startCheckout} onDemoConfirm={confirmDemoPayment}/>
      </section>}
      {tab==='payments'&&<section className="dv-panel dv-section dv-pay-center">
        <div className="dv-section-head">
          <div><p className="dv-kicker">CHECKOUT / PAYMENTS</p><h2>Оплата заказов</h2></div>
          <button type="button" className="dv-outline" disabled={busy} onClick={()=>{refreshOrders().catch(e=>setError(String(e)));refreshPayments().catch(e=>setError(String(e)))}}>Обновить статусы</button>
        </div>
        <p className="dv-pay-intro">После подтверждения заявки можно внести предоплату 20% от согласованной стоимости. В локальной демоверсии платёж можно проверить без списания денег.</p>
        <div className="dv-pay-metrics">
          <Stat label="Созданные вами заказы" value={String(realOrders.length)} note="без синтетических данных" />
          <Stat label="Ожидают предоплаты" value={String(realOrders.filter(o=>o.status==='confirmed'&&payments[o.id]?.status!=='succeeded').length)} note="подтверждены менеджером" />
          <Stat label="Предоплата получена" value={String(realOrders.filter(o=>payments[o.id]?.status==='succeeded').length)} note="успешные платежи" />
        </div>
        {user.is_admin&&<div className="dv-pay-help">Вы вошли как администратор. Чтобы проверить оплату, создай новый заказ в этом кабинете, затем открой «Все заказы» и установи статус «Подтверждён». Вернись сюда: появится кнопка предоплаты.</div>}
        {paymentNotice&&<div className="dv-payment-notice">{paymentNotice}</div>}
        {realOrders.length===0 ? <div className="dv-pay-empty"><h3>Пока нет заказов, доступных для оплаты</h3><p>Демонстрационные заказы, созданные автоматически для аналитики, не оплачиваются. Создай собственную заявку — она появится здесь.</p><button className="dv-primary" type="button" onClick={()=>setTab('new')}>Создать заказ <span>↗</span></button></div> :
          <div className="dv-pay-list">{realOrders.map(o=>{
            const payment=payments[o.id]
            return <article className="dv-pay-order" key={o.id}>
              <div className="dv-pay-order-head"><div><span className="dv-kicker">ЗАКАЗ DV-{String(o.id).padStart(4,'0')}</span><h3>{o.car_name}</h3><p>{o.service_name}</p></div><span className={`dv-status status-${o.status}`}>{o.status_name}</span></div>
              <div className="dv-pay-order-amount"><div><small>Стоимость заказа</small><strong>{rub(o.price)}</strong></div><div><small>Предоплата · 20%</small><strong>{rub(payment?.amount_rub??depositAmount(o))}</strong></div></div>
              {payment?.status==='succeeded' ? <div className="dv-pay-success">Предоплата получена {payment.is_test?'· тестовый платёж':''}</div> :
               payment?.status==='pending' ? <div className="dv-pay-actions"><p>Платёж создан. {payment.is_test?'Это тестовый платёж: реального списания не будет.':'Ожидаем подтверждения платёжной системы.'}</p>
                  {payment.is_test ? <button className="dv-pay-button" type="button" disabled={busy} onClick={()=>confirmDemoPayment(payment.id)}>Тест: подтвердить оплату</button> : payment.checkout_url ? <button className="dv-pay-button" type="button" disabled={busy} onClick={()=>startCheckout(o.id)}>Открыть страницу оплаты</button> : null}
               </div> : o.status==='confirmed' ? <div className="dv-pay-actions"><p>Менеджер подтвердил заявку. Можно внести предоплату.</p><button className="dv-pay-button" type="button" disabled={busy} onClick={()=>startCheckout(o.id)}>Перейти к предоплате · {rub(depositAmount(o))}</button></div> :
                <div className="dv-pay-await">{o.status==='new'?'Ожидает подтверждения менеджера. После подтверждения здесь появится кнопка оплаты.':o.status==='cancelled'?'Заказ отменён — оплата недоступна.':'Для этого статуса заказа новая предоплата недоступна.'}</div>}
            </article>
          })}</div>}
        <p className="dv-footnote">Реальная оплата картой заработает после подключения магазина ЮKassa, серверных ключей и публичного HTTPS API. Тестовое подтверждение денег не переводит.</p>
      </section>}
      {tab==='new'&&<section className="dv-booking-layout">
        <form className="dv-panel dv-form dv-section" onSubmit={submitOrder}><p className="dv-kicker">BOOKING / PERSONAL CONFIGURATION</p><h2>Новый заказ</h2>
          <div className="dv-two-fields"><label>Автомобиль<select value={car} onChange={e=>setCar(e.target.value as CarId)}>{CAR_OPTIONS.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label>Услуга<select value={service} onChange={e=>setService(e.target.value)}>{SERVICES.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></div>
          <div className="dv-two-fields"><label>Тип покрытия<select value={finish} onChange={e=>setFinish(e.target.value as Finish)}><option value="gloss">Глянец</option><option value="satin">Сатин</option><option value="matte">Мат</option></select></label><label>Цвет плёнки<input type="color" value={color} onChange={e=>setColor(e.target.value)}/></label></div>
          <label>Желаемая дата визита<input required type="datetime-local" value={date} onChange={e=>setDate(e.target.value)}/></label>
          <label>Комментарий к заказу<textarea rows={4} maxLength={600} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Дополнительные пожелания"/></label>
          <button disabled={busy} className="dv-primary" type="submit">{busy?'Сохраняем...':'Отправить заявку'} <span>↗</span></button>
        </form>
        <aside className="dv-panel dv-receipt dv-section"><p className="dv-kicker">YOUR CONFIGURATION / 02</p><h3>{carName(car)}</h3><span>Покрытие: {finishName(finish)}</span><div className="dv-color-preview" style={{background:color}}/><div className="dv-price-label">Предварительный расчёт</div><strong>{rub(estimate)}</strong><p>Стоимость предварительная. После подтверждения заявки менеджером можно внести предоплату 20%. В демонстрационном режиме деньги не списываются.</p><button className="dv-secondary" onClick={openStudio}>Вернуться в 3D-студию ↗</button></aside>
      </section>}
      {tab==='manage'&&user.is_admin&&<section className="dv-panel dv-section"><div className="dv-section-head"><div><p className="dv-kicker">OPERATIONS / ORDER MANAGEMENT</p><h2>Управление заказами</h2></div><span className="dv-muted">Всего: {allOrders.length}</span></div><div className="dv-table-wrapper"><table><thead><tr><th>№</th><th>Клиент / автомобиль</th><th>Услуга</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>{allOrders.slice(0,120).map(o=><tr key={o.id}><td>DV-{String(o.id).padStart(4,'0')}{o.is_demo&&<small> ДЕМО</small>}</td><td>{o.client_name}<small>{o.car_name}</small></td><td>{o.service_name}</td><td>{rub(o.price)}</td><td><select disabled={busy} value={o.status} onChange={e=>setStatus(o.id,e.target.value)}>{STATUSES.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></td></tr>)}</tbody></table></div><p className="dv-footnote">Для удобства на экране первые 120 записей, аналитика рассчитывается по всей базе.</p></section>}
      {tab==='analytics'&&user.is_admin&&<div className="dv-analytics">
        <div className="dv-analytics-note">DEMO DATA / SYNTHETIC ORDERS — Статистика включает {summary?.demo_data??0} синтетических заявок. Это не настоящая выручка.</div>
        <div className="dv-stat-grid"><Stat label="Всего заказов" value={String(summary?.total_orders??'—')} note="в базе"/><Stat label="Выручка выполненных" value={summary?rub(summary.total_revenue):'—'} note="демо-данные"/><Stat label="Средний чек" value={summary?rub(summary.avg_check):'—'} note="по выполненным"/><Stat label="Доля выполненных" value={summary?`${summary.conversion_pct}%`:'—'} note="от всех заказов"/></div>
        <section className="dv-panel dv-section"><div className="dv-section-head"><div><p className="dv-kicker">TREND / OPERATIONS</p><h2>Динамика заказов</h2></div><div className="dv-switch"><button className={!showRevenue?'active':''} onClick={()=>setShowRevenue(false)}>Заказы</button><button className={showRevenue?'active':''} onClick={()=>setShowRevenue(true)}>Выручка</button></div></div>{summary&&<TrendChart rows={summary.monthly} type={showRevenue?'revenue':'orders'}/>}</section>
        <div className="dv-analytics-cols"><section className="dv-panel dv-section"><p className="dv-kicker">DISTRIBUTION</p><h2>Статусы</h2>{summary&&<MiniBars rows={summary.by_status}/>}</section><section className="dv-panel dv-section"><p className="dv-kicker">PRODUCT MIX</p><h2>Модели и услуги</h2>{summary&&<MiniBars rows={summary.by_car.slice(0,5)} color="#b9c9c7"/>}<hr/>{summary&&<MiniBars rows={summary.by_service.slice(0,4)} color="#d0b6a4"/>}</section></div>
        <section className="dv-panel dv-section dv-ml"><div className="dv-section-head"><div><p className="dv-kicker">ML LAB / LOGISTIC REGRESSION</p><h2>Оценка риска отмены</h2></div><span className="dv-ml-pill">УЧЕБНАЯ МОДЕЛЬ</span></div><p>Логистическая регрессия, StandardScaler и разделение на обучающую и тестовую выборки. Модель обучается на синтетических заказах с известным исходом.</p>{ml?<><div className="dv-ml-kpis"><Stat label="ROC-AUC" value={String(ml.validation.roc_auc)} note="тестовый набор"/><Stat label="Accuracy" value={`${Math.round(ml.validation.accuracy*100)}%`} note="тестовый набор"/><Stat label="Обучение / тест" value={`${ml.validation.train_rows} / ${ml.validation.test_rows}`} note="синтетические строки"/></div><div className="dv-ml-results"><h3>Прогноз для открытых заявок</h3>{ml.risk_predictions.length?ml.risk_predictions.map(r=><div key={r.id} className="dv-risk-row"><span>DV-{String(r.id).padStart(4,'0')}<small>{r.car}{r.is_demo?' · Демо':''}</small></span><div className="dv-risk-track"><i style={{width:`${r.risk_pct}%`}}/></div><b>{r.risk_pct}%</b></div>):<p>Нет заявок для оценки.</p>}</div><div className="dv-ml-warning">{ml.warning}</div></>:<p>Загрузка ML-модели…</p>}</section>
      </div>}
    </main>}
    <footer className="dv-footer"><span>DETAILVISION / PRIVATE SERVICE</span><span>Платежи: тестовый режим или ЮKassa после подключения магазина. Демо-заказы не оплачиваются.</span></footer>
  </div>
}
function Stat({label,value,note}:{label:string;value:string;note:string}){return <div className="dv-stat"><span>{label}</span><b>{value}</b><small>{note}</small></div>}
function OrderTable({orders,payments,busy,onCheckout,onDemoConfirm}:{orders:Order[];payments:Record<number,Payment>;busy:boolean;onCheckout:(id:number)=>void;onDemoConfirm:(id:number)=>void}){
 return orders.length ? <div className="dv-table-wrapper"><table><thead><tr><th>Номер</th><th>Автомобиль</th><th>Услуга / плёнка</th><th>Дата визита</th><th>Сумма</th><th>Статус</th><th>Оплата</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>DV-{String(o.id).padStart(4,'0')}{o.is_demo&&<small> ДЕМО</small>}</td><td>{o.car_name}<small><i className="dv-small-dot" style={{background:o.color}}/>{o.color}</small></td><td>{o.service_name}<small>{finishName(o.finish)}</small></td><td>{niceDate(o.scheduled_at)}</td><td>{rub(o.price)}</td><td><span className={`dv-status status-${o.status}`}>{o.status_name}</span></td><td>
        {payments[o.id]?.status==='succeeded' ? <span className="dv-paid">Предоплата внесена</span> :
         payments[o.id]?.status==='pending' ? <div className="dv-payment-actions"><small>Ожидает подтверждения · {rub(payments[o.id].amount_rub)}</small>
           {payments[o.id].checkout_url&&<button disabled={busy} onClick={()=>onCheckout(o.id)}>Открыть оплату</button>}
           {payments[o.id].is_test&&<button disabled={busy} onClick={()=>onDemoConfirm(payments[o.id].id)}>Тест: подтвердить</button>}</div> :
         o.status==='confirmed'&&!o.is_demo ? <button className="dv-pay-button" disabled={busy} onClick={()=>onCheckout(o.id)}>Предоплата 20%</button> :
         <small>{o.is_demo?'Демо-заказ':o.status==='new'?'Ждёт менеджера':'—'}</small>}
      </td></tr>)}</tbody></table></div> : <div className="dv-empty">Пока нет заказов. Открой вкладку «Новый заказ», чтобы создать первый.</div>
}
