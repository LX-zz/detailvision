import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { CarScene, type SpinRequest } from './components/CarScene'
import type { Finish } from './components/CarModel'
import './App.css'
import './audi-integration.css'
import Dashboard from './Dashboard'
import { CAR_OPTIONS, carName, type CarId } from './cars'

type Paint = { name: string; hex: string; code: string }
type CarView = 'perspective' | 'front' | 'side' | 'rear'

const paints: Paint[] = [
  { name: 'Graphite', hex: '#555d6b', code: 'GR-01' },
  { name: 'Obsidian', hex: '#17191d', code: 'BK-02' },
  { name: 'Pearl', hex: '#dce1e5', code: 'WH-03' },
  { name: 'Chrome', hex: '#a5b9c5', code: 'SL-04' },
  { name: 'Crimson', hex: '#a32342', code: 'RD-05' },
  { name: 'Electric blue', hex: '#184db9', code: 'BL-06' },
  { name: 'Iris', hex: '#7c4ddd', code: 'PU-07' },
  { name: 'Emerald', hex: '#176d60', code: 'GN-08' },
]

const finishes: { id: Finish; name: string; sub: string; description: string }[] = [
  { id: 'gloss', name: 'Глянец', sub: '01 / GLOSS', description: 'Отражает свет и подчёркивает линии' },
  { id: 'satin', name: 'Сатин', sub: '02 / SATIN', description: 'Мягкие блики и глубокая текстура' },
  { id: 'matte', name: 'Мат', sub: '03 / MATTE', description: 'Бархатистый характер без блеска' },
]

const views: { id: CarView; label: string; short: string }[] = [
  { id: 'perspective', label: '3/4', short: '3/4' },
  { id: 'front', label: 'Спереди', short: 'Фронт' },
  { id: 'side', label: 'Сбоку', short: 'Профиль' },
  { id: 'rear', label: 'Сзади', short: 'Тыл' },
]

function getScreen(): 'home' | 'studio' | 'account' {
  if (location.hash.startsWith('#/studio')) return 'studio'
  if (location.hash.startsWith('#/account')) return 'account'
  return 'home'
}

function ArrowIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 19 5M8 5h11v11"/></svg>
}

function ArrowLeft() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m14 6-6 6 6 6"/></svg>
}

function Mark() {
  return <span className="brand-mark atelier-studio-mark" aria-hidden="true">D/V</span>
}

