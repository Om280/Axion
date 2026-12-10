import type { PointerEvent, Ref } from 'react'
import {
  baseOf, BH, centreAt, centroidOf, falls, fixedEnd, frameAngle, G, isWedge, knotAt, PULLEY_R, pointAt, rad, rimPoints, stringGeometry, wallNormal, wallPoint, wedgeHeight, worldForces,
  type Block, type Impact, type Pulley, type Rigid, type Sample, type Scene, type Surface, type Vec, type Wall,
} from './physics.ts'
import { attachAt, isRound, offsetPoint, pivotOf, refAngle, startPose, type RSample } from './rigid.ts'
import { appliedColor, blockColor, blockName, bodySymbol, colorOf, COLORS, symbolOf } from './symbols.ts'

export const W = 960, H = 640
const PPM = 80, OX = 40, OY = 540
const sx = (x: number) => OX + x * PPM
const sy = (y: number) => OY - y * PPM
const screen = (p: Vec) => ({ x: sx(p.x), y: sy(p.y) })
export const toWorld = (px: number, py: number) => ({ x: (px - OX) / PPM, y: (OY - py) / PPM })
// one scale for every force on a block
export const pxPerNewton = (b: Block) => Math.min(9, 150 / (b.mass * G))

type ArrowProps = { from: Vec; dx: number; dy: number; color: string; label: string; sub?: string; dash?: string; on?: boolean }
function Arrow({ from, dx, dy, color, label, sub, dash, on }: ArrowProps) {
  const len = Math.hypot(dx, dy)
  if (len < 3) return null
  const ux = dx / len, uy = dy / len
  const x2 = from.x + dx, y2 = from.y + dy
  const head = Math.min(11, len)
  const hx = x2 - ux * head, hy = y2 - uy * head
  return (
    <g className="arrow">
      <line x1={from.x} y1={from.y} x2={hx} y2={hy} stroke={color} strokeWidth={on ? 5 : 2} strokeDasharray={dash} />
      <path d={`M${x2} ${y2}L${hx - uy * 5} ${hy + ux * 5}L${hx + uy * 5} ${hy - ux * 5}Z`} fill={color} />
      <text x={x2 + ux * 16} y={y2 + uy * 16} fill={color} textAnchor="middle" dominantBaseline="middle">
        {label}{sub && <tspan baselineShift="sub" fontSize="12">{sub}</tspan>}
      </text>
    </g>
  )
}

function SurfaceShape({ s, selected, onDown }: { s: Surface; selected: boolean; onDown?: (e: PointerEvent) => void }) {
  const a = screen(s)
  const b = screen(pointAt(s, s.len))
  const low = s.angle >= 0 ? a : b
  const high = s.angle >= 0 ? b : a
  const r = 56, dir = s.angle >= 0 ? 1 : -1
  const t = rad(Math.abs(s.angle))
  return (
    <g className="grab" data-sel={selected || undefined} onPointerDown={onDown}>
      {s.angle !== 0 && <>
        <path d={`M${low.x} ${low.y}L${high.x} ${high.y}V${low.y}Z`} fill="#1E2024" stroke="#5F5D58" />
        <path d={`M${low.x + dir * r} ${low.y}A${r} ${r} 0 0 ${dir > 0 ? 0 : 1} ${low.x + dir * r * Math.cos(t)} ${low.y - r * Math.sin(t)}`} fill="none" stroke="#9A978F" />
        <text className="angle" x={low.x + dir * (r + 12)} y={low.y - 10} textAnchor={dir > 0 ? 'start' : 'end'}>θ = {Math.abs(s.angle)}°</text>
      </>}
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={selected ? '#A9C7F5' : '#EDEAE3'} strokeWidth={selected ? 3 : 1.5} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={16} />
    </g>
  )
}

