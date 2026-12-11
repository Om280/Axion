/** The landing playground: balls under gravity in a box, colliding with each other, some hung on springs. Pixels and seconds; 100 px is a metre. */
export type Ball = { x: number; y: number; vx: number; vy: number; r: number; m: number; held?: boolean }
export type Spring = { ax: number; ay: number; b: number; k: number; rest: number }
export type World = { balls: Ball[]; springs: Spring[]; w: number; h: number; g: number; e: number }

export const PX = 100 // pixels per metre

const inv = (b: Ball) => (b.held ? 0 : 1 / b.m)

/** advance by dt seconds in a few small steps, so fast throws still collide */
export function step(w: World, dt: number, steps = 4) {
  const h = Math.min(dt, 1 / 30) / steps
  for (let s = 0; s < steps; s++) {
    for (const sp of w.springs) {
      const b = w.balls[sp.b]
      if (b.held) continue
      const dx = b.x - sp.ax, dy = b.y - sp.ay, L = Math.hypot(dx, dy) || 1
      const f = -sp.k * (L - sp.rest)
      // a little damping along the spring so it settles instead of ringing for ever
      const along = (b.vx * dx + b.vy * dy) / L
      b.vx += ((f * dx) / L / b.m - (0.6 * along * dx) / L) * h
      b.vy += ((f * dy) / L / b.m - (0.6 * along * dy) / L) * h
    }
    for (const b of w.balls) {
      if (b.held) continue
      b.vy += w.g * h
      b.x += b.vx * h
      b.y += b.vy * h
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx) * w.e }
      if (b.x > w.w - b.r) { b.x = w.w - b.r; b.vx = -Math.abs(b.vx) * w.e }
      if (b.y < b.r) { b.y = b.r; b.vy = Math.abs(b.vy) * w.e }
      if (b.y > w.h - b.r) {
        b.y = w.h - b.r
        b.vy = -Math.abs(b.vy) * w.e
        if (Math.abs(b.vy) < 30) b.vy = 0
        b.vx *= 1 - 1.2 * h // rolling resistance on the floor
      }
    }
    for (let i = 0; i < w.balls.length; i++) {
      for (let j = i + 1; j < w.balls.length; j++) {
        const a = w.balls[i], c = w.balls[j]
        const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy)
        const overlap = a.r + c.r - d
        const ia = inv(a), ic = inv(c)
        if (overlap <= 0 || d === 0 || ia + ic === 0) continue
        const nx = dx / d, ny = dy / d
        // push apart in proportion to the inverse masses, then exchange momentum along the line of centres
        a.x -= (nx * overlap * ia) / (ia + ic); a.y -= (ny * overlap * ia) / (ia + ic)
        c.x += (nx * overlap * ic) / (ia + ic); c.y += (ny * overlap * ic) / (ia + ic)
        const vn = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny
        if (vn >= 0) continue
        const J = (-(1 + w.e) * vn) / (ia + ic)
        a.vx -= J * nx * ia; a.vy -= J * ny * ia
        c.vx += J * nx * ic; c.vy += J * ny * ic
      }
    }
  }
}

/** speed in m/s and kinetic energy in J of one ball */
export const reading = (b: Ball) => {
  const v = Math.hypot(b.vx, b.vy) / PX
  return { v, ke: 0.5 * b.m * v * v }
}
