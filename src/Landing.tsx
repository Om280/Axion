import { useEffect, useMemo, useRef, useState } from 'react'
import { defaults, type Lab, type P } from './lab.ts'
import { draw, Maths } from './Lab.tsx'
import { PX, reading, step, type Ball, type World } from './landing-play.ts'
import { MODULES } from './modules.ts'
import './landing.css'

const go = (hash: string) => { location.hash = hash; scrollTo(0, 0) }
const to = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
const length = (lab: Lab, p: P) => (typeof lab.duration === 'function' ? lab.duration(p) : lab.duration) ?? 0
const still = matchMedia('(prefers-reduced-motion: reduce)').matches
const fine = matchMedia('(pointer: fine)').matches

const CHAPTERS = MODULES.filter(m => m.experiments.some(e => e.lab))
const EXPERIMENTS = MODULES.reduce((n, m) => n + m.experiments.length, 0)
const labOf = (m: string, e: string) => MODULES.find(x => x.id === m)!.experiments.find(x => x.id === e)!.lab!

/** the page's ground: a dot grid that leans away from the pointer and ripples where you click */
function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (still || !fine) return
    const cv = ref.current!, g = cv.getContext('2d')!
    const GAP = 28
    let w = 0, h = 0, raf = 0, until = 0
    const me = { x: -999, y: -999 }
    const rings: { x: number; y: number; at: number }[] = []
    const size = () => {
      const d = Math.min(2, devicePixelRatio || 1)
      w = innerWidth; h = innerHeight
      cv.width = w * d; cv.height = h * d
      g.setTransform(d, 0, 0, d, 0, 0)
      wake()
    }
    const frame = (now: number) => {
      g.clearRect(0, 0, w, h)
      const off = scrollY % GAP
      for (let y = -off; y < h + GAP; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          let dx = x - me.x, dy = y - me.y
          const r2 = dx * dx + dy * dy
          // near the pointer: pushed outward and lit
          let lift = Math.exp(-r2 / 9000)
          for (const r of rings) {
            const age = (now - r.at) / 1000, R = age * 520
            const dr = Math.hypot(x - r.x, y - r.y) - R
            lift += Math.exp(-(dr * dr) / 900) * Math.max(0, 1 - age / 1.3)
          }
          const d = Math.sqrt(r2) || 1
          const push = 7 * Math.exp(-r2 / 9000)
          dx /= d; dy /= d
          const px = x + dx * push, py = y + dy * push
          g.fillStyle = lift > 0.04 ? `rgba(169, 199, 245, ${Math.min(0.9, 0.1 + lift * 0.8)})` : 'rgba(237, 234, 227, 0.11)'
          const s = 1.2 + lift * 1.3
          g.fillRect(px - s / 2, py - s / 2, s, s)
        }
      }
      while (rings.length && now - rings[0].at > 1300) rings.shift()
      // stop drawing once nothing is moving
      if (now < until || rings.length) raf = requestAnimationFrame(frame)
      else raf = 0
    }
    const wake = () => { until = performance.now() + 400; if (!raf) raf = requestAnimationFrame(frame) }
    const move = (e: PointerEvent) => { me.x = e.clientX; me.y = e.clientY; wake() }
    const down = (e: PointerEvent) => { rings.push({ x: e.clientX, y: e.clientY, at: performance.now() }); wake() }
    size()
    addEventListener('resize', size)
    addEventListener('pointermove', move, { passive: true })
    addEventListener('pointerdown', down, { passive: true })
    addEventListener('scroll', wake, { passive: true })
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', size); removeEventListener('pointermove', move); removeEventListener('pointerdown', down); removeEventListener('scroll', wake) }
  }, [])
  return <canvas ref={ref} className="backdrop" aria-hidden="true" />
}

const COLOURS = ['#A9C7F5', '#EDEAE3', '#E39A86', '#7FD1AE', '#F0C674', '#A9C7F5', '#EDEAE3', '#C3B4F0', '#7FD1AE']
const MASSES = [1, 2, 0.5, 3, 1.5, 4, 1, 2.5, 0.8]
const radius = (m: number) => 14 + 13 * Math.sqrt(m)

