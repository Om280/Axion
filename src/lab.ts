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
  | { k: 'circle'; x: number; y: number; r: number; fill?: string; drag?: (x: number, y: number) => P }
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
