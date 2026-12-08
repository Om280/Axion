// Names and colours shared by the canvas, the equations and the property panel.
import { falls, wheelMass, type Acting, type Scene } from './physics.ts'

export const COLORS = { force: '#F2937A', v: '#7FD1AE', a: '#E8C468', drive: '#C9A889' }
// violet, pink and the UI blue stay free; beyond three the subscripts tell forces apart
const APPLIED = ['#5FD3E3', '#C3DB62', '#2FB3A3']

export const blockName = (scene: Scene, id: string) => String.fromCharCode(65 + (scene.blocks.findIndex(b => b.id === id) % 26))

const appliedIds = (scene: Scene) => scene.blocks.flatMap(b => b.forces.map(f => f.id))

export const appliedColor = (scene: Scene, forceId: string) => APPLIED[appliedIds(scene).indexOf(forceId) % APPLIED.length]

export const colorOf = (scene: Scene, f: Acting) =>
  f.kind === 'applied' ? appliedColor(scene, f.key) : f.kind === 'drive' ? COLORS.drive : f.kind === 'spring' ? '#CFCABF' : COLORS.force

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
    case 'contact': return ['R', [blockName(scene, blockId), blockName(scene, f.key)].sort().join('')]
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
      const impulse = scene.blocks.some(b => b.forces.some(x => x.id === f.key && x.at !== null))
      return [impulse ? 'J' : 'F', all.length > 1 ? String(all.indexOf(f.key) + 1) : '']
    }
  }
}
