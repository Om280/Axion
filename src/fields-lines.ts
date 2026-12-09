// Field lines and equipotential contours, computed once per setup (never per frame). Metres, y up.

export type Pt = [number, number]
export type Line = { pts: Pt[]; arrow: { x: number; y: number; dx: number; dy: number } }
type Source = { x: number; y: number; q: number }

/** Lines traced from the positive charges (or backwards from the negative ones if there are none); a line ends on a charge or at the edge. */
export function fieldLines(E: (x: number, y: number) => Pt, sources: Source[], W: number, H: number, maxLines = 120): Line[] {
  const pos = sources.filter(s => s.q > 0)
  const from = pos.length ? pos : sources.filter(s => s.q < 0)
  const sign = pos.length ? 1 : -1
  const qMax = Math.max(...from.map(s => Math.abs(s.q)), 0)
  const out: Line[] = []
  const dir = (x: number, y: number): Pt | null => {
    const [ex, ey] = E(x, y), m = Math.hypot(ex, ey)
    return m < 1e-9 ? null : [(sign * ex) / m, (sign * ey) / m]
  }
  for (const s of from) {
    const n = Math.max(1, Math.min(Math.max(2, Math.round((16 * Math.abs(s.q)) / qMax)), Math.floor(maxLines / from.length)))
    for (let k = 0; k < n && out.length < maxLines; k++) {
      const a = (2 * Math.PI * (k + 0.5)) / n
      let x = s.x + 0.1 * Math.cos(a), y = s.y + 0.1 * Math.sin(a)
      const pts: Pt[] = [[x, y]]
      for (let i = 1; i <= 400; i++) {
        const d1 = dir(x, y)
        if (!d1) break
        const d2 = dir(x + (d1[0] * 0.05) / 2, y + (d1[1] * 0.05) / 2)
        if (!d2) break
        x += d2[0] * 0.05
        y += d2[1] * 0.05
        if (x < 0 || x > W || y < 0 || y > H) break
        if (i % 2 === 0) pts.push([x, y])
        if (i > 3 && sources.some(o => Math.hypot(o.x - x, o.y - y) < 0.07)) { pts.push([x, y]); break }
      }
      if (pts.length < 4) continue
      const m = pts.length >> 1, p = pts[m - 1], r = pts[m + 1] ?? pts[m], len = Math.hypot(r[0] - p[0], r[1] - p[1]) || 1
      out.push({ pts, arrow: { x: pts[m][0], y: pts[m][1], dx: (sign * (r[0] - p[0])) / len, dy: (sign * (r[1] - p[1])) / len } })
    }
  }
  return out
}

/** 1, 2 or 5 times a power of ten, not below x */
const nice = (x: number) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return p * (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) }

/** evenly spaced values (multiples of one round step, so 0 is always one of them) inside the middle 80% of the samples */
export function levelsFor(vals: ArrayLike<number>, n = 12): { levels: number[]; step: number } {
  const s = Array.from(vals).sort((a, b) => a - b)
  const lo = s[Math.floor(s.length * 0.1)], hi = s[Math.floor(s.length * 0.9)]
  if (!(hi - lo > 1e-12)) return { levels: [], step: 0 }
  const step = nice((hi - lo) / n), levels: number[] = []
  for (let k = Math.ceil(lo / step); k <= Math.floor(hi / step); k++) levels.push(k * step)
  return { levels, step }
}

/** marching squares: line segments [x1, y1, x2, y2] where the grid values cross `level` */
export function contour(vals: ArrayLike<number>, nx: number, ny: number, cell: number, level: number): number[][] {
  const segs: number[][] = []
  const v = (i: number, j: number) => vals[j * nx + i] - level
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1)
      const at = (p: number, q: number) => p / (p - q)
      const hit: number[][] = []
      if (a < 0 !== b < 0) hit.push([(i + at(a, b)) * cell, j * cell])
      if (b < 0 !== c < 0) hit.push([(i + 1) * cell, (j + at(b, c)) * cell])
      if (d < 0 !== c < 0) hit.push([(i + at(d, c)) * cell, (j + 1) * cell])
      if (a < 0 !== d < 0) hit.push([i * cell, (j + at(a, d)) * cell])
      for (let k = 0; k + 1 < hit.length; k += 2) segs.push([...hit[k], ...hit[k + 1]])
    }
  return segs
}

export function equipotentials(V: (x: number, y: number) => number, W: number, H: number, n = 12, cell = 0.1) {
  const nx = Math.round(W / cell) + 1, ny = Math.round(H / cell) + 1
  const vals = new Float64Array(nx * ny)
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[j * nx + i] = V(i * cell, j * cell)
  const { levels, step } = levelsFor(vals, n)
  return { levels, step, segs: levels.map(l => contour(vals, nx, ny, cell, l)) }
}