/** a fixed wall or ceiling: a line with a thin hatch on its solid side, as in an engineering drawing */
function WallShape({ w, selected, onDown }: { w: Wall; selected: boolean; onDown?: (e: PointerEvent) => void }) {
  const n = wallNormal(w), t = { x: Math.cos(rad(w.angle)), y: Math.sin(rad(w.angle)) }
  const a = screen(w), b = screen(wallPoint(w, w.len))
  const ticks = Array.from({ length: Math.floor(w.len / 0.2) + 1 }, (_, i) => {
    const p = wallPoint(w, i * 0.2)
    const from = screen(p), to = screen({ x: p.x - n.x * 0.22 - t.x * 0.22, y: p.y - n.y * 0.22 - t.y * 0.22 })
    return `M${from.x} ${from.y}L${to.x} ${to.y}`
  }).join('')
  return (
    <g className="grab wall" data-sel={selected || undefined} onPointerDown={onDown}>
      <path d={ticks} fill="none" stroke="#8A877F" strokeWidth={1} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={selected ? '#A9C7F5' : '#EDEAE3'} strokeWidth={selected ? 3 : 2} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="transparent" strokeWidth={18} />
    </g>
  )
}

/** the mark where a spring or string is fixed */
const Anchor = ({ at }: { at: Vec }) => <rect className="anchor" x={at.x - 4} y={at.y - 4} width={8} height={8} />

function Wheel({ p, selected, onDown }: { p: Pulley; selected: boolean; onDown?: (e: PointerEvent) => void }) {
  const c = screen(p)
  return (
    <g className="grab" data-sel={selected || undefined} onPointerDown={onDown}>
      <circle cx={c.x} cy={c.y} r={PULLEY_R * PPM} className={selected ? 'block on' : 'block'} />
      <circle cx={c.x} cy={c.y} r={4} fill="#EDEAE3" />
    </g>
  )
}

/** a spring or string being tied: from block `a` to where the pointer would tie it, with what it would snap to */
export type Tie = { a: string; kind: 'string' | 'spring'; to: Vec; block?: string; spring?: string; fixed?: boolean }
export type Ghost = { block?: Block; surface?: Surface; pulley?: Pulley; body?: Rigid; wall?: Wall }
type Props = {
  scene: Scene
  poses: Record<string, Sample>
  selected: string | null
  /** blocks whose free-body diagrams are shown */
  group: string[]
  ghost: Ghost | null
  tie?: Tie | null
  svgRef: Ref<SVGSVGElement>
  hl: string | null
  onBlockDown: (e: PointerEvent, b: Block) => void
  /** where each rotating body is now */
  bposes: Record<string, RSample>
  onBodyDown: (e: PointerEvent, b: Rigid) => void
  onSurfaceDown: (e: PointerEvent, s: Surface) => void
  onWallDown: (e: PointerEvent, w: Wall) => void
  onPulleyDown: (e: PointerEvent, p: Pulley) => void
  onStringDown: (e: PointerEvent, id: string) => void
  onForceDown: (e: PointerEvent, blockId: string, forceId: string, centre: Vec) => void
  onSpringDown: (e: PointerEvent, id: string) => void
  onEmptyDown: (e: PointerEvent) => void
  /** the part of the world on screen */
  view: { x: number; y: number; w: number }
  impacts: Impact[]
  t: number
}

/** a curved arrow about a point: counter-clockwise when ccw */
function Curl({ at, r, ccw, color, label, on }: { at: Vec; r: number; ccw: boolean; color: string; label: string; on?: boolean }) {
  const [a1, a2] = [0.35, 2.4]
  const pt = (a: number) => ({ x: at.x + r * Math.cos(a), y: at.y - r * Math.sin(a) })
  const [from, to] = ccw ? [pt(a1), pt(a2)] : [pt(a2), pt(a1)]
  // the head points along the motion at the end of the arc
  const a = ccw ? a2 : a1, dir = ccw ? 1 : -1
  const tx = -Math.sin(a) * dir, ty = -Math.cos(a) * dir
  const m = pt((a1 + a2) / 2)
  return (
    <g className="arrow">
      <path d={`M${from.x} ${from.y}A${r} ${r} 0 0 ${ccw ? 0 : 1} ${to.x} ${to.y}`} fill="none" stroke={color} strokeWidth={on ? 5 : 2} />
      <path d={`M${to.x + tx * 9} ${to.y + ty * 9}L${to.x - ty * 5} ${to.y + tx * 5}L${to.x + ty * 5} ${to.y - tx * 5}Z`} fill={color} />
      <text x={m.x} y={m.y - 8} fill={color} textAnchor="middle">{label}</text>
    </g>
  )
}

