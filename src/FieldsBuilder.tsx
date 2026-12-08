import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { DURATION, EXAMPLES, fieldAt, HEIGHT, newCharge, newParticle, newRegion, parseWorld, run, WIDTH, type Charge, type Particle, type Region, type World } from './fields.ts'
import { ACC, BLUE, clamp, FIELD, fmt, FORCE, INK, MUTE, VEL } from './lab.ts'
import { Maths, Plot } from './Lab.tsx'
import { drag, Num, Shell, useClock, useDoc } from './Shell.tsx'

const S = 100 // canvas units per metre
const ARROW = 25 // canvas units per m/s of the velocity handle
const px = (x: number) => x * S
const py = (y: number) => (HEIGHT - y) * S
const world = (p: { x: number; y: number }) => ({ x: clamp(Math.round(p.x / 10) / 10, 0, WIDTH), y: clamp(Math.round((HEIGHT - p.y / S) * 10) / 10, 0, HEIGHT) })
const empty = (): World => ({ v: 1, charges: [], regions: [], particles: [] })
const initial = EXAMPLES['Dipole field']

const PALETTE = [
  { id: 'plus', label: '+ Charge', icon: <><circle cx="14" cy="10" r="8" /><path d="M10 10h8M14 6v8" /></> },
  { id: 'minus', label: '− Charge', icon: <><circle cx="14" cy="10" r="8" /><path d="M10 10h8" /></> },
  { id: 'particle', label: 'Particle', icon: <><circle cx="8" cy="10" r="3" fill="currentColor" /><path d="M11 10h13M20 6l4 4-4 4" /></> },
  { id: 'E', label: 'E field', icon: <><rect x="3" y="2" width="22" height="16" /><path d="M9 5v9M7 12l2 3 2-3M19 5v9M17 12l2 3 2-3" /></> },
  { id: 'B', label: 'B field', icon: <><rect x="3" y="2" width="22" height="16" /><circle cx="10" cy="10" r="1.5" fill="currentColor" /><circle cx="18" cy="10" r="1.5" fill="currentColor" /></> },
]

