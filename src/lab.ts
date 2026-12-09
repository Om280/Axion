// What every experiment is: controls in, one frame out (drawing, equations, graphs), so all views share one state.

export type P = Record<string, number>

export type Control = {
  key: string; label: string; value: number
  unit?: string; min?: number; max?: number; step?: number
  options?: string[]
  hidden?: boolean // set by dragging on the canvas
}

type Style = { c?: string; w?: number; dash?: boolean }
export type Shape = Style & (
  | { k: 'line' | 'arrow'; x1: number; y1: number; x2: number; y2: number; label?: string; opacity?: number }
  | { k: 'circle'; x: number; y: number; r: number; fill?: string; name?: string; drag?: (x: number, y: number) => P }
  | { k: 'rect'; x: number; y: number; width: number; height: number; fill?: string }
  | { k: 'path'; pts: [number, number][]; fill?: string }
  | { k: 'text'; x: number; y: number; s: string }
)

/** math is the small markup read by Maths in Lab.tsx: a_{x}, v^2, [top|bottom], sqrt{…} */
export type Eq = [title: string, math: string, note?: string]
export type Curve = { title: string; from: number; to: number; f: (x: number) => number; at?: number; x: string }
export type Frame = { shapes: Shape[]; equations: Eq[]; curves: Curve[] }

export type Lab = {
  controls: Control[]
  duration?: number | ((p: P) => number) // seconds of playback; absent for static setups
  view: (p: P, t: number) => Frame
}

export const INK = '#EDEAE3', MUTE = '#9A978F', LINE = '#4A4E57', BLUE = '#A9C7F5'
export const FORCE = '#F2937A', VEL = '#7FD1AE', ACC = '#E8C468', FIELD = '#5FD3E3'
export const G = 9.8

export const rad = (deg: number) => (deg * Math.PI) / 180
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
export const fmt = (v: number) =>
  !Number.isFinite(v) ? '∞' : Math.abs(v) < 1e-12 ? '0' : (Math.abs(v) >= 1e5 || Math.abs(v) < 0.01) ? v.toExponential(2) : String(+v.toFixed(2))

export const defaults = (lab: Lab): P => Object.fromEntries(lab.controls.map(c => [c.key, c.value]))

/** keeps saved or dragged values inside their control's range */
export function fit(lab: Lab, raw: unknown): P {
  const from = (raw ?? {}) as Record<string, unknown>
  return Object.fromEntries(lab.controls.map(c => {
    const v = from[c.key]
    if (typeof v !== 'number' || !Number.isFinite(v)) return [c.key, c.value]
    if (c.options) return [c.key, clamp(Math.round(v), 0, c.options.length - 1)]
    return [c.key, clamp(v, c.min!, c.max!)]
  }))
}

// ---- shorthand for writing experiments ----

export const slider = (key: string, label: string, value: number, min: number, max: number, step: number, unit = ''): Control =>
  ({ key, label, value, min, max, step, unit })
export const pick = (key: string, label: string, options: string[], value = 0): Control => ({ key, label, value, options })

type Extra = { w?: number; dash?: boolean }
export const line = (x1: number, y1: number, x2: number, y2: number, c = INK, o: Extra = {}): Shape => ({ k: 'line', x1, y1, x2, y2, c, ...o })
export const arrow = (x1: number, y1: number, x2: number, y2: number, c = INK, label = '', o: Extra = {}): Shape => ({ k: 'arrow', x1, y1, x2, y2, c, label, w: 2, ...o })
export const text = (x: number, y: number, s: string, c = INK): Shape => ({ k: 'text', x, y, s, c })
export const circle = (x: number, y: number, r: number, fill = 'none', c = INK): Shape => ({ k: 'circle', x, y, r, fill, c })
export const rect = (x: number, y: number, width: number, height: number, fill = 'none', c = INK): Shape => ({ k: 'rect', x, y, width, height, fill, c })
export const path = (pts: [number, number][], c = INK, o: Extra & { fill?: string } = {}): Shape => ({ k: 'path', pts, c, ...o })
/** n + 1 evenly spaced samples of a point function over [from, to] */
export const trail = (from: number, to: number, n: number, at: (u: number) => [number, number]): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => at(from + ((to - from) * i) / n))

