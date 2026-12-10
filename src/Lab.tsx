import { Fragment, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { clamp, defaults, fit, fmt, INK, type Curve, type Lab, type Shape, mask, nudge, symbolName, type Frame } from './lab.ts'
import { GraphsToggle, maskTree, SelectTag, useStored } from './view.tsx'
import Select from './Select.tsx'
import Trail from './Trail.tsx'
import type { Question } from './pyq.ts'
import ModuleSelect from './ModuleSelect.tsx'
import { Transport, useClock } from './Shell.tsx'
import type { Module } from './modules.ts'

/** a_{x}, v^2, [top|bottom], sqrt{…}, {group}; letters side by side make one name (sin), so space variables apart */
export function Maths({ src }: { src: string }) {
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
    if (/^[A-Za-zͰ-Ͽ]/.test(t)) {
      // two words side by side are words, not a product of symbols: keep them apart
      const next = /^[A-Za-zͰ-Ͽ]*/.exec(tokens[i] ?? '')![0].length
      const gap = t.length > 1 && next > 1 && Math.max(t.length, next) > 2
      return gap ? <mrow><mi>{t}</mi><mspace width="0.35em" /></mrow> : <mi>{t}</mi>
    }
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

export function Plot({ title, from, to, f, at, x, ghost }: Curve & { ghost?: (x: number) => number }) {
  const pts = Array.from({ length: 201 }, (_, i) => {
    const u = from + ((to - from) * i) / 200
    return [u, f(u)] as const
  }).filter(p => Number.isFinite(p[1]))
  // with variables, the starting curve stays on the same axes so the change can be seen
  const before = ghost ? pts.map(([u]) => [u, ghost(u)] as const).filter(p => Number.isFinite(p[1])) : []
  const ys = [...pts, ...before].map(p => p[1])
  const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys)
  const span = hi - lo || 1
  const px = (u: number) => ((u - from) / (to - from || 1)) * 200
  const py = (v: number) => 76 - ((v - lo) / span) * 72
  return (
    <figure>
      <figcaption>{title} {at !== undefined && <b className="num">{fmt(Math.abs(f(at)) < 1e-6 ? 0 : f(at))}</b>}</figcaption>
      <svg viewBox="0 0 200 80" preserveAspectRatio="none" role="img" aria-label={`${title} against ${x}`}>
        <line x1="0" y1={py(0)} x2="200" y2={py(0)} className="axis-line" />
        {ghost && <polyline points={before.map(([u, v]) => `${px(u)},${py(v)}`).join(' ')} className="curve ghost-curve" />}
        <polyline points={pts.map(([u, v]) => `${px(u)},${py(v)}`).join(' ')} className="curve" />
        {at !== undefined && <line x1={px(at)} y1="0" x2={px(at)} y2="80" className="cursor" />}
      </svg>
      <small className="num">{x}: {fmt(from)} to {fmt(to)} · {fmt(lo)} to {fmt(hi)}</small>
    </figure>
  )
}

/** keeps a centred label readable when a slider pushes it to the edge of the 800 × 500 drawing */
const onCanvas = (x: number, y: number, label: string) => {
  const half = Math.min(390, label.length * 4.2 + 4)
  return { x: clamp(x, half, 800 - half), y: clamp(y, 18, 492) }
}

export function draw(s: Shape, i: number, onGrab: (i: number, e: PointerEvent) => void, selected = false) {
  const line = { stroke: s.c ?? INK, strokeWidth: s.w ?? 1.5, strokeDasharray: s.dash ? '5 5' : undefined }
  if ('x1' in s) {
    const a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1)
    const head = Math.min(9, Math.hypot(s.x2 - s.x1, s.y2 - s.y1) / 2)
    const barb = (turn: number) => `${s.x2 - head * Math.cos(a + turn)},${s.y2 - head * Math.sin(a + turn)}`
    return (
      <g key={i} opacity={s.opacity}>
        <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...line} />
        {s.k === 'arrow' && head > 1 && <polygon points={`${s.x2},${s.y2} ${barb(0.4)} ${barb(-0.4)}`} fill={line.stroke} />}
        {s.label && <text {...onCanvas(s.x2 + 14 * Math.cos(a), s.y2 + 14 * Math.sin(a) + 5, s.label)} textAnchor="middle" fill={line.stroke}>{s.label.split('_').map((part, j) => (j ? <tspan key={j} dy="4" fontSize="13">{part}</tspan> : part))}</text>}
      </g>
    )
  }
  if (s.k === 'circle')
    return <circle key={i} cx={s.x} cy={s.y} r={s.r} fill={s.fill ?? 'none'} {...line} className={s.drag ? 'grab' : undefined} data-sel={selected ? '' : undefined}
      onPointerDown={s.drag && (e => onGrab(i, e))} />
  if (s.k === 'rect') return <rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} fill={s.fill ?? 'none'} {...line} />
  if (s.k === 'path') return <polyline key={i} points={s.pts.join(' ')} fill={s.fill ?? 'none'} {...line} />
  return <text key={i} {...onCanvas(s.x, s.y, s.s)} textAnchor="middle" fill={s.c ?? INK}>{s.s}</text>
}

type Props = { store: string; module: Module; title: string; lab: Lab; questions?: Question[] }

