/** Field lines and drifting test charges for the landing page, drawn on a 2D canvas. Pure maths, no React. */
export type Charge = { x: number; y: number; q: number }

/** the electric field of point charges at (x, y), in arbitrary units (k = 1) */
export function field(cs: Charge[], x: number, y: number) {
  let ex = 0, ey = 0
  for (const c of cs) {
    const dx = x - c.x, dy = y - c.y
    const r2 = dx * dx + dy * dy + 1e-6
    const f = c.q / (r2 * Math.sqrt(r2))
    ex += f * dx
    ey += f * dy
  }
  return { ex, ey }
}

/** one line of force from (x, y), following the field (dir = 1) or against it (dir = −1), until it reaches a charge or leaves the box */
export function trace(cs: Charge[], x: number, y: number, dir: 1 | -1, w: number, h: number, step = 5, max = 420) {
  const pts: number[] = [x, y]
  for (let i = 0; i < max; i++) {
    // midpoint step: straighter lines for the same cost as two Euler steps
    const a = field(cs, x, y)
    const la = Math.hypot(a.ex, a.ey) || 1
    const mx = x + (dir * step * a.ex) / la / 2, my = y + (dir * step * a.ey) / la / 2
    const b = field(cs, mx, my)
    const lb = Math.hypot(b.ex, b.ey) || 1
    x += (dir * step * b.ex) / lb
    y += (dir * step * b.ey) / lb
    pts.push(x, y)
    if (x < -40 || y < -40 || x > w + 40 || y > h + 40) break
    if (cs.some(c => Math.sign(c.q) === -dir && (x - c.x) ** 2 + (y - c.y) ** 2 < 100)) break
  }
  return pts
}

/** every line: n per unit of charge, starting round each positive charge and, for lines that leave, round each negative one */
export function lines(cs: Charge[], w: number, h: number, perUnit = 12) {
  const out: number[][] = []
  for (const c of cs) {
    const n = Math.round(perUnit * Math.abs(c.q))
    const dir = c.q > 0 ? 1 : -1
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * (i + 0.5)) / n
      const pts = trace(cs, c.x + 10 * Math.cos(a), c.y + 10 * Math.sin(a), dir as 1 | -1, w, h)
      // a line from a negative charge that ends on a positive one is already drawn from that end
      const ex = pts[pts.length - 2], ey = pts[pts.length - 1]
      if (dir < 0 && cs.some(o => o.q > 0 && (ex - o.x) ** 2 + (ey - o.y) ** 2 < 120)) continue
      out.push(pts)
    }
  }
  return out
}
