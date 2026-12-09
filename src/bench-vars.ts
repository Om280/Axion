// Variables on the optics bench: a bench with the marked quantities replaced. Keys are `${element id}.${prop}` or `obj.${prop}`.
import type { Bench } from './bench.ts'

/** how far a quantity may be nudged to find what depends on it (short for positions, so that nothing jumps past another element) */
const RANGE: Record<string, [number, number]> = { x: [0, 40], f: [1, 500], thick: [0.1, 100], n: [1, 3], apex: [1, 90], h: [-30, 30], angle: [-10, 10] }

/** the bench with every key in `keys` set to pick(key, current value, lo, hi); a focal length keeps its sign */
export function moved(b: Bench, keys: string[], pick: (key: string, now: number, lo: number, hi: number) => number): Bench {
  let out = b
  for (const key of keys) {
    const [id, prop] = key.split('.'), [lo, hi] = RANGE[prop] ?? [0, 1]
    if (id === 'obj') out = { ...out, [prop]: pick(key, (out as unknown as Record<string, number>)[prop], lo, hi) }
    else out = {
      ...out,
      elements: out.elements.map(e => {
        if (e.id !== id) return e
        const now = prop === 'f' ? Math.abs(e.f) : (e as unknown as Record<string, number>)[prop] ?? 0
        const v = pick(key, now, lo, hi)
        return { ...e, [prop]: prop === 'f' ? Math.sign(e.f) * v : v }
      }),
    }
  }
  return out
}

/** the marks that still belong to something on the bench */
export const live = (b: Bench, vars: Record<string, number>) =>
  Object.keys(vars).filter(k => k.startsWith('obj.') || b.elements.some(e => k.startsWith(`${e.id}.`)))
