import { useEffect, useMemo, useRef, useState } from 'react'
import { defaults, type Lab, type P } from './lab.ts'
import { draw, Maths, Plot } from './Lab.tsx'
import { field, lines, type Charge } from './landing-field.ts'
import { MODULES } from './modules.ts'
import './landing.css'
import { Icon } from './icons.tsx'

const go = (hash: string) => { location.hash = hash; scrollTo(0, 0) }
const to = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const length = (lab: Lab, p: P) => (typeof lab.duration === 'function' ? lab.duration(p) : lab.duration) ?? 0
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const find = (module: string, experiment: string) => {
  const m = MODULES.find(x => x.id === module)!
  return { m, e: m.experiments.find(x => x.id === experiment)! }
}
const DEMOS = [find('kinematics', 'projectile'), find('waves', 'shm'), find('energy', 'circle')]
const EXPERIMENTS = MODULES.reduce((n, m) => n + m.experiments.length, 0)
const CHAPTERS = MODULES.filter(m => m.experiments.some(e => e.lab))

/** a real experiment, running: the same view(p, t) the lab pages draw */
function useLive(lab: Lab, p: P, playing: boolean, rest = 0) {
  const [t, setT] = useState(rest)
  const dur = length(lab, p)
  useEffect(() => {
    if (!playing || !dur || still) { setT(Math.min(rest, dur)); return }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      // hold the last frame for a moment before starting again
      setT(Math.min(((now - start) / 1000) % (dur + 1.2), dur))
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, dur, lab, rest])
  const frame = lab.view(p, t)
  const svg = <svg viewBox="0 0 800 500" className="canvas" aria-hidden="true">{frame.shapes.map((s, i) => draw(s, i, () => {}))}</svg>
  return { frame, svg }
}

/**
 * The electric field of a few point charges, with the pointer as one more charge.
 * Lines are traced again when the pointer moves; test charges drift along the field all the time.
 */
function Field({ fixed, label }: { fixed: Charge[]; label?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [sign, setSign] = useState(1)
  const signRef = useRef(1)
  useEffect(() => { signRef.current = sign }, [sign])
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!
    let w = 0, h = 0, raf = 0, dirty = true, traced: number[][] = []
    const me = { x: -9999, y: -9999, on: false }
    const dots = Array.from({ length: 140 }, () => ({ x: 0, y: 0, age: 999 }))
    const size = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1)
      w = r.width; h = r.height
      cv.width = w * d; cv.height = h * d
      g.setTransform(d, 0, 0, d, 0, 0)
      dirty = true
    }
    const charges = (): Charge[] => {
      const cs = fixed.map(c => ({ x: c.x * w, y: c.y * h, q: c.q }))
      return me.on ? [...cs, { x: me.x, y: me.y, q: 1.4 * signRef.current }] : cs
    }
    const move = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect()
      me.x = e.clientX - r.left; me.y = e.clientY - r.top
      me.on = me.y > 0 && me.y < r.height && me.x > 0 && me.x < r.width
      dirty = true
    }
    const frame = () => {
      const cs = charges()
      if (dirty) { traced = lines(cs, w, h, 11); dirty = false }
      g.clearRect(0, 0, w, h)
      // lines brighten near the pointer so the bend is easy to see
      g.lineWidth = 1
      for (const pts of traced) {
        g.beginPath()
        g.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
        const near = me.on ? Math.exp(-((pts[0] - me.x) ** 2 + (pts[1] - me.y) ** 2) / 26000) : 0
        g.strokeStyle = `rgba(237, 234, 227, ${0.075 + 0.2 * near})`
        g.stroke()
      }
      // test charges ride the field from + to −
      const plus = cs.filter(c => c.q > 0)
      g.fillStyle = '#A9C7F5'
      for (const d of dots) {
        if (d.age > 260 || d.x < -20 || d.y < -20 || d.x > w + 20 || d.y > h + 20 || cs.some(c => c.q < 0 && (d.x - c.x) ** 2 + (d.y - c.y) ** 2 < 140)) {
          const c = plus[Math.floor(Math.random() * plus.length)]
          if (!c) continue
          const a = Math.random() * Math.PI * 2
          Object.assign(d, { x: c.x + 13 * Math.cos(a), y: c.y + 13 * Math.sin(a), age: Math.floor(Math.random() * 120) })
        }
        const f = field(cs, d.x, d.y), l = Math.hypot(f.ex, f.ey) || 1
        d.x += (1.6 * f.ex) / l; d.y += (1.6 * f.ey) / l; d.age++
        g.globalAlpha = Math.min(1, d.age / 30) * 0.85
        g.fillRect(d.x - 1, d.y - 1, 2, 2)
      }
      g.globalAlpha = 1
      for (const c of cs) {
        const pos = c.q > 0
        g.beginPath(); g.arc(c.x, c.y, 11 + 2 * Math.abs(c.q), 0, Math.PI * 2)
        g.fillStyle = pos ? '#2C2220' : '#1D2430'; g.fill()
        g.lineWidth = 1.4; g.strokeStyle = pos ? '#E39A86' : '#A9C7F5'; g.stroke()
        g.beginPath()
        g.moveTo(c.x - 5, c.y); g.lineTo(c.x + 5, c.y)
        if (pos) { g.moveTo(c.x, c.y - 5); g.lineTo(c.x, c.y + 5) }
        g.stroke()
      }
      if (!still) raf = requestAnimationFrame(frame)
    }
    size()
    const ro = new ResizeObserver(size)
    ro.observe(cv)
    addEventListener('pointermove', move, { passive: true })
    // only animate while it is on screen
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf)
      if (e.isIntersecting) raf = requestAnimationFrame(frame)
    })
    io.observe(cv)
    frame()
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move) }
  }, [fixed])
  return (
    <>
      <canvas ref={ref} className="field" aria-hidden="true" onClick={() => setSign(-sign)} />
      {label && <p className="field-hint"><i /> Your pointer is a {sign > 0 ? '+' : '−'}q charge. Click to flip it.</p>}
    </>
  )
}

