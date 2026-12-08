import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { analyse, EXAMPLES, LENGTH, nameOf, newElement, parseBench, trace, type Bench, type Element } from './bench.ts'
import { ACC, BLUE, clamp, FIELD, fmt, INK, LINE, MUTE, VEL } from './lab.ts'
import { Maths, Plot } from './Lab.tsx'
import { drag, Num, Shell, useDoc } from './Shell.tsx'

const S = 4 // canvas units per cm
const AXIS = 250
const px = (x: number) => x * S
const py = (y: number) => AXIS - y * S
const empty = (): Bench => ({ v: 1, far: false, x: 40, h: 10, angle: 3, elements: [] })
const initial = EXAMPLES['Single lens']

const KINDS: Record<string, { label: string; kind: Element['kind']; f: number }> = {
  convex: { label: 'Convex lens', kind: 'lens', f: 20 },
  concave: { label: 'Concave lens', kind: 'lens', f: -20 },
  focusing: { label: 'Concave mirror', kind: 'mirror', f: 30 },
  spreading: { label: 'Convex mirror', kind: 'mirror', f: -30 },
  flat: { label: 'Plane mirror', kind: 'mirror', f: 0 },
}

function shape(kind: Element['kind'], f: number, x: number, half: number): ReactNode {
  const top = AXIS - half, bottom = AXIS + half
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
  id, label: k.label, icon: <g transform="translate(14 10) scale(1.8 0.5) translate(0 -250)">{shape(k.kind, k.f, 0, 18)}</g>,
}))

