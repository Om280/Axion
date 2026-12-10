import { useEffect, useMemo, useRef, useState } from 'react'
import { defaults, type Lab, type P } from './lab.ts'
import { draw, Maths, Plot } from './Lab.tsx'
import { MODULES } from './modules.ts'
import './landing.css'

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

function Hero() {
  const [which, setWhich] = useState(0)
  const [playing, setPlaying] = useState(true)
  const { m, e } = DEMOS[which]
  const lab = e.lab!
  const [p, setP] = useState<P>(() => defaults(lab))
  useEffect(() => setP(defaults(lab)), [lab])
  const live = useLive(lab, p, playing)
  const knob = lab.controls.find(c => !c.options && !c.hidden && c.min !== undefined)
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <p className="eyebrow" data-in="0">Physics for JEE Main and Advanced</p>
          <h1 id="hero-title" data-in="1">A physics lab where every equation <em>moves</em>.</h1>
          <p className="lede" data-in="2">Put a block on an incline, wire a circuit or fire a proton through a field. Axion draws the forces, writes the equations and plots the graphs from the one system you built.</p>
          <div className="actions" data-in="3">
            <button className="primary" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
            <button className="quiet" onClick={() => to('chapters')}>Browse {CHAPTERS.length} chapters</button>
          </div>
          <dl className="facts" data-in="4">
            <div><dt>{EXPERIMENTS}</dt><dd>experiments</dd></div>
            <div><dt>4</dt><dd>builders</dd></div>
            <div><dt>0</dt><dd>sign-ups</dd></div>
          </dl>
        </div>
        <div className="app" data-in="2">
          <div className="app-bar">
            <img src="./logo.svg" alt="" width="64" height="16" />
            <span className="crumb">{m.title}</span><span className="crumb">{e.title}</span>
            <button className="icon" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>{playing ? '❚❚' : '▶'}</button>
          </div>
          <div className="app-body">
            <div className="app-stage">{live.svg}</div>
            <aside className="app-eq">
              {live.frame.equations.slice(0, 3).map(([title, math]) => (
                <div key={title}><h3>{title}</h3><Maths src={math} /></div>
              ))}
            </aside>
          </div>
          <div className="app-foot">
            {knob && (
              <label className="knob">
                <span>{knob.label}</span>
                <input type="range" min={knob.min} max={knob.max} step={knob.step ?? 'any'} value={p[knob.key]} aria-label={knob.label}
                  onChange={ev => setP({ ...p, [knob.key]: +ev.target.value })} />
                <b>{+p[knob.key].toFixed(2)} {knob.unit}</b>
              </label>
            )}
            <div className="tabs" role="group" aria-label="Example experiment">
              {DEMOS.map((d, i) => (
                <button key={d.e.id} aria-pressed={i === which} onClick={() => { setWhich(i); setPlaying(true) }}>{d.e.title}</button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/** a chapter's first experiment, drawn still; it plays while the pointer is on the card */
function Chapter({ m }: { m: (typeof MODULES)[number] }) {
  const e = m.experiments.find(x => x.lab) ?? m.experiments[0]
  const [hover, setHover] = useState(false)
  const lab = e.lab
  const p = useMemo(() => (lab ? defaults(lab) : {}), [lab])
  const rest = lab ? length(lab, p) * 0.45 : 0
  return (
    <a className="chapter" href={`#/${m.id}`} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <div className="thumb">{lab ? <Thumb lab={lab} p={p} playing={hover} rest={rest} /> : <Builder kind={m.id} />}</div>
      <div className="chapter-text">
        <h3>{m.title}</h3>
        <p>{m.experiments.map(x => x.title).slice(0, 3).join(' · ')}{m.experiments.length > 3 ? ' …' : ''}</p>
      </div>
      <span className="count">{m.experiments.length}</span>
    </a>
  )
}
function Thumb({ lab, p, playing, rest }: { lab: Lab; p: P; playing: boolean; rest: number }) {
  return useLive(lab, p, playing, rest).svg
}

/** small drawings of the four builders, in the canvas's own colours */
function Builder({ kind }: { kind: string }) {
  const ink = '#EDEAE3', blue = '#A9C7F5', red = '#E39A86', mute = '#5B5F67'
  if (kind === 'mechanics' || kind === 'builder-mechanics')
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
        <path d="M70 50 H250 V150 H70 Z" fill="none" stroke={ink} strokeWidth="1.5" />
        <rect x="140" y="42" width="40" height="16" fill="#17181B" stroke={ink} strokeWidth="1.5" />
        <path d="M62 92 H78 M66 108 H74" stroke={ink} strokeWidth="2" /><rect x="60" y="93" width="20" height="14" fill="#17181B" />
        <path d="M62 94 H78 M66 106 H74" stroke={ink} strokeWidth="2" />
        <circle cx="250" cy="100" r="16" fill="#17181B" stroke={blue} strokeWidth="1.5" /><text x="244" y="106" fill={blue} className="t">A</text>
        <path d="M110 150 l8 -6 v12 z" fill={blue} /><path d="M200 50 l-8 -6 v12 z" fill={blue} />
        <text x="146" y="34" fill={ink} className="t">R₁</text>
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
      {[-60, -30, 0, 30, 60].map(k => <path key={k} d={`M110 100 C150 ${100 + k * 1.6} 170 ${100 + k * 1.6} 210 100`} fill="none" stroke={mute} />)}
      <circle cx="110" cy="100" r="14" fill="#3A2A28" stroke={red} strokeWidth="1.5" /><text x="104" y="106" fill={red} className="t">+</text>
      <circle cx="210" cy="100" r="14" fill="#232A35" stroke={blue} strokeWidth="1.5" /><text x="205" y="105" fill={blue} className="t">−</text>
      <path d="M40 170 Q120 140 160 150 T290 120" fill="none" stroke="#7FD1AE" strokeWidth="1.5" /><circle cx="290" cy="120" r="4" fill="#7FD1AE" />
    </svg>
  )
}

const BUILDERS = [
  { kind: 'mechanics', title: 'Mechanics', href: '#/mechanics/builder', text: 'Blocks, inclines, pulleys, springs, walls, wedges, discs and rods. Free-body diagrams and constraint equations come out of what you place.' },
  { kind: 'current', title: 'Circuits', href: '#/current/builder', text: 'Cells, resistors, capacitors, inductors, diodes, AC sources and switches you can throw mid-run. Every loop gets its Kirchhoff equation.' },
  { kind: 'optics', title: 'Optics bench', href: '#/optics/bench', text: 'Lenses, mirrors, slabs and prisms with rays traced through each surface, white light split into its colours, images found from the rays.' },
  { kind: 'fields', title: 'Charges and fields', href: '#/electrostatics/sandbox', text: 'Fixed charges, beams of protons or electrons, uniform E and B regions, field lines and equipotentials in real SI units.' },
]

function Steps() {
  const ghost = (x: number) => 9.8 * Math.sin(0.5) * x
  return (
    <section className="steps" id="how" aria-labelledby="how-title">
      <div className="wrap">
        <h2 id="how-title">Three habits the lab builds</h2>
        <ol className="step-grid">
          <li>
            <span className="n">01</span><h3>Build the system</h3>
            <p>Drag objects onto the canvas. Strings snap to pulleys, springs tie to walls, blocks settle onto the surface under them.</p>
            <div className="frag tools">{['Block', 'Incline', 'Pulley', 'Spring', 'Wall', 'Wedge', 'Disc', 'Rod'].map(t => <span key={t}>{t}</span>)}</div>
          </li>
          <li>
            <span className="n">02</span><h3>Read the equations</h3>
            <p>Each number on screen comes from an equation you can see: Newton's laws, the constraints between bodies, the energy bookkeeping.</p>
            <div className="frag eq"><h4>Atwood machine</h4><Maths src="a = [m_{1} − m_{2}|m_{1} + m_{2}] g" /><small>a = 1.96 m/s², T = 23.52 N</small></div>
          </li>
          <li>
            <span className="n">03</span><h3>Change one thing</h3>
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
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    document.title = 'Axion: a physics lab for JEE'
    const on = () => setScrolled(scrollY > 8)
    addEventListener('scroll', on, { passive: true })
    return () => { removeEventListener('scroll', on); document.title = 'Axion' }
  }, [])
  return (
    <div className="landing">
      <a className="skip" href="#/mechanics/builder">Skip to the lab</a>
      <header ref={top} className={`site-nav ${scrolled ? 'down' : ''}`}>
        <div className="wrap nav-row">
          <button className="brand" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Axion, back to top"><img src="./logo.svg" alt="Axion" width="104" height="26" /></button>
          <nav aria-label="Page">
            <button onClick={() => to('chapters')}>Chapters</button>
            <button onClick={() => to('builders')}>Builders</button>
            <button onClick={() => to('how')}>How it works</button>
            <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">GitHub</a>
          </nav>
          <button className="primary small" onClick={() => go('#/mechanics/builder')}>Open the lab</button>
        </div>
      </header>
      <main>
        <Hero />
        <section className="chapters" id="chapters" aria-labelledby="chapters-title">
          <div className="wrap">
            <div className="head">
              <h2 id="chapters-title">The JEE syllabus, one working lab per chapter</h2>
              <p>From kinematics to semiconductors. Point at a chapter to run it, open it to change every quantity yourself.</p>
            </div>
            <div className="chapter-grid">{CHAPTERS.map(m => <Chapter key={m.id} m={m} />)}</div>
          </div>
        </section>
        <section className="builders" id="builders" aria-labelledby="builders-title">
          <div className="wrap">
            <div className="head">
              <h2 id="builders-title">Four builders for the systems in the question paper</h2>
              <p>When the setup isn't a standard one, build it. Everything you place is solved together.</p>
            </div>
            <div className="builder-grid">
              {BUILDERS.map(b => (
                <a key={b.kind} className="builder" href={b.href}>
                  <div className="builder-art"><Builder kind={b.kind} /></div>
                  <h3>{b.title} <span aria-hidden="true">→</span></h3>
                  <p>{b.text}</p>
                </a>
              ))}
            </div>
          </div>
        </section>
        <Steps />
        <section className="close" aria-labelledby="close-title">
          <div className="wrap">
            <h2 id="close-title"><span>Build.</span> <span>Understand.</span> <span>Experiment.</span></h2>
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