const HERO_CHARGES: Charge[] = [{ x: 0.66, y: 0.3, q: 2 }, { x: 0.86, y: 0.62, q: -2 }, { x: 0.58, y: 0.78, q: 1 }, { x: 0.94, y: 0.18, q: -1 }]
const CLOSE_CHARGES: Charge[] = [{ x: 0.12, y: 0.5, q: 1.5 }, { x: 0.88, y: 0.5, q: -1.5 }]

function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <Field fixed={HERO_CHARGES} label />
      <div className="wrap hero-copy">
        <p className="eyebrow" data-in="0">Physics for JEE Main and Advanced</p>
        <h1 id="hero-title" data-in="1">Physics you can <em>touch</em>.<br />Equations that <em>move</em>.</h1>
        <p className="lede" data-in="2">Build a system from blocks, springs, circuits, lenses or charges. Axion draws the forces, writes the equations and plots the graphs from the one thing you built.</p>
        <div className="actions" data-in="3">
          <button className="primary" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
          <button className="quiet" onClick={() => to('chapters')}>Browse {CHAPTERS.length} chapters</button>
        </div>
      </div>
      <dl className="facts wrap" data-in="4">
        <div><dt>{EXPERIMENTS}</dt><dd>experiments</dd></div>
        <div><dt>{CHAPTERS.length}</dt><dd>JEE chapters</dd></div>
        <div><dt>4</dt><dd>builders</dd></div>
        <div><dt>0</dt><dd>sign-ups</dd></div>
      </dl>
    </section>
  )
}