/** a disc, ring, sphere or rod, drawn at the pose p; a spoke shows its spin, a marker the point of contact */
function BodyShape({ scene, b, p, selected, onDown }: { scene: Scene; b: Rigid; p: Pick<RSample, 'x' | 'y' | 'th' | 'contact'>; selected: boolean; onDown?: (e: PointerEvent) => void }) {
  const c = screen(p)
  const cls = selected ? 'block on' : 'block'
  const pivot = pivotOf(scene, b)
  const hinge = pivot && screen(pivot)
  return (
    <g className="grab" data-sel={selected || undefined} onPointerDown={onDown}>
      {isRound(b) ? (() => {
        const r = b.size * PPM
        const rim = { x: c.x + r * Math.cos(p.th), y: c.y - r * Math.sin(p.th) }
        return <>
          <circle cx={c.x} cy={c.y} r={r} fill="transparent" />
          <circle cx={c.x} cy={c.y} r={b.shape === 'ring' ? r - 2.5 : r} className={cls} style={b.shape === 'ring' ? { fill: 'none', strokeWidth: 5 } : undefined} />
          <line x1={b.shape === 'disc' ? 2 * c.x - rim.x : c.x} y1={b.shape === 'disc' ? 2 * c.y - rim.y : c.y} x2={rim.x} y2={rim.y} stroke="#EDEAE3" strokeWidth={2} />
          <circle cx={rim.x} cy={rim.y} r={3.5} fill="#EDEAE3" />
          {b.shape === 'sphere' && <circle cx={c.x} cy={c.y} r={3} fill="#EDEAE3" />}
        </>
      })() : <>
        <rect className={cls} x={c.x - (b.size / 2) * PPM} y={c.y - 6} width={b.size * PPM} height={12} transform={`rotate(${(-p.th * 180) / Math.PI} ${c.x} ${c.y})`} />
        <circle cx={c.x + (b.size / 2) * PPM * Math.cos(p.th)} cy={c.y - (b.size / 2) * PPM * Math.sin(p.th)} r={3} fill="#EDEAE3" />
      </>}
      {hinge && <><circle cx={hinge.x} cy={hinge.y} r={8} className="block" /><circle cx={hinge.x} cy={hinge.y} r={2.5} fill="#EDEAE3" /></>}
      {p.contact && <>
        <circle cx={screen(p.contact).x} cy={screen(p.contact).y} r={4.5} fill="#A9C7F5" />
        <text className="name" x={screen(p.contact).x + 8} y={screen(p.contact).y + 16}>contact</text>
      </>}
    </g>
  )
}

/** zigzag between two screen points */
function coil(a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len, ny = dx / len
  const turns = 16
  const point = (f: number, side: number) => `${a.x + dx * f + nx * side} ${a.y + dy * f + ny * side}`
  const middle = Array.from({ length: turns }, (_, i) => `L${point(0.15 + (0.7 * (i + 0.5)) / turns, i % 2 ? -9 : 9)}`)
  return `M${point(0, 0)}L${point(0.15, 0)}${middle.join('')}L${point(0.85, 0)}L${point(1, 0)}`
}

