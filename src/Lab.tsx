import { Fragment, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { clamp, defaults, fit, fmt, INK, type Curve, type Lab, type Shape } from './lab.ts'
import ModuleSelect from './ModuleSelect.tsx'
import type { Module } from './modules.ts'

/** a_{x}, v^2, [top|bottom], sqrt{…}, {group}; letters side by side make one name (sin), so space variables apart */
function Maths({ src }: { src: string }) {
  const tokens = src.match(/\d+(\.\d+)?|[A-Za-zͰ-Ͽ]+|\S/g) ?? []
  let i = 0
  const seq = (end: string): ReactNode[] => {
    const out: ReactNode[] = []
    while (i < tokens.length && tokens[i] !== end) out.push(<Fragment key={i}>{item()}</Fragment>)
    i++
    return out
  }
  const atom = (): ReactNode => {
    const t = tokens[i++]
    if (t === '{') return <mrow>{seq('}')}</mrow>
    if (t === '[') {
      const top = seq('|')
      return <mfrac><mrow>{top}</mrow><mrow>{seq(']')}</mrow></mfrac>
    }
    if (t === 'sqrt') { i++; return <msqrt>{seq('}')}</msqrt> }
    if (/^\d/.test(t)) return <mn>{t}</mn>
    if (/^[A-Za-zͰ-Ͽ]/.test(t)) return <mi>{t}</mi>
    return <mo>{t}</mo>
  }
  const item = (): ReactNode => {
    let node = atom()
    while (tokens[i] === '_' || tokens[i] === '^') {
      const op = tokens[i++]
      node = op === '_' ? <msub>{node}{atom()}</msub> : <msup>{node}{atom()}</msup>
    }
    return node
  }
  return <math display="block">{seq('')}</math>
}

function Plot({ title, from, to, f, at, x }: Curve) {
  const pts = Array.from({ length: 201 }, (_, i) => {
    const u = from + ((to - from) * i) / 200
    return [u, f(u)] as const
  }).filter(p => Number.isFinite(p[1]))
  const ys = pts.map(p => p[1])
  const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys)
  const span = hi - lo || 1
  const px = (u: number) => ((u - from) / (to - from || 1)) * 200
  const py = (v: number) => 76 - ((v - lo) / span) * 72
  return (
    <figure>
      <figcaption>{title} {at !== undefined && <b className="num">{fmt(f(at))}</b>}</figcaption>
      <svg viewBox="0 0 200 80" preserveAspectRatio="none" role="img" aria-label={`${title} against ${x}`}>
        <line x1="0" y1={py(0)} x2="200" y2={py(0)} className="axis-line" />
        <polyline points={pts.map(([u, v]) => `${px(u)},${py(v)}`).join(' ')} className="curve" />
        {at !== undefined && <line x1={px(at)} y1="0" x2={px(at)} y2="80" className="cursor" />}
      </svg>
      <small className="num">{x}: {fmt(from)} to {fmt(to)} · {fmt(lo)} to {fmt(hi)}</small>
    </figure>
  )
}

function draw(s: Shape, i: number, onGrab: (i: number, e: PointerEvent) => void) {
  const line = { stroke: s.c ?? INK, strokeWidth: s.w ?? 1.5, strokeDasharray: s.dash ? '5 5' : undefined }
  if ('x1' in s) {
    const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1)
    const head = Math.min(9, Math.hypot(s.x2 - s.x1, s.y2 - s.y1) / 2)
    const barb = (turn: number) => `${s.x2 - head * Math.cos(a + turn)},${s.y2 - head * Math.sin(a + turn)}`
    return (
      <g key={i} opacity={s.opacity}>
        <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...line} />
        {s.k === 'arrow' && head > 1 && <polygon points={`${s.x2},${s.y2} ${barb(0.4)} ${barb(-0.4)}`} fill={line.stroke} />}
        {s.label && <text x={s.x2 + 14 * Math.cos(a)} y={s.y2 + 14 * Math.sin(a) + 5} textAnchor="middle" fill={line.stroke}>{s.label.split('_').map((part, j) => (j ? <tspan key={j} dy="4" fontSize="13">{part}</tspan> : part))}</text>}
      </g>
    )
  }
  if (s.k === 'circle')
    return <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.fill ?? 'none'} {...line} className={s.drag ? 'grab' : undefined}
      onPointerDown={s.drag && (e => onGrab(i, e))} />
  if (s.k === 'rect') return <rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} fill={s.fill ?? 'none'} {...line} />
  if (s.k === 'path') return <polyline key={i} points={s.pts.join(' ')} fill={s.fill ?? 'none'} {...line} />
  return <text key={i} x={s.x} y={s.y} textAnchor="middle" fill={s.c ?? INK}>{s.s}</text>
}