export default function LabPage({ store, module, title, lab, questions = [] }: Props) {
  const [p, setP] = useState(() => {
    try { return fit(lab, JSON.parse(localStorage.getItem(`axion-lab-${store}`) ?? '{}')) } catch { return defaults(lab) }
  })
  const svg = useRef<SVGSVGElement>(null)
  const held = useRef<number | null>(null)
  const [lastHeld, setLastHeld] = useState<number | null>(null) // the handle last grabbed keeps the selection tag
  const duration = typeof lab.duration === 'function' ? lab.duration(p) : lab.duration ?? 0
  const clock = useClock(duration)
  const frame = lab.view(p, clock.t)
  // variables: quantity -> the value it had when marked
  const [vars, setVars] = useStored<Record<string, number>>(`axion-vars-${store}`, {})
  const marked = lab.controls.filter(c => !c.options && c.key in vars)
  const moved = (value: (key: string, lo: number, hi: number) => number) =>
    lab.view(fit(lab, { ...p, ...Object.fromEntries(marked.map(c => [c.key, value(c.key, c.min!, c.max!)])) }), clock.t)
  const start = marked.length ? moved(key => vars[key]) : null
  const probe = marked.length ? moved((key, lo, hi) => nudge(p[key], lo, hi)) : null
  const handle = lastHeld === null ? undefined : frame.shapes[lastHeld]
  const handleName = handle?.k === 'circle' && handle.drag ? handle.name ?? 'Handle' : null
  const flip = (key: string) => setVars(old => {
    const next = { ...old }
    if (key in next) delete next[key]
    else next[key] = p[key]
    return next
  })
  const equations = (of: Frame) => of.equations.map(([title, math, note]) => (
    <section key={title}>
      <h3>{title}</h3>
      <Maths src={math} />
      {note && <p className="num">{note}</p>}
    </section>
  ))
  const label = (s: Shape, i: number): Shape => {
    if (!start || !probe) return s
    const text = (x: Shape | undefined) => (x?.k === 'text' ? x.s : x?.k === 'arrow' ? x.label ?? '' : '')
    if (s.k === 'text') return { ...s, s: mask(s.s, text(start.shapes[i]), text(probe.shapes[i])) }
    return s
  }

  useEffect(() => {
    try { localStorage.setItem(`axion-lab-${store}`, JSON.stringify(p)) } catch { /* private window: nothing to keep */ }
  }, [store, p])

  const change = (next: Record<string, number>) => {
    clock.seek(0)
    setP(old => fit(lab, { ...old, ...next }))
  }

  const move = (e: PointerEvent) => {
    const shape = held.current === null ? undefined : frame.shapes[held.current]
    if (shape?.k !== 'circle' || !shape.drag) return
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    change(shape.drag(clamp(q.x, 0, 800), clamp(q.y, 0, 500)))
  }

  return (
    <main className={duration ? 'lab' : 'lab still'} data-vars={marked.length ? '' : undefined}>
      <header>
        <a href="#/" className="home" aria-label="Axion home"><b>Axion</b></a>
        <ModuleSelect />
        <span>{module.experiments.length === 1 && title}</span>
        <GraphsToggle />
        <button onClick={() => { setVars({}); change(defaults(lab)) }}>Reset values</button>
      </header>
      <div className="controls">
        {lab.controls.filter(c => !c.hidden).map(c => c.options ? (
          <label key={c.key} className="pick">{c.label}
            <Select label={c.label} value={p[c.key]} options={c.options.map((o, i) => ({ value: i, label: o }))} onChange={v => change({ [c.key]: +v })} />
          </label>
        ) : (
          <label key={c.key} className="slide">
            <span>{c.label}</span>
            <output className="num">{c.key in vars ? symbolName(c.key) : `${fmt(p[c.key])} ${c.unit ?? ''}`}</output>
            <button type="button" className="var" aria-pressed={c.key in vars} aria-label={`Treat ${c.label} as a variable (${symbolName(c.key)})`} onClick={() => flip(c.key)}
              title="Treat as a variable: its numbers are hidden, but the slider still shows the effect">{symbolName(c.key)}</button>
            <input type="range" aria-label={c.label} min={c.min} max={c.max} step={c.step} value={p[c.key]} onChange={e => change({ [c.key]: +e.target.value })} />
          </label>
        ))}
        {questions.length > 0 && (
          <div className="asks">
            <h3>Typical questions</h3>
            {questions.map(q => {
              const on = Object.entries(q.set).every(([k, v]) => p[k] === v)
              return <button key={q.ask} aria-pressed={on} onClick={() => change({ ...defaults(lab), ...q.set })}>{q.ask}</button>
            })}
            {questions.map(q => Object.entries(q.set).every(([k, v]) => p[k] === v) && <p key={q.ask} className="scope">{q.note}</p>)}
          </div>
        )}
        <p className="scope">Covers: {module.covers}.</p>
      </div>
      <div className="stage">
        <svg ref={svg} className="canvas" viewBox="0 0 800 500" role="img" aria-label={title}
          onPointerMove={move} onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}>
          {frame.shapes.map((s, i) => draw(label(s, i), i, (index, e) => {
            held.current = index
            setLastHeld(index)
            svg.current!.setPointerCapture(e.pointerId)
          }, i === lastHeld))}
        </svg>
        <SelectTag label={handleName} />
        <Trail off={false} />
      </div>
      {duration > 0 && <Transport clock={clock} />}
      <div className="graphs">{frame.curves.map((c, i) => <Plot key={c.title} {...c} ghost={start?.curves[i]?.f} />)}</div>
      <aside className="equations">
        <h2>Equations</h2>
        {start && probe && <section className="varnote"><p>Some values are variables. <b>×1.50</b> means 1.5 times the starting value; the dashed curve is the start. <b>?</b> means it started at zero, so there is no ratio.</p></section>}
        {start && probe ? maskTree(equations(frame), equations(start), equations(probe)) : equations(frame)}
      </aside>
    </main>
  )
}