/** the hero: balls you can grab and throw, one of them hung from a spring */
function Playground() {
  const ref = useRef<HTMLCanvasElement>(null)
  const [read, setRead] = useState<{ m: number; v: number; ke: number } | null>(null)
  useEffect(() => {
    const cv = ref.current!, g = cv.getContext('2d')!
    const world: World = { balls: [], springs: [], w: 0, h: 0, g: 9.8 * PX, e: 0.78 }
    let raf = 0, last = performance.now(), dropped = 0, held: Ball | null = null, focus: Ball | null = null, shown = 0
    const trail: { x: number; y: number; t: number }[] = []
    const size = () => {
      const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1)
      world.w = r.width; world.h = r.height
      cv.width = r.width * d; cv.height = r.height * d
      g.setTransform(d, 0, 0, d, 0, 0)
      for (const s of world.springs) s.ax = world.w * 0.86
      for (const b of world.balls) { b.x = Math.min(Math.max(b.x, b.r), world.w - b.r); b.y = Math.min(b.y, world.h - b.r) }
    }
    const drop = (x: number, y: number, i: number) => {
      const m = MASSES[i % MASSES.length]
      world.balls.push({ x, y, vx: (Math.random() - 0.5) * 120, vy: 0, r: radius(m), m })
    }
    size()
    // the spring ball: hung from the ceiling on the right
    world.balls.push({ x: world.w * 0.86, y: 300, vx: 0, vy: 0, r: radius(2), m: 2 })
    world.springs.push({ ax: world.w * 0.86, ay: 76, b: 0, k: 60, rest: 170 })
    const at = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const hit = (x: number, y: number) => world.balls.find(b => (b.x - x) ** 2 + (b.y - y) ** 2 < (b.r + 6) ** 2) ?? null
    const down = (e: PointerEvent) => {
      const p = at(e)
      const b = hit(p.x, p.y)
      if (b) {
        held = focus = b; b.held = true; b.vx = b.vy = 0
        trail.length = 0; trail.push({ ...p, t: performance.now() })
        cv.setPointerCapture(e.pointerId)
        cv.style.cursor = 'grabbing'
      } else if (world.balls.length < 18) {
        drop(p.x, p.y, dropped++)
        focus = world.balls[world.balls.length - 1]
      }
    }
    const move = (e: PointerEvent) => {
      const p = at(e)
      if (held) {
        held.x = Math.min(Math.max(p.x, held.r), world.w - held.r)
        held.y = Math.min(Math.max(p.y, held.r), world.h - held.r)
        trail.push({ ...p, t: performance.now() })
        while (trail.length > 2 && trail[trail.length - 1].t - trail[0].t > 90) trail.shift()
      } else cv.style.cursor = hit(p.x, p.y) ? 'grab' : 'crosshair'
    }
    const up = () => {
      if (!held) return
      // throw with the pointer's speed over the last moment
      const a = trail[0], b = trail[trail.length - 1], dt = (b.t - a.t) / 1000
      if (dt > 0.01) { held.vx = Math.max(-4000, Math.min(4000, (b.x - a.x) / dt)); held.vy = Math.max(-4000, Math.min(4000, (b.y - a.y) / dt)) }
      held.held = false; held = null
      cv.style.cursor = 'grab'
    }
    const arrow = (x: number, y: number, dx: number, dy: number, c: string) => {
      const L = Math.hypot(dx, dy)
      if (L < 6) return
      const ux = dx / L, uy = dy / L
      g.strokeStyle = c; g.fillStyle = c; g.lineWidth = 1.5
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx - ux * 6, y + dy - uy * 6); g.stroke()
      g.beginPath(); g.moveTo(x + dx, y + dy); g.lineTo(x + dx - ux * 9 - uy * 4, y + dy - uy * 9 + ux * 4); g.lineTo(x + dx - ux * 9 + uy * 4, y + dy - uy * 9 - ux * 4); g.fill()
    }
    const paint = () => {
      g.clearRect(0, 0, world.w, world.h)
      // springs: a coil from the ceiling bracket to the ball
      for (const s of world.springs) {
        const b = world.balls[s.b]
        g.strokeStyle = '#5B5F67'; g.lineWidth = 1
        g.beginPath(); g.moveTo(s.ax - 28, s.ay); g.lineTo(s.ax + 28, s.ay); g.stroke()
        for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(s.ax + i * 8, s.ay - 8); g.lineTo(s.ax + i * 8 + 6, s.ay); g.stroke() }
        const dx = b.x - s.ax, dy = b.y - b.r - s.ay, L = Math.hypot(dx, dy) || 1, n = 16
        const ux = dx / L, uy = dy / L
        g.strokeStyle = '#9A978F'; g.lineWidth = 1.4
        g.beginPath(); g.moveTo(s.ax, s.ay + 8)
        for (let i = 1; i < n; i++) {
          const f = i / n, side = i % 2 ? 9 : -9
          g.lineTo(s.ax + dx * f - uy * side, s.ay + 8 + (dy - 8) * f + ux * side)
        }
        g.lineTo(b.x, b.y - b.r); g.stroke()
      }
      world.balls.forEach((b, i) => {
        const c = i === 0 ? '#A9C7F5' : COLOURS[(i - 1) % COLOURS.length]
        g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2)
        g.fillStyle = '#1C1E22'; g.fill()
        g.lineWidth = b === focus ? 2 : 1.4; g.strokeStyle = c; g.stroke()
        if (b.r > 26) {
          g.fillStyle = c; g.font = '500 11px "JetBrains Mono Variable", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'
          g.fillText(`${b.m} kg`, b.x, b.y)
        }
        // velocity arrows on anything moving fast enough to matter
        const v = Math.hypot(b.vx, b.vy)
        if (v > 60 && !b.held) arrow(b.x, b.y, (b.vx / v) * Math.min(90, v * 0.08), (b.vy / v) * Math.min(90, v * 0.08), '#7FD1AE')
      })
    }
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // the opening: balls fall in one after another
      if (dropped < 8 && now - shown > 140) { drop(world.w * (0.32 + 0.07 * dropped), -40, dropped); dropped++; shown = now }
      step(world, dt)
      paint()
      if (focus) {
        const r = reading(focus)
        setRead({ m: focus.m, v: r.v, ke: r.ke })
      }
      raf = requestAnimationFrame(frame)
    }
    const ro = new ResizeObserver(size)
    ro.observe(cv)
    cv.addEventListener('pointerdown', down)
    cv.addEventListener('pointermove', move)
    cv.addEventListener('pointerup', up)
    cv.addEventListener('pointercancel', up)
    const io = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(frame) } })
    if (still) {
      // no opening animation: start with everything already at rest
      for (let i = 0; i < 8; i++) drop(world.w * (0.32 + 0.07 * i), 60, dropped++)
      for (let i = 0; i < 400; i++) step(world, 1 / 60)
      paint()
    }
    io.observe(cv)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [])
  return (
    <>
      <canvas ref={ref} className="play" aria-label="A playground of balls: drag one and throw it, or click empty space to drop another." />
      <div className="readout" aria-hidden="true">
        {read ? <>
          <span><i>m</i> {read.m} kg</span>
          <span><i>v</i> {read.v.toFixed(2)} m/s</span>
          <span><i>KE</i> {read.ke.toFixed(1)} J</span>
          <span><i>p</i> {(read.m * read.v).toFixed(1)} kg·m/s</span>
        </> : <span>Grab a ball and throw it. Click empty space to drop another.</span>}
      </div>
    </>
  )
}

