import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { CarScene, type SpinRequest } from './components/CarScene'
import type { Finish } from './components/CarModel'
import './App.css'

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

function getScreen(): 'home' | 'studio' {
  return location.hash.startsWith('#/studio') ? 'studio' : 'home'
}

function ArrowIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M5 19 19 5M8 5h11v11" /></svg>
}

function ArrowLeft() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="m14 6-6 6 6 6" /></svg>
}

function Mark() {
  return <span className="brand-mark" aria-hidden="true">D<span>V</span><b>°</b></span>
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

function Home({ openStudio }: { openStudio: (finish?: Finish) => void }) {
  const coverScrollRef = useRef<HTMLDivElement | null>(null)
  const [revealStep, setRevealStep] = useState(1)

  useEffect(() => {
    const updateReveal = () => {
      const element = coverScrollRef.current
      if (!element) return

      const rect = element.getBoundingClientRect()
      const distance = Math.max(
        1,
        element.offsetHeight - window.innerHeight
      )

      const progress = Math.max(
        0,
        Math.min(1, -rect.top / distance)
      )

      setRevealStep(
        progress >= 0.65 ? 3 :
          progress >= 0.25 ? 2 : 1
      )
    }

    updateReveal()

    window.addEventListener('scroll', updateReveal, {
      passive: true,
    })
    window.addEventListener('resize', updateReveal)

    return () => {
      window.removeEventListener('scroll', updateReveal)
      window.removeEventListener('resize', updateReveal)
    }
  }, [])

  useEffect(() => {
    const elems = Array.from(document.querySelectorAll<HTMLElement>('[data-enter]'))
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('entered')
          observer.unobserve(entry.target)
        }
      }
    }, { threshold: 0.12 })
    elems.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  return (
    <div className="home-page" id="top">
      <header className="home-header">
        <a href="#/" className="wordmark" aria-label="DetailVision — главная"><Mark /><span>DETAIL<span>VISION</span></span></a>
        <nav className="home-nav" aria-label="Разделы сайта"><a href="#materials">Материалы</a><a href="#idea">Концепция</a></nav>
        <button className="nav-open" type="button" onClick={() => openStudio()}>Открыть студию <ArrowIcon /></button>
      </header>
      <main>
        <div ref={coverScrollRef} className="cover-scroll-shell">
          <section
            className={`cover ${revealStep === 3 ? 'is-final' : ''}`}
            aria-labelledby="cover-heading"
          >
            <div className="cover-grain" />
            <div className="cover-metadata"><span><i className="live-pulse" /> INTERACTIVE AUTO LAB</span><span>INDEPENDENT DESIGN PROJECT / 2026</span></div>
            <div className="cover-title-block">
              <div className="overline">НОВЫЙ СПОСОБ УВИДЕТЬ СВОЮ МАШИНУ</div>
              
<h1 id="cover-heading">
  <span className="hero-line is-visible">
    <span>ОДНА МАШИНА.</span>
  </span>

  <span className={`hero-line ${revealStep >= 2 ? 'is-visible' : ''}`}>
    <span>ТЫСЯЧИ</span>
  </span>

  <span className={`hero-line ${revealStep >= 3 ? 'is-visible' : ''}`}>
    <span>ОБРАЗОВ.</span>
  </span>
</h1>

              <p>Примеряй плёнки на 3D-автомобиль ещё до оклейки. Крути, экспериментируй, сохраняй.</p>
              <button type="button" className="giant-cta" onClick={() => openStudio()}><span>ЗАЙТИ В 3D-СТУДИЮ</span><span className="cta-arrow"><ArrowIcon /></span></button>
            </div>
            <div className="cover-car" aria-hidden="true"><CarScene color="#7b8191" finish="satin" mode="hero" /></div>
            <div className="cover-object-label">ПРОБУЙ НА ВКУС.<br />ДВИГАЙ ОБРАЗЦЫ ↗</div>
            <div className="floating-stack" aria-label="Интерактивные образцы плёнок">
              <FilmSpecimen material="gloss" number="01" open={openStudio} />
              <FilmSpecimen material="satin" number="02" open={openStudio} />
              <FilmSpecimen material="matte" number="03" open={openStudio} />
            </div>
            <div className="cover-bottom"><span>SCROLL TO EXPLORE <span className="scroll-arrow">↓</span></span><span>DRAG / DISCOVER / DRIVE</span></div>
          </section>
          </div>
          <section className="manifesto" id="idea">
            <div className="index-label">001 / ИДЕЯ</div>
            <div data-enter className="manifesto-copy"><span className="micro-plus">✳</span><h2>НЕ НУЖНО<br />ПРЕДСТАВЛЯТЬ.<br /><em>НУЖНО УВИДЕТЬ.</em></h2></div>
            <p data-enter>Матовая чёрная или сочный металлик? Иногда один оттенок меняет всё. Мы даём возможность поэкспериментировать до того, как машину коснётся плёнка.</p>
          </section>

          <section className="films-section" id="materials">
            <div className="films-heading" data-enter><div className="index-label">002 / КОЛЛЕКЦИЯ</div><h2>ТРИ<br />СОСТОЯНИЯ<span> СВЕТА.</span></h2><p>Не просто палитра. Каждая текстура меняет то, как автомобиль играет со светом.</p></div>
            <div className="films-grid">
              {finishes.map((entry, index) => (
                <button type="button" className={`film-poster film-poster-${entry.id}`} key={entry.id} onClick={() => openStudio(entry.id)} data-enter>
                  <div className="film-poster-head"><span>0{index + 1} / 03</span><span>FILM SAMPLE <ArrowIcon /></span></div>
                  <div className="poster-sculpture" aria-hidden="true"><div className="sculpture-cut"><div className="sculpture-shine" /></div></div>
                  <div className="film-poster-foot"><span className="poster-name">{entry.name}</span><span>{entry.description}</span></div>
                </button>
              ))}
            </div>
          </section>

          <section className="exit-section" data-enter>
            <div className="index-label">003 / THE EXPERIENCE</div>
            <span className="exit-star" aria-hidden="true">✳</span>
            <h2>ПОСМОТРИ<br /><em>НА СВОЙ АВТО</em><br />ПО-НОВОМУ.</h2>
            <button type="button" onClick={() => openStudio()}>ЗАПУСТИТЬ КОНФИГУРАТОР <ArrowIcon /></button>
            <div className="exit-footer"><span>DETAILVISION — DIGITAL DETAILING LAB</span><span>НАСТОЯЩАЯ AUDI A4 B8 — СЛЕДУЮЩИЙ ЭТАП</span></div>
          </section>
      </main>
      <footer className="home-footer"><span>DETAILVISION © 2026</span><span>DESIGNED FOR THE NEXT LOOK</span><a href="#top">НАВЕРХ ↑</a></footer>
    </div>
  )
}

