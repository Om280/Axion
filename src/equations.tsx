import { Fragment, type ReactNode } from 'react'
import { axisOf, directionName, dot, falls, G, rad, wheelMass, type Acting, type Impact, type Rigid, type Sample, type Scene, type Vec } from './physics.ts'
import { inertia, isRound, type RAct, type RKick, type RSample } from './rigid.ts'
import { appliedColor, blockColor, blockName, bodySymbol, colorOf, massSymbol, symbolOf } from './symbols.ts'
import { sym } from './lab.ts'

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
    // a rotating body it touches or is tied to is not one of the blocks
    if (!poses[i]) continue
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
        const other = l.a === i ? l.b : l.a
        if (other) out.add(other)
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
  const section = (title: string, children: ReactNode, note?: string, color?: string) => (
    <section>
      <h3 style={{ color }}>{title}</h3>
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
    // a block riding a wedge that accelerates is not in equilibrium across the face
    const across0 = surf ? { x: -Math.sin(rad(surf.angle)), y: Math.cos(rad(surf.angle)) } : { x: 0, y: 0 }
    const moving = !!s.on && Math.abs(s.ax * across0.x + s.ay * across0.y) > 1e-3
    return { id, b, s, surf, e, a, sub, mass, projectile, terms, moving, dir: directionName(axis, d) }
  })

  const group = blocks.length > 1
  const common = blocks.every(o => near(o.a, blocks[0].a))
  const atRest = blocks.every(o => o.s.sticking && near(o.a, 0))
  const driven = blocks.some(o => o.s.forces.some(f => f.kind === 'drive'))
  // forces the blocks of this group exert on each other
  const internal = (f: Acting, o: (typeof blocks)[number]) =>
    // a rotating body pulling or pushing on a block is outside the group
    (f.kind === 'tension' && !scene.strings.some(l => l.id === f.key && [l.a, l.b].some(e => e !== null && !poses[e])))
    || (f.kind === 'contact' && !!poses[f.key]) || f.key.includes(':') ||
    (o.s.on !== null && (f.key === 'N' || f.key === 'f')) ||
    scene.springs.some(k => k.id === f.key && k.b !== null)
  // adding the equations only cancels T and R when they lie along each block's axis
  const aligned = blocks.every(o => o.s.forces.filter(f => internal(f, o)).every(f => near(Math.abs(dot({ x: f.fx, y: f.fy }, o.e)), Math.hypot(f.fx, f.fy))))

  const joined = scene.strings.filter((l): l is typeof l & { b: string } => ids.includes(l.a) && l.b !== null && !!poses[l.b])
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
              `${sym(massSymbol(scene, o.id))} = ${o.b.mass} kg,  g = ${G} m/s²${o.surf?.angle ? `,  θ = ${Math.abs(o.surf.angle)}°` : ''}`, blockColor(scene, o.id))}
            {(o.surf || o.projectile || other.length > 0) && section(
              `${title}${o.surf ? (o.moving ? 'Newton’s second law, normal to the surface' : 'Equilibrium, normal to the surface') : o.projectile ? 'Newton’s second law, vertical (up +)' : 'Horizontal'}`,
              <>{sum(other)}<mo>=</mo>{o.projectile ? <>{o.mass}{named('a', 'y')}</> : o.moving ? <>{o.mass}{named('a', '⊥')}</> : <mn>0</mn>}</>,
              o.projectile ? `horizontal a = ${o.s.ax.toFixed(2)},  vertical a = ${o.s.ay.toFixed(2)} m/s²` : undefined, blockColor(scene, o.id))}
            {friction && section(`${title}${rest ? 'Static' : 'Kinetic'} friction`,
              <>{term(`${o.id}:f`, named('f', o.sub))}<mo>{rest ? '≤' : '='}</mo>{named('μ', rest ? 's' : 'k')}{term(`${o.id}:N`, named('N', o.sub))}</>,
              rest ? `${size(friction).toFixed(2)} N ≤ ${(o.b.mus * size(normalForce)).toFixed(2)} N`
                : `f = ${o.b.muk} × ${size(normalForce).toFixed(2)} = ${size(friction).toFixed(2)} N`, blockColor(scene, o.id))}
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

