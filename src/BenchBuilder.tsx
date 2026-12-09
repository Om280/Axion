import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { analyse, describe, displacement, EXAMPLES, LENGTH, nameOf, newElement, parseBench, sequence, slabShift, trace, type Bench, type Element } from './bench.ts'
import { angles, cauchy, COLOURS, minimum, RAD, size } from './bench-prism.ts'
import { live, moved } from './bench-vars.ts'
import { useBuilderVars } from './builder-vars.ts'
import { ACC, BLUE, clamp, FIELD, fmt, INK, LINE, MUTE, nudge, sym, VEL } from './lab.ts'
import { Maths, Plot } from './Lab.tsx'
import { drag, Num, Shell, useDoc } from './Shell.tsx'
import { maskTree } from './view.tsx'

const S = 4 // canvas units per cm
const AXIS = 250
const px = (x: number) => x * S
const py = (y: number) => AXIS - y * S
const empty = (): Bench => ({ v: 1, far: false, x: 40, h: 10, angle: 3, elements: [] })
const initial = EXAMPLES['Single lens']

const KINDS: Record<string, { label: string; kind: Element['kind']; f: number }> = {
  slab: { label: 'Glass slab', kind: 'slab', f: 0 },
  prism: { label: 'Prism', kind: 'prism', f: 0 },
  aperture: { label: 'Aperture', kind: 'aperture', f: 0 },
  screen: { label: 'Screen', kind: 'screen', f: 0 },
  convex: { label: 'Convex lens', kind: 'lens', f: 20 },
  concave: { label: 'Concave lens', kind: 'lens', f: -20 },
  focusing: { label: 'Concave mirror', kind: 'mirror', f: 30 },
  spreading: { label: 'Convex mirror', kind: 'mirror', f: -30 },
  flat: { label: 'Plane mirror', kind: 'mirror', f: 0 },
}

function shape(e: Pick<Element, 'kind' | 'f'> & Partial<Pick<Element, 'thick' | 'apex' | 'open'>>, x: number, half: number): ReactNode {
  const { kind, f } = e
  const top = AXIS - half, bottom = AXIS + half
  if (kind === 'slab') return <rect x={x - ((e.thick ?? 6) * S) / 2} y={top} width={(e.thick ?? 6) * S} height={2 * half} fill="#8FB8E8" fillOpacity={0.14} />
  if (kind === 'prism') {
    // the real shape: its sides are A apart (see size in bench-prism.ts)
    const { w, h } = size(e.apex ?? 60), k = half / 150
    return <path d={`M${x} ${AXIS - (h * S * k) / 2}L${x + w * S * k} ${AXIS + (h * S * k) / 2}H${x - w * S * k}Z`} fill="#8FB8E8" fillOpacity={0.14} />
  }
  if (kind === 'aperture') { const g = Math.min(half, (e.open ?? 4) * S); return <path d={`M${x} ${top}V${AXIS - g}M${x} ${AXIS + g}V${bottom}`} strokeWidth={5} /> }
  if (kind === 'screen') return <path d={`M${x} ${top}V${bottom}`} strokeWidth={6} />
  if (kind === 'lens') {
    const w = half / 9
    return f > 0
      ? <path d={`M${x} ${top}Q${x + w * 2} ${AXIS} ${x} ${bottom}Q${x - w * 2} ${AXIS} ${x} ${top}Z`} />
      : <path d={`M${x - w} ${top}H${x + w}Q${x} ${AXIS} ${x + w} ${bottom}H${x - w}Q${x} ${AXIS} ${x - w} ${top}Z`} />
  }
  // a mirror's reflecting face looks left, towards the light that first reaches it
  const bow = f === 0 ? 0 : f > 0 ? -half / 6 : half / 6
  return <path d={`M${x + bow} ${top}Q${x - bow} ${AXIS} ${x + bow} ${bottom}`} strokeWidth={4} />
}

const PALETTE = Object.entries(KINDS).map(([id, k]) => ({
  id, label: k.label, icon: <g transform="translate(14 10) scale(1.8 0.5) translate(0 -250)">{shape(k, 0, 18)}</g>,
}))

