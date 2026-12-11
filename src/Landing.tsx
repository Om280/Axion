import { useEffect, useMemo, useRef, useState } from 'react'
import { defaults, type Lab, type P } from './lab.ts'
import { draw, Maths } from './Lab.tsx'
import { field, lines, type Charge } from './landing-field.ts'
import { question } from './landing-question.ts'
import { MODULES } from './modules.ts'
import './landing.css'

const go = (hash: string) => { location.hash = hash; scrollTo(0, 0) }
const to = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const length = (lab: Lab, p: P) => (typeof lab.duration === 'function' ? lab.duration(p) : lab.duration) ?? 0
const still = matchMedia('(prefers-reduced-motion: reduce)').matches

const CHAPTERS = MODULES.filter(m => m.experiments.some(e => e.lab))
const EXPERIMENTS = MODULES.reduce((n, m) => n + m.experiments.length, 0)
const PROJECTILE = MODULES.find(m => m.id === 'kinematics')!.experiments.find(e => e.id === 'projectile')!.lab!

/** the lab's own frame at time t; plays once (or loops) while asked to */
function useFrame(lab: Lab, p: P, mode: 'rest' | 'once' | 'loop', rest = 0) {
  const dur = length(lab, p)
  const [t, setT] = useState(rest)
  useEffect(() => {
    if (mode === 'rest') { setT(Math.min(rest, dur)); return }
    if (still || !dur) { setT(dur); return }
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const s = (now - start) / 1000
      setT(mode === 'once' ? Math.min(s, dur) : Math.min(s % (dur + 1.2), dur))
      if (mode === 'loop' || s < dur) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [lab, p, mode, dur, rest])
  return lab.view(p, t)
}

/** a figure on graph paper: the lab draws light on dark, the paper inverts it to ink */
function Figure({ shapes, label }: { shapes: ReturnType<Lab['view']>['shapes']; label?: string }) {
  return (
    <div className="sheet">
      <svg viewBox="0 0 800 500" className="ink" aria-hidden="true">{shapes.map((s, i) => draw(s, i, () => {}))}</svg>
      {label && <span className="fig">{label}</span>}
    </div>
  )
}

const LETTERS = ['A', 'B', 'C', 'D']

/** Q.1: a real single-correct question whose figure is the simulator */
function Question() {
  const [p, setP] = useState<P>({ u: 20, angle: 45, h: 5 })
  const [picked, setPicked] = useState<number | null>(null)
  const [run, setRun] = useState(0)
  const options = useMemo(() => question(p), [p])
  const answered = picked !== null
  const frame = useFrame(PROJECTILE, p, answered ? 'once' : 'rest')
  // the drawing prints the range: keep it hidden until there is an answer
  const shapes = answered ? frame.shapes : frame.shapes.filter(s => !(s.k === 'text' && s.s.startsWith('R =')))
  const right = options.findIndex(o => o.right)
  const solution = frame.equations.find(([title]) => title === 'Time of flight')
  const set = (k: string, v: number) => { setP({ ...p, [k]: v }); setRun(run + 1) }
  return (
    <article className="q" aria-labelledby="q1">
      <div className="q-head">
        <span className="q-no" id="q1">Q.1</span>
        <span className="q-type">Kinematics · single correct answer</span>
      </div>
      <p className="q-text">
        A ball is thrown from the top of a <b>{p.h} m</b> tower at <b>{p.u} m/s</b>, {p.angle}° above the horizontal.
        How far from the foot of the tower does it land? Take g = 9.8 m/s².
      </p>
      <Figure shapes={shapes} label="Fig. 1" key={run} />
      <div className="options" role="group" aria-label="Choose an answer">
        {options.map((o, i) => {
          const state = !answered ? '' : i === right ? 'right' : i === picked ? 'wrong' : 'dim'
          return (
            <button key={i} className={`opt ${state}`} aria-pressed={picked === i} onClick={() => { setPicked(i); setRun(run + 1) }}>
              <span className="letter">{LETTERS[i]}</span>
              <span className="value">{o.value.toFixed(1)} m</span>
              {state === 'right' && <span className="mark" aria-label="correct">✓</span>}
              {state === 'wrong' && <span className="mark" aria-label="incorrect">✗</span>}
            </button>
          )
        })}
      </div>
      <div className="why" aria-live="polite">
        {answered ? (
          <>
            <p>{picked === right ? options[right].why : <><b>({LETTERS[picked]})</b> {options[picked].why} The answer is <b>({LETTERS[right]})</b>.</>}</p>
            {solution && <div className="solution"><Maths src={solution[1]} /><span>{solution[2]}</span></div>}
            <div className="try">
              <label>Speed <input type="range" min={8} max={30} step={1} value={p.u} onChange={e => set('u', +e.target.value)} /> <b>{p.u} m/s</b></label>
              <label>Tower <input type="range" min={0} max={30} step={1} value={p.h} onChange={e => set('h', +e.target.value)} /> <b>{p.h} m</b></label>
              <button className="link" onClick={() => { setPicked(null); setRun(run + 1) }}>Answer again</button>
            </div>
          </>
        ) : <p className="hint">Pick an answer. The figure runs when you do.</p>}
      </div>
    </article>
  )
}

/** Q.2: the field of four fixed charges, with the pointer as a fifth */
function Field({ fixed }: { fixed: Charge[] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [sign, setSign] = useState(1)
  const signRef = useRef(1)
  useEffect(() => { signRef.current = sign }, [sign])
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!
    let w = 0, h = 0, raf = 0, dirty = true, traced: number[][] = []
    const me = { x: 0, y: 0, on: false }
    const dots = Array.from({ length: 120 }, () => ({ x: 0, y: 0, age: 999 }))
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
      if (dirty) { traced = lines(cs, w, h, 12); dirty = false }
      g.clearRect(0, 0, w, h)
      g.lineWidth = 1
      g.strokeStyle = 'rgba(237, 234, 227, 0.42)'
      for (const pts of traced) {
        g.beginPath()
        g.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1])
        g.stroke()
      }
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
        d.x += (1.5 * f.ex) / l; d.y += (1.5 * f.ey) / l; d.age++
        g.fillRect(d.x - 1.25, d.y - 1.25, 2.5, 2.5)
      }
      for (const c of cs) {
        const pos = c.q > 0
        g.beginPath(); g.arc(c.x, c.y, 10 + 2 * Math.abs(c.q), 0, Math.PI * 2)
        g.fillStyle = '#17181B'; g.fill()
        g.lineWidth = 1.5; g.strokeStyle = pos ? '#E39A86' : '#A9C7F5'; g.stroke()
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
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) raf = requestAnimationFrame(frame) })
    io.observe(cv)
    frame()
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); removeEventListener('pointermove', move) }
  }, [fixed])
  return (
    <div className="sheet field-sheet">
      <canvas ref={ref} className="ink" aria-label={`Electric field lines. Your pointer is a ${sign > 0 ? 'positive' : 'negative'} charge.`} onClick={() => setSign(-sign)} />
      <span className="fig">Fig. 2 · your pointer is {sign > 0 ? '+q' : '−q'}, click to flip it</span>
    </div>
  )
}
const CHARGES: Charge[] = [{ x: 0.22, y: 0.35, q: 2 }, { x: 0.52, y: 0.66, q: -2 }, { x: 0.78, y: 0.3, q: 1 }, { x: 0.9, y: 0.75, q: -1 }]