/** the equations of one rotating body: Newton's law, τ = Iα, its contacts (rolling, friction, a moving face), strings and impacts */
export function RigidEquations({ scene, b, s, kicks, hl, setHl }: { scene: Scene; b: Rigid; s: RSample; kicks: RKick[] } & Highlight) {
  const round = isRound(b), R = b.size, I = inertia(b)
  const hinged = s.mode === 'hinged'
  const contacts = s.forces.filter(f => f.kind === 'normal')
  // one contact: written along and across it; several (a ladder, a disc against a wall), horizontally and vertically
  const onSurface = !hinged && contacts.length === 1 && Math.abs(s.angle) < 80 && ['rolling', 'slipping', 'sliding', 'static'].includes(s.mode)
  // resting on a block or wedge that can move: its face accelerates too
  const moving = !!s.other && scene.blocks.some(o => o.id === s.other)
  const t: Vec = onSurface ? { x: Math.cos(rad(s.angle)), y: Math.sin(rad(s.angle)) } : { x: 1, y: 0 }
  const n: Vec = onSurface ? { x: -Math.sin(rad(s.angle)), y: Math.cos(rad(s.angle)) } : { x: 0, y: 1 }
  const term = (key: string, body: ReactNode, color?: string) => (
    <mrow className={hl === `${b.id}:${key}` ? 't on' : 't'} style={hl === `${b.id}:${key}` ? undefined : { color }}
      onMouseEnter={() => setHl(`${b.id}:${key}`)} onMouseLeave={() => setHl(null)}>{body}</mrow>
  )
  type Item = { key: string; sign: number; body: ReactNode; color?: string }
  const sum = (items: Item[]) => items.length === 0 ? <mn>0</mn> : [...items].sort((x, y) => y.sign - x.sign).map((it, i) => (
    <Fragment key={it.key}>{(i > 0 || it.sign < 0) && <mo>{it.sign < 0 ? '−' : '+'}</mo>}{term(it.key, it.body, it.color)}</Fragment>
  ))
  const section = (title: string, children: ReactNode, note?: string) => (
    <section><h3>{title}</h3><math display="block">{children}</math>{note && <p className="num">{note}</p>}</section>
  )
  const symbol = (f: RAct) => bodySymbol(scene, b.id, f)
  const color = (f: RAct) => (f.kind === 'applied' || f.kind === 'torque' ? appliedColor(scene, f.key) : undefined)
  const body = (f: RAct, tail?: ReactNode) => {
    const [base, sub] = symbol(f)
    return <>{f.kind === 'gravity' ? <><mi>m</mi><mi>g</mi></> : named(base, sub)}{tail}</>
  }
  /** forces written along a direction, with the angle they make where it is not square on */
  const along = (dir: Vec): Item[] => s.forces.flatMap(f => {
    const size = Math.hypot(f.fx, f.fy), c = size > 1e-6 ? dot({ x: f.fx, y: f.fy }, dir) / size : 0
    if (f.kind === 'torque' || Math.abs(c) < 1e-4) return []
    const trig = near(Math.abs(c), 1) ? null
      : f.kind === 'gravity' && near(Math.abs(c), Math.sin(rad(s.angle))) ? <><mi>sin</mi><mi>θ</mi></>
      : f.kind === 'gravity' && near(Math.abs(c), Math.cos(rad(s.angle))) ? <><mi>cos</mi><mi>θ</mi></>
      : <><mi>cos</mi><mn>{Math.round((Math.acos(Math.abs(c)) * 180) / Math.PI)}°</mn></>
    return [{ key: f.key, sign: Math.sign(c), body: body(f, trig), color: color(f) }]
  })
  /** torques about the centre, or about the hinge for a hinged rod */
  const hingeAt = hinged ? s.forces.find(f => f.kind === 'hinge') : undefined
  const torqueOf = (f: RAct) => (hinged && hingeAt ? f.tq + (s.x - hingeAt.px) * f.fy - (s.y - hingeAt.py) * f.fx : f.tq)
  const torques: Item[] = s.forces.filter(f => f.kind !== 'hinge' && Math.abs(torqueOf(f)) > 1e-9).map(f => {
    const [base, sub] = symbol(f)
    const label = f.kind === 'torque' ? named('τ', sub) : f.kind === 'friction' && round ? <>{named('f', sub)}<mi>R</mi></>
      : named('τ', f.kind === 'gravity' ? 'g' : base + sub)
    return { key: f.key, sign: Math.sign(torqueOf(f)), body: label, color: color(f) }
  })
  const Ieff = hinged && hingeAt ? I + b.mass * ((s.x - hingeAt.px) ** 2 + (s.y - hingeAt.py) ** 2) : I
  const a = s.ax * t.x + s.ay * t.y
  const sizeOf = (key: string) => { const f = s.forces.find(f => f.key === key); return f ? Math.hypot(f.fx, f.fy) : 0 }
  const kineticT = 0.5 * b.mass * (s.vx ** 2 + s.vy ** 2), kineticR = 0.5 * I * s.w ** 2
  const k = round ? I / (b.mass * R * R) : 0
  const face = s.other ? bodySymbol(scene, b.id, { kind: 'normal', key: `N@${s.other}` })[1] : ''
  // strings wound on the rim, or tied to a rod away from its centre
  const wound = s.forces.filter(f => f.kind === 'tension' && Math.hypot(f.px - s.x, f.py - s.y) > 1e-6)

  return (
    <>
      {onSurface && section(`Newton’s second law, along the surface (${s.angle > 0 ? 'up the slope' : s.angle < 0 ? 'down the slope' : 'right'} +)`,
        <>{sum(along(t))}<mo>=</mo><mi>m</mi><mi>a</mi></>,
        `m = ${b.mass} kg,  g = ${G} m/s²${s.angle ? `,  θ = ${two(Math.abs(s.angle))}°` : ''}`)}
      {onSurface && section(moving ? `Normal to the face of ${face}, which accelerates` : 'Normal to the surface',
        <>{sum(along(n))}<mo>=</mo>{moving ? <><mi>m</mi>{named('a', '⊥')}</> : <mn>0</mn>}</>,
        moving ? `a⊥ = ${two(s.ax * n.x + s.ay * n.y)} m/s², the same as the face's: the disc neither leaves it nor sinks in` : undefined)}
      {!onSurface && !hinged && <>
        {section('Newton’s second law, horizontal (right +)', <>{sum(along({ x: 1, y: 0 }))}<mo>=</mo><mi>m</mi>{named('a', 'x')}</>)}
        {section('Newton’s second law, vertical (up +)', <>{sum(along({ x: 0, y: 1 }))}<mo>=</mo><mi>m</mi>{named('a', 'y')}</>,
          `m = ${b.mass} kg,  a = (${two(s.ax)}, ${two(s.ay)}) m/s²`)}
      </>}
      {section(`Torque about ${hinged ? 'the hinge' : 'the centre'} (counter-clockwise +)`,
        <>{sum(torques)}<mo>=</mo>{hinged ? named('I', 'p') : <mi>I</mi>}<mi>α</mi></>,
        `${hinged ? 'I_p = mL²/12 + md²' : round ? `I = ${k === 1 ? '' : `${Math.round(k * 100) / 100} `}mR²` : 'I = mL²/12'} = ${two(Ieff)} kg m²,  α = ${two(s.alpha)} rad/s²`)}
      {s.mode === 'rolling' && !moving && section('Rolling without slipping: the contact point is at rest',
        <><mi>a</mi><mo>=</mo><mi>α</mi><mi>R</mi></>, `|a| = ${two(Math.abs(a))} m/s²,  |α|R = ${two(Math.abs(s.alpha) * R)} m/s²`)}
      {s.mode === 'rolling' && moving && section(`Rolling on the moving face of ${face}: the contact point moves with it`,
        <>{named('a', 'rel')}<mo>=</mo><mi>α</mi><mi>R</mi></>,
        `a_rel = a − A along the face:  |a_rel| = ${two(Math.abs(s.aRel))} m/s²,  |α|R = ${two(Math.abs(s.alpha) * R)} m/s²`)}
      {s.mode === 'rolling' && section('Friction needed to keep rolling',
        <><mo>|</mo>{named('f', '')}<mo>|</mo><mo>≤</mo>{named('μ', 's')}<mi>N</mi></>,
        `μs needed ≥ |f|/N = ${Math.abs(s.f).toFixed(2)} / ${s.N.toFixed(2)} = ${two(s.N > 1e-9 ? Math.abs(s.f) / s.N : 0)}   (μs = ${b.mus})`)}
      {(s.mode === 'slipping' || s.mode === 'sliding') && section(s.mode === 'slipping' ? 'Slipping: kinetic friction' : 'Sliding: kinetic friction',
        <>{term('f', named('f', ''))}<mo>=</mo>{named('μ', 'k')}<mi>N</mi></>,
        `slip speed ${two(s.slip)} m/s;  f = ${b.muk} × ${s.N.toFixed(2)} = ${Math.abs(s.f).toFixed(2)} N`)}
      {contacts.length > 1 && section('Each contact pushes, never pulls',
        <>{contacts.map((f, i) => <Fragment key={f.key}>{i > 0 && <mo>,</mo>}{term(f.key, body(f))}<mo>≥</mo><mn>0</mn></Fragment>)}</>,
        `${contacts.map(f => `${symbol(f).join('_').replace(/_$/, '')} = ${two(Math.hypot(f.fx, f.fy))} N`).join(',  ')}: when one reaches 0 that contact is lost`)}
      {wound.map(f => {
        const r = { x: f.px - s.x, y: f.py - s.y }, u = { x: f.fx / (Math.hypot(f.fx, f.fy) || 1), y: f.fy / (Math.hypot(f.fx, f.fy) || 1) }
        const rim = dot({ x: s.vx - s.w * r.y, y: s.vy + s.w * r.x }, u)
        return <Fragment key={f.key}>{section(round ? 'String wound on the rim: its rim point moves with the string' : 'String tied along the rod: its point moves with the string',
          <>{named('v', 'string')}<mo>=</mo><mi>v</mi><mo>+</mo><mi>ω</mi><mi>r</mi></>,
          `along the string: v = ${two(dot({ x: s.vx, y: s.vy }, u))} m/s,  the point ${two(rim)} m/s,  r = ${two(Math.hypot(r.x, r.y))} m;  T = ${two(Math.hypot(f.fx, f.fy))} N`)}</Fragment>
      })}
      {hingeAt && section('Hinge reaction: m a_cm = ΣF + R',
        <>{named('R', 'x')}<mo>=</mo><mn>{two(hingeAt.fx)}</mn><mi>N</mi><mo>,</mo>{named('R', 'y')}<mo>=</mo><mn>{two(hingeAt.fy)}</mn><mi>N</mi></>)}
      {kicks.filter(h => h.id === b.id).map(h => (
        <section key={`${h.t}-${h.L}`}>
          <h3>{h.with ? `Impact with ${h.with === 'ground' ? 'the ground' : bodySymbol(scene, b.id, { kind: 'normal', key: `N@${h.with}` })[1]}` : 'Impulse'} at t = {h.t.toFixed(2)} s</h3>
          <math display="block"><mi>J</mi><mo>=</mo><mi>m</mi><mo>Δ</mo><mi>v</mi><mo>,</mo><mi>L</mi><mo>=</mo><mi>r</mi><mo>×</mo><mi>J</mi><mo>=</mo><mi>I</mi><mo>Δ</mo><mi>ω</mi></math>
          <p className="num">{`J = ${Math.hypot(h.J.x, h.J.y).toFixed(2)} N·s,  Δv = (${two(h.dv.x)}, ${two(h.dv.y)}) m/s\nL = ${two(h.L)} N·m·s,  Δω = ${two(h.dw)} rad/s${h.with ? `\nnormal: speed apart = e × speed together, e = ${scene.e};  friction: |J_f| ≤ μ J_N` : ''}`}</p>
        </section>
      ))}
      <section>
        <h3>Values now</h3>
        <p className="num">{[
          `speed = ${two(Math.hypot(s.vx, s.vy))} m/s,  ω = ${two(s.w)} rad/s`,
          `KE translational = ${two(kineticT)} J,  rotational = ${two(kineticR)} J`,
          ...(s.N > 1e-9 ? [`N = ${two(sizeOf('N'))} N,  f = ${two(Math.abs(s.f))} N`] : []),
        ].join('\n')}</p>
      </section>
    </>
  )
}