const f4 = (v: number) => String(+v.toFixed(4))

/** where the three drawn rays start: [height, slope] */
function startsOf(b: Bench): [number, number][] {
  const met = sequence(b)
  // three rays from the object tip, or a parallel bundle from a far object
  const first = met[0]?.e.x ?? LENGTH
  const slope = Math.tan((b.angle * Math.PI) / 180)
  const gap = first - b.x || 1
  // the usual three: parallel to the axis, through the centre, and through the first element's focus (aimed at the near focus for a converging one)
  const e0 = met[0]?.e
  const toFocus = e0 && (e0.kind === 'lens' || e0.kind === 'mirror') && e0.f ? e0.x - e0.f - b.x : 0
  const oy = b.point ? 0 : b.h
  return b.far
    ? [-10, 0, 10].map(y => [y - slope * first, slope])
    : b.point ? [-10, 0, 10].map(t => [0, t / gap])
      : [[oy, 0], [oy, -oy / gap], Math.abs(toFocus) > 1 ? [oy, -oy / toFocus] : [oy, (-oy / 2 - oy) / gap]]
}

/** what the middle ray does in each prism */
const prismHits = (b: Bench) => trace(b, ...startsOf(b)[1]).prisms

/** text drawn on the canvas under each prism: hook-free, so that it can be masked like the equations */
function labelsOf(b: Bench) {
  const hits = prismHits(b)
  return (
    <g fontSize="11" fill={INK} stroke="none" textAnchor="middle">
      {b.elements.filter(e => e.kind === 'prism').map(e => {
        const hit = hits.find(h => h.id === e.id)
        if (!hit) return null
        const y = AXIS + (size(e.apex ?? 60).h * S) / 2 + 16
        const crit = Math.asin(1 / (e.n ?? 1.5)) / RAD
        return (
          <g key={e.id}>
            <text x={px(e.x)} y={y}>{hit.tir ? 'total internal reflection' : `δ = ${fmt(hit.delta)}°`}</text>
            <text x={px(e.x)} y={y + 14}>{hit.tir ? `r₂ = ${fmt(hit.r2)}° > ${fmt(crit)}°` : `i = ${fmt(hit.i)}°, e = ${fmt(hit.e)}°`}</text>
            {hit.minimum && <text x={px(e.x)} y={y + 28} fill={BLUE}>minimum deviation</text>}
          </g>
        )
      })}
    </g>
  )
}