export default function FieldsBuilder() {
  const doc = useDoc('axion-fields', initial, parseWorld)
  const w = doc.doc
  const [selected, setSelected] = useState<string | null>(null)
  const [probe, setProbe] = useState({ x: 4, y: 4 })
  const svg = useRef<SVGSVGElement>(null)
  const clock = useClock(DURATION)
  const tracks = useMemo(() => w.particles.map(p => run(w, p)), [w])
  const charge = w.charges.find(o => o.id === selected)
  const region = w.regions.find(o => o.id === selected)
  const chosen = Math.max(0, w.particles.findIndex(o => o.id === selected))
  const particle = w.particles[chosen]
  const selectedParticle = w.particles.find(o => o.id === selected)
  const frame = (i: number, t: number) => tracks[i][Math.min(tracks[i].length - 1, Math.round(t * 60))]

  type List = 'charges' | 'regions' | 'particles'
  const patch = (base: World, list: List, id: string, change: object): World =>
    ({ ...base, [list]: base[list].map(o => (o.id === id ? { ...o, ...change } : o)) })
  const update = (list: List, id: string, change: object, name: string) => doc.set(patch(w, list, id, change), name)
  const add = (kind: string, at: { x: number; y: number }) => {
    const list: List = kind === 'particle' ? 'particles' : kind === 'E' || kind === 'B' ? 'regions' : 'charges'
    if (w[list].length >= { charges: 12, regions: 6, particles: 8 }[list]) return doc.report(`No room for more ${list}.`)
    const item: Charge | Region | Particle = kind === 'particle' ? newParticle(at.x, at.y, 2, 0)
      : kind === 'E' || kind === 'B' ? newRegion(kind, clamp(at.x - 1.5, 0, WIDTH - 3), clamp(at.y - 1, 0, HEIGHT - 2), 3, 2, 2)
        : newCharge(at.x, at.y, kind === 'plus' ? 5 : -5)
    doc.set({ ...w, [list]: [...w[list], item] })
    setSelected(item.id)
    clock.seek(0)
  }
  const remove = () => {
    if (!selected) return
    const without = <T extends { id: string }>(l: T[]) => l.filter(o => o.id !== selected)
    doc.set({ v: 1, charges: without(w.charges), regions: without(w.regions), particles: without(w.particles) })
    setSelected(null)
  }
  const grab = (kind: string, e: PointerEvent) => drag(svg, e, () => {}, (p, inside) => { if (inside) add(kind, world(p)) })

  /** drag something; `change` turns the pointer's world position into new fields */
  const move = (e: PointerEvent, list: List, id: string, change: (p: { x: number; y: number }, start: { x: number; y: number }) => object) => {
    e.stopPropagation()
    setSelected(id)
    clock.seek(0)
    const before = w
    const start = world(new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()))
    drag(svg, e, p => doc.preview(patch(before, list, id, change(world(p), start))), () => doc.commit(before))
  }

  const arrows = useMemo(() => {
    const out = []
    for (let x = 0.25; x < WIDTH; x += 0.5)
      for (let y = 0.25; y < HEIGHT; y += 0.5) {
        const f = fieldAt(w, x, y)
        const E = Math.hypot(f.Ex, f.Ey)
        if (E < 1e-6 || f.nearest < 0.25) continue
        const dx = (f.Ex / E) * 14, dy = (-f.Ey / E) * 14
        out.push(<path key={`${x},${y}`} d={`M${px(x) - dx} ${py(y) - dy}L${px(x) + dx} ${py(y) + dy}M${px(x) + dx} ${py(y) + dy}l${-dx * 0.4 + dy * 0.25} ${-dy * 0.4 - dx * 0.25}M${px(x) + dx} ${py(y) + dy}l${-dx * 0.4 - dy * 0.25} ${-dy * 0.4 + dx * 0.25}`}
          opacity={clamp(0.25 + Math.log10(E) / 3, 0.12, 0.8)} />)
      }
    return out
  }, [w])

  const now = particle && frame(chosen, clock.t)
  const here = now && fieldAt(w, now.x, now.y)
  const probed = fieldAt(w, probe.x, probe.y)
  const qm = particle ? particle.q / particle.m : 0

  const inspector = charge ? (
    <>
      <h2>Point charge</h2>
      <Num key={charge.id} label="charge" unit="nC" value={charge.q} min={-100} max={100} onChange={q => update('charges', charge.id, { q }, 'q')} />
      <button onClick={remove}>Delete</button>
    </>
  ) : region ? (
    <>
      <h2>{region.kind === 'E' ? 'Electric field' : 'Magnetic field'}</h2>
      <Num key={`${region.id}v`} label={region.kind} unit={region.kind === 'E' ? 'V/m' : 'T'} value={region.value} min={-1000} max={1000} onChange={value => update('regions', region.id, { value }, 'value')} />
      {region.kind === 'E' && <Num key={`${region.id}a`} label="angle" unit="°" value={region.angle} min={-180} max={180} onChange={angle => update('regions', region.id, { angle }, 'angle')} />}
      <Num key={`${region.id}w`} label="width" unit="m" value={region.w} min={0.2} max={10} onChange={v => update('regions', region.id, { w: v }, 'w')} />
      <Num key={`${region.id}h`} label="height" unit="m" value={region.h} min={0.2} max={8} onChange={v => update('regions', region.id, { h: v }, 'h')} />
      <p className="num">{region.kind === 'B' ? 'Positive B points out of the page.' : ''}</p>
      <button onClick={remove}>Delete</button>
    </>
  ) : selectedParticle ? (
    <>
      <h2>Particle</h2>
      <Num key={`${selectedParticle.id}q`} label="charge" unit="µC" value={selectedParticle.q} min={-10} max={10} onChange={q => update('particles', selectedParticle.id, { q }, 'pq')} />
      <Num key={`${selectedParticle.id}m`} label="mass" unit="mg" value={selectedParticle.m} min={0.1} max={100} onChange={m => update('particles', selectedParticle.id, { m }, 'pm')} />
      <Num key={`${selectedParticle.id}x`} label="v right" unit="m/s" value={selectedParticle.vx} min={-50} max={50} onChange={vx => update('particles', selectedParticle.id, { vx }, 'vx')} />
      <Num key={`${selectedParticle.id}y`} label="v up" unit="m/s" value={selectedParticle.vy} min={-50} max={50} onChange={vy => update('particles', selectedParticle.id, { vy }, 'vy')} />
      <button onClick={remove}>Delete</button>
    </>
  ) : null

  return (
    <Shell doc={doc} examples={EXAMPLES} parse={parseWorld} empty={empty} file="axion-fields.json" palette={PALETTE}
      grab={grab} place={kind => add(kind, { x: 4, y: 2.5 })} remove={remove} clock={clock} inspector={inspector}
      graphs={particle ? (
        <>
          <Plot title="Speed, m/s" x="t (s)" from={0} to={DURATION} at={clock.t} f={t => Math.hypot(frame(chosen, t).vx, frame(chosen, t).vy)} />
          <Plot title="x, m" x="t (s)" from={0} to={DURATION} at={clock.t} f={t => frame(chosen, t).x} />
          <Plot title="y, m" x="t (s)" from={0} to={DURATION} at={clock.t} f={t => frame(chosen, t).y} />
        </>
      ) : (
        <>
          <Plot title="Potential along the line through P, V" x="x (m)" from={0} to={WIDTH} at={probe.x} f={x => clamp(fieldAt(w, x, probe.y).V, -500, 500)} />
          <Plot title="Field strength along that line, V/m" x="x (m)" from={0} to={WIDTH} at={probe.x} f={x => { const f = fieldAt(w, x, probe.y); return Math.min(500, Math.hypot(f.Ex, f.Ey)) }} />
        </>
      )}
      equations={
        <>
          <section>
            <h3>Fields add</h3>
            <Maths src="E = ∑ [k q_i|r_i^2] n_i , V = ∑ [k q_i|r_i]" />
            <p className="num">at P: E = {fmt(Math.hypot(probed.Ex, probed.Ey))} V/m,  V = {fmt(probed.V)} V</p>
          </section>
          {particle && now && here && (
            <>
              <section><h3>Force on the particle</h3><Maths src="m a = q ( E + v × B )" /><p className="num">E = ({fmt(here.Ex)}, {fmt(here.Ey)}) V/m,  B = {fmt(here.B)} T</p></section>
              {here.B !== 0 && qm !== 0 && (
                <section><h3>Circle in the magnetic field</h3><Maths src="r = [m v|q B] , T = [2 π m|q B]" />
                  <p className="num">r = {fmt(Math.hypot(now.vx, now.vy) / Math.abs(qm * here.B))} m,  T = {fmt((2 * Math.PI) / Math.abs(qm * here.B))} s</p></section>
              )}
              {here.B !== 0 && Math.hypot(here.Ex, here.Ey) > 0 && <section><h3>Straight through when</h3><Maths src="v = [E|B]" /><p className="num">E/B = {fmt(Math.hypot(here.Ex, here.Ey) / Math.abs(here.B))} m/s</p></section>}
              {w.charges.length > 0 && !w.regions.some(r => r.kind === 'E') && (
                <section><h3>Energy is conserved</h3><Maths src="[1|2] m v^2 + q V = constant" />
                  <p className="num">{fmt(0.5 * particle.m * (now.vx ** 2 + now.vy ** 2) + particle.q * here.V)} µJ</p></section>
              )}
              <section><h3>Now</h3><p className="num">v = {fmt(Math.hypot(now.vx, now.vy))} m/s at ({fmt(now.x)}, {fmt(now.y)}) m</p></section>
            </>
          )}
        </>
      }>
      <svg ref={svg} className="canvas" viewBox={`0 0 ${WIDTH * S} ${HEIGHT * S}`} onPointerDown={e => {
        setSelected(null)
        const set = (p: { x: number; y: number }) => setProbe(world(p))
        set(new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()))
        drag(svg, e, set)
      }}>
        {w.regions.map(r => (
          <g key={r.id} className="grab" onPointerDown={e => move(e, 'regions', r.id, (p, start) => ({ x: Math.round((r.x + p.x - start.x) * 10) / 10, y: Math.round((r.y + p.y - start.y) * 10) / 10 }))}>
            <rect x={px(r.x)} y={py(r.y + r.h)} width={r.w * S} height={r.h * S} fill={r.kind === 'E' ? 'rgba(95,211,227,0.07)' : 'rgba(232,196,104,0.07)'}
              stroke={r.id === selected ? BLUE : r.kind === 'E' ? FIELD : ACC} strokeDasharray="6 4" />
            {r.kind === 'B' && r.value !== 0 && Array.from({ length: Math.floor(r.w / 0.6) * Math.floor(r.h / 0.6) }, (_, i) => {
              const cols = Math.floor(r.w / 0.6)
              return <text key={i} x={px(r.x + 0.3 + (i % cols) * 0.6)} y={py(r.y + 0.3 + Math.floor(i / cols) * 0.6) + 5} textAnchor="middle" fill={ACC} opacity="0.45">{r.value > 0 ? '•' : '×'}</text>
            })}
            <text x={px(r.x) + 8} y={py(r.y + r.h) + (r.kind === 'E' ? 18 : 38)} fill={r.kind === 'E' ? FIELD : ACC}>{r.kind} = {fmt(r.value)} {r.kind === 'E' ? 'V/m' : 'T'}</text>
            {r.id === selected && <circle className="handle" cx={px(r.x + r.w)} cy={py(r.y)} r={8}
              onPointerDown={e => move(e, 'regions', r.id, p => ({ w: clamp(p.x - r.x, 0.2, 10), h: clamp(r.y + r.h - p.y, 0.2, 8), y: Math.min(p.y, r.y + r.h - 0.2) }))} />}
          </g>
        ))}
        <g stroke={FIELD} fill="none" pointerEvents="none">{arrows}</g>
        {w.charges.map(c => (
          <g key={c.id} className="grab" onPointerDown={e => move(e, 'charges', c.id, p => p)}>
            <circle cx={px(c.x)} cy={py(c.y)} r={16} fill={c.q > 0 ? '#6B3A30' : c.q < 0 ? '#2C4470' : '#2A2D33'} stroke={c.id === selected ? BLUE : INK} />
            <text x={px(c.x)} y={py(c.y) + 5} textAnchor="middle" fill={INK}>{c.q > 0 ? '+' : c.q < 0 ? '−' : '0'}</text>
            <text x={px(c.x)} y={py(c.y) + 34} textAnchor="middle" fill={MUTE}>{fmt(c.q)} nC</text>
          </g>
        ))}
        {w.particles.map((p, i) => {
          const s = frame(i, clock.t)
          const start = clock.t === 0
          return (
            <g key={p.id}>
              <polyline points={tracks[i].map(a => `${px(a.x)},${py(a.y)}`).join(' ')} fill="none" stroke={i === chosen ? BLUE : MUTE} strokeDasharray="4 4" pointerEvents="none" />
              <line x1={px(s.x)} y1={py(s.y)} x2={px(s.x) + s.vx * ARROW} y2={py(s.y) - s.vy * ARROW} stroke={VEL} strokeWidth={2} />
              <circle className="grab" cx={px(s.x)} cy={py(s.y)} r={9} fill={p.q > 0 ? FORCE : p.q < 0 ? BLUE : MUTE} stroke={p.id === selected ? INK : 'none'} strokeWidth={2}
                onPointerDown={e => move(e, 'particles', p.id, q => q)} />
              {start && <circle className="handle" cx={px(s.x) + s.vx * ARROW} cy={py(s.y) - s.vy * ARROW} r={6}
                onPointerDown={e => move(e, 'particles', p.id, q => ({ vx: clamp((px(q.x) - px(p.x)) / ARROW, -50, 50), vy: clamp((py(p.y) - py(q.y)) / ARROW, -50, 50) }))} />}
            </g>
          )
        })}
        <g pointerEvents="none">
          <circle cx={px(probe.x)} cy={py(probe.y)} r={4} fill={INK} />
          <text x={px(probe.x) - 12} y={py(probe.y) - 8} fill={INK}>P</text>
        </g>
      </svg>
    </Shell>
  )
}