function Showcase() {
  const [which, setWhich] = useState(0)
  const [playing, setPlaying] = useState(true)
  const { m, e } = DEMOS[which]
  const lab = e.lab!
  const [p, setP] = useState<P>(() => defaults(lab))
  useEffect(() => setP(defaults(lab)), [lab])
  const live = useLive(lab, p, playing)
  const knob = lab.controls.find(c => !c.options && !c.hidden && c.min !== undefined)
  return (
    <section className="showcase" id="lab" aria-labelledby="lab-title">
      <div className="wrap">
        <div className="split-head">
          <h2 id="lab-title" className="big-head">Change a number. <em>Watch everything agree.</em></h2>
          <p>The drawing, the equations and the graph come from the same state, so they can never disagree. Try the slider.</p>
        </div>
        <div className="app">
          <div className="app-bar">
            <img src="./logo.svg" alt="" width="64" height="16" />
            <span className="crumb">{m.title}</span><span className="crumb">{e.title}</span>
            <div className="tabs" role="group" aria-label="Example experiment">
              {DEMOS.map((d, i) => (
                <button key={d.e.id} aria-pressed={i === which} onClick={() => { setWhich(i); setPlaying(true) }}>{d.e.title}</button>
              ))}
            </div>
            <button className="icon" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}><Icon name={playing ? 'pause' : 'play'} size={14} /></button>
          </div>
          <div className="app-body">
            <div className="app-stage">{live.svg}</div>
            <aside className="app-eq">
              <h4>Equations</h4>
              {live.frame.equations.slice(0, 3).map(([title, math]) => (
                <div key={title}><h3>{title}</h3><Maths src={math} /></div>
              ))}
            </aside>
          </div>
          {knob && (
            <label className="knob">
              <span>{knob.label}</span>
              <input type="range" min={knob.min} max={knob.max} step={knob.step ?? 'any'} value={p[knob.key]} aria-label={knob.label}
                onChange={ev => setP({ ...p, [knob.key]: +ev.target.value })} />
              <b>{+p[knob.key].toFixed(2)} {knob.unit}</b>
            </label>
          )}
        </div>
      </div>
    </section>
  )
}

/** the syllabus as a numbered index; the chapter under the pointer runs beside it */
function Chapters() {
  const [at, setAt] = useState(0)
  const m = CHAPTERS[at]
  const lab = m.experiments.find(x => x.lab)!.lab!
  const p = useMemo(() => defaults(lab), [lab])
  const live = useLive(lab, p, true)
  return (
    <section className="chapters" id="chapters" aria-labelledby="chapters-title">
      <div className="wrap">
        <h2 id="chapters-title" className="big-head">The whole syllabus, <em>one working lab</em> per chapter.</h2>
        <div className="index">
          <ol className="index-list">
            {CHAPTERS.map((c, i) => (
              <li key={c.id}>
                <a href={`#/${c.id}`} className={i === at ? 'on' : ''} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)}>
                  <span className="no">{String(i + 1).padStart(2, '0')}</span>
                  <span className="name">{c.title}</span>
                  <span className="many">{c.experiments.length} {c.experiments.length === 1 ? 'lab' : 'labs'}</span>
                  <span className="go" aria-hidden="true">→</span>
                </a>
              </li>
            ))}
          </ol>
          <div className="preview" aria-hidden="true">
            <div className="preview-stage" key={m.id}>{live.svg}</div>
            <div className="preview-meta">
              <span className="preview-title">{m.title}</span>
              <ul>{m.experiments.map(x => <li key={x.id}>{x.title}</li>)}</ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** small drawings of the four builders, in the canvas's own colours */
