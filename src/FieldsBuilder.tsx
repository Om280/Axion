import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactElement } from 'react'
import Select from './Select.tsx'
import { useBuilderVars } from './builder-vars.ts'
import { arrange, autoSpan, beam, DURATION, E_C, EXAMPLES, fieldAt, HEIGHT, K, MAX, newCharge, newParticle, newRegion, parseWorld, runAll, SPECIES, species, U_KG, VMAX, WIDTH, type Arrangement, type Charge, type Particle, type Region, type Spread, type State, type World } from './fields.ts'
import { Curve } from './fields-curve.tsx'
import { equipotentials, fieldLines } from './fields-lines.ts'
import { chargeUnit, massUnit, scaled, speedUnit, units, type Unit } from './fields-units.ts'
import { kitKeys, liveKeys, moved, reset, type KitMark } from './fields-vars.ts'
import { ACC, BLUE, clamp, FIELD, fmt, FORCE, INK, mask, MUTE, VEL } from './lab.ts'
import { Maths } from './Lab.tsx'
import { drag, Num, Shell, useClock, useDoc } from './Shell.tsx'
import { maskTree } from './view.tsx'

const S = 100 // canvas units per scene unit
const ARROW = 30 // canvas units per (scene unit per playback second) of the velocity handle
const px = (x: number) => x * S
const py = (y: number) => (HEIGHT - y) * S
const world = (p: { x: number; y: number }) => ({ x: clamp(Math.round(p.x / 10) / 10, 0, WIDTH), y: clamp(Math.round((HEIGHT - p.y / S) * 10) / 10, 0, HEIGHT) })
const empty = (): World => ({ v: 2, charges: [], regions: [], particles: [], span: 1e-5 })
const initial = EXAMPLES['Dipole field']

