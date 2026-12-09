// Auto-ranged SI units for the fields builder: a number is shown with the prefix that keeps it between 1 and 1000.
import { E_C, U_KG } from './fields.ts'
import { fmt } from './lab.ts'

export type Unit = { k: number; name: string } // value / k, then the name

const PREFIX: [number, string][] = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p'], [1e-15, 'f'], [1e-18, 'a'], [1e-21, 'z']]
/** the prefixed unit (e.g. 'mT') that suits the size of v */
export const scaled = (v: number, unit: string): Unit => {
  if (!(Math.abs(v) > 0) || !Number.isFinite(v)) return { k: 1, name: unit }
  const [k, p] = PREFIX.find(([k]) => Math.abs(v) >= k * 0.9995) ?? PREFIX[PREFIX.length - 1]
  return { k, name: p + unit }
}
/** a charge is in e below about a picocoulomb (single particles), else in nC, µC, ... */
export const chargeUnit = (q: number): Unit => (Math.abs(q) < 1e-12 ? { k: E_C, name: 'e' } : scaled(q, 'C'))
/** atoms in u, bigger things in mg, g, kg */
export const massUnit = (m: number): Unit => {
  if (m < 1e-20) return { k: U_KG, name: 'u' }
  const g = scaled(m * 1e3, 'g')
  return { k: g.k / 1e3, name: g.name }
}
export const speedUnit = (v: number): Unit => (Math.abs(v) < 1e3 ? { k: 1, name: 'm/s' } : Math.abs(v) < 1e6 ? { k: 1e3, name: 'km/s' } : { k: 1e6, name: '×10⁶ m/s' })

/**
 * Text formatting for one rendering of the readouts. The units chosen are recorded in `used`; a second rendering made with
 * `units(first.used)` reuses them in the same order, so that numbers of the start and probe renderings stay comparable
 * (they are masked against each other) even when a value is now thousands of times bigger.
 */
export function units(replay?: Unit[]) {
  const used: Unit[] = []
  const pin = (auto: () => Unit) => {
    const u = replay?.[used.length] ?? auto()
    used.push(u)
    return u
  }
  const show = (v: number, u: Unit) => `${fmt(v / u.k)} ${u.name}`
  return {
    used,
    eng: (v: number, unit: string) => show(v, pin(() => scaled(v, unit))),
    charge: (q: number) => show(q, pin(() => chargeUnit(q))),
    mass: (m: number) => show(m, pin(() => massUnit(m))),
    speed: (v: number) => show(v, pin(() => speedUnit(v))),
    /** joules and electronvolts */
    energy: (J: number) => `${show(J, pin(() => scaled(J, 'J')))} = ${show(J / E_C, pin(() => scaled(J / E_C, 'eV')))}`,
  }
}
