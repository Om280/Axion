// Names and colours shared by the canvas, the equations and the property panel.
import { falls, wheelMass, type Acting, type Scene } from './physics.ts'

export const COLORS = { force: '#F2937A', v: '#7FD1AE', a: '#E8C468', drive: '#C9A889' }
// violet, pink and the UI blue stay free; beyond three the subscripts tell forces apart
const APPLIED = ['#5FD3E3', '#C3DB62', '#2FB3A3']

export const blockName = (scene: Scene, id: string) => {
  const i = scene.blocks.findIndex(b => b.id === id)
  return scene.numbered ? String(i + 1) : String.fromCharCode(65 + (i % 26))
}

// hues no force, velocity or acceleration arrow uses
const BLOCKS = ['#B39DEB', '#E79BC0', '#9DBF8E', '#C7B07A', '#8D9AE6', '#D58BE0']
/** one colour per block once there is more than one to tell apart */
export const blockColor = (scene: Scene, id: string) =>
  scene.blocks.length > 1 ? BLOCKS[scene.blocks.findIndex(b => b.id === id) % BLOCKS.length] : undefined

/** a rotating body's name: Disc, Ring, Sphere or Rod, numbered when there are several of a kind */
export const bodyName = (scene: Scene, id: string) => {
  const all = scene.bodies ?? []
  const b = all.find(o => o.id === id)
  if (!b) return ''
  const same = all.filter(o => o.shape === b.shape)
  const name = b.shape[0].toUpperCase() + b.shape.slice(1)
  return same.length > 1 ? `${name} ${same.indexOf(b) + 1}` : name
}

const appliedIds = (scene: Scene) => [...scene.blocks.flatMap(b => b.forces.map(f => f.id)), ...(scene.bodies ?? []).flatMap(b => b.forces.map(f => f.id))]

export const appliedColor = (scene: Scene, forceId: string) => APPLIED[appliedIds(scene).indexOf(forceId) % APPLIED.length]

export const colorOf = (scene: Scene, f: Acting) =>
  f.kind === 'applied' ? appliedColor(scene, f.key) : f.kind === 'drive' ? COLORS.drive : f.kind === 'spring' ? '#CFCABF' : COLORS.force

/** a block's mass as base_subscript, e.g. m, m_A or m_1 */
export const massSymbol = (scene: Scene, id: string) => (scene.blocks.length > 1 ? `m_${blockName(scene, id)}` : 'm')

/** [symbol, subscript] for a force acting on a block */
export function symbolOf(scene: Scene, blockId: string, f: { kind: Acting['kind']; key: string }): [string, string] {
  const own = scene.blocks.length > 1 ? blockName(scene, blockId) : ''
  switch (f.kind) {
    case 'gravity': return ['mg', own]
    // a reaction from the block on top carries that block's symbol: an action-reaction pair
    case 'normal': return ['N', f.key.startsWith('N:') ? blockName(scene, f.key.slice(2)) : own]
    case 'friction': return ['f', f.key.startsWith('f:') ? blockName(scene, f.key.slice(2)) : own]
    case 'spring': return ['F', scene.springs.length > 1 ? `s${scene.springs.findIndex(k => k.id === f.key) + 1}` : 's']
    case 'drive': return ['F', `req${own}`]
    // a rotating body pressing on the block is named by its own name
    case 'contact': return scene.bodies?.some(b => b.id === f.key) ? ['R', bodyName(scene, f.key)] : ['R', [blockName(scene, blockId), blockName(scene, f.key)].sort().join('')]
    case 'tension': {
      const link = scene.strings.find(l => l.id === f.key)
      const index = scene.strings.length > 1 ? String(scene.strings.findIndex(l => l.id === f.key) + 1) : ''
      // a movable pulley puts two lengths of the same string on its block
      if (link && falls(link) === 2 && link.a === blockId) return ['2T', index]
      // a wheel with mass gives the two sides different tensions
      if (link && wheelMass(scene, link.over)) return ['T', blockName(scene, blockId)]
      return ['T', index]
    }
    case 'applied': {
      const all = appliedIds(scene)
      const impulse = [...scene.blocks, ...(scene.bodies ?? [])].some(b => b.forces.some(x => x.id === f.key && x.at !== null))
      return [impulse ? 'J' : 'F', all.length > 1 ? String(all.indexOf(f.key) + 1) : '']
    }
  }
}

/** what something a rotating body touches is called in a subscript */
const touchName = (scene: Scene, id: string) =>
  scene.blocks.some(b => b.id === id) ? blockName(scene, id) : scene.bodies?.some(b => b.id === id) ? bodyName(scene, id)
    : scene.walls?.some(w => w.id === id) ? 'wall' : 'floor'

/** [symbol, subscript] for a force on a rotating body: N and f for its main contact, N_wall, N_A … for the others */
export function bodySymbol(scene: Scene, bodyId: string, f: { kind: string; key: string }): [string, string] {
  if (f.kind === 'gravity') return ['mg', '']
  if (f.kind === 'hinge') return ['R', '']
  if (f.kind === 'normal' || f.kind === 'friction') {
    const other = f.key.includes('@') ? f.key.slice(f.key.indexOf('@') + 1).split('#')[0] : ''
    return [f.kind === 'normal' ? 'N' : 'f', other && touchName(scene, other) + (f.key.includes('#') ? f.key.split('#')[1] : '')]
  }
  if (f.kind === 'tension' || f.kind === 'spring') return symbolOf(scene, bodyId, { kind: f.kind, key: f.key })
  const [base, sub] = symbolOf(scene, bodyId, { kind: 'applied', key: f.key })
  return f.kind === 'torque' ? ['τ', sub] : [base, sub]
}