/** one colour per particle, for its trail and for the key */
const TRAIL = [BLUE, FORCE, VEL, ACC, FIELD, '#C9A7F0', '#F0A7C9', '#B8C97A']
const path = (pts: number[][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(x * S).toFixed(1)} ${((HEIGHT - y) * S).toFixed(1)}`).join('')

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
  const L = w.len ?? 1 // metres per scene unit
  const sig = w.span / DURATION // seconds of real time per second of playback
  const [selected, setSelected] = useState<string | null>(null)
  const [probe, setProbe] = useState({ x: 4, y: 4 })
  const svg = useRef<SVGSVGElement>(null)
  const clock = useClock(DURATION)
  const [show, setShow] = useState({ arrows: true, lines: false, equi: false })
  const [kit, setKit] = useState({ species: 'proton', q: 1, m: 1, n: 5, spread: 'position' as Spread, amount: 1, speed: 1e6, shape: 'dipole' as Arrangement, count: 4, charge: 5, size: 2 })
  const [kv, setKv] = useState<Partial<Record<KitMark, boolean>>>({}) // kit values marked as variables: the particles made from them are marked too
  const kvar = (m: KitMark, symbol: string) => ({ on: !!kv[m], symbol, toggle: () => setKv({ ...kv, [m]: !kv[m] }) })
  const [held, setHeld] = useState<Record<string, Unit> | null>(null) // units frozen while an input has focus, so that typing 1000 in mT does not turn the label into T
  const charge = w.charges.find(o => o.id === selected)
  const region = w.regions.find(o => o.id === selected)
  const chosen = Math.max(0, w.particles.findIndex(o => o.id === selected))
  const particle = w.particles[chosen]
  const selectedParticle = w.particles.find(o => o.id === selected)

  // variables: marked values keep working, but what depends on them is shown as a multiple of its value when marked
  const { vars, flip, variable } = useBuilderVars('fields')
  const live = useMemo(() => new Set(liveKeys(w)), [w])
  useEffect(() => { Object.keys(vars).filter(k => !live.has(k)).forEach(k => flip(k, 0)) }, [vars, live]) // eslint-disable-line react-hooks/exhaustive-deps
  const on = Object.keys(vars).some(k => live.has(k))
  const startW = useMemo(() => (on ? reset(w, vars) : null), [w, vars, on])
  const probeW = useMemo(() => (on ? moved(w, vars) : null), [w, vars, on])
  const tracks = useMemo(() => runAll(w), [w])
  const tracks1 = useMemo(() => (startW ? runAll(startW) : null), [startW])
  const tracks2 = useMemo(() => (probeW ? runAll(probeW) : null), [probeW])
  const mk = (id: string, field: string, now: number, symbol: string) => variable(`${id}.${field}`, now, symbol)
  const frame = (i: number, t: number) => tracks[i][Math.min(tracks[i].length - 1, Math.round(t * 60))]

  type List = 'charges' | 'regions' | 'particles'
  const patch = (base: World, list: List, id: string, change: object): World =>
    ({ ...base, [list]: base[list].map(o => (o.id === id ? { ...o, ...change } : o)) })
  const update = (list: List, id: string, change: object, name: string) => doc.set(patch(w, list, id, change), name)
  /** the first particle sets the time scale so that it can be seen to move */
  const commit = (next: World) => doc.set(next.particles.length && !w.particles.length ? { ...next, span: autoSpan(next) } : next)
  const add = (kind: string, at: { x: number; y: number }) => {
    const list: List = kind === 'particle' ? 'particles' : kind === 'E' || kind === 'B' ? 'regions' : 'charges'
    if (w[list].length >= MAX[list]) return doc.report(`No room for more ${list}.`)
    const item: Charge | Region | Particle = kind === 'particle' ? newParticle(at.x, at.y, 1e6, 0)
      : kind === 'E' || kind === 'B' ? newRegion(kind, clamp(at.x - 1.5, 0, WIDTH - 3), clamp(at.y - 1, 0, HEIGHT - 2), 3, 2, kind === 'E' ? 1000 : 0.01)
        : newCharge(at.x, at.y, kind === 'plus' ? 5e-9 : -5e-9)
    commit({ ...w, [list]: [...w[list], item] })
    setSelected(item.id)
    clock.seek(0)
  }
  const remove = () => {
    if (!selected) return
    const without = <T extends { id: string }>(l: T[]) => l.filter(o => o.id !== selected)
    doc.set({ ...w, charges: without(w.charges), regions: without(w.regions), particles: without(w.particles) })
    setSelected(null)
  }
  const addMany = (list: 'particles' | 'charges', items: Particle[] | Charge[], spread: string = 'position') => {
    if (w[list].length + items.length > MAX[list]) return doc.report(`No room: at most ${MAX[list]} ${list}.`)
    commit({ ...w, [list]: [...w[list], ...items] })
    if (list === 'particles') kitKeys(items, kv, spread).forEach(key => { const [id, f] = key.split('.'); flip(key, (items.find(o => o.id === id) as unknown as Record<string, number>)[f]) })
    setSelected(items[0].id)
    clock.seek(0)
  }
  const make = (x: number, y: number, vx: number, vy: number) =>
    kit.species === 'custom' ? newParticle(x, y, vx, vy, kit.q * E_C, kit.m * U_KG, 'Custom') : species(kit.species, x, y, vx, vy)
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

  // size of the fields in the scene, for the range of the graphs and the brightness of the arrows
  const Vs = w.charges.reduce((s, c) => s + (K * Math.abs(c.q)) / L, 0)
  const Es = Math.max(w.charges.reduce((s, c) => s + (K * Math.abs(c.q)) / (L * L), 0), ...w.regions.filter(r => r.kind === 'E').map(r => Math.abs(r.value)))
  const lines = useMemo(() => show.lines ? fieldLines((x, y) => { const f = fieldAt(w, x, y); return [f.Ex, f.Ey] }, w.charges, WIDTH, HEIGHT) : [], [w, show.lines])
  const equi = useMemo(() => show.equi && w.charges.length ? equipotentials((x, y) => fieldAt(w, x, y).V, WIDTH, HEIGHT) : null, [w, show.equi])
  const stepOf = (W: World | null) => (W && show.equi && W.charges.length ? equipotentials((x, y) => fieldAt(W, x, y).V, WIDTH, HEIGHT).step : 0)
  const step1 = useMemo(() => stepOf(startW), [startW, show.equi]) // eslint-disable-line react-hooks/exhaustive-deps
  const step2 = useMemo(() => stepOf(probeW), [probeW, show.equi]) // eslint-disable-line react-hooks/exhaustive-deps
  const arrows = useMemo(() => {
    const out: ReactElement[] = []
    if (!show.arrows) return out
    for (let x = 0.25; x < WIDTH; x += 0.5)
      for (let y = 0.25; y < HEIGHT; y += 0.5) {
        const f = fieldAt(w, x, y)
        const E = Math.hypot(f.Ex, f.Ey)
        if (E <= 1e-9 * Es || f.nearest < 0.25) continue
        const dx = (f.Ex / E) * 14, dy = (-f.Ey / E) * 14
        out.push(<path key={`${x},${y}`} d={`M${px(x) - dx} ${py(y) - dy}L${px(x) + dx} ${py(y) + dy}M${px(x) + dx} ${py(y) + dy}l${-dx * 0.4 + dy * 0.25} ${-dy * 0.4 - dx * 0.25}M${px(x) + dx} ${py(y) + dy}l${-dx * 0.4 - dy * 0.25} ${-dy * 0.4 + dx * 0.25}`}
          opacity={clamp(0.55 + Math.log10(E / Es) / 3, 0.12, 0.8)} />)
      }
    return out
  }, [w, show.arrows, Es])

  /** every text that shows a number, from one world: the real one, the start one or the probe one (see fields-units) */
  const read = (W: World, T: State[][], u: ReturnType<typeof units>) => {
    const track = T[chosen] ?? []
    const p = W.particles[chosen]
    const i1 = Math.round(clock.t * 60)
    const now = p && track[Math.min(track.length - 1, i1)]
    const here = now && fieldAt(W, now.x, now.y)
    const P = fieldAt(W, probe.x, probe.y)
    const qm = p ? p.q / p.m : 0
    const speed = now ? Math.hypot(now.vx, now.vy) : 0
    const KE = p ? 0.5 * p.m * speed ** 2 : 0
    // total force from how the velocity changes over the neighbouring frames (includes the pull of other particles)
    const lo = track[Math.max(0, i1 - 1)], hi = track[Math.min(track.length - 1, i1 + 1)]
    const dt = ((Math.min(track.length - 1, i1 + 1) - Math.max(0, i1 - 1)) / 60) * (W.span / DURATION)
    const force = p && lo && hi && dt > 0 ? (p.m * Math.hypot(hi.vx - lo.vx, hi.vy - lo.vy)) / dt : 0
    const charges = Object.fromEntries(W.charges.map(c => [c.id, u.charge(c.q)]))
    const regions = Object.fromEntries(W.regions.map(r => [r.id, `${r.kind} = ${u.eng(r.value, r.kind === 'E' ? 'V/m' : 'T')}`]))
    const sp = W.particles.find(o => o.id === selected)
    const sum = sp ? `${u.charge(sp.q)}, ${u.mass(sp.m)}` : ''
    const equations = (
      <>
        <section>
          <h3>Fields add</h3>
          <Maths src="E = ∑ [k q_i|r_i^2] n_i , V = ∑ [k q_i|r_i]" />
          <p className="num">at P: E = {u.eng(Math.hypot(P.Ex, P.Ey), 'V/m')},  V = {u.eng(P.V, 'V')}</p>
        </section>
        {p && now && here && (
          <>
            <section><h3>Force on the particle</h3><Maths src="m a = q ( E + v × B )" /><p className="num">E = ({u.eng(here.Ex, 'V/m')}, {u.eng(here.Ey, 'V/m')}),  B = {u.eng(here.B, 'T')}</p></section>
            {here.B !== 0 && qm !== 0 && (
              <section><h3>Circle in the magnetic field</h3><Maths src="r = [m v|q B] , T = [2 π m|q B] , f = [q B|2 π m]" />
                <p className="num">r = {u.eng(speed / Math.abs(qm * here.B), 'm')},  T = {u.eng((2 * Math.PI) / Math.abs(qm * here.B), 's')},  f = {u.eng(Math.abs(qm * here.B) / (2 * Math.PI), 'Hz')}</p></section>
            )}
            {here.B !== 0 && Math.hypot(here.Ex, here.Ey) > 0 && <section><h3>Straight through when</h3><Maths src="v = [E|B]" /><p className="num">E/B = {u.speed(Math.hypot(here.Ex, here.Ey) / Math.abs(here.B))}</p></section>}
            {W.charges.length > 0 && !W.regions.some(r => r.kind === 'E') && (
              <section><h3>Energy is conserved</h3><Maths src="[1|2] m v^2 + q V = constant" />
                <p className="num">{u.energy(KE + p.q * here.V)}</p></section>
            )}
            <section><h3>Selected particle{p.name ? `: ${p.name}` : ''}</h3>
              <p className="num">t = {u.eng(clock.t * (W.span / DURATION), 's')}</p>
              <p className="num">v = {u.speed(speed)} at ({u.eng(now.x * L, 'm')}, {u.eng(now.y * L, 'm')})</p>
              <p className="num">KE = {u.energy(KE)}</p>
              <p className="num">force = {u.eng(force, 'N')}</p>
              {here.B !== 0 && qm !== 0 && <p className="num">radius of curvature in B = {u.eng(speed / Math.abs(qm * here.B), 'm')}</p>}
            </section>
            <section><h3>Particles</h3>
              <ul className="fb-key">
                {W.particles.map((o, i) => (
                  <li key={o.id}><button aria-pressed={i === chosen} onClick={() => { setSelected(o.id) }}>
                    <i style={{ background: TRAIL[i % TRAIL.length] }} />{o.name ?? 'Particle'} {i + 1}: {u.charge(o.q)}, {u.mass(o.m)}
                  </button></li>
                ))}
              </ul>
            </section>
          </>
        )}
      </>
    )
    return { charges, regions, sum, equations }
  }
  const u0 = units()
  const R0 = read(w, tracks, u0)
  const R1 = startW && tracks1 ? read(startW, tracks1, units(u0.used)) : null
  const R2 = probeW && tracks2 ? read(probeW, tracks2, units(u0.used)) : null
  const lab = (get: (r: typeof R0) => string) => (R1 && R2 ? mask(get(R0), get(R1), get(R2)) : get(R0))

  // units of the graphs (fixed by the real setup, so that the start curve is on the same axes)
  const tu = scaled(w.span, 's'), lu = scaled(L, 'm')
  const su = speedUnit(particle ? Math.max(...(tracks[chosen] ?? []).map(s => Math.hypot(s.vx, s.vy))) : 0)
  const vu = scaled(Vs, 'V'), eu = scaled(Es, 'V/m')
  const timeAxis = (W: World) => `t (${tu.name}): 0 to ${fmt(W.span / tu.k)}`
  const posAxis = `x (${lu.name}): 0 to ${fmt((WIDTH * L) / lu.k)}`
  /** a graph of the chosen particle's path, as a function of time in tu */
  const trace = (W: World, T: State[][], pick: (s: State) => number) => (t: number) => {
    const tr = T[chosen]
    return tr ? pick(tr[clamp(Math.round(((t * tu.k) / (W.span / DURATION)) * 60), 0, tr.length - 1)]) : NaN
  }
  const curves = (W: World, T: State[][]) => particle
    ? [trace(W, T, s => Math.hypot(s.vx, s.vy) / su.k), trace(W, T, s => (s.x * L) / lu.k), trace(W, T, s => (s.y * L) / lu.k)]
    : [(x: number) => clamp(fieldAt(W, (x * lu.k) / L, probe.y).V, -5 * Vs, 5 * Vs) / vu.k, (x: number) => Math.min(10 * Es, Math.hypot(fieldAt(W, (x * lu.k) / L, probe.y).Ex, fieldAt(W, (x * lu.k) / L, probe.y).Ey)) / eu.k]
  const C0 = curves(w, tracks), C1 = startW && tracks1 ? curves(startW, tracks1) : null, C2 = probeW && tracks2 ? curves(probeW, tracks2) : null
  const titles = particle ? [`Speed, ${su.name}`, `x, ${lu.name}`, `y, ${lu.name}`] : [`Potential along the line through P, ${vu.name}`, `Field strength along that line, ${eu.name}`]
  const caption = particle ? (startW && probeW ? mask(timeAxis(w), timeAxis(startW), timeAxis(probeW)) : timeAxis(w)) : posAxis
  const domain = particle ? w.span / tu.k : (WIDTH * L) / lu.k
  const cursor = particle ? (clock.t * sig) / tu.k : (probe.x * L) / lu.k

  // inspector
  const sp = selectedParticle
  const qU = held?.qU ?? chargeUnit((charge ?? sp)?.q ?? 0)
  const mU = held?.mU ?? massUnit(sp?.m ?? 1)
  const vU = held?.vU ?? speedUnit(sp ? Math.max(Math.abs(sp.vx), Math.abs(sp.vy)) : 0)
  const gU = held?.gU ?? scaled(region?.value ?? 0, region?.kind === 'E' ? 'V/m' : 'T')
  const kitU = held?.kitU ?? speedUnit(kit.speed)
  const spreadU: Unit = kit.spread === 'position' ? lu : kit.spread === 'speed' ? kitU : { k: 1, name: '°' }
  const spreadMax = kit.spread === 'position' ? 5 * L : kit.spread === 'speed' ? VMAX : 90
  const inspector = charge ? (
    <>
      <h2>Point charge</h2>
      <Num key={charge.id} label="charge" unit={qU.name} value={charge.q / qU.k} min={-1e-2 / qU.k} max={1e-2 / qU.k} variable={mk(charge.id, 'q', charge.q, 'q')} onChange={v => update('charges', charge.id, { q: v * qU.k }, 'q')} />
      <button onClick={remove}>Delete</button>
    </>
  ) : region ? (
    <>
      <h2>{region.kind === 'E' ? 'Electric field' : 'Magnetic field'}</h2>
      <Num key={`${region.id}v`} label={region.kind} unit={gU.name} value={region.value / gU.k} min={-1e9 / gU.k} max={1e9 / gU.k} variable={mk(region.id, 'value', region.value, region.kind)} onChange={v => update('regions', region.id, { value: v * gU.k }, 'value')} />
      {region.kind === 'E' && <Num key={`${region.id}a`} label="angle" unit="°" value={region.angle} min={-180} max={180} variable={mk(region.id, 'angle', region.angle, 'θ')} onChange={angle => update('regions', region.id, { angle }, 'angle')} />}
      <Num key={`${region.id}w`} label="width" unit={lu.name} value={(region.w * L) / lu.k} min={(0.2 * L) / lu.k} max={(10 * L) / lu.k} variable={mk(region.id, 'w', region.w, 'w')} onChange={v => update('regions', region.id, { w: (v * lu.k) / L }, 'w')} />
      <Num key={`${region.id}h`} label="height" unit={lu.name} value={(region.h * L) / lu.k} min={(0.2 * L) / lu.k} max={(8 * L) / lu.k} variable={mk(region.id, 'h', region.h, 'h')} onChange={v => update('regions', region.id, { h: (v * lu.k) / L }, 'h')} />
      <p className="num">{region.kind === 'B' ? 'Positive B points out of the page.' : ''}</p>
      <button onClick={remove}>Delete</button>
    </>
  ) : sp ? (
    <>
      <h2>{sp.name ?? 'Particle'}</h2>
      <p>{lab(r => r.sum)}</p>
      <Num key={`${sp.id}q`} label="charge" unit={qU.name} value={sp.q / qU.k} min={-1e-2 / qU.k} max={1e-2 / qU.k} variable={mk(sp.id, 'q', sp.q, 'q')} onChange={v => update('particles', sp.id, { q: v * qU.k }, 'pq')} />
      <Num key={`${sp.id}m`} label="mass" unit={mU.name} value={sp.m / mU.k} min={1e-32 / mU.k} max={1e3 / mU.k} variable={mk(sp.id, 'm', sp.m, 'm')} onChange={v => update('particles', sp.id, { m: v * mU.k }, 'pm')} />
      <Num key={`${sp.id}x`} label="v right" unit={vU.name} value={sp.vx / vU.k} min={-VMAX / vU.k} max={VMAX / vU.k} variable={mk(sp.id, 'vx', sp.vx, 'vₓ')} onChange={v => update('particles', sp.id, { vx: v * vU.k }, 'vx')} />
      <Num key={`${sp.id}y`} label="v up" unit={vU.name} value={sp.vy / vU.k} min={-VMAX / vU.k} max={VMAX / vU.k} variable={mk(sp.id, 'vy', sp.vy, 'v_y')} onChange={v => update('particles', sp.id, { vy: v * vU.k }, 'vy')} />
      <button onClick={remove}>Delete</button>
    </>
  ) : null

  const k = (change: Partial<typeof kit>) => setKit({ ...kit, ...change })
  const panel = (
    <div className="hold" onFocus={() => setHeld(h => h ?? { qU, mU, vU, gU, kitU })} onBlur={() => setHeld(null)}>
      {inspector}
      <details open={!inspector}>
        <summary>Time and scale</summary>
        <Num label="playback covers" unit={tu.name} value={w.span / tu.k} min={1e-24 / tu.k} max={1e6 / tu.k} variable={variable('span', w.span, 'T')} onChange={v => doc.set({ ...w, span: v * tu.k }, 'span')} />
        <button onClick={() => doc.set({ ...w, span: autoSpan(w) })}>Fit to the motion</button>
        <p className="num">The 8 s of playback are {fmt(w.span / tu.k)} {tu.name} of real time. {fmt(WIDTH)} × {fmt(HEIGHT)} scene units, Scale: 1 unit = {fmt(L / lu.k)} {lu.name}.</p>
      </details>
      <details>
        <summary>Add particles</summary>
        <label className="kind">species
          <Select label="Species" value={kit.species} options={[...Object.entries(SPECIES).map(([key, o]) => ({ value: key, label: o.name })), { value: 'custom', label: 'Custom' }]} onChange={v => k({ species: v })} />
        </label>
        {kit.species === 'custom' && (
          <>
            <Num label="charge" unit="e" value={kit.q} min={-1e4} max={1e4} variable={kvar('q', 'q')} onChange={q => k({ q })} />
            <Num label="mass" unit="u" value={kit.m} min={1e-4} max={1e9} variable={kvar('m', 'm')} onChange={m => k({ m })} />
          </>
        )}
        <p>{kit.species === 'custom' ? `${fmt(kit.q)} e, ${fmt(kit.m)} u` : `${fmt(SPECIES[kit.species].e)} e, ${fmt(SPECIES[kit.species].u)} u`}</p>
        <Num label="speed right" unit={kitU.name} value={kit.speed / kitU.k} min={-VMAX / kitU.k} max={VMAX / kitU.k} variable={kvar('speed', 'v')} onChange={v => k({ speed: v * kitU.k })} />
        <button onClick={() => addMany('particles', [make(1, 2.5, kit.speed, 0)])}>Add one</button>
        <h3>Add a beam</h3>
        <Num label="particles" value={kit.n} min={2} max={20} onChange={n => k({ n: Math.round(n) })} />
        <label className="kind">spread in
          <Select label="Spread" value={kit.spread} options={[{ value: 'position', label: 'position' }, { value: 'speed', label: 'speed' }, { value: 'angle', label: 'direction' }]}
            onChange={v => { const spread = v as Spread; k({ spread, amount: spread === 'position' ? 1 : spread === 'speed' ? kit.speed / 4 : 10 }) }} />
        </label>
        <Num label="spread" unit={spreadU.name} value={kit.spread === 'position' ? (kit.amount * L) / lu.k : kit.amount / spreadU.k} min={0} max={spreadMax / spreadU.k} variable={kit.spread === 'position' ? undefined : kvar('spread', 'Δ')}
          onChange={v => k({ amount: kit.spread === 'position' ? (v * lu.k) / L : v * spreadU.k })} />
        <button onClick={() => addMany('particles', beam(make, kit.n, { x: 0.5, y: 2.5 }, { vx: kit.speed, vy: 0 }, kit.spread, kit.amount), kit.spread)}>Add a beam</button>
      </details>
      <details>
        <summary>Add charges</summary>
        <label className="kind">arrangement
          <Select label="Arrangement" value={kit.shape} options={[['dipole', 'dipole'], ['quadrupole', 'quadrupole'], ['line', 'line of n'], ['polygon', 'regular n-gon'], ['plates', 'parallel plates']].map(([value, label]) => ({ value, label }))}
            onChange={v => k({ shape: v as Arrangement })} />
        </label>
        {(kit.shape === 'line' || kit.shape === 'polygon' || kit.shape === 'plates') &&
          <Num label={kit.shape === 'plates' ? 'per plate' : 'n'} value={kit.count} min={kit.shape === 'polygon' ? 3 : 2} max={kit.shape === 'plates' ? 12 : 20} onChange={count => k({ count: Math.round(count) })} />}
        <Num label="charge" unit="nC" value={kit.charge} min={-1e6} max={1e6} onChange={charge => k({ charge })} />
        <Num label="size" unit={lu.name} value={(kit.size * L) / lu.k} min={(0.5 * L) / lu.k} max={(5 * L) / lu.k} onChange={v => k({ size: (v * lu.k) / L })} />
        <button onClick={() => addMany('charges', arrange(kit.shape, kit.count, { x: 4, y: 2.5 }, kit.size, kit.charge * 1e-9))}>Add</button>
      </details>
      <details open>
        <summary>Show</summary>
        <label className="check"><input type="checkbox" checked={show.arrows} onChange={e => setShow({ ...show, arrows: e.target.checked })} />field arrows</label>
        <label className="check"><input type="checkbox" checked={show.lines} onChange={e => setShow({ ...show, lines: e.target.checked })} />field lines</label>
        <label className="check"><input type="checkbox" checked={show.equi} onChange={e => setShow({ ...show, equi: e.target.checked })} />equipotentials</label>
        <label className="check"><input type="checkbox" checked={w.interact === true} onChange={e => doc.set({ ...w, interact: e.target.checked || undefined })} />particles repel or attract each other</label>
      </details>
    </div>
  )

  return (
    <Shell doc={doc} examples={EXAMPLES} parse={parseWorld} empty={empty} file="axion-fields.json" palette={PALETTE}
      grab={grab} place={kind => add(kind, { x: 4, y: 2.5 })} remove={remove} clock={clock} inspector={panel} marked={on}
      selection={charge ? 'Point charge' : region ? (region.kind === 'E' ? 'Electric field' : 'Magnetic field') : selectedParticle ? (selectedParticle.name ?? 'Particle') : null}
      graphs={titles.map((title, i) => <Curve key={title} title={title} x={caption} from={0} to={domain} at={cursor} f={C0[i]} start={C1?.[i]} probe={C2?.[i]} />)}
      equations={
        <>
          {R1 && R2 && <section className="varnote"><p>Some values are variables. <b>×1.50</b> means 1.5 times the starting value; the dashed curve is the start. <b>?</b> means it started at zero, so there is no ratio.</p></section>}
          {R1 && R2 ? maskTree(R0.equations, R1.equations, R2.equations) : R0.equations}
        </>
      }>
      <svg ref={svg} className="canvas" viewBox={`0 0 ${WIDTH * S} ${HEIGHT * S}`} onPointerDown={e => {
        setSelected(null)
        const set = (p: { x: number; y: number }) => setProbe(world(p))
        set(new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()))
        drag(svg, e, set)
      }}>
        {w.regions.map(r => (
          <g key={r.id} className="grab" data-sel={r.id === selected || undefined} onPointerDown={e => move(e, 'regions', r.id, (p, start) => ({ x: Math.round((r.x + p.x - start.x) * 10) / 10, y: Math.round((r.y + p.y - start.y) * 10) / 10 }))}>
            <rect x={px(r.x)} y={py(r.y + r.h)} width={r.w * S} height={r.h * S} fill={r.kind === 'E' ? 'rgba(95,211,227,0.07)' : 'rgba(232,196,104,0.07)'}
              stroke={r.id === selected ? BLUE : r.kind === 'E' ? FIELD : ACC} strokeDasharray="6 4" />
            {r.kind === 'B' && r.value !== 0 && Array.from({ length: Math.floor(r.w / 0.6) * Math.floor(r.h / 0.6) }, (_, i) => {
              const cols = Math.floor(r.w / 0.6)
              return <text key={i} x={px(r.x + 0.3 + (i % cols) * 0.6)} y={py(r.y + 0.3 + Math.floor(i / cols) * 0.6) + 5} textAnchor="middle" fill={ACC} opacity="0.45">{r.value > 0 ? '•' : '×'}</text>
            })}
            <text x={px(r.x) + 8} y={py(r.y + r.h) + (r.kind === 'E' ? 18 : 38)} fill={r.kind === 'E' ? FIELD : ACC}>{lab(R => R.regions[r.id])}</text>
            {r.id === selected && <circle className="handle" cx={px(r.x + r.w)} cy={py(r.y)} r={8}
              onPointerDown={e => move(e, 'regions', r.id, p => ({ w: clamp(p.x - r.x, 0.2, 10), h: clamp(r.y + r.h - p.y, 0.2, 8), y: Math.min(p.y, r.y + r.h - 0.2) }))} />}
          </g>
        ))}
        {equi && <g fill="none" stroke={ACC} strokeWidth={1} opacity={0.55} pointerEvents="none">
          {equi.segs.map((segs, i) => <path key={i} d={segs.map(g => `M${(g[0] * S).toFixed(1)} ${((HEIGHT - g[1]) * S).toFixed(1)}L${(g[2] * S).toFixed(1)} ${((HEIGHT - g[3]) * S).toFixed(1)}`).join('')} />)}
        </g>}
        {lines.length > 0 && <g fill="none" stroke={FIELD} strokeWidth={1.5} opacity={0.8} pointerEvents="none">
          {lines.map((l, i) => {
            const { x, y, dx, dy } = l.arrow, X = x * S, Y = (HEIGHT - y) * S, ux = dx, uy = -dy
            return <g key={i}><path d={path(l.pts)} /><path fill={FIELD} d={`M${X + ux * 7} ${Y + uy * 7}L${X - ux * 5 - uy * 4} ${Y - uy * 5 + ux * 4}L${X - ux * 5 + uy * 4} ${Y - uy * 5 - ux * 4}Z`} /></g>
          })}
        </g>}
        <g stroke={FIELD} fill="none" pointerEvents="none">{arrows}</g>
        {w.charges.map(c => (
          <g key={c.id} className="grab" data-sel={c.id === selected || undefined} onPointerDown={e => move(e, 'charges', c.id, p => p)}>
            <circle cx={px(c.x)} cy={py(c.y)} r={16} fill={c.q > 0 ? '#6B3A30' : c.q < 0 ? '#2C4470' : '#2A2D33'} stroke={c.id === selected ? BLUE : INK} />
            <text x={px(c.x)} y={py(c.y) + 5} textAnchor="middle" fill={INK}>{c.q > 0 ? '+' : c.q < 0 ? '−' : '0'}</text>
            <text x={px(c.x)} y={py(c.y) + 34} textAnchor="middle" fill={MUTE}>{lab(R => R.charges[c.id])}</text>
          </g>
        ))}
        {w.particles.map((p, i) => {
          const s = frame(i, clock.t)
          const start = clock.t === 0
          const vs = sig / L // scene units per playback second, per m/s
          return (
            <g key={p.id}>
              <polyline points={tracks[i].map(a => `${px(a.x)},${py(a.y)}`).join(' ')} fill="none" stroke={TRAIL[i % TRAIL.length]} strokeWidth={i === chosen ? 2 : 1} strokeDasharray="4 4" pointerEvents="none" />
              <line x1={px(s.x)} y1={py(s.y)} x2={px(s.x) + s.vx * vs * ARROW} y2={py(s.y) - s.vy * vs * ARROW} stroke={VEL} strokeWidth={2} />
              <circle className="grab" data-sel={p.id === selected || undefined} cx={px(s.x)} cy={py(s.y)} r={9} fill={TRAIL[i % TRAIL.length]} stroke={p.id === selected ? INK : 'none'} strokeWidth={2}
                onPointerDown={e => move(e, 'particles', p.id, q => q)} />
              {start && <circle className="handle" cx={px(s.x) + s.vx * vs * ARROW} cy={py(s.y) - s.vy * vs * ARROW} r={6}
                onPointerDown={e => move(e, 'particles', p.id, q => ({ vx: clamp((px(q.x) - px(p.x)) / (vs * ARROW), -VMAX, VMAX), vy: clamp((py(p.y) - py(q.y)) / (vs * ARROW), -VMAX, VMAX) }))} />}
            </g>
          )
        })}
        <g pointerEvents="none">
          <circle cx={px(probe.x)} cy={py(probe.y)} r={4} fill={INK} />
          <text x={px(probe.x) - 12} y={py(probe.y) - 8} fill={INK}>P</text>
          <path d={`M10 ${HEIGHT * S - 14}h${S}M10 ${HEIGHT * S - 18}v8M${10 + S} ${HEIGHT * S - 18}v8`} stroke={MUTE} fill="none" />
          <text x={10} y={HEIGHT * S - 22} fill={MUTE}>1 unit = {fmt(L / lu.k)} {lu.name}</text>
        </g>
      </svg>
      {(lines.length > 0 || equi) && (
        <ul className="legend">
          {lines.length > 0 && <li><i style={{ borderColor: FIELD }} />field lines, from + to −</li>}
          {equi && <li><i style={{ borderColor: ACC, opacity: 0.6 }} />{(() => { const e = units(), t = e.eng(equi.step, 'V'); return `equipotentials, every ${on ? mask(t, units(e.used).eng(step1, 'V'), units(e.used).eng(step2, 'V')) : t}` })()}</li>}
        </ul>
      )}
    </Shell>
  )
}
