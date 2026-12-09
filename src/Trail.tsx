import { useEffect, useRef } from 'react'

const LIFE = 220 // ms

/** A short faint line behind the pointer on empty canvas. Draws straight to the DOM, outside React state. */
export default function Trail({ off }: { off: boolean }) {
  const line = useRef<SVGPathElement>(null)

  useEffect(() => {
    if (off || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const stage = line.current!.ownerSVGElement!.parentElement!
    const path = line.current!
    let points: { x: number; y: number; at: number }[] = []
    let frame = 0
    const draw = () => {
      const now = performance.now()
      points = points.filter(p => now - p.at < LIFE)
      path.setAttribute('d', points.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y}`).join(''))
      frame = points.length ? requestAnimationFrame(draw) : 0
    }
    const move = (e: PointerEvent) => {
      // only over bare paper, and never while dragging
      if (e.buttons || !['paper', 'canvas'].some(c => (e.target as Element).classList.contains(c))) return
      const r = stage.getBoundingClientRect()
      points.push({ x: e.clientX - r.left, y: e.clientY - r.top, at: performance.now() })
      frame ||= requestAnimationFrame(draw)
    }
    stage.addEventListener('pointermove', move)
    return () => {
      stage.removeEventListener('pointermove', move)
      cancelAnimationFrame(frame)
      path.setAttribute('d', '')
    }
  }, [off])

  return (
    <svg className="trail" aria-hidden="true">
      <path ref={line} fill="none" stroke="#A9C7F5" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
