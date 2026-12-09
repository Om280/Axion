export type View = { x: number; y: number; w: number }
export type Pt = { x: number; y: number }

/**
 * The view after two fingers move from (a0, b0) to (a1, b1). All four points are in canvas units
 * of the view the pinch started in. The world under the first midpoint follows the second one,
 * and spreading the fingers zooms in (w shrinks), clamped to [lo, hi].
 */
export function pinchView(start: View, a0: Pt, b0: Pt, a1: Pt, b1: Pt, lo: number, hi: number): View {
  const before = Math.hypot(a0.x - b0.x, a0.y - b0.y), after = Math.hypot(a1.x - b1.x, a1.y - b1.y)
  const w = before > 1e-6 && after > 1e-6 ? Math.min(hi, Math.max(lo, start.w * (before / after))) : start.w
  const k = w / start.w
  const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }, m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 }
  return { w, x: m0.x - (m1.x - start.x) * k, y: m0.y - (m1.y - start.y) * k }
}
