import { useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { COLS, EXAMPLES, key, KINDS, laws, nameOf, newPart, parseCircuit, phasor, resistance, ROWS, solve, stateAt, throwTwo, type Circuit, type Dot, type Kind, type Part, type Solution, type Toggle } from './circuit.ts'
import { useBuilderVars } from './builder-vars.ts'
import { clamp, fmt, mask, nudge, sym } from './lab.ts'
import { Maths, Plot } from './Lab.tsx'
import { drag, Num, Shell, useClock, useDoc } from './Shell.tsx'
import { maskTree } from './view.tsx'

const U = 40 // canvas units per grid step
const dot = (p: { x: number; y: number }): Dot => [Math.max(0, Math.min(COLS, Math.round(p.x / U))), Math.max(0, Math.min(ROWS, Math.round(p.y / U)))]
const same = (a: Dot, b: Dot) => a[0] === b[0] && a[1] === b[1]
const empty = (): Circuit => ({ v: 1, parts: [] })
/** three figures, and solver dust reads as zero */
const show = (x: number) => (Math.abs(x) < 1e-6 ? '0' : Math.abs(x) < 1000 ? String(+Math.abs(x).toPrecision(3)) : fmt(Math.abs(x)))
const initial = EXAMPLES['Series and parallel']
/** the phase difference φ = φ_I − φ_V in words */
const lead = (d: number) => {
  const x = Math.atan2(Math.sin(d), Math.cos(d)) * 180 / Math.PI
  return Math.abs(x) < 0.5 ? 'in phase with the voltage' : `${x > 0 ? 'leads' : 'lags'} the voltage by ${show(Math.abs(x))}°`
}

/** the symbol, drawn from (0,0) to (L,0) */
function symbol(p: { kind: Kind; closed: boolean; set?: number; glow?: number; needle?: number }, L: number, angle = 0): ReactNode {
  const m = L / 2
  const leads = (gap: number) => <path d={`M0 0H${m - gap}M${m + gap} 0H${L}`} />
  if (p.kind === 'wire') return <path d={`M0 0H${L}`} />
  if (p.kind === 'resistor') return <>{leads(22)}<rect x={m - 22} y={-8} width={44} height={16} fill="#2A2D33" /></>
  if (p.kind === 'cell') return <>{leads(5)}<path d={`M${m - 5} -7V7`} strokeWidth={5} /><path d={`M${m + 5} -15V15`} /></>
  if (p.kind === 'capacitor') return <>{leads(5)}<path d={`M${m - 5} -14V14M${m + 5} -14V14`} /></>
  if (p.kind === 'inductor') return <>{leads(24)}<path d={`M${m - 24} 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0a6 6 0 0 1 12 0`} /></>
  if (p.kind === 'switch') return <>{leads(14)}<path d={p.closed ? `M${m - 14} 0H${m + 14}` : `M${m - 14} 0L${m + 10} -16`} /><circle cx={m - 14} r={2.5} /><circle cx={m + 14} r={2.5} /></>
  if (p.kind === 'ac') return <>{leads(14)}<circle cx={m} r={14} fill="#2A2D33" /><path d={`M${m - 8} 0q4 -9 8 0t8 0`} /></>
  if (p.kind === 'rheostat') {
    const x = m - 22 + 44 * (p.set ?? 0.5)
    return <>{leads(22)}<rect x={m - 22} y={-8} width={44} height={16} fill="#2A2D33" /><path d={`M${x} -24V-9M${x - 4} -15L${x} -9L${x + 4} -15`} /></>
  }
  if (p.kind === 'bulb') return <>{leads(14)}<circle cx={m} r={14} fill="#2A2D33" /><circle cx={m} r={14} fill="#F2D28B" fillOpacity={p.glow ?? 0} stroke="none" /><path d={`M${m - 10} -10L${m + 10} 10M${m - 10} 10L${m + 10} -10`} /></>
  if (p.kind === 'diode') return <>{leads(10)}<path d={`M${m - 10} -10V10L${m + 10} 0Z`} fill="#2A2D33" /><path d={`M${m + 10} -10V10`} /></>
  if (p.kind === 'ground') return <path d={`M0 0H${L - 10}M${L - 10} -14V14M${L - 5} -9V9M${L} -4V4`} />
  if (p.kind === 'galvanometer') {
    const t = p.needle ?? 0
    return <>{leads(14)}<circle cx={m} r={14} fill="#2A2D33" /><g transform={`rotate(${-angle} ${m} 0)`}><text x={m} y={-2} textAnchor="middle" stroke="none" fill="currentColor">G</text><path d={`M${m} 9L${m + 10 * Math.sin(t)} ${9 - 10 * Math.cos(t)}`} /></g></>
  }
  return <>{leads(14)}<circle cx={m} r={14} fill="#2A2D33" /><text x={m} y={5} transform={`rotate(${-angle} ${m} 0)`} textAnchor="middle" stroke="none" fill="currentColor">{p.kind === 'ammeter' ? 'A' : 'V'}</text></>
}

/** a two-way switch in canvas units: the blade runs from the common terminal a to the contact it rests on (filled), the other throw is open */
function twoWay(a: Dot, b: Dot, c: Dot, closed: boolean): ReactNode {
  const to = closed ? b : c
  return <><path d={`M${a[0]} ${a[1]}L${to[0]} ${to[1]}`} />{([a, b, c] as Dot[]).map((d, i) => <circle key={i} cx={d[0]} cy={d[1]} r={3.5} fill={d === a || d === to ? 'currentColor' : '#23252B'} />)}</>
}

const PALETTE = (Object.keys(KINDS) as Kind[]).map(kind => ({
  id: kind, label: KINDS[kind].label,
  icon: <g transform="translate(0 10) scale(0.5)">{kind === 'spdt' ? twoWay([0, 0], [56, -16], [56, 16], true) : symbol({ kind, closed: false, set: KINDS[kind].set?.value }, 56)}</g>,
}))

const NONE: Toggle[] = []
const isSwitch = (p: Part) => p.kind === 'switch' || p.kind === 'spdt'

/** the symbol a part's value goes by once it is a variable */
const SYMBOL = (c: Circuit, p: Part, field: 'value' | 'set') => {
  const i = nameOf(c, p).slice(1), many = c.parts.filter(q => q.kind === p.kind).length > 1
  if (field === 'set') return sym(p.kind === 'ac' ? (many ? `f_${i}` : 'f') : p.kind === 'bulb' ? `P_${i}` : `x_${i}`)
  if (p.kind === 'diode') return sym('V_th') // the threshold, not the diode itself
  return sym(p.kind === 'ac' ? `V_0${many ? i : ''}` : `${KINDS[p.kind].letter}_${i}`)
}
const LABEL: Partial<Record<Kind, string>> = { cell: 'EMF', ac: 'peak EMF', diode: 'threshold', rheostat: 'maximum', galvanometer: 'resistance' }

export default function CircuitBuilder() {
  const doc = useDoc('axion-circuit', initial, parseCircuit)
  const circuit = doc.doc
  const [selected, setSelected] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ kind: Kind; a: Dot; b: Dot; c?: Dot } | null>(null)
  // switches flipped during a run, kept for this document only: any edit starts the run afresh
  const [log, setLog] = useState<{ doc: Circuit; list: Toggle[] }>({ doc: circuit, list: NONE })
  const toggles = log.doc === circuit ? log.list : NONE
  const svg = useRef<SVGSVGElement>(null)
  const sol = useMemo(() => solve(circuit, toggles), [circuit, toggles])
  const clock = useClock(sol.duration ? 8 : 6) // transients are shown over 8 s whatever their real length
  const frames = sol.dt ? Math.round(sol.duration / sol.dt) : 0
  const step = frames ? Math.round((clock.t / clock.duration) * frames) : 0
  const part = circuit.parts.find(p => p.id === selected)
  const scale = useMemo(() => Object.values(sol.traces).reduce((max, tr) => tr.i.reduce((m, i) => Math.max(m, Math.abs(i)), max), 1e-9), [sol])

  // variables: `${part}.value` or `${part}.set` -> the value when marked; marks of parts that are gone are ignored
  const vars = useBuilderVars('circuit')
  const live = useMemo(() => Object.fromEntries(Object.entries(vars.vars).filter(([k]) => circuit.parts.some(p => k === `${p.id}.value` || k === `${p.id}.set`))), [vars.vars, circuit])
  const marked = Object.keys(live).length > 0
  // the same circuit with the marked values back at their starting values (start) or moved away from them (probe)
  const alt = useMemo(() => {
    if (!Object.keys(live).length) return null
    const moved = (to: (key: string, now: number, lo: number, hi: number) => number): Circuit => ({
      v: 1,
      parts: circuit.parts.map(p => {
        const o: Partial<Part> = {}
        if (`${p.id}.value` in live) o.value = to(`${p.id}.value`, p.value, KINDS[p.kind].min, KINDS[p.kind].max)
        if (`${p.id}.set` in live) o.set = to(`${p.id}.set`, p.set, KINDS[p.kind].set?.min ?? 0, KINDS[p.kind].set?.max ?? 0)
        return Object.keys(o).length ? { ...p, ...o } : p
      }),
    })
    const start = moved(key => live[key]), probe = moved((_, now, lo, hi) => clamp(nudge(now, 0, 2 * Math.abs(now)), lo, hi))
    return { start, probe, startSol: solve(start, toggles), probeSol: solve(probe, toggles) }
  }, [live, circuit, toggles])

  const update = (id: string, change: Partial<Part>, name?: string) =>
    doc.set({ v: 1, parts: circuit.parts.map(p => (p.id === id ? { ...p, ...change } : p)) }, name)
  const add = (p: Part) => {
    if (circuit.parts.length >= 80) return doc.report('A circuit holds up to 80 parts.')
    doc.set({ v: 1, parts: [...circuit.parts, p] })
    setSelected(p.id)
  }
  const around = (kind: Kind, [x, y]: Dot) => {
    const left = Math.max(0, Math.min(COLS - 3, x - 1))
    const b: Dot = [left + 3, y]
    return { kind, a: [left, y] as Dot, b, ...(kind === 'spdt' ? { c: throwTwo(b) } : {}) }
  }
  const remove = () => {
    if (!part) return
    for (const k of [`${part.id}.value`, `${part.id}.set`]) if (k in vars.vars) vars.flip(k, 0)
    doc.set({ v: 1, parts: circuit.parts.filter(p => p !== part) })
    setSelected(null)
  }
  const pointer = (e: PointerEvent) => dot(new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()))
  /** a switch clicked while a run is under way is switched at that moment, without restarting; at the start it sets the starting position */
  const flip = (p: Part) => {
    if (sol.duration > 0 && step > 0) setLog({ doc: circuit, list: [...toggles, { id: p.id, t: step * sol.dt }] })
    else update(p.id, { closed: !p.closed })
  }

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

  const move = (e: PointerEvent, p: Part, end?: 'a' | 'b' | 'c') => {
    e.stopPropagation()
    setSelected(p.id)
    const before = circuit
    const from = pointer(e)
    let moved = false
    const pts = [p.a, p.b, ...(p.c ? [p.c] : [])]
    drag(svg, e, at => {
      const to = dot(at)
      let next: Part
      if (end) {
        if ((['a', 'b', 'c'] as const).some(o => o !== end && p[o] && same(to, p[o]!))) return
        next = { ...p, [end]: to }
      } else {
        // the whole part, kept on the board
        const xs = pts.map(d => d[0]), ys = pts.map(d => d[1])
        const dx = Math.max(-Math.min(...xs), Math.min(COLS - Math.max(...xs), to[0] - from[0]))
        const dy = Math.max(-Math.min(...ys), Math.min(ROWS - Math.max(...ys), to[1] - from[1]))
        if (!dx && !dy) return doc.preview(before)
        moved = true
        next = { ...p, a: [p.a[0] + dx, p.a[1] + dy], b: [p.b[0] + dx, p.b[1] + dy], ...(p.c ? { c: [p.c[0] + dx, p.c[1] + dy] as Dot } : {}) }
      }
      doc.preview({ v: 1, parts: before.parts.map(o => (o.id === p.id ? next : o)) })
    }, () => (isSwitch(p) && !moved && !end ? flip(p) : doc.commit(before)))
  }

  /** everything the results show, for one circuit at real time t: the drawing's text, the inspector and the equations */
  const read = (c: Circuit, s: Solution, t: number) => {
    const fr = s.dt ? Math.round(s.duration / s.dt) : 0
    const k0 = s.dt ? Math.min(fr, Math.round(t / s.dt)) : 0
    const cs = stateAt(c, toggles, k0 * s.dt)
    const volts = (p: { id: string }) => s.traces[p.id]?.v[k0] ?? 0
    const amps = (p: { id: string }) => s.traces[p.id]?.i[k0] ?? 0
    const sel = c.parts.find(p => p.id === selected)
    const reading = (p: Part) => {
      if (p.kind === 'ammeter') return `${show(amps(p))} A`
      if (p.kind === 'voltmeter') return `${show(volts(p))} V`
      if (p.kind === 'galvanometer') return `${show(amps(p) * 1e3)} mA`
      if (p.kind === 'bulb') return `${show(volts(p) * amps(p))} W`
      if (p.kind === 'diode') return `${nameOf(c, p)} ${Math.abs(amps(p)) > 1e-9 ? 'on' : 'off'}`
      if (p.kind === 'rheostat') return `${nameOf(c, p)} = ${fmt(resistance(p))} Ω`
      if (p.kind === 'ac') return `${fmt(p.value)} V, ${fmt(p.set)} Hz`
      if (KINDS[p.kind].unit) return `${nameOf(c, p)} = ${fmt(p.value)} ${KINDS[p.kind].unit}`
      return isSwitch(p) ? nameOf(c, p) : ''
    }
    const node = (d: Dot) => s.nodes[key(d)]?.[k0] ?? 0
    const ph = sel && phasor(s, sel)
    const lc = laws(cs, s, k0)
    const one = (kind: Kind) => c.parts.filter(p => p.kind === kind)
    const nums = sel ? `V = ${show(volts(sel))} V\nI = ${show(amps(sel))} A\nP = ${show(volts(sel) * amps(sel))} W\n${KINDS[sel.kind].letter === 'W' ? '' : `φ(a) = ${show(node(sel.a))} V\nφ(b) = ${show(node(sel.b))} V\n(zero at ${c.parts.some(p => p.kind === 'ground') ? 'the ground' : 'an arbitrary node: add a ground'})`}` : ''
    const equations = (
      <>
        {s.problem && <section><p role="alert">{s.problem}</p></section>}
        {lc.junctions.map((math, i) => <section key={`j${i}`}><h3>Junction {i + 1}: current in = current out</h3><Maths src={math} /></section>)}
        {lc.loops.map((math, i) => <section key={`l${i}`}><h3>Loop {i + 1}: potential changes add to zero</h3><Maths src={math} /></section>)}
        {sel?.kind === 'capacitor' && <section><h3>Capacitor</h3><Maths src="q = C V , U = [1|2] C V^2" /></section>}
        {sel?.kind === 'inductor' && <section><h3>Inductor</h3><Maths src="V = L [d I|d t] , U = [1|2] L I^2" /></section>}
        {ph && sel && ph.i.amp > 1e-9 && (
          <section>
            <h3>AC steady state, {nameOf(c, sel)}</h3>
            <p className="num">{[
              `V: ${show(ph.v.amp)} V peak, ${show(ph.v.amp / Math.SQRT2)} V rms`,
              `I: ${show(ph.i.amp)} A peak, ${show(ph.i.amp / Math.SQRT2)} A rms`,
              `current ${lead(ph.i.phase - ph.v.phase)}`,
              `|Z| = ${show(ph.v.amp / ph.i.amp)} Ω,  power factor ${show(Math.cos(ph.i.phase - ph.v.phase))}`,
              `mean power = ${show((ph.v.amp * ph.i.amp * Math.cos(ph.i.phase - ph.v.phase)) / 2)} W`,
            ].join('\n')}</p>
          </section>
        )}
        {s.freqs.length > 1 && (
          <section><h3>Several frequencies</h3><p className="num">{`The sources run at ${s.freqs.map(f => `${fmt(f)} Hz`).join(', ')}. Peak, phase and impedance (phasor) values apply to a single frequency, so they are not given: read the waveform in the graphs.`}</p></section>
        )}
        {s.period > 0 && one('inductor').length === 1 && one('capacitor').length === 1 && (
          <section><h3>Series resonance</h3><p className="num">{`f₀ = 1 / (2π√LC) = ${fmt(1 / (2 * Math.PI * Math.sqrt(one('inductor')[0].value * one('capacitor')[0].value * 1e-6)))} Hz`}</p></section>
        )}
        {toggles.length > 0 && (
          <section><h3>Switching</h3><p className="num">{toggles.map(x => `${nameOf(c, c.parts.find(p => p.id === x.id) ?? c.parts[0])} switched at ${fmt(x.t)} s`).join('\n')}</p></section>
        )}
        <section>
          <h3>Values {s.duration ? `at t = ${fmt(k0 * s.dt)} s` : 'now'}</h3>
          <p className="num">{c.parts.filter(p => ['cell', 'ac', 'resistor', 'rheostat', 'bulb', 'diode', 'galvanometer', 'capacitor', 'inductor'].includes(p.kind))
            .map(p => `${nameOf(c, p)}:  ${show(amps(p))} A,  ${show(volts(p))} V`).join('\n') || 'Drag parts from the left. Drag across the board to draw a wire.'}</p>
        </section>
      </>
    )
    return { k0, cs, volts, amps, reading, nums, equations }
  }

  const now = read(circuit, sol, step * sol.dt)
  const st = alt && read(alt.start, alt.startSol, step * sol.dt)
  const pr = alt && read(alt.probe, alt.probeSol, step * sol.dt)
  const label = (p: Part) => (st && pr ? mask(now.reading(p), st.reading(alt.start.parts.find(q => q.id === p.id)!), pr.reading(alt.probe.parts.find(q => q.id === p.id)!)) : now.reading(p))
  const { volts, amps } = now

  const graphed = part && part.kind !== 'wire' ? part : circuit.parts.find(p => p.kind === 'capacitor' || p.kind === 'inductor')
  const trace = graphed && sol.traces[graphed.id]
  const name = graphed ? nameOf(circuit, graphed) : ''
  const sample = (values: number[], dt: number) => (u: number) => values[Math.max(0, Math.min(values.length - 1, Math.round(u / dt)))] ?? 0
  // the dashed curve is the same quantity with the variables at their starting values, at the same real time
  const before = (of: 'i' | 'v') => (alt && graphed && alt.startSol.traces[graphed.id] ? sample(alt.startSol.traces[graphed.id][of], alt.startSol.dt) : undefined)

  const setting = part && KINDS[part.kind].set
  const mark = (p: Part, field: 'value' | 'set') => vars.variable(`${p.id}.${field}`, p[field], SYMBOL(circuit, p, field))
  const hide = part && (`${part.id}.value` in live || `${part.id}.set` in live)
  const inspector = part && (
    <>
      <h2>{KINDS[part.kind].label} {part.kind === 'wire' ? '' : nameOf(circuit, part)}</h2>
      {KINDS[part.kind].unit && <Num key={part.id} label={LABEL[part.kind] ?? 'value'} unit={KINDS[part.kind].unit} value={part.value}
        min={KINDS[part.kind].min} max={KINDS[part.kind].max} onChange={value => update(part.id, { value }, 'value')}
        variable={mark(part, 'value')} />}
      {setting && part.kind === 'rheostat' && (
        <label className={`${`${part.id}.set` in live ? 'varies on' : 'varies'}`}>slider<input type="range" min={0} max={1} step={0.01} value={part.set} onChange={e => update(part.id, { set: +e.target.value }, 'set')} />
          <i>{hide ? '' : `${fmt(resistance(part))} Ω`}</i>
          <button type="button" className="var" aria-pressed={`${part.id}.set` in live} aria-label="Treat the slider as a variable" onClick={mark(part, 'set').toggle}
            title="Treat as a variable: its numbers are hidden, but the slider still shows the effect">{mark(part, 'set').symbol}</button>
        </label>
      )}
      {setting && part.kind !== 'rheostat' && <Num key={`${part.id}s`} label={setting.label} unit={setting.unit} value={part.set} min={setting.min} max={setting.max} onChange={set => update(part.id, { set }, 'set')} variable={mark(part, 'set')} />}
      {(part.kind === 'cell' || part.kind === 'ac') && <Num key={`${part.id}r`} label="internal r" unit="Ω" value={part.r} min={0} max={1e6} onChange={r => update(part.id, { r }, 'r')} />}
      {part.kind === 'capacitor' && <Num key={`${part.id}v`} label="charged to" unit="V" value={part.v0} min={-1000} max={1000} onChange={v0 => update(part.id, { v0 }, 'v0')} />}
      <p className="num">{st && pr && alt ? mask(now.nums, st.nums, pr.nums) : now.nums}</p>
      {isSwitch(part) && <button onClick={() => flip(part)}>{part.kind === 'spdt' ? 'Throw to the other contact' : now.cs.parts.find(p => p.id === part.id)!.closed ? 'Open it' : 'Close it'}</button>}
      {part.kind === 'cell' && <button onClick={() => update(part.id, { a: part.b, b: part.a })}>Reverse</button>}
      <button onClick={remove}>Delete</button>
    </>
  )

  const render = (p: { kind: Kind; a: Dot; b: Dot; closed?: boolean; set?: number; glow?: number; needle?: number }) => {
    const L = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) * U
    const angle = (Math.atan2(p.b[1] - p.a[1], p.b[0] - p.a[0]) * 180) / Math.PI
    return <g transform={`translate(${p.a[0] * U} ${p.a[1] * U}) rotate(${angle})`}>{symbol({ kind: p.kind, closed: p.closed ?? true, set: p.set, glow: p.glow, needle: p.needle }, L, angle)}</g>
  }
  const px = (d: Dot): Dot => [d[0] * U, d[1] * U]
  /** charges drift along one branch from a to b at a speed set by the current */
  const flow = (id: string, a: Dot, b: Dot) => {
    const i = sol.traces[id]?.i[step] ?? 0
    const [x1, y1] = px(a), [x2, y2] = px(b)
    const L = Math.hypot(x2 - x1, y2 - y1)
    const shift = ((clock.t * (i / scale) * 80) % 28 + 28) % 28
    return Math.abs(i) > scale * 0.002 && !sol.problem && Array.from({ length: Math.max(0, Math.floor((L - shift) / 28) + 1) }, (_, n) => {
      const u = (shift + n * 28) / L
      return <circle key={`${id}${n}`} cx={x1 + (x2 - x1) * u} cy={y1 + (y2 - y1) * u} r={2.6} fill="#7FD1AE" stroke="none" />
    })
  }

  return (
    <Shell doc={doc} examples={EXAMPLES} parse={parseCircuit} empty={empty} file="axion-circuit.json" palette={PALETTE}
      grab={grab} place={kind => add(newPart(kind as Kind, [8, 6], [11, 6]))} remove={remove} clock={clock} inspector={inspector}
      selection={part ? `${KINDS[part.kind].label} ${part.kind === 'wire' ? '' : nameOf(circuit, part)}`.trim() : null}
      marked={marked}
      graphs={trace && sol.duration ? (
        <>
          <Plot title={`Current in ${name}, A`} x="t (s)" from={0} to={sol.duration} at={step * sol.dt} f={sample(trace.i, sol.dt)} ghost={before('i')} />
          <Plot title={`Voltage across ${name}, V`} x="t (s)" from={0} to={sol.duration} at={step * sol.dt} f={sample(trace.v, sol.dt)} ghost={before('v')} />
        </>
      ) : <p className="hint">Graphs appear when the circuit changes with time (add a capacitor or an inductor).</p>}
      equations={
        <>
          {marked && <section className="varnote"><p>Some values are variables. <b>×1.50</b> means 1.5 times the starting value; the dashed curve is the start. <b>?</b> means it started at zero, so there is no ratio.</p></section>}
          {toggles.length > 0 && <section><button onClick={() => setLog({ doc: circuit, list: NONE })}>Forget the switching</button></section>}
          {st && pr ? maskTree(now.equations, st.equations, pr.equations) : now.equations}
        </>
      }>
      <svg ref={svg} className="canvas dotted" viewBox={`-20 -20 ${COLS * U + 40} ${ROWS * U + 40}`} onPointerDown={draw}>
        {Array.from({ length: (COLS + 1) * (ROWS + 1) }, (_, i) => <circle key={i} cx={(i % (COLS + 1)) * U} cy={Math.floor(i / (COLS + 1)) * U} r={1.3} fill="#4A4E57" />)}
        {circuit.parts.map((p, n) => {
          const i = amps(p)
          const [x1, y1, x2, y2] = [p.a[0] * U, p.a[1] * U, p.b[0] * U, p.b[1] * U]
          const closed = now.cs.parts[n].closed
          return (
            <g key={p.id} data-sel={p.id === selected || undefined} className={p.id === selected ? 'part on' : 'part'} onPointerDown={e => move(e, p)}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="transparent" strokeWidth={18} />
              {p.kind === 'spdt' && p.c
                ? <><line x1={x1} y1={y1} x2={p.c[0] * U} y2={p.c[1] * U} stroke="transparent" strokeWidth={18} />{twoWay(px(p.a), px(p.b), px(p.c), closed)}</>
                : render({ ...p, closed, glow: p.kind === 'bulb' ? Math.min(1, Math.max(0, (volts(p) * i) / (p.set || 1))) : 0, needle: Math.max(-1, Math.min(1, i / 1e-3)) * 0.7 })}
              {flow(p.id, p.a, p.b)}
              {p.kind === 'spdt' && p.c && flow(`${p.id}~`, p.a, p.c)}
              <text x={(x1 + x2) / 2 + (x1 === x2 ? 26 : 0)} y={(y1 + y2) / 2 + (x1 === x2 ? 5 : -20)} textAnchor={x1 === x2 ? 'start' : 'middle'}>{label(p)}</text>
              {p.id === selected && (['a', 'b', 'c'] as const).filter(end => p[end]).map(end => <circle key={end} className="handle" cx={p[end]![0] * U} cy={p[end]![1] * U} r={8} onPointerDown={e => move(e, p, end)} />)}
            </g>
          )
        })}
        {ghost && !same(ghost.a, ghost.b) && <g className="ghost part">{ghost.c ? twoWay(px(ghost.a), px(ghost.b), px(ghost.c), true) : render(ghost)}</g>}
      </svg>
    </Shell>
  )
}