/** how far a value has come through [a, b], 0 to 1 */
const ramp = (k: number, a: number, b: number) => Math.min(1, Math.max(0, (k - a) / (b - a)))

/** a real lab, pinned full-screen while you scroll through it; the scroll is its clock */
function Scene({ module, experiment, index, kicker, title, text, flip }: { module: string; experiment: string; index: number; kicker: string; title: string; text: string; flip?: boolean }) {
  const lab = labOf(module, experiment)
  const p = useMemo(() => defaults(lab), [lab])
  const dur = length(lab, p)
  const ref = useRef<HTMLElement>(null)
  const [k, setK] = useState(0)
  useEffect(() => {
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const r = ref.current!.getBoundingClientRect()
        setK(Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight))))
      })
    }
    on()
    addEventListener('scroll', on, { passive: true })
    addEventListener('resize', on)
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', on); removeEventListener('resize', on) }
  }, [])
  // the first tenth of the scroll reads the headline; the run takes the rest
  const t = ramp(k, 0.08, 0.96) * dur
  const frame = lab.view(p, t)
  const words = title.split(' ')
  const show = (a: number) => ({ opacity: still ? 1 : ramp(k, a, a + 0.06), transform: still ? 'none' : `translateY(${(1 - ramp(k, a, a + 0.06)) * 14}px)` })
  return (
    <section ref={ref} className="scene" aria-label={title}>
      <div className={`scene-pin ${flip ? 'flip' : ''}`}>
        <div className="scene-stage" style={{ opacity: 0.35 + 0.65 * ramp(k, 0, 0.08) }}>
          <svg viewBox="0 0 800 500" aria-hidden="true">{frame.shapes.map((s, i) => draw(s, i, () => {}))}</svg>
          <div className="clock">
            <b>{t.toFixed(2)}<small> s</small></b>
            <span className="bar"><i style={{ transform: `scaleX(${t / (dur || 1)})` }} /></span>
          </div>
        </div>
        <div className="scene-copy">
          <p className="kicker"><b>{String(index).padStart(2, '0')}</b> / 03 <span>·</span> {kicker}</p>
          <h2>{words.map((w, i) => <span key={i} style={{ opacity: still ? 1 : 0.16 + 0.84 * ramp(k, 0.02 + (0.3 * i) / words.length, 0.06 + (0.3 * i) / words.length) }}>{w} </span>)}</h2>
          <p className="scene-text" style={show(0.3)}>{text}</p>
          <div className="scene-eq">
            {frame.equations.slice(0, 2).map(([name, math], i) => <div key={name} style={show(0.42 + 0.12 * i)}><span>{name}</span><Maths src={math} /></div>)}
          </div>
          <button className="text-link" style={show(0.62)} onClick={() => go(`#/${module}/${experiment}`)}>Open this lab <span aria-hidden="true">→</span></button>
        </div>
      </div>
    </section>
  )
}