export default function BenchBuilder() {
  const doc = useDoc('axion-bench', initial, parseBench)
  const bench = doc.doc
  const [selected, setSelected] = useState<string | null>(null)
  const [ghost, setGhost] = useState<{ id: string; x: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const element = bench.elements.find(e => e.id === selected)
  const { met, M, images } = analyse(bench)
  const final = images.at(-1)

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
    drag(svg, e, p => doc.preview({ ...before, x: at(p.x / S), h: clamp(Math.round((AXIS - p.y) / S), -30, 30) }), () => doc.commit(before))
  }

  // three rays from the object tip, or a parallel bundle from a far object
  const first = met[0]?.e.x ?? LENGTH
  const slope = Math.tan((bench.angle * Math.PI) / 180)
  const gap = first - bench.x || 1
  const starts: [number, number][] = bench.far
    ? [-10, 0, 10].map(y => [y - slope * first, slope])
    : [[bench.h, 0], [bench.h, -bench.h / gap], [bench.h, (-bench.h / 2 - bench.h) / gap]]
  const colors = [FIELD, ACC, VEL]
  const rays = starts.map(([y, u], i) => {
    const r = trace(bench, y, u)
    const [x, h] = r.points.at(-1)!
    const end = r.dir > 0 ? LENGTH + 20 : -20
    const stop: [number, number] = [end, h + r.slope * Math.abs(end - x)]
    // a virtual image is where the outgoing rays appear to come from
    const back = final && !final.real && Number.isFinite(final.s) ? [[x, h], [final.x, h + r.slope * r.dir * (final.x - x)]] : null
    return (
      <g key={i} stroke={colors[i]} fill="none" strokeWidth="1.5">
        <polyline points={[...r.points, stop].map(([a, b]) => `${px(a)},${py(b)}`).join(' ')} />
        {back && <polyline strokeDasharray="5 5" opacity="0.6" points={back.map(([a, b]) => `${px(a)},${py(b)}`).join(' ')} />}
      </g>
    )
  })

  const inspector = element ? (
    <>
      <h2>{nameOf(element)}</h2>
      <Num key={`${element.id}x`} label="position" unit="cm" value={element.x} min={0} max={LENGTH} onChange={x => update(element.id, { x }, 'x')} />
      {!(element.kind === 'mirror' && element.f === 0) && (
        <Num key={`${element.id}f`} label="|f|" unit="cm" value={Math.abs(element.f)} min={1} max={500}
          onChange={f => update(element.id, { f: Math.sign(element.f) * f }, 'f')} />
      )}
      <button onClick={remove}>Delete</button>
    </>
  ) : (
    <>
      <h2>Object</h2>
      <button aria-pressed={bench.far} onClick={() => change({ far: !bench.far })}>{bench.far ? 'Very far away' : 'On the bench'}</button>
      {bench.far
        ? <Num key="angle" label="angle" unit="°" value={bench.angle} min={-10} max={10} onChange={angle => change({ angle }, 'angle')} />
        : <>
          <Num key="x" label="position" unit="cm" value={bench.x} min={0} max={LENGTH} onChange={x => change({ x }, 'ox')} />
          <Num key="h" label="height" unit="cm" value={bench.h} min={-30} max={30} onChange={h => change({ h }, 'oh')} />
        </>}
    </>
  )

  const describe = (i: number) => {
    const m = images[i]
    if (!Number.isFinite(m.s)) return 'rays leave parallel: image at infinity'
    const size = bench.far ? `height ${fmt(m.height)} cm` : `m = ${fmt(m.height / (bench.h || 1))}`
    return `${m.real ? 'real' : 'virtual'}, at ${fmt(m.x)} cm on the bench (|v| = ${fmt(Math.abs(m.s))} cm), ${size}`
  }
  const [, , C, D] = M
  const telescope = bench.far && Math.abs(C) < 1e-6 && met.length > 1
  const magnifier = !bench.far && Math.abs(D) < 1e-6 && met.length > 0

  return (
    <Shell doc={doc} examples={EXAMPLES} parse={parseBench} empty={empty} file="axion-bench.json" palette={PALETTE}
      grab={grab} place={id => add(id, 100)} remove={remove} inspector={inspector}
      graphs={!bench.far && bench.elements.length ? (
        <>
          <Plot title="Final image position, cm" x="object position (cm)" from={0} to={Math.max(1, first - 1)} at={Math.min(bench.x, first - 1)}
            f={x => clamp(analyse({ ...bench, x }).images.at(-1)?.x ?? 0, -200, 400)} />
          <Plot title="Final magnification" x="object position (cm)" from={0} to={Math.max(1, first - 1)} at={Math.min(bench.x, first - 1)}
            f={x => clamp((analyse({ ...bench, x }).images.at(-1)?.height ?? 0) / (bench.h || 1), -20, 20)} />
        </>
      ) : <p className="hint">Graphs follow the image as the object moves along the bench.</p>}
      equations={
        <>
          {!met.length && <section><p>Drag lenses and mirrors from the left onto the bench, to the right of the object.</p></section>}
          {images.map((_, i) => (
            <section key={i}>
              <h3>Image {i + 1}: after the {nameOf(met[i].e).toLowerCase()} at {fmt(met[i].e.x)} cm</h3>
              <Maths src={met[i].e.kind === 'lens' ? '[1|v] − [1|u] = [1|f]' : met[i].e.f === 0 ? 'v = − u' : '[1|v] + [1|u] = [1|f]'} />
              <p className="num">{describe(i)}</p>
            </section>
          ))}
          {met.length > 1 && (
            <section>
              <h3>Each image is the next element’s object</h3>
              <Maths src="m = m_1 m_2 …" />
            </section>
          )}
          {bench.far && met.length > 0 && !telescope && Math.abs(C) > 1e-9 && (
            <section><h3>Equivalent focal length</h3><Maths src="F = − [1|C]" /><p className="num">F = {fmt(-1 / C)} cm</p></section>
          )}
          {met.length === 2 && met.every(m => m.e.kind === 'lens') && (
            <section>
              <h3>Two thin lenses a distance d apart</h3>
              <Maths src="[1|F] = [1|f_1] + [1|f_2] − [d|f_1 f_2]" />
              <p className="num">d = {fmt(Math.abs(met[1].e.x - met[0].e.x))} cm,  F = {fmt(1 / (1 / met[0].e.f + 1 / met[1].e.f - Math.abs(met[1].e.x - met[0].e.x) / (met[0].e.f * met[1].e.f)))} cm</p>
            </section>
          )}
          {telescope && <section><h3>Telescope in normal adjustment</h3><Maths src="M = − [f_o|f_e]" /><p className="num">angular magnification = {fmt(D)}</p></section>}
          {magnifier && <section><h3>Magnifying power, image at infinity</h3><Maths src="M = [θ_{image}|h / 25]" /><p className="num">M = {fmt(-25 * C)}</p></section>}
          <section><p className="num">Thin elements, rays close to the axis.</p></section>
        </>
      }>
      <svg ref={svg} className="canvas" viewBox="-10 0 820 500" onPointerDown={() => setSelected(null)}>
        <line x1={-10} y1={AXIS} x2={810} y2={AXIS} stroke={LINE} />
        {Array.from({ length: 11 }, (_, i) => <text key={i} className="axis" x={px(i * 20)} y={480} textAnchor="middle">{i * 20}</text>)}
        {rays}
        {bench.elements.map(e => (
          <g key={e.id} className={e.id === selected ? 'part on' : 'part'} onPointerDown={ev => moveElement(ev, e)}>
            <line x1={px(e.x)} y1={AXIS - 150} x2={px(e.x)} y2={AXIS + 150} stroke="transparent" strokeWidth={24} />
            <g stroke={e.id === selected ? BLUE : INK}>{shape(e.kind, e.f, px(e.x), 150)}</g>
            {e.f !== 0 && (e.kind === 'lens' ? [-1, 1] : [-Math.sign(e.f)]).map(side => (
              <g key={side}><circle cx={px(e.x) + side * Math.abs(e.f) * S} cy={AXIS} r={3} fill={MUTE} stroke="none" /><text x={px(e.x) + side * Math.abs(e.f) * S} y={AXIS + 20} textAnchor="middle">F</text></g>
            ))}
          </g>
        ))}
        {!bench.far && (
          <g stroke={INK} fill={INK}>
            <line x1={px(bench.x)} y1={AXIS} x2={px(bench.x)} y2={py(bench.h)} strokeWidth={3} />
            <circle className="grab" cx={px(bench.x)} cy={py(bench.h)} r={8} onPointerDown={moveObject} />
          </g>
        )}
        {final && Number.isFinite(final.s) && (
          <g stroke={VEL} fill={VEL} strokeDasharray={final.real ? undefined : '5 5'}>
            <line x1={px(final.x)} y1={AXIS} x2={px(final.x)} y2={py(final.height)} strokeWidth={3} />
            <circle cx={px(final.x)} cy={py(final.height)} r={5} />
          </g>
        )}
        {ghost && <g className="ghost part" stroke={BLUE}>{shape(KINDS[ghost.id].kind, KINDS[ghost.id].f, px(ghost.x), 150)}</g>}
      </svg>
    </Shell>
  )
}
