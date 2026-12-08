import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { COLS, EXAMPLES, KINDS, laws, nameOf, newPart, parseCircuit, ROWS, solve, type Circuit, type Dot, type Kind, type Part } from './circuit.ts'
import { fmt } from './lab.ts'
import { Maths, Plot } from './Lab.tsx'
import { drag, Num, Shell, useClock, useDoc } from './Shell.tsx'

const U = 40 // canvas units per grid step
const dot = (p: { x: number; y: number }): Dot => [Math.max(0, Math.min(COLS, Math.round(p.x / U))), Math.max(0, Math.min(ROWS, Math.round(p.y / U)))]
const same = (a: Dot, b: Dot) => a[0] === b[0] && a[1] === b[1]
const empty = (): Circuit => ({ v: 1, parts: [] })
/** three figures, and solver dust reads as zero */
const show = (x: number) => (Math.abs(x) < 1e-6 ? '0' : Math.abs(x) < 1000 ? String(+Math.abs(x).toPrecision(3)) : fmt(Math.abs(x)))
const initial = EXAMPLES['Series and parallel']

/** the symbol, drawn from (0,0) to (L,0) */
function symbol(p: { kind: Kind; closed: boolean }, L: number, angle = 0): ReactNode {
  const m = L / 2
  const leads = (gap: number) => <path d={`M0 0H${m - gap}M${m + gap} 0H${L}`} />
  if (p.kind === 'wire') return <path d={`M0 0H${L}`} />
  if (p.kind === 'resistor') return <>{leads(22)}<rect x={m - 22} y={-8} width={44} height={16} fill="#2A2D33" /></>
  if (p.kind === 'cell') return <>{leads(5)}<path d={`M${m - 5} -7V7`} strokeWidth={5} /><path d={`M${m + 5} -15V15`} /></>
  if (p.kind === 'capacitor') return <>{leads(5)}<path d={`M${m - 5} -14V14M${m + 5} -14V14`} /></>
  if (p.kind === 'inductor') return <>{leads(24)}<path d={`M${m - 24} 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0`} /></>
  if (p.kind === 'switch') return <>{leads(14)}<path d={p.closed ? `M${m - 14} 0H${m + 14}` : `M${m - 14} 0L${m + 10} -16`} /><circle cx={m - 14} r={2.5} /><circle cx={m + 14} r={2.5} /></>
  return <>{leads(14)}<circle cx={m} r={14} fill="#2A2D33" /><text x={m} y={5} transform={`rotate(${-angle} ${m} 0)`} textAnchor="middle" stroke="none" fill="currentColor">{p.kind === 'ammeter' ? 'A' : 'V'}</text></>
}

const PALETTE = (Object.keys(KINDS) as Kind[]).map(kind => ({
  id: kind, label: KINDS[kind].label, icon: <g transform="translate(0 10) scale(0.5)">{symbol({ kind, closed: false }, 56)}</g>,
}))

