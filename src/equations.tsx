import { Fragment, type ReactNode } from 'react'
import { axisOf, directionName, dot, falls, G, rad, wheelMass, type Acting, type Impact, type Sample, type Scene, type Vec } from './physics.ts'
import { blockName, colorOf, symbolOf } from './symbols.ts'

export type Highlight = { hl: string | null; setHl: (v: string | null) => void }
type Term = { sign: number; hl: string; body: ReactNode; color?: string; acting: Acting }

const near = (a: number, b: number) => Math.abs(a - b) < 1e-4
// the nudge stops two equal values from rounding apart on a half
const two = (v: number) => (v + 1e-6).toFixed(2)
const named = (base: string, sub: string) => (sub ? <msub><mi>{base}</mi><mi>{sub}</mi></msub> : <mi>{base}</mi>)

/** the block and everything it is currently pulling or pushing against */
export function groupOf(scene: Scene, poses: Record<string, Sample>, id: string) {
  const out = new Set([id])
  for (const i of out) {
    if (poses[i].on) out.add(poses[i].on!)
    for (const f of poses[i].forces) {
      if (f.kind === 'contact') out.add(f.key)
      if (f.key.startsWith('N:')) out.add(f.key.slice(2))
      if (f.kind === 'spring') {
        const k = scene.springs.find(k => k.id === f.key)!
        if (k.b) out.add(k.a === i ? k.b : k.a)
      }
      if (f.kind === 'tension') {
        const l = scene.strings.find(l => l.id === f.key)!
        out.add(l.a === i ? l.b : l.a)
      }
    }
  }
  return scene.blocks.filter(b => out.has(b.id)).map(b => b.id)
}

type Props = { scene: Scene; ids: string[]; poses: Record<string, Sample>; senses: Record<string, number>; impacts: Impact[] } & Highlight

