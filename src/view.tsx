// Viewing choices shared by every page: playback pace, hiding the graphs, and masking numbers that depend on variables.
import { cloneElement, isValidElement, useEffect, useRef, useState, type ReactNode } from 'react'
import { mask } from './lab.ts'

export function useStored<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try { return JSON.parse(localStorage.getItem(key) ?? 'null') ?? initial } catch { return initial }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* private window: nothing to keep */ }
  }, [key, value])
  return [value, set] as const
}

export function usePace() {
  const [speed, setSpeed] = useStored('axion-speed', 1)
  const [loop, setLoop] = useStored('axion-loop', false)
  return { speed, setSpeed, loop, setLoop }
}

/** the next playback time: stops at the end, or goes round again */
export const step = (t: number, seconds: number, duration: number, { speed, loop }: { speed: number; loop: boolean }) => {
  const next = t + seconds * speed
  return next < duration ? next : loop && duration > 0 ? next % duration : duration
}

export function Pace({ speed, setSpeed, loop, setLoop }: ReturnType<typeof usePace>) {
  return (
    <>
      <select aria-label="Playback speed" title="Playback speed" value={speed} onChange={e => setSpeed(+e.target.value)}>
        {[0.1, 0.25, 0.5, 1, 2].map(s => <option key={s} value={s}>{s}×</option>)}
      </select>
      <button aria-pressed={loop} onClick={() => setLoop(!loop)} title="Start again when it reaches the end">Loop</button>
    </>
  )
}

export function GraphsToggle() {
  const [shown, setShown] = useStored('axion-graphs', true)
  useEffect(() => { document.documentElement.classList.toggle('nographs', !shown) }, [shown])
  return <button onClick={() => setShown(!shown)}>{shown ? 'Hide graphs' : 'Show graphs'}</button>
}

/**
 * Walks three renderings of the same hook-free markup and masks the numbers that depend on variables.
 * Props such as a formula's source are left alone; only text between tags changes.
 */
export function maskTree(now: ReactNode, start: ReactNode, probe: ReactNode): ReactNode {
  if (typeof now === 'string' || typeof now === 'number') {
    const text = (x: ReactNode) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '')
    return mask(String(now), text(start), text(probe))
  }
  if (Array.isArray(now)) {
    return now.map((child, i) => maskTree(child, (start as ReactNode[] | undefined)?.[i], (probe as ReactNode[] | undefined)?.[i]))
  }
  if (!isValidElement<{ children?: ReactNode }>(now)) return now
  const inside = (x: ReactNode) => (isValidElement<{ children?: ReactNode }>(x) ? x.props.children : undefined)
  const children = now.props.children
  if (children === undefined) return now
  const masked = maskTree(children, inside(start), inside(probe))
  return Array.isArray(children) ? cloneElement(now, undefined, ...(masked as ReactNode[])) : cloneElement(now, undefined, masked)
}

/** A box and name tag that follow the selected shape (marked data-sel) so it is always clear what is selected. */
export function SelectTag({ label }: { label: string | null }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current!, stage = el.parentElement!
    el.hidden = true
    if (!label) return
    let frame = 0
    const place = () => {
      const target = stage.querySelector('[data-sel]:not(.ghost *)')
      if (target) {
        const r = target.getBoundingClientRect(), s = stage.getBoundingClientRect()
        const w = Math.max(r.width + 10, 30), h = Math.max(r.height + 10, 30)
        const left = r.left - s.left + r.width / 2 - w / 2, top = r.top - s.top + r.height / 2 - h / 2
        el.style.transform = `translate(${left}px, ${top}px)`
        el.style.width = `${w}px`
        el.style.height = `${h}px`
        el.classList.toggle('low', top < 26)
        el.hidden = false
      } else el.hidden = true
      frame = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(frame)
  }, [label])
  return <div ref={box} className="selbox" hidden aria-hidden="true"><span>Selected: {label}</span></div>
}