function FilmSpecimen({
  material,
  number,
  open,
}: {
  material: Finish
  number: string
  open: (finish: Finish) => void
}) {
  const [shift, setShift] = useState({ x: 0, y: 0 })
  const drag = useRef<{ startX: number; startY: number; initialX: number; initialY: number; dragged: boolean } | null>(null)
  const spec = finishes.find(item => item.id === material)!

  function pointerDown(e: PointerEvent<HTMLButtonElement>) {
    drag.current = { startX: e.clientX, startY: e.clientY, initialX: shift.x, initialY: shift.y, dragged: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function pointerMove(e: PointerEvent<HTMLButtonElement>) {
    if (!drag.current) return
    const dx = e.clientX - drag.current.startX
    const dy = e.clientY - drag.current.startY
    if (Math.abs(dx) + Math.abs(dy) > 6) drag.current.dragged = true
    setShift({ x: Math.max(-125, Math.min(125, drag.current.initialX + dx)), y: Math.max(-90, Math.min(90, drag.current.initialY + dy)) })
  }
  function pointerEnd() {
    if (!drag.current) return
    const dragged = drag.current.dragged
    drag.current = null
    if (!dragged) open(material)
  }

  return (
    <button
      className={`film-specimen specimen-${material}`}
      type="button"
      aria-label={`Перетащить образец ${spec.name} или открыть конфигуратор`}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerEnd}
      onPointerCancel={() => { drag.current = null }}
      style={{ '--dx': `${shift.x}px`, '--dy': `${shift.y}px` } as CSSProperties}
    >
      <span className="specimen-corner">{number} / DV LAB</span>
      <span className="specimen-material" aria-hidden="true"><span className="specimen-reflection" /></span>
      <span className="specimen-footer"><strong>{spec.name}</strong><span>{spec.sub}</span></span>
    </button>
  )
}

function Home({ openStudio, openAccount }: { openStudio: (finish?: Finish) => void; openAccount: () => void }) {
  const coverScrollRef = useRef<HTMLDivElement | null>(null)
  const [scrollProgress, setScrollProgress] = useState(0)

  // Привязываем появление текста, света и машины к реальной прокрутке.
  useEffect(() => {
    let frame = 0

    const updateScroll = () => {
      if (frame) return

      frame = window.requestAnimationFrame(() => {
        frame = 0
        const element = coverScrollRef.current
        if (!element) return

        const rect = element.getBoundingClientRect()
        const distance = Math.max(1, element.offsetHeight - window.innerHeight)
        const progress = Math.max(0, Math.min(1, -rect.top / distance))
        setScrollProgress(progress)
      })
    }

    updateScroll()
    window.addEventListener('scroll', updateScroll, { passive: true })
    window.addEventListener('resize', updateScroll)

    return () => {
      window.removeEventListener('scroll', updateScroll)
      window.removeEventListener('resize', updateScroll)
      window.cancelAnimationFrame(frame)
    }
  }, [])

  // Наблюдатель для остальных секций: включаем появление при входе в экран.
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>('[data-enter]'))
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('entered')
          observer.unobserve(entry.target)
        }
      }
    }, { threshold: 0.12 })

    elements.forEach((element) => observer.observe(element))
    return () => observer.disconnect()
  }, [])

  const reveal = (start: number, end: number) =>
    Math.max(0, Math.min(1, (scrollProgress - start) / (end - start)))

  const secondLine = reveal(0.12, 0.38)
  const thirdLine = reveal(0.40, 0.66)
  const carReveal = reveal(0.52, 0.82)
  const samplesReveal = reveal(0.73, 0.95)

  const lineStyle = (amount: number): CSSProperties => ({
    opacity: amount,
    transform: `translateY(${(1 - amount) * 105}%)`,
    filter: `blur(${(1 - amount) * 12}px)`,
  })

  return (
    <div className="home-page" id="top">
      <header className={`home-header atelier-header ${scrollProgress > 0.04 ? 'is-condensed' : ''}`}>
        <a href="#/" className="atelier-brand" aria-label="DetailVision — главная">
          <span className="atelier-brand-symbol">D<span>/</span>V</span>
          <span className="atelier-brand-name">
            <strong>DETAILVISION</strong>
            <small>AUTOMOTIVE ATELIER</small>
          </span>
        </a>

        <nav className="atelier-nav" aria-label="Навигация по сайту">
          <a href="#materials">01 / Материалы</a>
          <a href="#idea">02 / Концепция</a>
          <button type="button" className="dv-menu-button" onClick={openAccount}>03 / Кабинет</button>
        </nav>

        <button className="atelier-header-cta" type="button" onClick={openAccount}>
          <span>Личный кабинет</span>
          <span className="atelier-header-arrow"><ArrowIcon /></span>
        </button>
      </header>

      <main>
        <div ref={coverScrollRef} className="cover-scroll-shell atelier-scroll-shell">
          <section
            className="cover atelier-cover"
            aria-labelledby="cover-heading"
            style={{ '--light-position': `${25 + scrollProgress * 55}%` } as CSSProperties}
          >
            <div className="cover-grain" aria-hidden="true" />
            <div className="cover-metadata">
              <span><i className="live-pulse" /> DETAILVISION / MATERIAL STUDY</span>
              <span>DESIGNED TO BE EXPERIENCED / 2026</span>
            </div>

            <div className="cover-title-block">
              <div className="overline">THE ART OF AUTOMOTIVE FINISH</div>
              <h1 id="cover-heading" className="atelier-heading">
                <span className="atelier-line">
                  <span className="atelier-line-content">МАТЕРИАЛ.</span>
                </span>
                <span className="atelier-line">
                  <span className="atelier-line-content" style={lineStyle(secondLine)}>СВЕТ.</span>
                </span>
                <span className="atelier-line atelier-line-muted">
                  <span className="atelier-line-content" style={lineStyle(thirdLine)}>ХАРАКТЕР.</span>
                </span>
              </h1>
              <p>Цвет — лишь начало. Исследуй, как материал меняет свет, линии и характер автомобиля.</p>
              <button type="button" className="giant-cta" onClick={() => openStudio()}>
                <span>ЗАЙТИ В 3D-СТУДИЮ</span>
                <span className="cta-arrow"><ArrowIcon /></span>
              </button>
            </div>

            <div
              className="cover-car atelier-cover-car"
              aria-hidden="true"
              style={{
                opacity: 0.08 + carReveal * 0.84,
                transform: `translateX(${(1 - carReveal) * 110}px) scale(${0.92 + carReveal * 0.08})`,
              }}
            >
              <CarScene color="#7b8191" finish="satin" mode="hero" />
            </div>

            <div className="cover-object-label">НЕ ПРОСТО ЦВЕТ.<br />ИГРА СВЕТА И ФАКТУРЫ.</div>

            <div
              className="floating-stack atelier-samples"
              aria-label="Интерактивные образцы плёнок"
              style={{
                opacity: samplesReveal,
                transform: `translateY(${(1 - samplesReveal) * 90}px)`,
                pointerEvents: samplesReveal > 0.90 ? 'auto' : 'none',
                visibility: samplesReveal > 0 ? 'visible' : 'hidden',
              }}
            >
              <FilmSpecimen material="gloss" number="01" open={openStudio} />
              <FilmSpecimen material="satin" number="02" open={openStudio} />
              <FilmSpecimen material="matte" number="03" open={openStudio} />
            </div>

            <div className="cover-bottom">
              <span>ПРОКРУЧИВАЙ, ЧТОБЫ РАСКРЫТЬ <span className="scroll-arrow">↓</span></span>
              <span>001 / SURFACE, LIGHT, CHARACTER</span>
            </div>
          </section>
        </div>

        <section className="manifesto" id="idea">
          <div className="index-label">001 / ФИЛОСОФИЯ</div>
          <div data-enter className="manifesto-copy">
            <span className="micro-plus" aria-hidden="true">✳</span>
            <h2>ОБРАЗ<br />НАЧИНАЕТСЯ<br /><em>С ПОВЕРХНОСТИ.</em></h2>
          </div>
          <p data-enter>Матовый графит или глубокий глянец? Один материал может изменить восприятие формы. В DetailVision ты видишь возможный результат до оклейки.</p>
        </section>

        <section className="films-section" id="materials">
          <div className="films-heading" data-enter>
            <div className="index-label">002 / МАТЕРИАЛЫ</div>
            <h2>ТРИ<br />ХАРАКТЕРА<span> СВЕТА.</span></h2>
            <p>В каждом покрытии — свой язык отражений. Исследуй глянец, сатин и мат.</p>
          </div>
          <div className="films-grid">
            {finishes.map((entry, index) => (
              <button
                type="button"
                className={`film-poster film-poster-${entry.id}`}
                key={entry.id}
                onClick={() => openStudio(entry.id)}
                data-enter
              >
                <div className="film-poster-head">
                  <span>0{index + 1} / 03</span>
                  <span>MATERIAL SAMPLE <ArrowIcon /></span>
                </div>
                <div className="poster-sculpture" aria-hidden="true">
                  <div className="sculpture-cut"><div className="sculpture-shine" /></div>
                </div>
                <div className="film-poster-foot">
                  <span className="poster-name">{entry.name}</span>
                  <span>{entry.description}</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className="exit-section" data-enter>
          <div className="index-label">003 / YOUR EXPERIENCE</div>
          <span className="exit-star" aria-hidden="true">✳</span>
          <h2>УВИДЬ<br /><em>ДРУГУЮ ГРАНЬ</em><br />СВОЕГО АВТО.</h2>
          <button type="button" onClick={() => openStudio()}>
            ОТКРЫТЬ 3D-СТУДИЮ <ArrowIcon />
          </button>
          <button type="button" className="dv-home-cabinet" onClick={openAccount}>ОФОРМИТЬ ЗАКАЗ ↗</button>
          <div className="exit-footer">
            <span>DETAILVISION — AUTOMOTIVE ATELIER</span>
            <span>AUDI A4 B8 / REAL-TIME CONFIGURATOR</span>
          </div>
        </section>
      </main>

      <footer className="home-footer">
        <span>DETAILVISION © 2026</span>
        <span>3D-МОДЕЛЬ: <a href="https://sketchfab.com/3d-models/audi-a4-b8-70f0688e077b4933a740150e9d946642" target="_blank" rel="noreferrer">Ruletă</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></span>
        <a href="#top">НАВЕРХ ↑</a>
      </footer>
    </div>
  )
}

function Studio({
  closeStudio,
  color,
  setColor,
  finish,
  setFinish,
  vehicleId,
  setVehicleId,
  openAccount,
}: {
  closeStudio: () => void
  color: string
  setColor: (color: string) => void
  finish: Finish
  setFinish: (finish: Finish) => void
  vehicleId: CarId
  setVehicleId: (car: CarId) => void
  openAccount: () => void
}) {
  const [view, setView] = useState<CarView>('perspective')
  const [spin, setSpin] = useState<SpinRequest>({ id: 0, direction: 1 })
  const [compare, setCompare] = useState(false)
  const [saved, setSaved] = useState(false)
  const activePaint = paints.find(item => item.hex === color) ?? paints[0]
  const activeFinish = finishes.find(item => item.id === finish) ?? finishes[0]

  function saveConfig() {
    const json = JSON.stringify({
      project: 'DetailVision',
      vehicle: carName(vehicleId),
      film: { name: activePaint.name, code: activePaint.code, color: color, finish },
      created: new Date().toISOString(),
    }, null, 2)
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'detailvision-configuration.json'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setSaved(true)
    window.setTimeout(() => setSaved(false), 2500)
  }
  function setAngle(next: CarView) {
    setView(next)
  }
  function spinCar(direction: -1 | 1) {
    setSpin(prev => ({ id: prev.id + 1, direction }))
  }

  return (
    <div className="studio-page">
      <header className="studio-header">
        <button className="studio-back" type="button" onClick={closeStudio}><ArrowLeft /> <span>НАЗАД НА САЙТ</span></button>
        <span className="studio-identity"><Mark /> DETAILVISION <span className="identity-sub">/ STUDIO</span></span>
        <span className="studio-state"><i className="live-pulse" /> LIVE CONFIGURATOR <span className="state-v">V 0.4</span></span>
      </header>

      <main className="studio-body">
        <div className="studio-halo" aria-hidden="true" />
          <div className="studio-intro"><div className="kicker">01 / ТВОЯ СЦЕНА</div><h1>ТВОЙ ЦВЕТ.<br /><em>ТВОЙ ХАРАКТЕР.</em></h1><p>Audi A4 B8 в интерактивном 3D. Вращай, приближай и примеряй покрытия.</p></div>
        <div className="studio-visual" aria-label="3D-модель автомобиля. Мышью или одним пальцем поворачивай, колёсиком или двумя пальцами приближай">
          <CarScene color={compare ? '#555d6b' : color} finish={compare ? 'gloss' : finish} mode="studio" view={view} spin={spin} vehicleId={vehicleId} />
        </div>
        <div className="dv-car-selector">
          <span>АВТОМОБИЛЬ / 3D-КАТАЛОГ</span>
          <select aria-label="Выбрать 3D-автомобиль" value={vehicleId} onChange={event => { setVehicleId(event.target.value as CarId); setCompare(false) }}>
            {CAR_OPTIONS.map(car => <option key={car.id} value={car.id}>{car.name}</option>)}
          </select>
          <small>{CAR_OPTIONS.find(car => car.id === vehicleId)?.caption}</small>
        </div>
        <div className="studio-tip"><span className="desktop-tip">МЫШЬ: ВРАЩАТЬ · КОЛЁСИКО: ПРИБЛИЖАТЬ</span><span className="mobile-tip">СВАЙП: ПОВОРОТ · ДВА ПАЛЬЦА: МАСШТАБ</span></div>
        <div className="angle-panel">
          <div className="angle-heading">РАКУРС <span>01 / 04</span></div>
          <div className="angle-buttons" role="group" aria-label="Выбор ракурса">
            {views.map(item => <button type="button" key={item.id} className={view === item.id ? 'selected' : ''} aria-pressed={view === item.id} onClick={() => setAngle(item.id)}>{item.label}</button>)}
          </div>
          <div className="orbit-buttons" role="group" aria-label="Повернуть автомобиль кнопками">
            <button type="button" onClick={() => spinCar(-1)} aria-label="Повернуть машину влево на 45 градусов">↶</button>
            <button type="button" onClick={() => spinCar(1)} aria-label="Повернуть машину вправо на 45 градусов">↷</button>
          </div>
        </div>

        <div className="studio-dock">
          <div className="dock-heading"><span>02 / СОБЕРИ СВОЙ ОБРАЗ</span><strong>{carName(vehicleId).toUpperCase()} <span>3D</span></strong></div>
          <div className="dock-controls">
            <div className="dock-colors"><div className="dock-label">ЦВЕТ ПЛЁНКИ <span>{activePaint.name}</span></div><div className="palette" role="group" aria-label="Цвет плёнки">
              {paints.map(item => <button key={item.code} type="button" title={item.name} aria-label={`Цвет ${item.name}`} aria-pressed={color===item.hex} className={`paint-dot ${color === item.hex ? 'active' : ''}`} onClick={() => { setColor(item.hex); setCompare(false) }} style={{ '--paint': item.hex } as CSSProperties} />)}
            </div></div>
            <div className="dock-finishes"><div className="dock-label">ПОКРЫТИЕ <span>{activeFinish.name}</span></div><div className="finish-pills" role="group" aria-label="Тип плёнки">{finishes.map(item => <button type="button" key={item.id} aria-pressed={finish === item.id} className={finish === item.id ? 'active' : ''} onClick={() => { setFinish(item.id); setCompare(false) }}>{item.name}</button>)}</div></div>
            <div className="dock-actions"><button className={`compare-toggle ${compare ? 'active' : ''}`} type="button" aria-pressed={compare} onClick={() => setCompare(value => !value)}>{compare ? 'ПОКАЗАТЬ ПЛЁНКУ' : 'ДО / ПОСЛЕ'} <span>↔</span></button><button className="save-button" type="button" onClick={saveConfig}>{saved ? 'СОХРАНЕНО ✓' : 'СОХРАНИТЬ'} <ArrowIcon /></button><button className="dv-order-cta" type="button" onClick={openAccount}>ОФОРМИТЬ ЗАКАЗ ↗</button></div>
          </div>
        </div>
      </main>
      <div className="studio-disclaimer">Цвет покрытия на экране может отличаться от реального. Audi: <a href="https://sketchfab.com/3d-models/audi-a4-b8-70f0688e077b4933a740150e9d946642" target="_blank" rel="noreferrer">Ruletă</a> · CC BY 4.0. Другие модели — оригинальные демонстрационные 3D-концепты DetailVision.</div>
    </div>
  )
}

export default function App() {
  const [screen, setScreen] = useState<'home' | 'studio' | 'account'>(getScreen)
  const [color, setColor] = useState('#555d6b')
  const [finish, setFinish] = useState<Finish>('gloss')
  const [vehicleId, setVehicleId] = useState<CarId>('audi-a4-b8')

  useEffect(() => {
    const sync = () => setScreen(getScreen())
    window.addEventListener('hashchange', sync)
    return () => window.removeEventListener('hashchange', sync)
  }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [screen])

  function openStudio(selectedFinish?: Finish) {
    if (selectedFinish) setFinish(selectedFinish)
    if (location.hash !== '#/studio') location.hash = '#/studio'
    else setScreen('studio')
  }
  function closeStudio() { location.hash = '#/' }
  function openAccount() { location.hash = '#/account' }

  if (screen === 'account') return <Dashboard initialCar={vehicleId} initialFinish={finish} initialColor={color} openStudio={() => openStudio()} goHome={closeStudio} />
  if (screen === 'studio') return <Studio closeStudio={closeStudio} color={color} setColor={setColor} finish={finish} setFinish={setFinish} vehicleId={vehicleId} setVehicleId={setVehicleId} openAccount={openAccount} />
  return <Home openStudio={openStudio} openAccount={openAccount} />
}
