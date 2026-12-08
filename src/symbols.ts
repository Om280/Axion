// Names and colours shared by the canvas, the equations and the property panel.
import type { Acting, Scene } from './physics.ts'

export const COLORS = { force: '#F2937A', v: '#7FD1AE', a: '#E8C468', drive: '#C9A889' }
// violet, pink and the UI blue stay free; beyond three the subscripts tell forces apart
const APPLIED = ['#5FD3E3', '#C3DB62', '#2FB3A3']

export const blockName = (scene: Scene, id: string) => String.fromCharCode(65 + (scene.blocks.findIndex(b => b.id === id) % 26))

const appliedIds = (scene: Scene) => scene.blocks.flatMap(b => b.forces.map(f => f.id))

export const appliedColor = (scene: Scene, forceId: string) => APPLIED[appliedIds(scene).indexOf(forceId) % APPLIED.length]

export const colorOf = (scene: Scene, f: Acting) =>
  f.kind === 'applied' ? appliedColor(scene, f.key) : f.kind === 'drive' ? COLORS.drive : COLORS.force

/** [symbol, subscript] for a force acting on a block */
export function symbolOf(scene: Scene, blockId: string, f: { kind: Acting['kind']; key: string }): [string, string] {
  const own = scene.blocks.length > 1 ? blockName(scene, blockId) : ''
  switch (f.kind) {
    case 'gravity': return ['mg', own]
    case 'normal': return ['N', own]
    case 'friction': return ['f', own]
    case 'drive': return ['F', `req${own}`]
    case 'contact': return ['R', [blockName(scene, blockId), blockName(scene, f.key)].sort().join('')]
    case 'tension': return ['T', scene.strings.length > 1 ? String(scene.strings.findIndex(l => l.id === f.key) + 1) : '']
    case 'applied': {
      const all = appliedIds(scene)
      return ['F', all.length > 1 ? String(all.indexOf(f.key) + 1) : '']
    }
  }
}
