// Constraint equations of the selected system, as lines of the Maths markup (see Maths in Lab.tsx):
// a string of fixed length, a pulley that moves, a block that has to stay on a moving wedge.
import { centreAt, directionName, dot, falls, fixedEnd, rad, springEq, stringGeometry, type Sample, type Scene, type Vec } from './physics.ts'
import { blockName } from './symbols.ts'

export type Line = [title: string, math: string, note?: string]

/**
 * `ids` are the blocks of the system. With `numbers` the lines carry the values at the pose shown;
 * without, they stay symbolic (used while quantities are treated as variables).
 */
export function constraintLines(scene: Scene, ids: string[], poses: Record<string, Sample>, numbers = true): Line[] {
  const name = (id: string) => (scene.blocks.length > 1 ? blockName(scene, id) : '')
  const sub = (base: string, id: string, extra = '') => (name(id) || extra ? `${base}_{${name(id)}${extra}}` : base)
  const centre = (id: string) => centreAt(poses[id], poses[id].angle)
  const acc = (id: string): Vec => ({ x: poses[id].ax, y: poses[id].ay })
  const f2 = (v: number) => (Math.abs(v) < 5e-3 ? 0 : v).toFixed(2)
  const out: Line[] = []
  let unknowns = 0

  // a string ending on a rotating body is written with that body's equations
  const strings = scene.strings.filter(l => (ids.includes(l.a) || (l.b !== null && ids.includes(l.b))) && poses[l.a] && (l.b === null || poses[l.b]))
  strings.forEach(l => {
    const label = scene.strings.length > 1 ? ` ${scene.strings.findIndex(x => x.id === l.id) + 1}` : ''
    const g = stringGeometry(scene, l, centre(l.a), l.b ? centre(l.b) : fixedEnd(l))
    unknowns++
    if (l.b === null) {
      out.push([`String${label} to a fixed point: the length cannot change`,
        'ℓ = L , v_{∥} = 0 , a_{∥} = [v_{⊥}^2|ℓ]',
        `∥ is along the string, ⊥ across it. A block at rest has no acceleration along its string${numbers ? `: a∥ = ${f2(dot(acc(l.a), g.ua))} m/s²` : ''}.`])
      return
    }
    const [A, B] = [name(l.a), name(l.b)]
    if (!l.over) {
      out.push([`String${label}: the length cannot change`, `${sub('a', l.a, '∥')} = ${sub('a', l.b, '∥')}`,
        `Components along the string are equal (∥ is along it); the blocks pull no closer or further apart.`])
      return
    }
    const n = falls(l)
    const away = `a${A && `_${A}`} is positive ${directionName(g.ua, 1)}, a${B && `_${B}`} ${directionName(g.ub, 1)}: away from the pulley`
    if (n === 2) {
      out.push([`Movable pulley${label}: two lengths hold block ${A || 'A'}`,
        `2 ℓ_{${A || 'A'}} + ℓ_{${B || 'B'}} = L , 2 ${sub('v', l.a)} + ${sub('v', l.b)} = 0 , 2 ${sub('a', l.a)} + ${sub('a', l.b)} = 0`,
        `${away}. So ${sub('a', l.b)} = −2 ${sub('a', l.a)}: the free end moves twice as far as the pulley.${numbers ? ` (${f2(Math.abs(dot(acc(l.b), g.ub)))} and ${f2(Math.abs(dot(acc(l.a), g.ua)))} m/s²)` : ''}`])
    } else {
      out.push([`Fixed pulley${label}: the string length cannot change`,
        `ℓ_{${A || 'A'}} + ℓ_{${B || 'B'}} = L , ${sub('v', l.a)} + ${sub('v', l.b)} = 0 , ${sub('a', l.a)} = − ${sub('a', l.b)}`,
        `${away}. One goes out as the other comes in.`])
    }
  })

  // a block on a movable wedge: it keeps touching the face, so its acceleration normal to the face is the wedge's
  for (const b of scene.blocks.filter(b => b.on && ids.includes(b.id))) {
    const wedge = scene.blocks.find(o => o.id === b.on)
    if (!wedge || wedge.wedge === undefined) continue
    unknowns++
    const th = rad(wedge.wedge)
    const t: Vec = { x: Math.cos(th), y: Math.sin(th) }, nrm: Vec = { x: -Math.sin(th), y: Math.cos(th) }
    const rel = { x: poses[b.id].ax - poses[wedge.id].ax, y: poses[b.id].ay - poses[wedge.id].ay }
    out.push([`Block ${name(b.id) || ''} on the movable wedge: contact constraint`,
      `${sub('a', b.id, '⊥')} = ${sub('a', wedge.id, '⊥')} , ${sub('a', b.id, 'x')} = ${sub('a', wedge.id, 'x')} + a_{rel} cos θ , ${sub('a', b.id, 'y')} = a_{rel} sin θ`,
      `⊥ is normal to the face and a_rel is the block's acceleration along it (θ = ${wedge.wedge}°, positive up the face). The block cannot sink into the wedge or leave it.${numbers
        ? ` a_rel = ${f2(dot(rel, t))} m/s², ${sub('a', b.id).replace(/[{}]/g, '')}⊥ − ${sub('a', wedge.id).replace(/[{}]/g, '')}⊥ = ${f2(dot(rel, nrm))} m/s²`
        : ''}`])
  }

  // two springs in series share one tension, and their extensions add
  scene.springs.filter(k => k.series && ids.includes(k.a)).forEach(k => {
    const e = springEq(k)
    out.push([`Springs in series${scene.springs.length > 1 ? ` ${scene.springs.findIndex(x => x.id === k.id) + 1}` : ''}: one tension`,
      'T_1 = T_2 = T , x = x_1 + x_2 , [1|k_{eq}] = [1|k_1] + [1|k_2]',
      `The knot between them is massless, so the same T pulls both. k₁ = ${k.k} and k₂ = ${k.series!.k} N/m give k_eq = ${e.k.toFixed(2)} N/m and a natural length ${e.L0.toFixed(2)} m.`])
  })

  if (unknowns) {
    const bodies = ids.length
    out.push([`What the constraints do`, '',
      `${unknowns} constraint${unknowns > 1 ? 's' : ''} link${unknowns > 1 ? '' : 's'} the accelerations of ${bodies} block${bodies > 1 ? 's' : ''}. Each removes one unknown, so Newton's laws plus the constraints give as many equations as unknowns (accelerations and tensions or contact forces).`])
  }
  return out
}