function Drawing({ kind }: { kind: string }) {
  const ink = '#EDEAE3', blue = '#A9C7F5', red = '#E39A86', mute = '#5B5F67', green = '#7FD1AE'
  if (kind === 'mechanics')
    return (
      <svg viewBox="0 0 320 200" aria-hidden="true">
        <path d="M30 160 H290" stroke={mute} /><path d="M60 160 L250 160 L250 60 Z" fill="#20232A" stroke={ink} strokeWidth="1.5" />
        <g transform="rotate(-27.8 160 112)"><rect x="135" y="88" width="50" height="34" fill="#232A35" stroke={blue} strokeWidth="1.5" /></g>
        <path d="M160 112 V168" stroke={red} strokeWidth="2" /><path d="M160 172 l-4 -8 h8 z" fill={red} />
        <path d="M160 112 L136 66" stroke={red} strokeWidth="2" /><path d="M134 62 l1 9 l7 -4 z" fill={red} />
        <path d="M160 112 L205 88" stroke={blue} strokeWidth="2" /><path d="M209 86 l-9 0 l4 7 z" fill={blue} />
        <text x="208" y="80" fill={blue} className="t">F</text><text x="122" y="60" fill={red} className="t">N</text><text x="166" y="186" fill={red} className="t">mg</text>
      </svg>
    )
  if (kind === 'current')
    return (
      <svg viewBox="0 0 320 200" aria-hidden="true">
        <path d="M70 50 H140 M180 50 H250 V150 H70 V108 M70 92 V50" fill="none" stroke={ink} strokeWidth="1.5" />
        <rect x="140" y="42" width="40" height="16" fill="none" stroke={ink} strokeWidth="1.5" />
        <path d="M58 92 H82" stroke={ink} strokeWidth="2" /><path d="M64 108 H76" stroke={ink} strokeWidth="3" />
        <circle cx="250" cy="100" r="16" fill="#17181B" stroke={blue} strokeWidth="1.5" /><text x="244" y="106" fill={blue} className="t">A</text>
        <path d="M118 150 l-8 -6 v12 z" fill={blue} /><path d="M206 50 l8 -6 v12 z" fill={blue} />
        <text x="146" y="34" fill={ink} className="t">R₁</text><text x="34" y="105" fill={ink} className="t">ε</text>
      </svg>
    )
  if (kind === 'optics')
    return (
      <svg viewBox="0 0 320 200" aria-hidden="true">
        <path d="M20 100 H300" stroke={mute} strokeDasharray="4 4" />
        <path d="M160 40 Q172 100 160 160 Q148 100 160 40 Z" fill="#232A35" stroke={blue} strokeWidth="1.5" />
        <path d="M60 100 V64" stroke={ink} strokeWidth="2" /><path d="M60 60 l-4 8 h8 z" fill={ink} />
        <g fill="none" stroke="#F0C674" strokeWidth="1.3"><path d="M60 64 L160 64 L262 138" /><path d="M60 64 L262 136.7" /><path d="M60 64 L160 128 L262 138" /></g>
        <circle cx="211" cy="100" r="2.5" fill={mute} /><circle cx="109" cy="100" r="2.5" fill={mute} />
        <path d="M262 100 V132" stroke={blue} strokeWidth="2" /><path d="M262 138 l-4 -8 h8 z" fill={blue} />
      </svg>
    )
  return (
    <svg viewBox="0 0 320 200" aria-hidden="true">
      <rect x="150" y="20" width="150" height="160" fill="#A9C7F50D" stroke={mute} strokeDasharray="3 4" />
      {[40, 70, 100, 130, 160].map(y => [175, 215, 255].map(x => <text key={`${x}${y}`} x={x} y={y + 5} fill={mute} className="t">×</text>))}
      <path d="M20 150 H150 A60 60 0 0 0 150 30" fill="none" stroke={green} strokeWidth="1.6" />
      <circle cx="150" cy="30" r="5" fill={green} /><path d="M126 30 l9 -4.5 v9 z" fill={green} />
      <text x="282" y="196" fill={mute} className="t">B</text><text x="40" y="140" fill={green} className="t">v</text>
    </svg>
  )
}

const BUILDERS = [
  { kind: 'mechanics', title: 'Mechanics', href: '#/mechanics/builder', text: 'Blocks, inclines, pulleys, springs, walls, wedges, discs and rods. Free-body diagrams and constraint equations come out of what you place.' },
  { kind: 'current', title: 'Circuits', href: '#/current/builder', text: 'Cells, resistors, capacitors, inductors, diodes, AC sources and switches you can throw mid-run, each loop with its Kirchhoff equation.' },
  { kind: 'optics', title: 'Optics bench', href: '#/optics/bench', text: 'Lenses, mirrors, slabs and prisms with rays traced through every surface, white light split into its colours.' },
  { kind: 'fields', title: 'Charges and fields', href: '#/electrostatics/sandbox', text: 'Protons and electrons through uniform E and B regions, field lines and equipotentials, all in real SI units.' },
]

