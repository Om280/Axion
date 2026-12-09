import { test } from 'node:test'
import assert from 'node:assert/strict'
import { defaults, G, type Lab, type P, type Shape } from './lab.ts'
import { dropAt, hinge, offsetAt, offsetBody, offsetLab, pulley, pulleyLab, hingedRodLab, spin, swing, torqueBody, torqueLab } from './labs-torque.ts'

const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol * Math.max(1, Math.abs(b)), `${a} != ${b}`)

test('disc, M = 2 kg, R = 0.5 m, F = 10 N tangential: alpha = 20 rad/s^2, then omega is constant', () => {
  const p = { body: 0, M: 2, F: 10, rf: 1, phi: 90, T: 2, tf: 0 }
  const c = torqueBody(p)
  near(c.tau, 5); near(c.I, 0.25); near(c.alpha, 20)
  near(spin(p, 1).w, 20); near(spin(p, 1).theta, 10)
  near(spin(p, 2).w, 40); near(spin(p, 5).w, 40)
  near(spin(p, 5).theta, 0.5 * 20 * 4 + 40 * 3)
  near(spin(p, 1).K, 0.5 * 0.25 * 400); near(spin(p, 1).W, 5 * 10) // W = τθ equals K without friction
})

test('other bodies and angles: ring, sphere, rods, sin phi, friction', () => {
  const base = { body: 0, M: 2, F: 10, rf: 1, phi: 90, T: 2, tf: 0 }
  near(torqueBody({ ...base, body: 1 }).I, 0.5); near(torqueBody({ ...base, body: 2 }).I, 0.2)
  near(torqueBody({ ...base, body: 3 }).I, 2 / 3); near(torqueBody({ ...base, body: 4 }).I, 2 / 12)
  near(torqueBody({ ...base, body: 3, phi: 30 }).tau, 1 * 10 * 0.5)
  near(torqueBody({ ...base, body: 4 }).r, 0.5)
  const f = { ...base, tf: 2 } // alpha = (5 − 2)/0.25 = 12; friction then stops it
  near(torqueBody(f).alpha, 12)
  near(spin(f, 2).w, 24); near(spin(f, 3).w, 24 - 8); near(spin(f, 20).w, 0)
  assert.equal(torqueBody({ ...base, tf: 5 }).alpha, 0) // friction matches the torque: it does not turn
  assert.equal(spin({ ...base, tf: 5 }, 3).theta, 0)
})

test('free rod pushed at d = 0.25 m: a = F/M, alpha = F d/I, zero-velocity point L^2/12d on the far side', () => {
  const p = { body: 0, M: 2, size: 1, F: 20, df: 0.5, T: 0.2 }
  const c = offsetBody(p)
  near(c.a, 10); near(c.d, 0.25); near(c.I, 2 / 12); near(c.alpha, 30)
  near(c.x0, 1 / (12 * 0.25))
  // that point's velocity: v_cm − ω x0 along the push direction vanishes
  near(c.v - c.w * c.x0, 0)
  near(offsetAt(p, 3).w, 6); near(offsetAt(p, 3).v, 2)
  near(offsetAt(p, 3).y, 0.5 * 10 * 0.04 + 2 * 2.8)
  near(offsetBody({ ...p, df: 1 }).x0, 1 / 6)
  assert.equal(offsetBody({ ...p, df: 0 }).x0, Infinity)
})

test('rod from the horizontal: alpha = 3g/2L, omega = sqrt(3g/L) at the vertical, hinge Mg/4 and 5Mg/2', () => {
  const p = { M: 2, L: 1.5, theta0: 90 }
  const s0 = swing(p, 0)
  near(s0.th, Math.PI / 2); near(s0.w, 0)
  // the hinge force at release: horizontal rod, at rest
  near(hinge(p, Math.PI / 2, 0).y, p.M * G / 4); near(hinge(p, Math.PI / 2, 0).x, 0, 1e-9)
  // first time it passes the vertical, by scanning the stored solution
  let t = 0
  while (swing(p, t + 0.001).th > 0) t += 0.001
  const s = swing(p, t)
  near(s.w, -Math.sqrt(3 * G / p.L), 2e-3)
  near(hinge(p, 0, s.w).y, 2.5 * p.M * G, 5e-3)
  // energy conservation at an arbitrary instant: ω² = (3g/L)(cos θ − cos θ0)
  const m = swing(p, 0.37)
  near(m.w * m.w, (3 * G / p.L) * Math.cos(m.th), 1e-5)
})

test('massive pulley: a = mg/(m + M/2), T = Mmg/(2m + M), friction and energy', () => {
  const p = { m: 1, M: 2, R: 0.25, tf: 0, h: 2 }
  const c = pulley(p)
  near(c.a, G / 2); near(c.T, 2 * 1 * G / 4)
  near(pulley({ ...p, M: 0.2 }).a, G / 1.1)
  const f = { ...p, tf: 0.5 } // a = (9.8 − 2)/2
  near(pulley(f).a, 3.9)
  near(pulley(f).T, 5.9)
  const d = dropAt(f, 0.4)
  near(p.m * G * d.s, 0.5 * p.m * d.v ** 2 + 0.5 * pulley(f).I * d.w ** 2 + f.tf * d.theta)
  assert.equal(pulley({ ...p, m: 0.1, tf: 1 }).a, 0) // friction holds it
})

const labs: [string, Lab][] = [['torque', torqueLab], ['offset', offsetLab], ['rodfall', hingedRodLab], ['pulley', pulleyLab]]

function numbers(s: Shape): number[] {
  const o = s as Record<string, unknown>
  return [...['x', 'y', 'x1', 'y1', 'x2', 'y2', 'r', 'width', 'height'].map(k => o[k]).filter(v => typeof v === 'number') as number[],
    ...((o.pts as [number, number][] | undefined) ?? []).flat()]
}

test('every control is sound and view has no NaN across the duration and the slider ends', () => {
  for (const [id, lab] of labs) {
    const base = defaults(lab)
    const sets: P[] = [base]
    for (const c of lab.controls) {
      if (c.options) { c.options.forEach((_, i) => sets.push({ ...base, [c.key]: i })); continue }
      assert.ok(c.min! < c.max!, `${id}.${c.key} range`)
      assert.ok(c.value >= c.min! && c.value <= c.max!, `${id}.${c.key} default`)
      sets.push({ ...base, [c.key]: c.min! }, { ...base, [c.key]: c.max! })
    }
    for (const p of sets) {
      const dur = typeof lab.duration === 'function' ? lab.duration(p) : lab.duration!
      assert.ok(dur > 0 && Number.isFinite(dur), `${id} duration`)
      for (const t of [0, dur / 2, dur]) {
        const f = lab.view(p, t)
        for (const s of f.shapes) for (const n of numbers(s)) assert.ok(Number.isFinite(n), `${id} shape ${s.k} at t=${t} ${JSON.stringify(p)}`)
        for (const [, math, note] of f.equations) assert.ok(!/NaN|undefined/.test(math + (note ?? '')), `${id} eq ${math} ${note}`)
        for (const c of f.curves) for (const x of [c.from, (c.from + c.to) / 2, c.to]) assert.ok(Number.isFinite(c.f(x)), `${id} curve ${c.title}`)
      }
    }
  }
})