/** the four builders, drawn in the lab's own colours */
function Drawing({ kind }: { kind: string }) {
  const ink = '#EDEAE3', blue = '#A9C7F5', red = '#E39A86', mute = '#5B5F67', green = '#7FD1AE'
  if (kind === 'mechanics')
    return (
      <svg viewBox="0 0 320 200" aria-hidden="true">
        <path d="M30 160 H290" stroke={mute} /><path d="M60 160 L250 160 L250 60 Z" fill="#202328" stroke={ink} strokeWidth="1.5" />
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
  { kind: 'mechanics', title: 'Mechanics', href: '#/mechanics/builder', text: 'Blocks, inclines, pulleys, springs, wedges, discs and rods.' },
  { kind: 'current', title: 'Circuits', href: '#/current/builder', text: 'Cells, resistors, capacitors, inductors, diodes and switches.' },
  { kind: 'optics', title: 'Optics bench', href: '#/optics/bench', text: 'Lenses, mirrors, slabs and prisms, rays through every surface.' },
  { kind: 'fields', title: 'Charges and fields', href: '#/electrostatics/sandbox', text: 'Protons and electrons through E and B regions.' },
]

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
      <Backdrop />
      <a className="skip" href="#/mechanics/builder">Skip to the lab</a>
      <header className={`top ${scrolled ? 'down' : ''}`}>
        <div className="wrap top-row">
          <button className="brand" onClick={() => scrollTo({ top: 0, behavior: 'smooth' })} aria-label="Axion, back to top"><img src="./logo.svg" alt="Axion" width="100" height="25" /></button>
          <nav aria-label="Page">
            <button onClick={() => to('scenes')}>Scenes</button>
            <button onClick={() => to('chapters')}>Chapters</button>
            <button onClick={() => to('build')}>Builders</button>
            <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">GitHub</a>
          </nav>
          <button className="solid" onClick={() => go('#/mechanics/builder')}>Open the lab</button>
        </div>
      </header>
      <main>
        <section className="hero" aria-labelledby="hero-title">
          <Playground />
          <div className="wrap hero-copy">
            <h1 id="hero-title">Throw something.</h1>
            <p className="lede">Then watch the physics. Axion is a virtual lab for JEE Main and Advanced: build a system, and it draws the forces, writes the equations and plots the graphs.</p>
            <div className="actions">
              <button className="solid big" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
              <button className="ghost big" onClick={() => to('scenes')}>Scroll the scenes</button>
            </div>
          </div>
        </section>

        <div id="scenes">
          <Scene index={1} module="gravitation" experiment="satellite" kicker="Gravitation" title="Scroll, and a satellite falls around the Earth."
            text="The launch speed decides the orbit. Too slow and it comes back down; fast enough and it never stops falling past the horizon." />
          <Scene index={2} module="magnetism" experiment="crossed" kicker="Magnetism" title="One charge. Two fields. One speed goes straight." flip
            text="Cross an electric field with a magnetic one and only a particle at v = E/B passes undeflected. Every other speed bends away." />
          <Scene index={3} module="modern" experiment="bohr" kicker="Modern physics" title="An electron drops a level. Out comes a photon."
            text="Bohr’s condition fixes the orbits. The gap between two levels fixes the photon’s energy, and so its colour." />
        </div>

        <section className="chapters" id="chapters" aria-labelledby="chapters-title">
          <div className="wrap">
            <div className="head">
              <h2 id="chapters-title">The whole syllabus, running.</h2>
              <p>{CHAPTERS.length} chapters and {EXPERIMENTS} experiments, each one a working lab with its own drawing, equations and graphs.</p>
            </div>
            <ol className="chapter-grid">
              {CHAPTERS.map((c, i) => (
                <li key={c.id}>
                  <a href={`#/${c.id}`}>
                    <span className="n">{String(i + 1).padStart(2, '0')}</span>
                    <span className="title">{c.title}</span>
                    <span className="c">{c.experiments.length}</span>
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="build" id="build" aria-labelledby="build-title">
          <div className="wrap">
            <div className="head">
              <h2 id="build-title">Not in a chapter? Build it.</h2>
              <p>Four builders cover the systems JEE asks about, and write the equations for whatever you place.</p>
            </div>
            <div className="builders">
              {BUILDERS.map(b => (
                <a key={b.kind} className="builder-card" href={b.href}>
                  <div className="art"><Drawing kind={b.kind} /></div>
                  <h3>{b.title} <span aria-hidden="true">→</span></h3>
                  <p>{b.text}</p>
                </a>
              ))}
            </div>
          </div>
        </section>

        <section className="close" aria-labelledby="close-title">
          <div className="wrap">
            <h2 id="close-title">Build. Understand. Experiment.</h2>
            <button className="solid big" onClick={() => go('#/mechanics/builder')}>Open the lab <span aria-hidden="true">→</span></button>
            <p className="small">Free and open source. Runs in your browser, with no account.</p>
          </div>
        </section>
      </main>
      <footer className="foot">
        <div className="wrap foot-row">
          <img src="./logo.svg" alt="Axion" width="64" height="16" />
          <span>A physics lab for JEE Main and Advanced.</span>
          <a href="https://github.com/Om280/Axion" target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </footer>
    </div>
  )
}