function Studio({
  closeStudio,
  color,
  setColor,
  finish,
  setFinish,
}: {
  closeStudio: () => void
  color: string
  setColor: (color: string) => void
  finish: Finish
  setFinish: (finish: Finish) => void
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
      vehicle: 'Audi A4 B8 — concept placeholder model, not authentic geometry',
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
        <span className="studio-state"><i className="live-pulse" /> LIVE CONFIGURATOR <span className="state-v">V 0.3</span></span>
      </header>

      <main className="studio-body">
        <div className="studio-halo" aria-hidden="true" />
        <div className="studio-bigtype" aria-hidden="true">A4<span> / B8</span></div>
        <div className="studio-intro"><div className="kicker">01 / ТВОЯ СЦЕНА</div><h1>СМОТРИ<br /><em>ПОД ЛЮБЫМ</em><br />УГЛОМ.</h1><p>Концепт-модель для тестирования. Точная 3D Audi A4 B8 будет подключена следующим этапом.</p></div>
        <div className="studio-visual" aria-label="3D-модель автомобиля. Мышью или одним пальцем поворачивай, колёсиком или двумя пальцами приближай">
          <CarScene color={compare ? '#555d6b' : color} finish={compare ? 'gloss' : finish} mode="studio" view={view} spin={spin} />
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
          <div className="dock-heading"><span>02 / СОБЕРИ СВОЙ ОБРАЗ</span><strong>AUDI A4 B8 <span>CONCEPT</span></strong></div>
          <div className="dock-controls">
            <div className="dock-colors"><div className="dock-label">ЦВЕТ ПЛЁНКИ <span>{activePaint.name}</span></div><div className="palette" role="group" aria-label="Цвет плёнки">
              {paints.map(item => <button key={item.code} type="button" title={item.name} aria-label={`Цвет ${item.name}`} aria-pressed={color === item.hex} className={`paint-dot ${color === item.hex ? 'active' : ''}`} onClick={() => { setColor(item.hex); setCompare(false) }} style={{ '--paint': item.hex } as CSSProperties} />)}
            </div></div>
            <div className="dock-finishes"><div className="dock-label">ПОКРЫТИЕ <span>{activeFinish.name}</span></div><div className="finish-pills" role="group" aria-label="Тип плёнки">{finishes.map(item => <button type="button" key={item.id} aria-pressed={finish === item.id} className={finish === item.id ? 'active' : ''} onClick={() => { setFinish(item.id); setCompare(false) }}>{item.name}</button>)}</div></div>
            <div className="dock-actions"><button className={`compare-toggle ${compare ? 'active' : ''}`} type="button" aria-pressed={compare} onClick={() => setCompare(value => !value)}>{compare ? 'ПОКАЗАТЬ ПЛЁНКУ' : 'ДО / ПОСЛЕ'} <span>↔</span></button><button className="save-button" type="button" onClick={saveConfig}>{saved ? 'СОХРАНЕНО ✓' : 'СОХРАНИТЬ'} <ArrowIcon /></button></div>
          </div>
        </div>
      </main>
      <div className="studio-disclaimer">Визуальный прототип: цвет на экране может отличаться от реальной плёнки. Модель седана пока демонстрационная.</div>
    </div>
  )
}

export default function App() {
  const [screen, setScreen] = useState<'home' | 'studio'>(getScreen)
  const [color, setColor] = useState('#555d6b')
  const [finish, setFinish] = useState<Finish>('gloss')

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

  return screen === 'studio'
    ? <Studio closeStudio={closeStudio} color={color} setColor={setColor} finish={finish} setFinish={setFinish} />
    : <Home openStudio={openStudio} />
}