export default function CircuitBuilder() {
  const doc = useDoc('axion-circuit', initial, parseCircuit)
  const circuit = doc.doc
  const [selected, setSelected] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ kind: Kind; a: Dot; b: Dot } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const sol = useMemo(() => solve(circuit), [circuit])
  const clock = useClock(sol.duration ? 8 : 6) // transients are shown over 8 s whatever their real length
  const frames = sol.dt ? Math.round(sol.duration / sol.dt) : 0
  const step = frames ? Math.round((clock.t / clock.duration) * frames) : 0
  const part = circuit.parts.find(p => p.id === selected)
  const scale = useMemo(() => Object.values(sol.traces).reduce((max, tr) => tr.i.reduce((m, i) => Math.max(m, Math.abs(i)), max), 1e-9), [sol])

  const update = (id: string, change: Partial<Part>, name?: string) =>
    doc.set({ v: 1, parts: circuit.parts.map(p => (p.id === id ? { ...p, ...change } : p)) }, name)
  const add = (p: Part) => {
    if (circuit.parts.length >= 80) return doc.report('A circuit holds up to 80 parts.')
    doc.set({ v: 1, parts: [...circuit.parts, p] })
    setSelected(p.id)
  }
  const around = (kind: Kind, [x, y]: Dot) => {
    const left = Math.max(0, Math.min(COLS - 3, x - 1))
    return { kind, a: [left, y] as Dot, b: [left + 3, y] as Dot }
  }
  const remove = () => {
    if (!part) return
    doc.set({ v: 1, parts: circuit.parts.filter(p => p !== part) })
    setSelected(null)
  }
  const pointer = (e: PointerEvent) => dot(new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()))

  const grab = (kind: string, e: PointerEvent) =>
    drag(svg, e, p => setGhost(around(kind as Kind, dot(p))), (p, inside) => {
      setGhost(null)
      if (!inside) return
      const g = around(kind as Kind, dot(p))
      add(newPart(g.kind, g.a, g.b))
    })

  // dragging across empty board draws a wire
  const draw = (e: PointerEvent) => {
    setSelected(null)
    const a = pointer(e)
    drag(svg, e, p => setGhost({ kind: 'wire', a, b: dot(p) }), p => {
      setGhost(null)
      if (!same(a, dot(p))) add(newPart('wire', a, dot(p)))
    })
  }

  const move = (e: PointerEvent, p: Part, end?: 'a' | 'b') => {
    e.stopPropagation()
    setSelected(p.id)
    const before = circuit
    const from = pointer(e)
    drag(svg, e, at => {
      const to = dot(at)
      let next: Part
      if (end) {
        if (same(to, end === 'a' ? p.b : p.a)) return
        next = { ...p, [end]: to }
      } else {
        // the whole part, kept on the board
        const dx = Math.max(-Math.min(p.a[0], p.b[0]), Math.min(COLS - Math.max(p.a[0], p.b[0]), to[0] - from[0]))
        const dy = Math.max(-Math.min(p.a[1], p.b[1]), Math.min(ROWS - Math.max(p.a[1], p.b[1]), to[1] - from[1]))
        if (!dx && !dy) return doc.preview(before)
        next = { ...p, a: [p.a[0] + dx, p.a[1] + dy], b: [p.b[0] + dx, p.b[1] + dy] }
      }
      doc.preview({ v: 1, parts: before.parts.map(o => (o.id === p.id ? next : o)) })
    }, () => doc.commit(before))
  }

  const volts = (p: Part) => sol.traces[p.id].v[step] ?? 0
  const amps = (p: Part) => sol.traces[p.id].i[step] ?? 0
  const reading = (p: Part) => {
    if (p.kind === 'ammeter') return `${show(amps(p))} A`
    if (p.kind === 'voltmeter') return `${show(volts(p))} V`
    if (KINDS[p.kind].unit) return `${nameOf(circuit, p)} = ${fmt(p.value)} ${KINDS[p.kind].unit}`
    return p.kind === 'switch' ? nameOf(circuit, p) : ''
  }

  const render = (p: { kind: Kind; a: Dot; b: Dot; closed?: boolean }) => {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * U
    const angle = (Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]) * 180) / Math.PI
    return <g transform={`translate(${p.a[0] * U} ${p.a[1] * U}) rotate(${angle})`}>{symbol({ kind: p.kind, closed: p.closed ?? true }, L, angle)}</g>
  }

  const k = laws(circuit, sol, step)
  const graphed = part && part.kind !== 'wire' ? part : circuit.parts.find(p => p.kind === 'capacitor' || p.kind === 'inductor')
  const trace = graphed && sol.traces[graphed.id]
  const name = graphed ? nameOf(circuit, graphed) : ''
  const sample = (values: number[]) => (u: number) => values[Math.max(0, Math.min(values.length - 1, Math.round(u / sol.dt)))] ?? 0

  const inspector = part && (
    <>
      <h2>{KINDS[part.kind].label} {part.kind === 'wire' ? '' : nameOf(circuit, part)}</h2>
      {KINDS[part.kind].unit && <Num key={part.id} label={part.kind === 'cell' ? 'EMF' : 'value'} unit={KINDS[part.kind].unit} value={part.value}
        min={KINDS[part.kind].min} max={KINDS[part.kind].max} onChange={value => update(part.id, { value }, 'value')} />}
      {part.kind === 'cell' && <Num key={`${part.id}r`} label="internal r" unit="Ω" value={part.r} min={0} max={1e6} onChange={r => update(part.id, { r }, 'r')} />}
      {part.kind === 'capacitor' && <Num key={`${part.id}v`} label="charged to" unit="V" value={part.v0} min={-1000} max={1000} onChange={v0 => update(part.id, { v0 }, 'v0')} />}
      <p className="num">{`V = ${show(volts(part))} V\nI = ${show(amps(part))} A\nP = ${show(volts(part) * amps(part))} W`}</p>
      {part.kind === 'switch' && <button onClick={() => update(part.id, { closed: !part.closed })}>{part.closed ? 'Open it' : 'Close it'}</button>}
      {part.kind === 'cell' && <button onClick={() => update(part.id, { a: part.b, b: part.a })}>Reverse</button>}
      <button onClick={remove}>Delete</button>
    </>
  )

  return (
    <Shell doc={doc} examples={EXAMPLES} parse={parseCircuit} empty={empty} file="axion-circuit.json" palette={PALETTE}
      grab={grab} place={kind => add(newPart(kind as Kind, [8, 6], [11, 6]))} remove={remove} clock={clock} inspector={inspector}
      graphs={trace && sol.duration ? (
        <>
          <Plot title={`Current in ${name}, A`} x="t (s)" from={0} to={sol.duration} at={step * sol.dt} f={sample(trace.i)} />
          <Plot title={`Voltage across ${name}, V`} x="t (s)" from={0} to={sol.duration} at={step * sol.dt} f={sample(trace.v)} />
        </>
      ) : <p className="hint">Graphs appear when the circuit changes with time (add a capacitor or an inductor).</p>}
      equations={
        <>
          {sol.problem && <section><p role="alert">{sol.problem}</p></section>}
          {k.junctions.map((math, i) => <section key={`j${i}`}><h3>Junction {i + 1}: current in = current out</h3><Maths src={math} /></section>)}
          {k.loops.map((math, i) => <section key={`l${i}`}><h3>Loop {i + 1}: potential changes add to zero</h3><Maths src={math} /></section>)}
          {part?.kind === 'capacitor' && <section><h3>Capacitor</h3><Maths src="q = C V , U = [1|2] C V^2" /></section>}
          {part?.kind === 'inductor' && <section><h3>Inductor</h3><Maths src="V = L [d I|d t] , U = [1|2] L I^2" /></section>}
          <section>
            <h3>Values {sol.duration ? `at t = ${fmt(step * sol.dt)} s` : 'now'}</h3>
            <p className="num">{circuit.parts.filter(p => ['cell', 'resistor', 'capacitor', 'inductor'].includes(p.kind))
              .map(p => `${nameOf(circuit, p)}:  ${show(amps(p))} A,  ${show(volts(p))} V`).join('\n') || 'Drag parts from the left. Drag across the board to draw a wire.'}</p>
          </section>
        </>
      }>
      <svg ref={svg} className="canvas" viewBox={`-20 -20 ${COLS * U + 40} ${ROWS * U + 40}`} onPointerDown={draw}>
        {Array.from({ length: (COLS + 1) * (ROWS + 1) }, (_, i) => <circle key={i} cx={(i % (COLS + 1)) * U} cy={Math.floor(i / (COLS + 1)) * U} r={1.3} fill="#4A4E57" />)}
        {circuit.parts.map(p => {
          const i = amps(p)
          const [x1, y1, x2, y2] = [p.a[0] * U, p.a[1] * U, p.b[0] * U, p.b[1] * U]
          const L = Math.hypot(x2 - x1, y2 - y1)
          // charges drift from a to b at a speed set by the current
          const shift = ((clock.t * (i / scale) * 80) % 28 + 28) % 28
          return (
            <g key={p.id} className={p.id === selected ? 'part on' : 'part'} onPointerDown={e => move(e, p)}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={18} />
              {render(p)}
              {Math.abs(i) > scale * 0.002 && !sol.problem && Array.from({ length: Math.max(0, Math.floor((L - shift) / 28) + 1) }, (_, n) => {
                const u = (shift + n * 28) / L
                return <circle key={n} cx={x1 + (x2 - x1) * u} cy={y1 + (y2 - y1) * u} r={2.6} fill="#7FD1AE" stroke="none" />
              })}
              <text x={(x1 + x2) / 2 + (x1 === x2 ? 26 : 0)} y={(y1 + y2) / 2 + (x1 === x2 ? 5 : -20)} textAnchor={x1 === x2 ? 'start' : 'middle'}>{reading(p)}</text>
              {p.id === selected && (['a', 'b'] as const).map(end => <circle key={end} className="handle" cx={p[end][0] * U} cy={p[end][1] * U} r={8} onPointerDown={e => move(e, p, end)} />)}
            </g>
          )
        })}
        {ghost && !same(ghost.a, ghost.b) && <g className="ghost part">{render(ghost)}</g>}
      </svg>
    </Shell>
  )
}