/** the syllabus as a printed contents page; the chapter under the pointer runs in the margin */
function Contents() {
  const [at, setAt] = useState(0)
  const m = CHAPTERS[at]
  const lab = m.experiments.find(x => x.lab)!.lab!
  const p = useMemo(() => defaults(lab), [lab])
  const frame = useFrame(lab, p, 'loop')
  return (
    <section className="block" id="contents" aria-labelledby="contents-title">
      <div className="wrap split">
        <div className="side">
          <h2 id="contents-title">Contents</h2>
          <p>{CHAPTERS.length} chapters of the JEE syllabus and {EXPERIMENTS} experiments. Each one opens straight into a working lab.</p>
          <div className="peek" aria-hidden="true">
            <Figure shapes={frame.shapes} key={m.id} />
            <p className="peek-title">{m.title}</p>
            <ul>{m.experiments.map(x => <li key={x.id}>{x.title}</li>)}</ul>
          </div>
        </div>
        <ol className="toc">
          {CHAPTERS.map((c, i) => (
            <li key={c.id}>
              <a href={`#/${c.id}`} className={i === at ? 'on' : ''} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)}>
                <span className="n">{i + 1}</span>
                <span className="t">{c.title}</span>
                <span className="dots" aria-hidden="true" />
                <span className="c">{c.experiments.length} {c.experiments.length === 1 ? 'lab' : 'labs'}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** the four builders, drawn in the lab's colours (inverted to ink by the paper) */
function Drawing({ kind }: { kind: string }) {
  const ink = '#EDEAE3', blue = '#A9C7F5', red = '#E39A86', mute = '#5B5F67', green = '#7FD1AE'
  if (kind === 'mechanics')
    return (
      <svg viewBox="0 0 320 200" className="ink" aria-hidden="true">
        <path d="M30 160 H290" stroke={mute} /><path d="M60 160 L250 160 L250 60 Z" fill="#2A2D33" stroke={ink} strokeWidth="1.5" />
        <g transform="rotate(-27.8 160 112)"><rect x="135" y="88" width="50" height="34" fill="#232A35" stroke={blue} strokeWidth="1.5" /></g>
        <path d="M160 112 V168" stroke={red} strokeWidth="2" /><path d="M160 172 l-4 -8 h8 z" fill={red} />
        <path d="M160 112 L136 66" stroke={red} strokeWidth="2" /><path d="M134 62 l1 9 l7 -4 z" fill={red} />
        <path d="M160 112 L205 88" stroke={blue} strokeWidth="2" /><path d="M209 86 l-9 0 l4 7 z" fill={blue} />
        <text x="208" y="80" fill={blue} className="t">F</text><text x="122" y="60" fill={red} className="t">N</text><text x="166" y="186" fill={red} className="t">mg</text>
      </svg>
    )
  if (kind === 'current')
    return (
      <svg viewBox="0 0 320 200" className="ink" aria-hidden="true">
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
      <svg viewBox="0 0 320 200" className="ink" aria-hidden="true">
        <path d="M20 100 H300" stroke={mute} strokeDasharray="4 4" />
        <path d="M160 40 Q172 100 160 160 Q148 100 160 40 Z" fill="#232A35" stroke={blue} strokeWidth="1.5" />
        <path d="M60 100 V64" stroke={ink} strokeWidth="2" /><path d="M60 60 l-4 8 h8 z" fill={ink} />
        <g fill="none" stroke="#F0C674" strokeWidth="1.3"><path d="M60 64 L160 64 L262 138" /><path d="M60 64 L262 136.7" /><path d="M60 64 L160 128 L262 138" /></g>
        <circle cx="211" cy="100" r="2.5" fill={mute} /><circle cx="109" cy="100" r="2.5" fill={mute} />
        <path d="M262 100 V132" stroke={blue} strokeWidth="2" /><path d="M262 138 l-4 -8 h8 z" fill={blue} />
      </svg>
    )
  return (
    <svg viewBox="0 0 320 200" className="ink" aria-hidden="true">
      <rect x="150" y="20" width="150" height="160" fill="#A9C7F512" stroke={mute} strokeDasharray="3 4" />
      {[40, 70, 100, 130, 160].map(y => [175, 215, 255].map(x => <text key={`${x}${y}`} x={x} y={y + 5} fill={mute} className="t">×</text>))}
      <path d="M20 150 H150 A60 60 0 0 0 150 30" fill="none" stroke={green} strokeWidth="1.6" />
      <circle cx="150" cy="30" r="5" fill={green} /><path d="M126 30 l9 -4.5 v9 z" fill={green} />
      <text x="282" y="196" fill={mute} className="t">B</text><text x="40" y="140" fill={green} className="t">v</text>
    </svg>
  )
}

const BUILDERS = [
  { kind: 'mechanics', title: 'Mechanics', href: '#/mechanics/builder', text: 'Blocks, inclines, pulleys, springs, walls, wedges, discs and rods, with free-body diagrams and constraint equations.' },
  { kind: 'current', title: 'Circuits', href: '#/current/builder', text: 'Cells, resistors, capacitors, inductors, diodes and switches, each loop with its Kirchhoff equation.' },
  { kind: 'optics', title: 'Optics bench', href: '#/optics/bench', text: 'Lenses, mirrors, slabs and prisms, with rays traced through every surface.' },
  { kind: 'fields', title: 'Charges and fields', href: '#/electrostatics/sandbox', text: 'Protons and electrons through E and B regions, in real SI units.' },
]

export default function Landing() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    document.title = 'Axion: a physics lab for JEE'
    // the page is paper: overscroll and the browser chrome should be too
    const body = document.body.style.background, meta = document.querySelector('meta[name="theme-color"]'), theme = meta?.getAttribute('content')
    document.body.style.background = '#EDEAE3'
    meta?.setAttribute('content', '#EDEAE3')
    const on = () => setScrolled(scrollY > 8)
    addEventListener('scroll', on, { passive: true })
    return () => {
      removeEventListener('scroll', on)
      document.title = 'Axion'
      document.body.style.background = body
      if (theme) meta?.setAttribute('content', theme)
    }
  }, [])
  return (
    <div className="landing">
      <a className="skip" href="#/mechanics/builder">Skip to the lab</a>
      <header className={`top ${scrolled ? 'down' : ''}`}>
        <div className="wrap top-row">
          <button className="brand" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Axion, back to top"><img src="./logo.svg" alt="Axion" width="96" height="24" /></button>
          <nav aria-label="Page">
            <button onClick={() => to('contents')}>Contents</button>
            <button onClick={() => to('build')}>Build your own</button>
            <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">GitHub</a>
          </nav>
          <button className="solid" onClick={() => go('#/mechanics/builder')}>Open the lab</button>
        </div>
      </header>
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <div className="wrap hero-grid">
            <div className="hero-copy">
              <h1 id="hero-title">Read the question. Then run it.</h1>
              <p className="lede">Axion is a physics lab for JEE Main and Advanced. The figures on this page are the simulator itself: answer, change a number, and the drawing, the equations and the graphs move together.</p>
              <div className="actions">
                <button className="solid big" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
                <button className="line big" onClick={() => to('contents')}>See all {CHAPTERS.length} chapters</button>
              </div>
              <p className="small">Free and open source. It runs in your browser, with no account.</p>
            </div>
            <Question />
          </div>
        </section>

        <section className="block" aria-labelledby="q2">
          <div className="wrap split">
            <div className="side">
              <div className="q-head"><span className="q-no" id="q2">Q.2</span><span className="q-type">Electrostatics · explore</span></div>
              <p className="q-text">Four charges are fixed on the page. Your pointer is a fifth. Move it, and the field lines bend and the test charges find a new way from + to −.</p>
              <p className="small">The Electrostatics chapter has the same field with sliders, equipotentials and the numbers.</p>
              <button className="line" onClick={() => go('#/electrostatics')}>Open Electrostatics <span aria-hidden="true">→</span></button>
            </div>
            <Field fixed={CHARGES} />
          </div>
        </section>

        <Contents />

        <section className="block" id="build" aria-labelledby="build-title">
          <div className="wrap">
            <div className="split head">
              <h2 id="build-title">Build your own</h2>
              <p>When the setup in the question isn’t in a chapter, draw it. Four builders cover the systems JEE asks about, and write the equations for whatever you place.</p>
            </div>
            <div className="builders">
              {BUILDERS.map((b, i) => (
                <a key={b.kind} className="builder-card" href={b.href}>
                  <div className="sheet small-sheet"><Drawing kind={b.kind} /><span className="fig">Fig. {i + 3}</span></div>
                  <h3>{b.title} <span aria-hidden="true">→</span></h3>
                  <p>{b.text}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="end" aria-labelledby="end-title">
          <div className="wrap">
            <p className="rule" aria-hidden="true"><span>End of paper</span></p>
            <h2 id="end-title">The lab is open.</h2>
            <button className="solid big" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
          </div>
        </section>
      </main>
      <footer className="foot">
        <div className="wrap foot-row">
          <img src="./logo.svg" alt="Axion" width="64" height="16" />
          <span>Build. Understand. Experiment.</span>
          <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </footer>
    </div>
  )
}