function Builders() {
  return (
    <section className="builders" id="builders" aria-labelledby="builders-title">
      <div className="wrap">
        <h2 id="builders-title" className="big-head">Not a standard setup? <em>Build it.</em></h2>
        <div className="builder-grid">
          {BUILDERS.map((b, i) => (
            <a key={b.kind} className="builder" href={b.href}>
              <div className="builder-art"><Drawing kind={b.kind} /></div>
              <div className="builder-text">
                <span className="no">{String.fromCharCode(65 + i)}</span>
                <div><h3>{b.title}</h3><p>{b.text}</p></div>
                <span className="go" aria-hidden="true">→</span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

function Steps() {
  const ghost = (x: number) => 9.8 * Math.sin(0.5) * x
  return (
    <section className="steps" id="how" aria-labelledby="how-title">
      <div className="wrap">
        <h2 id="how-title" className="big-head">Three habits <em>the lab builds</em>.</h2>
        <ol className="step-grid">
          <li>
            <span className="n">1</span><h3>Build the system</h3>
            <p>Drag objects onto the canvas. Strings snap to pulleys, springs tie to walls, blocks settle onto the surface under them.</p>
            <div className="frag tools">{['Block', 'Incline', 'Pulley', 'Spring', 'Wall', 'Wedge', 'Disc', 'Rod'].map(t => <span key={t}>{t}</span>)}</div>
          </li>
          <li>
            <span className="n">2</span><h3>Read the equations</h3>
            <p>Each number on screen comes from an equation you can see: Newton's laws, the constraints between bodies, the energy bookkeeping.</p>
            <div className="frag eq"><Maths src="a = [m_{1} − m_{2}|m_{1} + m_{2}] g" /><small>a = 1.96 m/s² · T = 23.52 N</small></div>
          </li>
          <li>
            <span className="n">3</span><h3>Change one thing</h3>
            <p>Mark a quantity as a variable. Results turn into multiples of where they started, and the graph keeps its first curve dashed.</p>
            <div className="frag var">
              <div className="chips"><span className="chip on">θ</span><span>a <b>×1.37</b></span><span>N <b>×0.86</b></span></div>
              <Plot title="Speed, m/s" x="t, s" from={0} to={3} f={x => 9.8 * Math.sin(0.7) * x} ghost={ghost} at={2} />
            </div>
          </li>
        </ol>
      </div>
    </section>
  )
}

export default function Landing() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    document.title = 'Axion: a physics lab for JEE'
    const on = () => setScrolled(scrollY > 8)
    addEventListener('scroll', on, { passive: true })
    return () => { removeEventListener('scroll', on); document.title = 'Axion' }
  }, [])
  return (
    <div className="landing">
      <a className="skip" href="#/mechanics/builder">Skip to the lab</a>
      <header className={`site-nav ${scrolled ? 'down' : ''}`}>
        <div className="wrap nav-row">
          <button className="brand" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Axion, back to top"><img src="./logo.svg" alt="Axion" width="104" height="26" /></button>
          <nav aria-label="Page">
            <button onClick={() => to('lab')}>The lab</button>
            <button onClick={() => to('chapters')}>Chapters</button>
            <button onClick={() => to('builders')}>Builders</button>
            <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">GitHub</a>
          </nav>
          <button className="primary small" onClick={() => go('#/mechanics/builder')}>Open the lab</button>
        </div>
      </header>
      <main>
        <Hero />
        <Showcase />
        <Chapters />
        <Builders />
        <Steps />
        <section className="close" aria-labelledby="close-title">
          <Field fixed={CLOSE_CHARGES} />
          <div className="wrap">
            <h2 id="close-title"><span>Build.</span> <em>Understand.</em> <span>Experiment.</span></h2>
            <button className="primary big" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
          </div>
        </section>
      </main>
      <footer className="site-foot">
        <div className="wrap foot-row">
          <img src="./logo.svg" alt="Axion" width="72" height="18" />
          <span>Free, open source and runs in your browser. Nothing to install, no account.</span>
          <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </footer>
    </div>
  )
}