export default function Equations({ scene, ids, poses, senses, impacts, hl, setHl }: Props) {
  const many = scene.blocks.length > 1
  const term = (key: string, body: ReactNode, color?: string) => (
    <mrow className={hl === key ? 't on' : 't'} style={hl === key ? undefined : { color }}
      onMouseEnter={() => setHl(key)} onMouseLeave={() => setHl(null)}>{body}</mrow>
  )
  const sum = (terms: Term[]) =>
    terms.length === 0 ? <mn>0</mn> : [...terms].sort((a, b) => b.sign - a.sign).map((t, i) => (
      <Fragment key={i}>
        {(i > 0 || t.sign < 0) && <mo>{t.sign < 0 ? '−' : '+'}</mo>}
        {term(t.hl, t.body, t.color)}
      </Fragment>
    ))
  const section = (title: string, children: ReactNode, note?: string) => (
    <section>
      <h3>{title}</h3>
      <math display="block">{children}</math>
      {note && <p className="num">{note}</p>}
    </section>
  )

  const blocks = ids.map(id => {
    const b = scene.blocks.find(b => b.id === id)!
    const s = poses[id]
    // resting on a surface or on another block
    const surf = s.surf || s.on ? { angle: s.angle } : undefined
    const axis = axisOf(scene, id, s)
    const d = senses[id]
    const e: Vec = { x: axis.x * d, y: axis.y * d }
    const projectile = !surf && axis.x === 1
    const sub = many ? blockName(scene, id) : ''
    const a = dot({ x: s.ax, y: s.ay }, e)
    const mass = named('m', sub)

    const terms = (dir: Vec): Term[] => s.forces.flatMap(f => {
      const size = Math.hypot(f.fx, f.fy)
      const c = size > 1e-6 ? dot({ x: f.fx, y: f.fy }, dir) / size : 0
      if (Math.abs(c) < 1e-4) return []
      let key = f.key
      const [base, index] = symbolOf(scene, id, f)
      let body: ReactNode = f.kind === 'gravity' ? <>{mass}<mi>g</mi></> : named(base, index)
      if (!near(Math.abs(c), 1)) {
        const theta = surf ? Math.abs(rad(surf.angle)) : 0
        const plain = body
        const fn = (name: string, angle: ReactNode) => <>{plain}<mi>{name}</mi>{angle}</>
        if (f.kind === 'gravity' && surf && near(Math.abs(c), Math.sin(theta))) { body = fn('sin', <mi>θ</mi>); key = 'gs' }
        else if (f.kind === 'gravity' && surf && near(Math.abs(c), Math.cos(theta))) { body = fn('cos', <mi>θ</mi>); key = 'gc' }
        else body = fn('cos', <mn>{Math.round((Math.acos(Math.abs(c)) * 180) / Math.PI)}°</mn>)
      }
      const color = f.kind === 'applied' || f.kind === 'drive' ? colorOf(scene, f) : undefined
      return [{ sign: Math.sign(c), hl: `${id}:${key}`, body, color, acting: f }]
    })
    return { id, b, s, surf, e, a, sub, mass, projectile, terms, dir: directionName(axis, d) }
  })

  const group = blocks.length > 1
  const common = blocks.every(o => near(o.a, blocks[0].a))
  const atRest = blocks.every(o => o.s.sticking && near(o.a, 0))
  const driven = blocks.some(o => o.s.forces.some(f => f.kind === 'drive'))
  // forces the blocks of this group exert on each other
  const internal = (f: Acting, o: (typeof blocks)[number]) =>
    f.kind === 'tension' || f.kind === 'contact' || f.key.includes(':') ||
    (o.s.on !== null && (f.key === 'N' || f.key === 'f')) ||
    scene.springs.some(k => k.id === f.key && k.b !== null)
  // adding the equations only cancels T and R when they lie along each block's axis
  const aligned = blocks.every(o => o.s.forces.filter(f => internal(f, o)).every(f => near(Math.abs(dot({ x: f.fx, y: f.fy }, o.e)), Math.hypot(f.fx, f.fy))))

  const joined = scene.strings.filter(l => ids.includes(l.a))
  const moving = joined.filter(l => falls(l) === 2)
  const wheels = joined.filter(l => wheelMass(scene, l.over))
  const accel = (id: string) => blocks.find(o => o.id === id)!.a
  const tension = (id: string, link: string) => {
    const f = poses[id].forces.find(f => f.key === link)
    return f ? Math.hypot(f.fx, f.fy) : 0
  }

  let result: ReactNode = null
  if (!driven && !atRest && !moving.length) {
    if (!group && !blocks[0].projectile) {
      const o = blocks[0]
      const solved = o.terms(o.e).map(t => (t.acting.kind === 'friction'
        ? { ...t, body: <>{named('μ', 'k')}{named('N', o.sub)}</> } : t))
      result = section('Result', <><mi>a</mi><mo>=</mo><mfrac><mrow>{sum(solved)}</mrow>{o.mass}</mfrac></>)
    } else if (group && common && aligned) {
      const outside = blocks.flatMap(o => o.terms(o.e).filter(t => !internal(t.acting, o)))
      result = section(wheels.length ? 'Adding the equations, with the pulley’s' : 'Adding the equations (internal forces cancel)',
        <><mi>a</mi><mo>=</mo><mfrac>
          <mrow>{sum(outside)}</mrow>
          <mrow>
            {blocks.map((o, i) => <Fragment key={o.id}>{i > 0 && <mo>+</mo>}{o.mass}</Fragment>)}
            {wheels.map(l => <Fragment key={l.id}><mo>+</mo><mfrac><mi>M</mi><mn>2</mn></mfrac></Fragment>)}
          </mrow>
        </mfrac></>)
    }
  }

  const values = [
    ...blocks.map(o => (o.projectile ? '' : `a${o.sub && `_${o.sub}`} = ${two(o.a)} m/s² (${o.dir} +)`)),
    ...blocks.flatMap(o => o.s.forces.filter(f => f.kind !== 'gravity' && f.kind !== 'applied')
      .map(f => `${symbolOf(scene, o.id, f).filter(Boolean).join('_')} = ${two(Math.hypot(f.fx, f.fy))} N`)),
  ]

  return (
    <>
      {blocks.map(o => {
        const title = many ? `Block ${blockName(scene, o.id)} · ` : ''
        const rest = o.s.sticking && near(o.a, 0)
        const across: Vec = o.surf ? { x: -Math.sin(rad(o.surf.angle)), y: Math.cos(rad(o.surf.angle)) }
          : o.projectile ? { x: 0, y: 1 } : { x: 1, y: 0 }
        const other = o.terms(across)
        const friction = o.s.forces.find(f => f.key === 'f')
        const normalForce = o.s.forces.find(f => f.key === 'N')
        const size = (f?: Acting) => (f ? Math.hypot(f.fx, f.fy) : 0)
        const where = o.surf ? 'along the surface' : o.projectile ? 'horizontal' : 'vertical'
        return (
          <Fragment key={o.id}>
            {(o.terms(o.e).length > 0 || !rest) && section(`${title}${rest ? 'Equilibrium' : 'Newton’s second law'}, ${where} (${o.dir} +)`,
              <>{sum(o.terms(o.e))}<mo>=</mo>{rest ? <mn>0</mn> : <>{o.mass}{o.projectile ? named('a', 'x') : common ? <mi>a</mi> : named('a', o.sub)}</>}</>,
              `m = ${o.b.mass} kg,  g = ${G} m/s²${o.surf?.angle ? `,  θ = ${Math.abs(o.surf.angle)}°` : ''}`)}
            {(o.surf || o.projectile || other.length > 0) && section(
              `${title}${o.surf ? 'Equilibrium, normal to the surface' : o.projectile ? 'Newton’s second law, vertical (up +)' : 'Horizontal'}`,
              <>{sum(other)}<mo>=</mo>{o.projectile ? <>{o.mass}{named('a', 'y')}</> : <mn>0</mn>}</>,
              o.projectile ? `horizontal a = ${o.s.ax.toFixed(2)},  vertical a = ${o.s.ay.toFixed(2)} m/s²` : undefined)}
            {friction && section(`${title}${rest ? 'Static' : 'Kinetic'} friction`,
              <>{term(`${o.id}:f`, named('f', o.sub))}<mo>{rest ? '≤' : '='}</mo>{named('μ', rest ? 's' : 'k')}{term(`${o.id}:N`, named('N', o.sub))}</>,
              rest ? `${size(friction).toFixed(2)} N ≤ ${(o.b.mus * size(normalForce)).toFixed(2)} N`
                : `f = ${o.b.muk} × ${size(normalForce).toFixed(2)} = ${size(friction).toFixed(2)} N`)}
          </Fragment>
        )
      })}
      {group && common && section(`Blocks ${blocks.map(o => blockName(scene, o.id)).join(', ')} move together`,
        <>{blocks.map(o => <Fragment key={o.id}>{named('a', o.sub)}<mo>=</mo></Fragment>)}<mi>a</mi></>)}
      {moving.map(l => (
        <Fragment key={l.id}>{section('Movable pulley: the string’s length is fixed',
          <>{named('a', blockName(scene, l.b))}<mo>=</mo><mn>2</mn>{named('a', blockName(scene, l.a))}</>,
          `${two(Math.abs(accel(l.b)))} and ${two(Math.abs(accel(l.a)))} m/s²`)}</Fragment>
      ))}
      {wheels.map(l => (
        <Fragment key={l.id}>{section('Pulley with mass (a disc, no slipping)',
          <>{[l.a, l.b].sort((x, y) => tension(y, l.id) / (y === l.a ? falls(l) : 1) - tension(x, l.id) / (x === l.a ? falls(l) : 1))
            .map((id, i) => <Fragment key={id}>{i > 0 && <mo>−</mo>}{named('T', blockName(scene, id))}</Fragment>)}<mo>=</mo><mfrac><mrow><mi>M</mi><mi>a</mi></mrow><mn>2</mn></mfrac></>,
          `M = ${wheelMass(scene, l.over) * 2} kg:  ${two(tension(l.a, l.id) / falls(l))} N and ${two(tension(l.b, l.id))} N`)}</Fragment>
      ))}
      {result}
      {impacts.filter(hit => ids.some(id => hit.J[id])).map(hit => (
        <section key={hit.t}>
          <h3>Impulse at t = {hit.t.toFixed(2)} s</h3>
          <math display="block">
            <mo>∑</mo><mi>J</mi><mo>=</mo><mo>∑</mo><mi>m</mi><mo>Δ</mo><mi>v</mi>
          </math>
          <p className="num">{ids.flatMap(id => {
            const J = hit.J[id], dv = hit.dv[id]
            const name = many ? ` ${blockName(scene, id)}` : ''
            return [
              ...(J ? [`J${name} = ${Math.hypot(J.x, J.y).toFixed(2)} N·s`] : []),
              ...(dv ? [`Δv${name} = (${two(dv.x)}, ${two(dv.y)}) m/s`] : []),
            ]
          }).join('\n')}</p>
        </section>
      ))}
      <section>
        <h3>Values now</h3>
        <p className="num">{[...new Set(values.filter(Boolean))].join('\n')}</p>
      </section>
    </>
  )
}