export default function Canvas(props: Props) {
  const { scene, poses, selected, group, ghost, svgRef, hl } = props
  const centre = (id: string) => centreAt(poses[id], poses[id].angle)
  /** the middle of a block or a rotating body */
  const middle = (id: string): Vec => (poses[id] ? centre(id) : props.bposes[id])
  /** where a string or spring holds: a block's middle, or its point d on a body, towards `to` */
  const holdAt = (id: string, d: number, to: Vec): Vec => {
    const body = scene.bodies?.find(b => b.id === id)
    return body ? attachAt(body, props.bposes[id], d, to) : centre(id)
  }
  /** where a block is labelled and its arrows start: a wedge's centroid, otherwise its middle */
  const drawAt = (id: string) => centroidOf(scene.blocks.find(b => b.id === id)!, poses[id], poses[id].angle)
  const rect = (c: Vec, angle: number, width: number, cls: string, b?: Block) => {
    const p = screen(c)
    if (b && isWedge(b)) {
      // a triangle on its base: the base point is half a block height below c
      const base = { x: c.x + Math.sin(rad(angle)) * (BH / 2), y: c.y - Math.cos(rad(angle)) * (BH / 2) }
      const h = wedgeHeight(b), apex = b.wedge! > 0 ? width / 2 : -width / 2
      const pt = (lx: number, ly: number) => screen({ x: base.x + Math.cos(rad(angle)) * lx - Math.sin(rad(angle)) * ly, y: base.y + Math.sin(rad(angle)) * lx + Math.cos(rad(angle)) * ly })
      const [p1, p2, p3] = [pt(-width / 2, 0), pt(width / 2, 0), pt(apex, h)]
      return <path className={cls} d={`M${p1.x} ${p1.y}L${p2.x} ${p2.y}L${p3.x} ${p3.y}Z`} />
    }
    return <rect className={cls} x={p.x - (width / 2) * PPM} y={p.y - (BH / 2) * PPM} width={width * PPM} height={BH * PPM} transform={`rotate(${-angle} ${p.x} ${p.y})`} />
  }

  const fbd = (id: string) => {
    const b = scene.blocks.find(b => b.id === id)!
    const p = poses[id]
    const angle = p.angle
    const c = screen(drawAt(id))
    const k = pxPerNewton(b)
    const vec = (mag: number, deg: number) => ({ dx: mag * k * Math.cos(rad(deg)), dy: -mag * k * Math.sin(rad(deg)) })
    const main = id === selected
    const weight = b.mass * G
    // velocity and acceleration are drawn above the block, apart from the forces
    const above = { x: c.x - Math.sin(rad(angle)) * 80 + Math.cos(rad(angle)) * 70, y: c.y - Math.cos(rad(angle)) * 80 - Math.sin(rad(angle)) * 70 }
    const motion = (x: number, y: number, scale: number) => {
      const m = Math.hypot(x, y)
      const px = m > 0.05 ? Math.min(m * scale, 120) / m : 0
      return { dx: x * px, dy: -y * px }
    }
    const components = main && angle !== 0
    const lit = (key: string) => hl === `${id}:${key}`
    // applied forces start side by side, so ones pointing the same way do not hide each other
    const applied = p.forces.filter(f => f.kind === 'applied')
    const origin = (f: (typeof applied)[number]) => {
      const size = Math.hypot(f.fx, f.fy) || 1
      const off = (applied.indexOf(f) + 1) * 11
      return { x: c.x - (Math.abs(f.fy) / size) * off, y: c.y - (Math.abs(f.fx) / size) * off }
    }
    return (
      <g key={id}>
        {components && <>
          <Arrow from={c} {...vec(weight * Math.abs(Math.sin(rad(angle))), angle > 0 ? angle + 180 : angle)} color={COLORS.force} dash="5 5" label="mg sin θ" on={lit('gs')} />
          <Arrow from={c} {...vec(weight * Math.cos(rad(angle)), angle - 90)} color={COLORS.force} dash="5 5" label="mg cos θ" on={lit('gc')} />
        </>}
        {p.forces.map(f => {
          const [label, sub] = symbolOf(scene, id, f)
          // friction acts at the contact face: the bottom, or the top for a block resting on this one
          const face = f.key.startsWith('f:') ? { x: 2 * screen(centre(id)).x - screen(p).x, y: 2 * screen(centre(id)).y - screen(p).y } : screen(p)
          const from = f.kind === 'friction' ? face : f.kind === 'applied' ? origin(f) : c
          const on = lit(f.key) || (f.kind === 'gravity' && !components && (lit('gs') || lit('gc')))
          return <Arrow key={f.key} from={from} dx={f.fx * k} dy={-f.fy * k} color={colorOf(scene, f)} label={label} sub={sub} on={on} />
        })}
        {main && applied.map(f => {
          const from = origin(f)
          return <circle key={f.key} className="handle" cx={from.x + f.fx * k} cy={from.y - f.fy * k} r={6} onPointerDown={e => props.onForceDown(e, id, f.key, from)} />
        })}
        {main && <>
          <Arrow from={above} {...motion(p.vx, p.vy, 30)} color={COLORS.v} label="v" />
          <Arrow from={{ x: above.x, y: above.y - 18 }} {...motion(p.ax, p.ay, 40)} color={COLORS.a} label="a" dash="10 3 2 3" />
        </>}
      </g>
    )
  }

  return (
    <svg ref={svgRef} viewBox={`${props.view.x} ${props.view.y} ${props.view.w} ${(props.view.w * H) / W}`} className="canvas" onPointerDown={props.onEmptyDown} role="img" aria-label="Physics workspace">
      <defs>
        <pattern id="grid" width={PPM / 2} height={PPM / 2} patternUnits="userSpaceOnUse" x={OX} y={OY}>
          <path d={`M${PPM / 2} 0H0V${PPM / 2}`} fill="none" stroke="#222428" />
        </pattern>
      </defs>
      <rect className="paper" x={-8000} y={-8000} width={16000} height={16000} fill="url(#grid)" />
      <line x1={-8000} x2={8000} y1={OY} y2={OY} stroke="#5F5D58" />
      <text className="axis" x={W - 8} y={OY + 18} textAnchor="end">ground · 1 square = 0.5 m</text>
      {scene.surfaces.map(s => <SurfaceShape key={s.id} s={s} selected={selected === s.id} onDown={e => props.onSurfaceDown(e, s)} />)}
      {(scene.walls ?? []).map(w => <WallShape key={w.id} w={w} selected={selected === w.id} onDown={e => props.onWallDown(e, w)} />)}
      {scene.pulleys.map(p => <Wheel key={p.id} p={p} selected={selected === p.id} onDown={e => props.onPulleyDown(e, p)} />)}
      {scene.strings.map(l => {
        const over = scene.pulleys.find(p => p.id === l.over)
        const b = l.b ? middle(l.b) : fixedEnd(l)
        const a = holdAt(l.a, l.d ?? 0, over ? rimPoints(over, middle(l.a), b)[0] : b)
        const g = stringGeometry(scene, l, a, b)
        const [A, B, pa, pb] = [a, b, g.pa, g.pb].map(screen)
        let d = `M${A.x} ${A.y}L${B.x} ${B.y}`
        let wheel: { x: number; y: number } | null = null
        if (over) {
          // the arc runs over the top of the wheel from the left-hand side
          const turn = (q: Vec) => Math.atan2(over.x - q.x, over.y - q.y)
          const [left, right] = turn(a) >= turn(b) ? [pa, pb] : [pb, pa]
          const r = PULLEY_R * PPM
          d = `M${A.x} ${A.y}L${pa.x} ${pa.y}M${B.x} ${B.y}L${pb.x} ${pb.y}M${left.x} ${left.y}A${r} ${r} 0 0 1 ${right.x} ${right.y}`
          if (falls(l) === 2) {
            // movable pulley above block a: one length to the fixed wheel, the other up to a ceiling hook
            const m = 0.2 * PPM, c = screen({ x: a.x, y: a.y + BH / 2 + 0.35 })
            wheel = c
            d = `M${A.x} ${A.y}L${c.x} ${c.y}M${c.x - m} ${c.y}A${m} ${m} 0 0 0 ${c.x + m} ${c.y}L${pa.x} ${pa.y}`
              + `M${c.x - m} ${c.y}L${c.x - m} ${pa.y}M${c.x - m - 10} ${pa.y}L${c.x - m + 10} ${pa.y}`
              + `M${B.x} ${B.y}L${pb.x} ${pb.y}M${left.x} ${left.y}A${r} ${r} 0 0 1 ${right.x} ${right.y}`
          }
        }
        return (
          <g key={l.id} className="grab" data-sel={selected === l.id || undefined} onPointerDown={e => props.onStringDown(e, l.id)}>
            <path d={d} fill="none" stroke={selected === l.id ? '#A9C7F5' : '#CFCABF'} strokeWidth={selected === l.id ? 3 : 1.5} />
            <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
            {!l.b && <Anchor at={screen(fixedEnd(l))} />}
            {wheel && <><circle cx={wheel.x} cy={wheel.y} r={0.2 * PPM} className="block" /><circle cx={wheel.x} cy={wheel.y} r={2} fill="#CFCABF" /></>}
          </g>
        )
      })}
      {scene.springs.map(k => {
        const B = k.b ? middle(k.b) : k, A = holdAt(k.a, k.d ?? 0, B)
        // two springs in series: a coil each side of the massless knot
        const knot = k.series ? knotAt(k, A, B) : null
        const d = knot ? coil(screen(A), screen(knot)) + coil(screen(knot), screen(B)) : coil(screen(A), screen(B))
        return (
          <g key={k.id} className="grab" data-sel={selected === k.id || undefined} onPointerDown={e => props.onSpringDown(e, k.id)}>
            <path d={d} fill="none" stroke={selected === k.id ? '#A9C7F5' : '#CFCABF'} strokeWidth={selected === k.id ? 3 : 1.5} />
            <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
            {!k.b && <Anchor at={screen(k)} />}
            {knot && <circle cx={screen(knot).x} cy={screen(knot).y} r={4} fill="#EDEAE3" />}
          </g>
        )
      })}
      {scene.blocks.map(b => {
        const c = screen(drawAt(b.id))
        return (
          <g key={b.id} className={blockColor(scene, b.id) ? 'grab tinted' : 'grab'} style={{ color: blockColor(scene, b.id) }} data-sel={selected === b.id || undefined} onPointerDown={e => props.onBlockDown(e, b)}>
            {rect(centre(b.id), poses[b.id].angle, b.w, selected === b.id ? 'block on' : 'block', b)}
            {scene.blocks.length > 1 && <text className="name" x={isWedge(b) ? c.x - 5 : c.x - (b.w / 2) * PPM + 12} y={isWedge(b) ? c.y + 4 : screen(centre(b.id)).y - 8}>{blockName(scene, b.id)}</text>}
          </g>
        )
      })}
      {group.map(fbd)}
      {(scene.bodies ?? []).map(b => {
        const p = props.bposes[b.id]
        return <BodyShape key={b.id} scene={scene} b={b} p={p} selected={selected === b.id} onDown={e => props.onBodyDown(e, b)} />
      })}
      {(scene.bodies ?? []).filter(b => b.id === selected).map(b => {
        const p = props.bposes[b.id], c = screen(p), k = Math.min(9, 150 / (b.mass * G))
        const lit = (key: string) => hl === `${b.id}:${key}`
        const motion = (x: number, y: number, scale: number) => {
          const m = Math.hypot(x, y)
          const q = m > 0.05 ? Math.min(m * scale, 120) / m : 0
          return { dx: x * q, dy: -y * q }
        }
        const top = c.y - (isRound(b) ? b.size * PPM : 20) - 40
        return (
          <g key={b.id}>
            {p.forces.map(f => {
              const [text, sub] = bodySymbol(scene, b.id, f)
              const from = screen({ x: f.px, y: f.py })
              if (f.kind === 'torque') return <Curl key={f.key} at={c} r={(isRound(b) ? b.size * PPM : 40) + 16} ccw={b.forces.find(x => x.id === f.key)!.mag > 0} color={appliedColor(scene, f.key)} label="τ" on={lit(f.key)} />
              return <Arrow key={f.key} from={from} dx={f.fx * k} dy={-f.fy * k} color={f.kind === 'applied' ? appliedColor(scene, f.key) : f.kind === 'spring' ? '#CFCABF' : COLORS.force} label={text} sub={sub} on={lit(f.key)} />
            })}
            <Arrow from={{ x: c.x, y: top }} {...motion(p.vx, p.vy, 30)} color={COLORS.v} label="v" />
            <Arrow from={{ x: c.x, y: top - 18 }} {...motion(p.ax, p.ay, 40)} color={COLORS.a} label="a" dash="10 3 2 3" />
            {Math.abs(p.w) > 0.01 && <Curl at={c} r={(isRound(b) ? b.size * PPM : 40) + 30} ccw={p.w > 0} color={COLORS.v} label="ω" />}
          </g>
        )
      })}
      {/* an impulse on a rotating body lingers briefly at the point it hits */}
      {(scene.bodies ?? []).flatMap(b => b.forces
        .filter(f => f.kind === 'force' && f.at !== null && f.mag > 0 && (props.t === 0 ? selected === b.id : props.t >= f.at && props.t < f.at + 0.4))
        .map(f => {
          const p = props.bposes[b.id], ref = refAngle(scene, b)
          const at = screen(offsetPoint(b, ref, p, p.th, f.d))
          const len = Math.min(140, 30 + f.mag * 6), a = rad(f.angle + ref)
          const [text, sub] = symbolOf(scene, b.id, { kind: 'applied', key: f.id })
          return <Arrow key={f.id} from={{ x: at.x - len * Math.cos(a), y: at.y + len * Math.sin(a) }} dx={len * Math.cos(a)} dy={-len * Math.sin(a)} color={appliedColor(scene, f.id)} dash="2 4" label={text} sub={sub} />
        }))}
      {/* an impulse is instantaneous, so its arrow lingers briefly to be seen */}
      {scene.blocks.flatMap(b => worldForces(scene, b)
        .filter(f => f.at !== null && f.mag > 0 && (props.t === 0 ? selected === b.id : props.t >= f.at && props.t < f.at + 0.4))
        .map(f => {
          const [label, sub] = symbolOf(scene, b.id, { kind: 'applied', key: f.id })
          const c = screen(drawAt(b.id))
          const len = Math.min(140, 30 + f.mag * 6)
          const dx = len * Math.cos(rad(f.angle)), dy = -len * Math.sin(rad(f.angle))
          return <Arrow key={f.id} from={{ x: c.x - dx, y: c.y - dy }} dx={dx} dy={dy} color={appliedColor(scene, f.id)} dash="2 4" label={label} sub={sub} />
        }))}
      {props.tie && (() => {
        const { tie } = props
        const from = middle(tie.a), at = screen(tie.to), hit = tie.block ? screen(middle(tie.block)) : null
        const d = tie.kind === 'spring' ? coil(screen(from), at) : `M${screen(from).x} ${screen(from).y}L${at.x} ${at.y}`
        return (
          <g className="tie">
            <path d={d} />
            {hit && <circle cx={hit.x} cy={hit.y} r={Math.max((scene.blocks.find(b => b.id === tie.block)?.w ?? 0) / 2, scene.bodies?.find(b => b.id === tie.block)?.size ?? 0, 0.4) * PPM + 8} />}
            {tie.fixed && <rect x={at.x - 8} y={at.y - 8} width={16} height={16} />}
            {tie.spring && (() => {
              const k = scene.springs.find(k => k.id === tie.spring)!
              return <path d={`M${screen(middle(k.a)).x} ${screen(middle(k.a)).y}L${screen(k.b ? middle(k.b) : k).x} ${screen(k.b ? middle(k.b) : k).y}`} className="hit" />
            })()}
          </g>
        )
      })()}
      {ghost?.surface && <g className="ghost"><SurfaceShape s={ghost.surface} selected /></g>}
      {ghost?.body && (() => {
        const q = startPose(scene, ghost.body)
        return <g className="ghost"><BodyShape scene={scene} b={ghost.body} p={{ ...q, contact: null }} selected /></g>
      })()}
      {ghost?.wall && <g className="ghost"><WallShape w={ghost.wall} selected /></g>}
      {ghost?.pulley && <g className="ghost"><Wheel p={ghost.pulley} selected /></g>}
      {ghost?.block && (() => {
        const b = ghost.block
        const angle = frameAngle(scene, b)
        const base = baseOf(scene, b)
        // a short guide shows what the block will snap onto
        const guide = b.surf || b.on ? [-1, 1].map(side => screen({ x: base.x + side * Math.cos(rad(angle)), y: base.y + side * Math.sin(rad(angle)) })) : null
        return (
          <g className="ghost">
            {guide && <line x1={guide[0].x} y1={guide[0].y} x2={guide[1].x} y2={guide[1].y} stroke="#A9C7F5" strokeWidth={3} />}
            {rect(centreAt(base, angle), angle, b.w, 'block on', b)}
          </g>
        )
      })()}
    </svg>
  )
}