function equationsOf(bench: Bench) {
  const { met, M, images } = analyse(bench)
  const hits = prismHits(bench)
  const [, , C, D] = M
  const lenses = met.filter(m => m.e.kind === 'lens' || m.e.kind === 'mirror')
  const only = lenses.length === 1 && lenses[0].e.kind === 'lens' ? lenses[0].e : null
  const screen = met.find(m => m.e.kind === 'screen')?.e
  const sharp = !bench.far && only && screen && only.f > 0 ? displacement(screen.x - bench.x, only.f) : null
  const sources = analyse(bench).F
  const telescope = bench.far && Math.abs(C) < 1e-6 && met.length > 1
  const magnifier = !bench.far && Math.abs(D) < 1e-6 && met.length > 0
  const prism = (e: Element) => {
    const A = e.apex ?? 0, n = e.n ?? 1, hit = hits.find(h => h.id === e.id), min = minimum(A, n)
    const a = hit && angles(A, n, hit.i)
    return (
      <>
        <Maths src="δ = i + e − A" />
        <Maths src="δ_{min} = 2 sin^{−1} ( n sin [A|2] ) − A" />
        <p className="num">{min ? `δ_min = ${fmt(min.delta)}° when i = e = ${fmt(min.i)}°; thin prism (n − 1)A = ${fmt((n - 1) * A)}°` : 'n sin(A/2) is at least 1: only steeply incident rays can leave'}</p>
        <p className="num">{!hit ? 'the middle ray misses the prism'
          : hit.tir ? `r₂ = ${fmt(hit.r2)}° is beyond the critical angle ${fmt(Math.asin(1 / n) / RAD)}°: total internal reflection at the second face, the ray is reflected inside`
            : `middle ray: i = ${fmt(hit.i)}°, r₁ = ${fmt(a!.r1)}°, r₂ = ${fmt(hit.r2)}°, e = ${fmt(hit.e)}°, δ = ${fmt(hit.delta)}°${hit.minimum ? ' (minimum deviation)' : ''}`}</p>
        {bench.white && hit && (
          <p className="num">{COLOURS.map(c => { const k = angles(A, cauchy(n, c.um), hit.i); return `${c.name}: n = ${f4(cauchy(n, c.um))}, ${k.tir ? 'no emergent ray' : `δ = ${fmt(k.delta)}°`}` }).join('; ')}</p>
        )}
      </>
    )
  }
  return (
    <>
      {!met.length && <section><p>Drag lenses and mirrors from the left onto the bench, to the right of the object.</p></section>}
      {images.map((im, i) => {
        const e = met[i].e
        if (e.kind === 'aperture') return <section key={i}><h3>Aperture at {fmt(e.x)} cm</h3><p className="num">Rays more than {fmt(e.open ?? 0)} cm from the axis are stopped.</p></section>
        return (
          <section key={i}>
            <h3>{e.kind === 'screen' ? `Screen at ${fmt(e.x)} cm` : `Image ${i + 1}: after the ${nameOf(e).toLowerCase()} at ${fmt(e.x)} cm`}</h3>
            {e.kind === 'lens' && <Maths src="[1|v] − [1|u] = [1|f]" />}
            {e.kind === 'mirror' && <Maths src={e.f === 0 ? 'v = − u' : '[1|v] + [1|u] = [1|f]'} />}
            {e.kind === 'slab' && <><Maths src="d = t ( 1 − [1|n] )" /><p className="num">shift d = {fmt(slabShift(e))} cm towards the observer</p></>}
            {e.kind === 'prism' && prism(e)}
            <p className="num">{describe(bench, im)}</p>
          </section>
        )
      })}
      {met.length > 1 && (
        <section>
          <h3>Each image is the next element’s object</h3>
          <Maths src="m = m_1 m_2 …" />
        </section>
      )}
      {!met.some(m => m.e.kind === 'mirror') && lenses.length > 1 && Number.isFinite(sources) && (
        <section>
          <h3>Equivalent focal length</h3>
          {lenses.length === 2 && <Maths src="[1|F] = [1|f_1] + [1|f_2] − [d|f_1 f_2]" />}
          <p className="num">{`F = ${fmt(sources)} cm,  power = ${fmt(100 / sources)} D${lenses.length === 2 ? `  (d = ${fmt(Math.abs(lenses[1].e.x - lenses[0].e.x))} cm${lenses[1].e.x === lenses[0].e.x ? ', in contact' : ''})` : ''}`}</p>
        </section>
      )}
      {sharp && (
        <section>
          <h3>Displacement method</h3>
          <Maths src="f = [D^2 − d^2|4 D]" />
          <p className="num">{`D = ${fmt(screen!.x - bench.x)} cm. A sharp image with the lens at ${fmt(bench.x + sharp.u1)} cm and at ${fmt(bench.x + sharp.u2)} cm, d = ${fmt(sharp.d)} cm`}</p>
        </section>
      )}
      {telescope && <section><h3>Telescope in normal adjustment</h3><Maths src="M = − [f_o|f_e]" /><p className="num">angular magnification = {fmt(D)}</p></section>}
      {magnifier && <section><h3>Magnifying power, image at infinity</h3><Maths src="M = [θ_{image}|h / 25]" /><p className="num">M = {fmt(-25 * C)}</p></section>}
      <section><p className="num">Thin lenses and mirrors, rays close to the axis; prisms are traced exactly.</p></section>
    </>
  )
}

