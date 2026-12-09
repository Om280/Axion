// Variables of the fields builder: which values can be marked, and the "start" and "probe" worlds the readouts are compared in.
import { nudge } from './lab.ts'
import { E_C, MP, type World } from './fields.ts'

const FIELDS = { charges: ['q'], regions: ['value', 'angle', 'w', 'h'], particles: ['q', 'm', 'vx', 'vy'] } as const
const TYP: Record<string, number> = { q: 1e-9, value: 1e3, angle: 90, w: 1, h: 1, m: MP, vx: 1e5, vy: 1e5, span: 1e-5 } // used when the value is 0
const RANGE: Record<string, [number, number]> = { angle: [-180, 180], w: [0.2, 10], h: [0.2, 8] }

type Item = { id: string; kind?: string } & Record<string, number | string | undefined>

/** every markable value as `id.field` (the playback time span is just `span`) */
export const liveKeys = (w: World): string[] =>
  ['span', ...(['charges', 'regions', 'particles'] as const).flatMap(l => (w[l] as Item[]).flatMap(o => FIELDS[l].map(f => `${o.id}.${f}`)))]

/** w with the values `f` answers for replaced (f gets the key, the current value and a typical size for that quantity) */
function remap(w: World, f: (key: string, now: number, field: string, typ: number) => number | undefined): World {
  const span = f('span', w.span, 'span', TYP.span)
  const swap = <T extends { id: string }>(list: 'charges' | 'regions' | 'particles', items: T[]): T[] =>
    (items as unknown as Item[]).map(o => {
      const change: Record<string, number> = {}
      for (const field of FIELDS[list]) {
        const typ = list === 'particles' && field === 'q' ? E_C : o.kind === 'B' && field === 'value' ? 0.01 : TYP[field]
        const v = f(`${o.id}.${field}`, o[field] as number, field, typ)
        if (v !== undefined) change[field] = v
      }
      return { ...o, ...change }
    }) as unknown as T[]
  return { ...w, ...(span !== undefined && { span }), charges: swap('charges', w.charges), regions: swap('regions', w.regions), particles: swap('particles', w.particles) }
}

/** the world with every marked value back at what it was when marked */
export const reset = (w: World, vars: Record<string, number>) => remap(w, key => vars[key])
/** the world with every marked value moved, so that what depends on it shows even before the user changes it */
export const moved = (w: World, vars: Record<string, number>) =>
  remap(w, (key, now, field, typ) => {
    if (!(key in vars)) return undefined
    const s = Math.abs(now) || typ
    const [lo, hi] = RANGE[field] ?? [-3 * s, 3 * s]
    return nudge(now, lo, hi)
  })

export type KitMark = 'speed' | 'spread' | 'q' | 'm'
/** the keys to mark on freshly made particles when the kit values in `marks` are variables (position spread moves nothing markable) */
export const kitKeys = (ps: { id: string }[], marks: Partial<Record<KitMark, boolean>>, spread: string): string[] => {
  const fields = [...(marks.speed || (marks.spread && spread !== 'position') ? ['vx', 'vy'] : []), ...(marks.q ? ['q'] : []), ...(marks.m ? ['m'] : [])]
  return ps.flatMap(p => fields.map(f => `${p.id}.${f}`))
}