// ---- variables: a quantity whose number is not known ----

/** a value well away from the present one, used to find which results depend on it */
export const nudge = (v: number, lo: number, hi: number) => {
  const away = (hi - lo) * 0.137 || 1
  return v + away <= hi ? v + away : v - away
}

const SUBS: Record<string, string> = { ...Object.fromEntries([...'0123456789'].map((d, i) => [d, '₀₁₂₃₄₅₆₇₈₉'[i]])), a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', j: 'ⱼ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', v: 'ᵥ', x: 'ₓ' }
/** "T_h" as T with a subscript: Unicode where it has the letters, else the underscore stays */
export const sym = (s: string) => {
  const [base, sub] = s.split('_')
  return sub === undefined ? base : [...sub].every(c => c in SUBS) ? base + [...sub].map(c => SUBS[c]).join('') : s
}
// the conventional symbol of every control key (keys with a trailing number fall back to a subscript)
const SYMBOLS: Record<string, string> = {
  rf: 'r_f', tf: 'τ_f', df: 'd_f', theta0: 'θ_0',
  theta: 'θ', angle: 'θ', heading: 'θ', mid: 'θ_m', mu: 'μ', mus: 'μ_s', muk: 'μ_k', rho: 'ρ', rhos: 'ρ_s', rhol: 'ρ_l', wl: 'λ', lambda: 'λ', alpha: 'α',
  phi: 'φ', emf: 'ε', eff: 'η', torque: 'τ', w: 'ω', boat: 'v_b', river: 'v_r', width: 'w', offset: 'd', size: 'R', pivot: 'x_p', mass: 'm', mag: 'F',
  ms: 'm_s', mw: 'm_w', Ts: 'T_s', Tw: 'T_w', Th: 'T_h', Tc: 'T_c', vs: 'v_s', vo: 'v_o', xo: 'x_o', xp: 'x_p', yp: 'y_p', Ig: 'I_g', BH: 'B_H',
  Vp: 'V_p', Np: 'N_p', Ns: 'N_s', temp: 'T_a', half: 't½', length: 'l', zero: 'x_0', dL: 'ΔL', dt: 'Δt', load: 'm', radius: 'r', gap: 'd',
  logf: 'log f', light: 'I_L', side: 'a', Eg: 'E_g', fill: 'x', now: 'f', ratio: 'r',
}
export const symbolName = (key: string) => sym(SYMBOLS[key] ?? key.replace(/(?<=\D)(\d+)$/, '_$1'))

// a minus glued to a number is its sign, so a value that flips direction reads ×-1.00
const NUMBER = /((?:(?<![\w.)])[-−])?\d+(?:\.\d+)?(?:e[+-]?\d+)?)/

/**
 * `now` with every number that depends on a variable written as a multiple of what it was in `start`.
 * `probe` is the same text with the variables moved, so dependence shows even before the user changes anything.
 */
export function mask(now: string, start: string, probe: string): string {
  const a = now.split(NUMBER), b = start.split(NUMBER), c = probe.split(NUMBER)
  const same = (x: string[]) => x.length === a.length && x.every((part, i) => i % 2 === 1 || part === a[i])
  if (a.length === 1) return now
  if (!same(b) || !same(c)) return 'depends on the variables'
  return a.map((part, i) => {
    if (i % 2 === 0 || (part === b[i] && part === c[i])) return part
    const value = (text: string) => +text.replace('−', '-')
    // + 0 so a vanishing ratio is not written -0.00
    return value(b[i]) === 0 ? '?' : `×${(Math.round((value(part) / value(b[i])) * 100) / 100 + 0).toFixed(2)}`
  }).join('')
}
