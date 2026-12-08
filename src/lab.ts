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