type Props = { store: string; module: Module; title: string; lab: Lab }

export default function LabPage({ store, module, title, lab }: Props) {
  const [p, setP] = useState(() => {
    try { return fit(lab, JSON.parse(localStorage.getItem(`axion-lab-${store}`) ?? '{}')) } catch { return defaults(lab) }
  })
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<number | null>(null)
  const frame = lab.view(p, t)
  const duration = typeof lab.duration === 'function' ? lab.duration(p) : lab.duration ?? 0

  useEffect(() => {
    try { localStorage.setItem(`axion-lab-${store}`, JSON.stringify(p)) } catch { /* private window: nothing to keep */ }
  }, [store, p])

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let id = requestAnimationFrame(function tick(now) {
      // read the step now: React runs the updater later, after `last` has moved on
      const step = Math.max(0, now - last) / 1000
      last = now
      setT(v => Math.min(duration, v + step))
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [playing, duration])

  useEffect(() => { if (playing && t >= duration) setPlaying(false) }, [playing, t, duration])

  const change = (next: Record<string, number>) => {
    setPlaying(false)
    setT(0)
    setP(old => fit(lab, { ...old, ...next }))
  }

  const move = (e: PointerEvent) => {
    const shape = held.current === null ? undefined : frame.shapes[held.current]
    if (shape?.k !== 'circle' || !shape.drag) return
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    change(shape.drag(clamp(q.x, 0, 800), clamp(q.y, 0, 500)))
  }

  return (
    <main className={duration ? 'lab' : 'lab still'}>
      <header>
        <b>Axion</b>
        <ModuleSelect />
        <span>{module.experiments.length === 1 && title}</span>
        <button onClick={() => change(defaults(lab))}>Reset values</button>
      </header>
      <div className="controls">
        {lab.controls.filter(c => !c.hidden).map(c => c.options ? (
          <label key={c.key} className="pick">{c.label}
            <select value={p[c.key]} onChange={e => change({ [c.key]: +e.target.value })}>
              {c.options.map((o, i) => <option key={o} value={i}>{o}</option>)}
            </select>
          </label>
        ) : (
          <label key={c.key} className="slide">
            <span>{c.label}</span>
            <output className="num">{fmt(p[c.key])} {c.unit}</output>
            <input type="range" min={c.min} max={c.max} step={c.step} value={p[c.key]} onChange={e => change({ [c.key]: +e.target.value })} />
          </label>
        ))}
        <p className="scope">Covers: {module.covers}.</p>
        {module.missing && <p className="scope">Not yet: {module.missing}.</p>}
      </div>
      <div className="stage">
        <svg ref={svg} className="canvas" viewBox="0 0 800 500" role="img" aria-label={title}
          onPointerMove={move} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}>
          {frame.shapes.map((s, i) => draw(s, i, (index, e) => {
            held.current = index
            svg.current!.setPointerCapture(e.pointerId)
          }))}
        </svg>
      </div>
      {duration > 0 && (
        <div className="transport">
          <button className="play" onClick={() => { if (!playing && t >= duration) setT(0); setPlaying(!playing) }}>
            {playing ? '❚❚ Pause' : '▶ Play'}
          </button>
          <button onClick={() => { setPlaying(false); setT(0) }}>Reset</button>
          <input type="range" aria-label="Time" min="0" max={duration} step="any" value={t}
            onChange={e => { setPlaying(false); setT(+e.target.value) }} />
        </div>
      )}
      <div className="graphs">{frame.curves.map(c => <Plot key={c.title} {...c} />)}</div>
      <aside className="equations">
        <h2>Equations</h2>
        {frame.equations.map(([title, math, note]) => (
          <section key={title}>
            <h3>{title}</h3>
            <Maths src={math} />
            {note && <p className="num">{note}</p>}
          </section>
        ))}
      </aside>
    </main>
  )
}
