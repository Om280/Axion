import { fmt, mask } from './lab.ts'

type F = (u: number) => number
type Props = { title: string; x: string; from: number; to: number; at?: number; f: F; start?: F; probe?: F }

const sample = (f: F, from: number, to: number) =>
  Array.from({ length: 201 }, (_, i) => { const u = from + ((to - from) * i) / 200; return [u, f(u)] as const }).filter(p => Number.isFinite(p[1]))

/**
 * A graph like Plot, for the fields builder. With variables (`start`, `probe`) the start curve is drawn dashed and
 * the numbers in the caption are shown as multiples of their starting value.
 */
export function Curve({ title, x, from, to, at, f, start, probe }: Props) {
  const pts = sample(f, from, to)
  const before = start ? sample(start, from, to) : []
  const ys = [...pts, ...before].map(p => p[1])
  const lo = Math.min(0, ...ys), hi = Math.max(0, ...ys)
  const span = hi - lo || 1
  const px = (u: number) => ((u - from) / (to - from || 1)) * 200
  const py = (v: number) => 76 - ((v - lo) / span) * 72
  const stats = (g: F) => {
    const s = sample(g, from, to).map(p => p[1])
    const cur = at === undefined ? '' : fmt(g(at))
    return [cur, `${fmt(Math.min(0, ...s))} to ${fmt(Math.max(0, ...s))}`]
  }
  const [now, range] = stats(f)
  const [a, r] = start && probe ? [mask(now, stats(start)[0], stats(probe)[0]), mask(range, stats(start)[1], stats(probe)[1])] : [now, range]
  return (
    <figure>
      <figcaption>{title} {at !== undefined && <b className="num">{a}</b>}</figcaption>
      <svg viewBox="0 0 200 80" preserveAspectRatio="none" role="img" aria-label={`${title} against ${x}`}>
        <line x1="0" y1={py(0)} x2="200" y2={py(0)} className="axis-line" />
        {start && <polyline points={before.map(([u, v]) => `${px(u)},${py(v)}`).join(' ')} className="curve ghost-curve" />}
        <polyline points={pts.map(([u, v]) => `${px(u)},${py(v)}`).join(' ')} className="curve" />
        {at !== undefined && <line x1={px(at)} y1="0" x2={px(at)} y2="80" className="cursor" />}
      </svg>
      <small className="num">{x} · {r}</small>
    </figure>
  )
}
