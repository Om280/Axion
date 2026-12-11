/** The landing page's question: the right option comes from the lab's own maths, each wrong one is a named mistake. */
import { G, rad, type P } from './lab.ts'
import { projectile } from './labs-energy.ts'

export type Option = { value: number; right: boolean; why: string }

export function question(p: P): Option[] {
  const c = projectile(p)
  const ground = (p.u * p.u * Math.sin(2 * rad(p.angle))) / G
  // adding the time to drop the height from rest, on top of the time to come back to launch level
  const dropped = c.ux * ((2 * c.uy) / G + Math.sqrt((2 * p.h) / G))
  return [
    { value: ground, right: false, why: 'That is the range from ground level. The tower gives the ball longer in the air.' },
    { value: c.range, right: true, why: `Right. Coming back to launch height takes ${(2 * c.uy / G).toFixed(2)} s; the last ${p.h} m of fall adds ${(c.time - 2 * c.uy / G).toFixed(2)} s more.` },
    { value: dropped, right: false, why: 'That adds the time to fall the tower’s height from rest, but the ball is already moving down at that point.' },
    { value: ground / 2, right: false, why: 'That is half the ground-level range: the horizontal distance to the top of the arc.' },
  ]
}