export default function BenchBuilder() {
  const doc = useDoc('axion-bench', initial, parseBench)
  const bench = doc.doc
  const [selected, setSelected] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ id: string; x: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const element = bench.elements.find(e => e.id === selected)
  const index = element ? bench.elements.indexOf(element) : 0
  const min = element?.kind === 'prism' ? minimum(element.apex ?? 0, element.n ?? 1) : null
  const { met, images } = analyse(bench)
  const final = images.at(-1)
  // variables: a marked quantity is hidden, and every number that depends on it is shown as a multiple of its value when marked
  const { vars, flip, variable } = useBuilderVars('bench')
  const keys = live(bench, vars)
  const start = keys.length ? moved(bench, keys, key => vars[key]) : null
  const probe = keys.length ? moved(bench, keys, (_, now, lo, hi) => nudge(now, lo, hi)) : null
  const mark = (key: string, now: number, name: string) => variable(key, now, sym(name))

  const change = (next: Partial<Bench>, name?: string) => doc.set({ ...bench, ...next }, name)
  const update = (id: string, next: Partial<Element>, name?: string) =>
    change({ elements: bench.elements.map(e => (e.id === id ? { ...e, ...next } : e)) }, name)
  const at = (x: number) => clamp(Math.round(x), 0, LENGTH)
  const add = (id: string, x: number) => {
    if (bench.elements.length >= 8) return doc.report('The bench holds up to 8 elements.')
    const e = newElement(KINDS[id].kind, at(x), KINDS[id].f)
    change({ elements: [...bench.elements, e] })
    setSelected(e.id)
  }
  const remove = () => {
    if (!element) return
    change({ elements: bench.elements.filter(e => e !== element) })
    Object.keys(vars).filter(k => k.startsWith(`${element.id}.`)).forEach(k => flip(k, 0))
    setSelected(null)
  }
  const grab = (id: string, e: PointerEvent) =>
    drag(svg, e, p => setGhost({ id, x: at(p.x / S) }), (p, inside) => {
      setGhost(null)
      if (inside) add(id, p.x / S)
    })
  const moveElement = (e: PointerEvent, target: Element) => {
    e.stopPropagation()
    setSelected(target.id)
    const before = bench
    drag(svg, e, p => doc.preview({ ...before, elements: before.elements.map(o => (o.id === target.id ? { ...o, x: at(p.x / S) } : o)) }), () => doc.commit(before))
  }
  const moveObject = (e: PointerEvent) => {
    e.stopPropagation()
    setSelected(null)
    const before = bench
    drag(svg, e, p => doc.preview({ ...before, x: at(p.x / S), h: before.point ? before.h : clamp(Math.round((AXIS - p.y) / S), -30, 30) }), () => doc.commit(before))
  }

  const first = met[0]?.e.x ?? LENGTH
  const colors = [FIELD, ACC, VEL]
  const starts = startsOf(bench)
  // white light through a prism: the middle ray in three colours
  const white = bench.white && bench.elements.some(e => e.kind === 'prism')
  const lines = white ? COLOURS.map(c => ({ color: c.css, r: trace(bench, ...starts[1], c.um) })) : starts.map(([y, u], i) => ({ color: colors[i], r: trace(bench, y, u) }))
  const rays = lines.map(({ color, r }, i) => {
    const [x, h] = r.points.at(-1)!
    const end = r.dir > 0 ? LENGTH + 20 : -20
    const stop: [number, number] = [end, h + r.slope * Math.abs(end - x)]
    const tail = r.ended ? [] : [stop]
    // a virtual image is where the outgoing rays appear to come from
    const back = !white && !r.ended && final && !final.real && Number.isFinite(final.s) ? [[x, h], [final.x, h + r.slope * r.dir * (final.x - x)]] : null
    return (
      <g key={i} stroke={color} fill="none" strokeWidth="1.5">
        <polyline points={[...r.points, ...tail].map(([a, b]) => `${px(a)},${py(b)}`).join(' ')} />
        {back && <polyline strokeDasharray="5 5" opacity="0.6" points={back.map(([a, b]) => `${px(a)},${py(b)}`).join(' ')} />}
        {r.bounces.map(([a, b], k) => <circle key={k} cx={px(a)} cy={py(b)} r={4} />)}
      </g>
    )
  })

  const inspector = element ? (
    <>
      <h2>{nameOf(element)}</h2>
      <Num key={`${element.id}x`} label="position" unit="cm" value={element.x} min={0} max={LENGTH} onChange={x => update(element.id, { x }, 'x')}
        variable={mark(`${element.id}.x`, element.x, `x_${index + 1}`)} />
      {element.f !== 0 && (
        <Num key={`${element.id}f`} label="|f|" unit="cm" value={Math.abs(element.f)} min={1} max={500}
          onChange={f => update(element.id, { f: Math.sign(element.f) * f }, 'f')}
          variable={mark(`${element.id}.f`, Math.abs(element.f), `${element.kind === 'mirror' ? 'R' : 'f'}_${index + 1}`)} />
      )}
      {element.kind === 'slab' && <Num key={`${element.id}t`} label="thickness" unit="cm" value={element.thick ?? 6} min={0.1} max={100} onChange={thick => update(element.id, { thick }, 'thick')} variable={mark(`${element.id}.thick`, element.thick ?? 6, 't')} />}
      {element.kind === 'prism' && <Num key={`${element.id}a`} label="apex angle" unit="°" value={element.apex ?? 60} min={1} max={90} onChange={apex => update(element.id, { apex }, 'apex')} variable={mark(`${element.id}.apex`, element.apex ?? 60, 'A')} />}
      {(element.kind === 'slab' || element.kind === 'prism') && <Num key={`${element.id}n`} label="index n" value={element.n ?? 1.5} min={1} max={3} onChange={n => update(element.id, { n }, 'n')} variable={mark(`${element.id}.n`, element.n ?? 1.5, 'n')} />}
      {element.kind === 'aperture' && <Num key={`${element.id}o`} label="opening ±" unit="cm" value={element.open ?? 4} min={0.1} max={100} onChange={open => update(element.id, { open }, 'open')} />}
      {element.kind === 'prism' && bench.far && min && Math.abs(min.i - (element.apex ?? 0) / 2) <= 60 && (
        <button onClick={() => change({ angle: Math.round((min.i - (element.apex ?? 0) / 2) * 10) / 10 }, 'angle')}>Set to minimum deviation</button>
      )}
      <button onClick={remove}>Delete</button>
    </>
  ) : (
    <>
      <h2>Object</h2>
      <button aria-pressed={bench.white} onClick={() => change({ white: !bench.white })} title="A prism spreads white light into a spectrum">White light</button>
      <button aria-pressed={bench.far} onClick={() => change({ far: !bench.far })}>{bench.far ? 'Very far away' : 'On the bench'}</button>
      {bench.far
        ? <Num key="angle" label="angle" unit="°" value={bench.angle} min={-60} max={60} onChange={angle => change({ angle }, 'angle')} variable={mark('obj.angle', bench.angle, 'θ')} />
        : <>
          <button aria-pressed={bench.point} onClick={() => change({ point: !bench.point })}>{bench.point ? 'Point object' : 'Extended object'}</button>
          <Num key="x" label="position" unit="cm" value={bench.x} min={0} max={LENGTH} onChange={x => change({ x }, 'ox')} variable={mark('obj.x', bench.x, 'u')} />
          {!bench.point && <Num key="h" label="height" unit="cm" value={bench.h} min={-30} max={30} onChange={h => change({ h }, 'oh')} variable={mark('obj.h', bench.h, 'h')} />}
        </>}
    </>
  )

  return (
    <Shell doc={doc} examples={EXAMPLES} parse={parseBench} empty={empty} file="axion-bench.json" palette={PALETTE}
      grab={grab} place={id => add(id, 100)} remove={remove} inspector={inspector} selection={element ? nameOf(element) : null} marked={keys.length > 0}
      graphs={!bench.far && bench.elements.length ? (
        <>
          <Plot title="Final image position, cm" x="object position (cm)" from={0} to={Math.max(1, first - 1)} at={Math.min(bench.x, first - 1)}
            f={x => clamp(analyse({ ...bench, x }).images.at(-1)?.x ?? 0, -200, 400)} />
          <Plot title="Final magnification" x="object position (cm)" from={0} to={Math.max(1, first - 1)} at={Math.min(bench.x, first - 1)}
            f={x => clamp(analyse({ ...bench, x }).images.at(-1)?.m || 0, -20, 20)} />
        </>
      ) : <p className="hint">Graphs follow the image as the object moves along the bench.</p>}
      equations={
        <>
          {start && probe && <section className="varnote"><p>Some values are variables. <b>×1.50</b> means 1.5 times the starting value. <b>?</b> means it started at zero, so there is no ratio.</p></section>}
          {start && probe ? maskTree(equationsOf(bench), equationsOf(start), equationsOf(probe)) : equationsOf(bench)}
        </>
      }>
      <svg ref={svg} className="canvas" viewBox="-10 0 820 500" onPointerDown={() => setSelected(null)}>
        <line x1={-10} y1={AXIS} x2={810} y2={AXIS} stroke={LINE} />
        {Array.from({ length: 11 }, (_, i) => <text key={i} className="axis" x={px(i * 20)} y={480} textAnchor="middle">{i * 20}</text>)}
        {rays}
        {start && probe ? maskTree(labelsOf(bench), labelsOf(start), labelsOf(probe)) : labelsOf(bench)}
        {(white || (!bench.far && !bench.point)) && (
          <g fontSize="11" fill={MUTE} stroke="none">
            {(white ? COLOURS.map(c => c.name) : ['parallel ray', 'central ray', 'focal ray']).map((name, i) => (
              <g key={name}><line x1={0} x2={24} y1={16 + i * 16} y2={16 + i * 16} stroke={white ? COLOURS[i].css : colors[i]} strokeWidth="1.5" /><text x={30} y={20 + i * 16}>{name}</text></g>
            ))}
          </g>
        )}
        {bench.elements.map(e => (
          <g key={e.id} data-sel={e.id === selected || undefined} className={e.id === selected ? 'part on' : 'part'} onPointerDown={ev => moveElement(ev, e)}>
            <line x1={px(e.x)} y1={AXIS - 150} x2={px(e.x)} y2={AXIS + 150} stroke="transparent" strokeWidth={24} />
            <g stroke={e.id === selected ? BLUE : INK}>{shape(e, px(e.x), 150)}</g>
            {e.f !== 0 && (e.kind === 'lens' ? [-1, 1] : [-Math.sign(e.f)]).map(side => (
              <g key={side}><circle cx={px(e.x) + side * Math.abs(e.f) * S} cy={AXIS} r={3} fill={MUTE} stroke="none" /><text x={px(e.x) + side * Math.abs(e.f) * S} y={AXIS + 20} textAnchor="middle">F</text></g>
            ))}
          </g>
        ))}
        {!bench.far && (
          <g stroke={INK} fill={INK}>
            {!bench.point && <line x1={px(bench.x)} y1={AXIS} x2={px(bench.x)} y2={py(bench.h)} strokeWidth={3} />}
            <circle className="grab" cx={px(bench.x)} cy={bench.point ? AXIS : py(bench.h)} r={bench.point ? 5 : 8} onPointerDown={moveObject} />
          </g>
        )}
        {final && Number.isFinite(final.s) && (
          <g stroke={VEL} fill={VEL} strokeDasharray={final.real ? undefined : '5 5'}>
            {!bench.point && <line x1={px(final.x)} y1={AXIS} x2={px(final.x)} y2={py(final.height)} strokeWidth={3} />}
            <circle cx={px(final.x)} cy={py(final.height)} r={5} />
          </g>
        )}
        {ghost && <g className="ghost part" stroke={BLUE}>{shape(KINDS[ghost.id], px(ghost.x), 150)}</g>}
      </svg>
    </Shell>
  )
}
