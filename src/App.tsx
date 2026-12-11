import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import Canvas, { H, pxPerNewton, toWorld, W, type Ghost } from './Canvas.tsx'
import { Maths } from './Lab.tsx'
import { constraintLines } from './constraints.ts'
import Equations, { groupOf, RigidEquations } from './equations.tsx'
import ModuleSelect from './ModuleSelect.tsx'
import Select from './Select.tsx'
import Trail from './Trail.tsx'
import { energies,
  alongPath, axisOf, baseOf, springEq, BH, directionName, frameAngle, pointAt, sampleIndex, sampleTime, senses as sensesOf,
  isWedge, type Block, type Rigid, type Sample, type Scene, type Shape, type Surface, type Pulley, type Vec, type Wall,
} from './physics.ts'
import { bodyEnergy, isRound, simulateWorld, startPose, type RSample } from './rigid.ts'
import { pinchView } from './pinch.ts'
import { anchorSpring, anchorString, dropRigid, middleOf, emptyScene, EXAMPLES, newBlock, newRigid, newWedge, placeRigid, parseScene, placeBlock, placePulley, placeSurface, syncAnchors, tieSeries, tieTarget, uid, VAR_RANGE, withValues } from './scene.ts'
import { nudge } from './lab.ts'
import { GraphsToggle, maskTree, Pace, step, usePace, SelectTag } from './view.tsx'
import { appliedColor, blockName, bodyName, COLORS, massSymbol, symbolOf, blockColor } from './symbols.ts'
import { Icon } from './icons.tsx'

const SAVE_KEY = 'axion-scene'
const round = (v: number, step: number) => Math.round(v / step) * step

type Tool = 'block' | 'surface' | 'incline' | 'force' | 'string' | 'pulley' | 'spring' | 'disc' | 'rod' | 'wall' | 'ceiling' | 'wedge'
const ICONS: Record<string, ReactNode> = {
  Block: <rect x="5" y="7" width="14" height="11" />,
  Surface: <path d="M3 17H21M5 21l3-4M11 21l3-4M17 21l3-4" />,
  Incline: <path d="M3 19H21V7Z" />,
  Force: <path d="M4 20L19 5M11 5h8v8" />,
  String: <path d="M4 6c6 0 10 12 16 12" />,
  Pulley: <><circle cx="12" cy="13" r="6" /><path d="M12 13V3" /></>,
  Spring: <path d="M3 12h3l2-5 3 10 3-10 3 10 2-5h2" />,
  Disc: <><circle cx="12" cy="12" r="8" /><path d="M12 12L18 8" /></>,
  Rod: <><path d="M5 17L19 7" strokeWidth="3" /><circle cx="5" cy="17" r="2" /></>,
  Wall: <path d="M17 3V21M17 6l-4 3M17 11l-4 3M17 16l-4 3" />,
  Ceiling: <path d="M3 7H21M6 7l3-4M11 7l3-4M16 7l3-4" />,
  Wedge: <path d="M3 19H21L21 8Z" />,
}

const HOME = { x: 0, y: 0, w: W }

function load(): { scene: Scene; problem: string } {
  let saved: string | null = null
  try {
    saved = localStorage.getItem(SAVE_KEY)
    if (saved) return { scene: parseScene(saved), problem: '' }
  } catch (e) {
    // autosave is about to overwrite it, so keep a copy of what could not be read
    try { if (saved) localStorage.setItem(`${SAVE_KEY}-backup`, saved) } catch { /* storage is unavailable */ }
    console.warn('Saved scene ignored:', e)
    return { scene: EXAMPLES.Incline(), problem: 'Your saved setup could not be read. A copy is kept under "axion-scene-backup".' }
  }
  return { scene: EXAMPLES.Incline(), problem: '' }
}

/** a new surface centred on p */
function dropSurface(scene: Scene, tool: Tool, p: Vec): Surface {
  const s: Surface = { id: uid(), x: 0, y: 0, len: tool === 'incline' ? 6 : 4, angle: tool === 'incline' ? 30 : 0 }
  const mid = pointAt(s, s.len / 2)
  return placeSurface(scene, s, p.x - mid.x, p.y - mid.y)
}

/** a new wall (vertical, free face to the right) or ceiling (flat, free face below) centred on p */
function dropWall(tool: Tool, p: Vec): Wall {
  return tool === 'ceiling'
    ? { id: uid(), x: round(p.x - 2, 0.25), y: Math.max(0, round(p.y, 0.25)), len: 4, angle: 0, side: -1 }
    : { id: uid(), x: round(p.x, 0.25), y: Math.max(0, round(p.y - 2, 0.25)), len: 4, angle: 90, side: -1 }
}

function Field({ label, value, min, max, step, unit, disabled, variable, onChange }: { label: ReactNode; value: number; min: number; max: number; step: number; unit?: string; disabled?: boolean; variable?: { on: boolean; toggle: () => void; symbol: string }; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className={variable ? (variable.on ? 'varies on' : 'varies') : undefined}>
      <span>{label}</span>
      <input type="number" min={min} max={max} step={step} disabled={disabled} value={draft ?? Math.round(value * 100) / 100}
        onChange={e => {
          setDraft(e.target.value)
          const v = e.target.valueAsNumber
          if (v >= min && v <= max) onChange(v)
        }}
        onBlur={() => setDraft(null)} />
      <i>{unit}</i>
      {variable && <button type="button" className="var" aria-pressed={variable.on} onClick={variable.toggle} aria-label={`Treat as a variable (${variable.symbol.replace('_', ' ')})`}
        title={`Treat ${variable.symbol.replace('_', '')} as a variable: its numbers are hidden from the equations, but changing it still shows the effect`}>
        {variable.symbol.split('_')[0]}{variable.symbol.includes('_') && <sub>{variable.symbol.split('_')[1]}</sub>}</button>}
    </label>
  )
}

function Graph({ title, values, t, duration, extra = [], color = COLORS.v }: { title: ReactNode; values: number[]; t: number; duration: number; color?: string; extra?: { values: number[]; color: string; dash?: boolean }[] }) {
  const end = sampleIndex(values, duration)
  const shown = values.slice(0, end + 1)
  const all = [...shown, ...extra.flatMap(s => s.values.slice(0, end + 1))]
  const lo = Math.min(0, ...all), hi = Math.max(1, ...all)
  const x = (time: number) => 44 + (time / duration) * 300
  const y = (v: number) => 108 - ((v - lo) / (hi - lo)) * 88
  const path = (series: number[]) => series.slice(0, end + 1).flatMap((v, i) => (i % 4 === 0 || i === end ? [`${x(sampleTime(i))},${y(v)}`] : [])).join(' ')
  return (
    <figure>
      <figcaption>{title} <b>{values[sampleIndex(values, t)].toFixed(2)}</b></figcaption>
      <svg viewBox="0 0 360 130">
        <path d={`M44 14V114H350M44 ${y(0)}H350`} fill="none" stroke="#5F5D58" />
        <text x="38" y={y(hi) + 4} textAnchor="end">{hi.toFixed(1)}</text>
        <text x="38" y={y(0) + 4} textAnchor="end">0</text>
        {lo < 0 && <text x="38" y={y(lo) + 4} textAnchor="end">{lo.toFixed(1)}</text>}
        <text x="344" y="127" textAnchor="end">{duration.toFixed(1)} s</text>
        {extra.map((s, i) => <polyline key={i} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? '4 4' : undefined} points={path(s.values)} />)}
        <polyline fill="none" stroke={color} strokeWidth="2" points={path(values)} />
        <path d={`M${x(t)} 14V114`} stroke="#A9C7F5" />
      </svg>
    </figure>
  )
}

export default function App() {
  const [initial] = useState(load)
  const [scene, setScene] = useState(initial.scene)
  const [view, setView] = useState(HOME)
  const [past, setPast] = useState<Scene[]>([])
  const [future, setFuture] = useState<Scene[]>([])
  const [selected, setSelected] = useState<string | null>(() => scene.blocks[0]?.id ?? scene.bodies?.[0]?.id ?? null)
  const [hl, setHl] = useState<string | null>(null)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  /** string or spring being tied: the picks made so far */
  const [tying, setTying] = useState<{ kind: 'string' | 'spring'; a?: string; over?: string } | null>(null)
  /** where the pointer is (in the world) while the second end of a spring or string is being chosen */
  const [aim, setAim] = useState<Vec | null>(null)
  const [message, setMessage] = useState(initial.problem)
  const svg = useRef<SVGSVGElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const viewRef = useRef(view)
  viewRef.current = view
  /** the pointer that began the current press, and whether two fingers have since taken it over */
  const lastDown = useRef(-1)
  const pinched = useRef(false)
  const lastEdit = useRef(0)
  // blocks and rotating bodies are stepped together: they touch, and strings and springs join them
  const { run, bodies: brun } = useMemo(() => simulateWorld(scene), [scene])
  const energy = useMemo(() => energies(scene, run), [scene, run])
  const duration = scene.bodies?.length ? Math.max(run.duration, brun.duration) : run.duration
  const senses = useMemo(() => sensesOf(scene, run), [scene, run])
  // with variables, two more runs show what depends on them: one at the starting values, one with them moved
  const compare = useMemo(() => {
    if (!scene.vars) return null
    const start = withValues(scene, key => scene.vars![key])
    const probe = withValues(scene, (_, field, now) => nudge(now, VAR_RANGE[field][0], VAR_RANGE[field][1]))
    const [a, b] = [simulateWorld(start), simulateWorld(probe)]
    return { start, probe, startRun: a.run, probeRun: b.run, startBodies: a.bodies, probeBodies: b.bodies }
  }, [scene])
  const pace = usePace()

  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(scene)) } catch { setMessage('Could not save in this browser. Use Export.') }
  }, [scene])

  const rewind = () => { setPlaying(false); setT(0) }
  const edit = (fn: (s: Scene) => Scene) => {
    rewind()
    setHl(null)
    setMessage('')
    // edits in quick succession (a drag, typing a number) undo as one step
    const now = Date.now()
    if (now - lastEdit.current > 400) setPast(p => [...p.slice(-99), scene])
    lastEdit.current = now
    setFuture([])
    setScene(fn)
  }
  const travel = (from: Scene[], setFrom: (s: Scene[]) => void, setTo: (fn: (s: Scene[]) => Scene[]) => void) => {
    const next = from.at(-1)
    if (!next) return
    rewind()
    setHl(null)
    setTying(null)
    lastEdit.current = 0
    setFrom(from.slice(0, -1))
    setTo(s => [...s, scene])
    setScene(next)
  }
  const undo = () => travel(past, setPast, setFuture)
  const redo = () => travel(future, setFuture, setPast)
  const replace = (next: Scene) => {
    lastEdit.current = 0
    edit(() => next)
    setTying(null)
    setSelected(next.blocks[0]?.id ?? next.bodies?.[0]?.id ?? null)
  }

  const patchBlock = (id: string, p: Partial<Block>) => edit(s => ({ ...s, blocks: s.blocks.map(b => (b.id === id ? { ...b, ...p } : b)) }))
  const patchBody = (id: string, p: Partial<Rigid>) => edit(s => ({ ...s, bodies: s.bodies?.map(b => (b.id === id ? { ...b, ...p } : b)) }))
  const patchSurface = (id: string, p: Partial<Surface>) => edit(s => syncAnchors({
    ...s,
    surfaces: s.surfaces.map(x => (x.id === id ? { ...x, ...p } : x)),
    blocks: s.blocks.map(b => (b.surf === id && p.len ? { ...b, s: Math.min(b.s, p.len) } : b)),
  }))
  /** a body whose surface is removed stays where it was, in the air */
  const freed = (s: Scene, b: Rigid): Rigid => {
    const p = startPose(s, b)
    return { ...b, surf: null, x: p.x, y: p.y, v0: p.vx, vy0: p.vy, phi: (p.th * 180) / Math.PI }
  }
  const patchWall = (id: string, p: Partial<Wall>) => edit(s => syncAnchors({ ...s, walls: s.walls?.map(w => (w.id === id ? { ...w, ...p } : w)) }))
  const remove = (id: string) => {
    setSelected(null)
    setTying(null)
    lastEdit.current = 0
    edit(s => ({
      ...s,
      surfaces: s.surfaces.filter(x => x.id !== id),
      bodies: s.bodies?.filter(b => b.id !== id).map(b => (b.surf === id ? freed(s, b) : b)),
      pulleys: s.pulleys.filter(x => x.id !== id),
      strings: s.strings.filter(l => ![l.id, l.a, l.b, l.over].includes(id)).map(l => (l.wall?.id === id ? { ...l, wall: undefined } : l)),
      // anchors on a deleted wall stay where they were, as fixed points
      walls: s.walls?.filter(w => w.id !== id),
      springs: s.springs.filter(k => ![k.id, k.a, k.b].includes(id)).map(k => (k.wall?.id === id ? { ...k, wall: undefined } : k)),
      // blocks whose support is removed stay where they were, in the air
      blocks: s.blocks.filter(b => b.id !== id).map(b => (b.surf === id || b.on === id ? { ...b, surf: null, on: null, s: 0, ...baseOf(s, b) } : b)),
    }))
  }
  const duplicate = () => {
    const b = scene.blocks.find(b => b.id === selected)
    if (!b) return
    const from = baseOf(scene, b)
    const copy = placeBlock(scene, { ...b, id: uid(), forces: b.forces.map(f => ({ ...f, id: uid() })) }, { x: from.x + 0.1, y: from.y })
    lastEdit.current = 0
    edit(s => ({ ...s, blocks: [...s.blocks, copy] }))
    setSelected(copy.id)
  }

  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const seconds = Math.max(0, now - last) / 1000
      last = now
      setT(v => step(v, seconds, duration, pace))
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, duration, pace.speed, pace.loop])
  useEffect(() => { if (t >= duration) setPlaying(false) }, [t, duration])

  const toggle = () => {
    if (!playing && t >= duration) setT(0)
    setPlaying(!playing)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return setTying(null)
      if ((e.target as HTMLElement).closest('input, select')) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key.toLowerCase()
      if (mod && k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo() }
      else if (mod && k === 'y') { e.preventDefault(); redo() }
      else if (mod && k === 'd') { e.preventDefault(); duplicate() }
      else if ((e.target as HTMLElement).closest('button')) return
      else if (e.code === 'Space') { e.preventDefault(); toggle() }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) remove(selected)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  /** client coordinates to canvas pixels */
  const local = (e: { clientX: number; clientY: number }) =>
    new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())

  const zoom = (factor: number, about?: Vec) => setView(v => {
    const w = Math.min(W * 2.5, Math.max(W / 4, v.w * factor))
    const p = about ?? { x: v.x + v.w / 2, y: v.y + (v.w * H) / W / 2 }
    return { w, x: p.x - ((p.x - v.x) * w) / v.w, y: p.y - ((p.y - v.y) * w) / v.w }
  })
  useEffect(() => {
    // React's wheel listener is passive, and the page must not scroll while zooming
    const el = svg.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      zoom(Math.exp(e.deltaY * 0.0012), local(e))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    // two touches pinch to zoom and pan together; one touch keeps dragging blocks and the canvas
    const touches = new Map<number, Vec>()
    let pinch: { start: typeof view; ids: number[]; a: DOMPoint; b: DOMPoint } | null = null
    const user = (inv: DOMMatrix, p: Vec) => new DOMPoint(p.x, p.y).matrixTransform(inv)
    const press = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return
      if (!touches.size) pinched.current = false
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (touches.size !== 2) return
      e.stopPropagation()
      pinched.current = true
      const [[ia, a], [ib, b]] = [...touches]
      const inv = el.getScreenCTM()!.inverse()
      pinch = { start: viewRef.current, ids: [ia, ib], a: user(inv, a), b: user(inv, b) }
      ;(pinch as { inv?: DOMMatrix }).inv = inv
    }
    const slide = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a, b] = pinch ? pinch.ids.map(i => touches.get(i)) : []
      if (!pinch || !a || !b) return
      const inv = (pinch as { inv?: DOMMatrix }).inv!
      setView(pinchView(pinch.start, pinch.a, pinch.b, user(inv, a), user(inv, b), W / 4, W * 2.5))
    }
    const lift = (e: PointerEvent) => {
      touches.delete(e.pointerId)
      if (touches.size < 2) pinch = null
    }
    const note = (e: PointerEvent) => { lastDown.current = e.pointerId }
    window.addEventListener('pointerdown', note, true)
    el.addEventListener('pointerdown', press, true)
    window.addEventListener('pointermove', slide)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    return () => {
      el.removeEventListener('wheel', wheel)
      window.removeEventListener('pointerdown', note, true)
      el.removeEventListener('pointerdown', press, true)
      window.removeEventListener('pointermove', slide)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
    }
  }, [])
  const world = (e: { clientX: number; clientY: number }) => { const p = local(e); return toWorld(p.x, p.y) }
  const inside = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
  }
  useEffect(() => {
    if (!tying?.a) return
    const follow = (e: PointerEvent) => setAim(inside(e) ? world(e) : null)
    window.addEventListener('pointermove', follow)
    return () => { window.removeEventListener('pointermove', follow); setAim(null) }
  }, [tying?.a])
  const drag = (move: (e: PointerEvent) => void, up?: (e: PointerEvent) => void) => {
    // only the finger that began the press moves it, and not once a pinch has taken over
    const id = lastDown.current
    const own = (e: PointerEvent) => id < 0 || e.pointerId === id
    const go = move
    move = e => { if (own(e) && !pinched.current) go(e) }
    const end = (e: PointerEvent) => {
      if (!own(e)) return
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      if (!pinched.current) up?.(e)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', end)
  }

  const addForce = (b: Block) => {
    lastEdit.current = 0
    patchBlock(b.id, { forces: [...b.forces, { id: uid(), mag: 5, angle: 0, at: null }] })
    setSelected(b.id)
  }
  const add = (tool: Tool, p: Vec) => {
    lastEdit.current = 0
    if (tool === 'force') {
      const hit = scene.blocks.find(b => Math.abs(p.x - baseOf(scene, b).x) < b.w / 2 && Math.abs(p.y - baseOf(scene, b).y - BH / 2) < BH)
      const target = hit ?? scene.blocks.find(b => b.id === selected)
      if (target) addForce(target)
      else setMessage('Drop a force onto a block.')
    } else if (tool === 'wall' || tool === 'ceiling') {
      const w = dropWall(tool, p)
      edit(s => ({ ...s, walls: [...(s.walls ?? []), w] }))
      setSelected(w.id)
    } else if (tool === 'block' || tool === 'wedge') {
      const b = placeBlock(scene, tool === 'wedge' ? newWedge() : newBlock(), p)
      edit(s => ({ ...s, blocks: [...s.blocks, b] }))
      setSelected(b.id)
    } else if (tool === 'disc' || tool === 'rod') {
      const b = dropRigid(scene, tool === 'disc' ? 'disc' : 'rod', p)
      edit(s => ({ ...s, bodies: [...(s.bodies ?? []), b] }))
      setSelected(b.id)
    } else if (tool === 'pulley') {
      const w = placePulley(scene, uid(), p)
      edit(s => ({ ...s, pulleys: [...s.pulleys, w] }))
      setSelected(w.id)
    } else {
      const s = dropSurface(scene, tool, p)
      edit(sc => ({ ...sc, surfaces: [...sc.surfaces, s] }))
      setSelected(s.id)
    }
  }

  /** while tying a string, a click on a block or pulley is a pick; returns true if it was used */
  const pick = (kind: 'block' | 'pulley', id: string) => {
    if (!tying) return false
    if (kind === 'pulley') {
      if (tying.a && tying.kind === 'string') setTying({ ...tying, over: id })
    } else if (!tying.a) setTying({ ...tying, a: id })
    else if (tying.a !== id) {
      const a = tying.a
      lastEdit.current = 0
      if (tying.kind === 'string') {
        const link = { id: uid(), a, b: id, over: tying.over ?? null }
        edit(s => ({ ...s, strings: [...s.strings, link] }))
        setSelected(id)
      } else {
        const [from, to] = [a, id].map(i => middleOf(scene, scene.blocks.find(b => b.id === i) ?? scene.bodies!.find(b => b.id === i)!))
        const spring = { id: uid(), a, b: id, x: 0, y: 0, k: 20, L0: Math.min(20, Math.max(0.05, Math.hypot(to.x - from.x, to.y - from.y))) }
        edit(s => ({ ...s, springs: [...s.springs, spring] }))
        setSelected(spring.id)
      }
      setTying(null)
    }
    return true
  }

  /** while tying, a press on a wall or empty space ties the second end of a spring or string there; true if it did */
  const fixEnd = (p: Vec) => {
    if (!tying?.a) return false
    const a = scene.blocks.find(b => b.id === tying.a) ?? scene.bodies!.find(b => b.id === tying.a)!
    lastEdit.current = 0
    if (tying.kind === 'spring') {
      const spring = anchorSpring(scene, a, p)
      edit(s => ({ ...s, springs: [...s.springs, spring] }))
      setSelected(spring.id)
    } else {
      const link = anchorString(scene, a, p, tying.over ?? null)
      edit(s => ({ ...s, strings: [...s.strings, link] }))
      setSelected(link.id)
    }
    setTying(null)
    return true
  }

  /** while tying, a press fixes the far end: a mouse at once, a finger where it is lifted, so the preview can follow it */
  const endAt = (e: ReactPointerEvent) => {
    if (!tying?.a) return false
    e.stopPropagation()
    if (e.pointerType !== 'touch') return fixEnd(world(e))
    setAim(world(e))
    drag(ev => setAim(world(ev)), ev => { if (inside(ev)) fixEnd(world(ev)) })
    return true
  }

  /** a press on empty canvas fixes a spring's far end, pans on drag, or deselects */
  const emptyDown = (e: ReactPointerEvent) => {
    if (endAt(e)) return

    const from = { x: e.clientX, y: e.clientY }
    const start = view
    const scale = svg.current!.getScreenCTM()!.a
    let moved = false
    drag(ev => {
      moved ||= Math.hypot(ev.clientX - from.x, ev.clientY - from.y) > 4
      if (moved) setView({ ...start, x: start.x - (ev.clientX - from.x) / scale, y: start.y - (ev.clientY - from.y) / scale })
    }, () => { if (!moved) setSelected(null) })
  }

  const toolDown = (tool: Tool) => (e: ReactPointerEvent) => {
    e.preventDefault()
    rewind()
    if (tool === 'string' || tool === 'spring') return setTying(tying?.kind === tool ? null : { kind: tool })
    setTying(null)
    drag(ev => {
      if (!inside(ev) || tool === 'force') setGhost(null)
      else if (tool === 'block' || tool === 'wedge') setGhost({ block: placeBlock(scene, tool === 'wedge' ? newWedge() : newBlock(), world(ev)) })
      else if (tool === 'wall' || tool === 'ceiling') setGhost({ wall: dropWall(tool, world(ev)) })
      else if (tool === 'pulley') setGhost({ pulley: placePulley(scene, 'ghost', world(ev)) })
      else if (tool === 'disc' || tool === 'rod') setGhost({ body: dropRigid(scene, tool === 'disc' ? 'disc' : 'rod', world(ev)) })
      else setGhost({ surface: dropSurface(scene, tool, world(ev)) })
    }, ev => {
      setGhost(null)
      if (inside(ev)) add(tool, world(ev))
    })
  }

  /** drags an object; `move` gets the offset from where the drag started */
  const dragObject = (e: ReactPointerEvent, id: string, move: (dx: number, dy: number) => void) => {
    e.stopPropagation()
    setSelected(id)
    rewind()
    lastEdit.current = 0
    const start = world(e)
    let moved = false
    drag(ev => {
      const p = world(ev)
      moved ||= Math.hypot(p.x - start.x, p.y - start.y) > 0.05
      if (moved) move(p.x - start.x, p.y - start.y)
    })
  }
  const blockDown = (e: ReactPointerEvent, b: Block) => {
    if (pick('block', b.id)) return e.stopPropagation()
    const from = baseOf(scene, b)
    dragObject(e, b.id, (dx, dy) => {
      const { surf, on, s, x, y } = placeBlock(scene, b, { x: from.x + dx, y: from.y + dy })
      patchBlock(b.id, { surf, on, s, x, y })
    })
  }
  const bodyDown = (e: ReactPointerEvent, b: Rigid) => {
    if (pick('block', b.id)) return e.stopPropagation()
    const from = startPose(scene, b)
    dragObject(e, b.id, (dx, dy) => {
      const next = placeRigid(scene, b, { x: from.x + dx, y: from.y + dy })
      edit(s => ({ ...s, bodies: s.bodies?.map(o => (o.id === b.id ? next : o)) }))
    })
  }
  const surfaceDown = (e: ReactPointerEvent, s: Surface) =>
    endAt(e) || dragObject(e, s.id, (dx, dy) => {
      const { x, y } = placeSurface(scene, s, s.x + dx, s.y + dy)
      patchSurface(s.id, { x, y })
    })
  const wallDown = (e: ReactPointerEvent, w: Wall) => {
    if (endAt(e)) return
    dragObject(e, w.id, (dx, dy) => {
      patchWall(w.id, { x: Math.max(-50, Math.min(50, round(w.x + dx, 0.25))), y: Math.max(0, Math.min(50, round(w.y + dy, 0.25))) })
    })
  }
  const pulleyDown = (e: ReactPointerEvent, w: Pulley) => {
    if (pick('pulley', w.id)) return e.stopPropagation()
    dragObject(e, w.id, (dx, dy) => {
      const next = placePulley(scene, w.id, { x: w.x + dx, y: w.y + dy })
      edit(s => ({ ...s, pulleys: s.pulleys.map(p => (p.id === w.id ? next : p)) }))
    })
  }
  const forceDown = (e: ReactPointerEvent, blockId: string, forceId: string, centre: Vec) => {
    e.stopPropagation()
    rewind()
    lastEdit.current = 0
    const b = scene.blocks.find(b => b.id === blockId)!
    const ref = frameAngle(scene, b)
    drag(ev => {
      const p = local(ev)
      const dx = p.x - centre.x, dy = centre.y - p.y
      const angle = ((round((Math.atan2(dy, dx) * 180) / Math.PI - ref, 5) + 540) % 360) - 180
      const mag = Math.min(1000, round(Math.hypot(dx, dy) / pxPerNewton(b), 0.5))
      patchBlock(blockId, { forces: b.forces.map(f => (f.id === forceId ? { ...f, mag, angle } : f)) })
    })
  }

  const exportScene = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(scene, null, 2)], { type: 'application/json' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: 'axion-config.json' })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const importScene = async (f: File | undefined) => {
    if (!f) return
    try {
      if (f.size > 200_000) throw new Error('file is too large')
      replace(parseScene(await f.text()))
    } catch (e) {
      setMessage(`Could not import: ${e instanceof Error ? e.message : e}`)
    }
  }

  const poses: Record<string, Sample> = {}
  for (const b of scene.blocks) poses[b.id] = run.samples[b.id][sampleIndex(run.samples[b.id], t)]
  const bposes: Record<string, RSample> = {}
  for (const b of scene.bodies ?? []) bposes[b.id] = brun.samples[b.id][sampleIndex(brun.samples[b.id], t)]
  const block = scene.blocks.find(b => b.id === selected)
  const rigid = scene.bodies?.find(b => b.id === selected)
  const surface = scene.surfaces.find(s => s.id === selected)
  const wall = scene.walls?.find(w => w.id === selected)
  const pulley = scene.pulleys.find(p => p.id === selected)
  const link = scene.strings.find(l => l.id === selected)
  const spring = scene.springs.find(k => k.id === selected)
  const group = block ? groupOf(scene, poses, block.id) : []
  /** a string or spring end on a rotating body can be held away from its centre */
  const heldOn = (id: string | null) => !!scene.bodies?.some(b => b.id === id)

  let graphs: ReactNode = <p className="empty">Select a block or a rotating body to see its graphs.</p>
  if (rigid) {
    const samples = brun.samples[rigid.id]
    const e = bodyEnergy(rigid, samples)
    graphs = <>
      <Graph title="Speed of the centre, m/s" t={t} duration={duration} values={samples.map(p => Math.hypot(p.vx, p.vy))} />
      <Graph title="Angular velocity (counter-clockwise +), rad/s" color={COLORS.a} t={t} duration={duration} values={samples.map(p => p.w)} />
      <Graph t={t} duration={duration} values={e.Kt} extra={[{ values: e.Kr, color: COLORS.a }, { values: e.Kt.map((k, i) => k + e.Kr[i]), color: '#A9C7F5' }]}
        title={<>Kinetic energy, J: <span style={{ color: COLORS.v }}>translational</span> <span style={{ color: COLORS.a }}>rotational</span> <span style={{ color: '#A9C7F5' }}>total</span></>} />
    </>
  } else if (block) {
    const samples = run.samples[block.id]
    const d = senses[block.id]
    const { v, x } = alongPath(scene, block.id, samples, d)
    const axis = `${directionName(axisOf(scene, block.id, samples[0]), d)} +`
    const flying = samples.some(s => s.surf === null && s.on === null && axisOf(scene, block.id, s).x === 1)
    // the dashed line is the motion with every variable at its starting value
    const before = compare && alongPath(compare.start, block.id, compare.startRun.samples[block.id], d)
    const ghosted = (values?: number[]) => (values ? [{ values, color: '#8A877F', dash: true }] : [])
    const color = blockColor(scene, block.id)
    graphs = <>
      <Graph color={color} extra={ghosted(before?.v)} title={`Velocity (${axis}), m/s`} t={t} duration={duration} values={v} />
      <Graph color={color} extra={ghosted(before?.x)} title={`Displacement (${axis}), m`} t={t} duration={duration} values={x} />
      {flying && <Graph title="Vertical velocity (up +), m/s" t={t} duration={duration} values={samples.map(s => s.vy)} />}
      <Graph t={t} duration={duration} values={energy.K} extra={[{ values: energy.U, color: COLORS.a }, { values: energy.E, color: '#A9C7F5' }]}
        title={<>Energy, J: <span style={{ color: COLORS.v }}>K</span> <span style={{ color: COLORS.a }}>U</span> <span style={{ color: '#A9C7F5' }}>K+U</span></>} />
    </>
  }

  const equations = () => {
    const at = (from: Scene, of: typeof run) => Equations({
      scene: from, ids: group, senses, hl, setHl, impacts: of.impacts.filter(hit => t === 0 || hit.t <= t),
      poses: Object.fromEntries(from.blocks.map(b => [b.id, of.samples[b.id][sampleIndex(of.samples[b.id], t)]])),
    })
    const now = at(scene, run)
    return compare ? maskTree(now, at(compare.start, compare.startRun), at(compare.probe, compare.probeRun)) : now
  }
  const bodyEquations = (b: Rigid) => {
    const at = (from: Scene, of: typeof brun) => {
      const body = from.bodies!.find(o => o.id === b.id)!
      const list = of.samples[b.id]
      return RigidEquations({ scene: from, b: body, s: list[sampleIndex(list, t)], kicks: of.kicks.filter(hit => t === 0 || hit.t <= t), hl, setHl })
    }
    const now = at(scene, brun)
    return compare ? maskTree(now, at(compare.start, compare.startBodies), at(compare.probe, compare.probeBodies)) : now
  }
  /** props that let an input be marked as a variable */
  const variable = (key: string, now: number, symbol: string) => ({
    symbol,
    on: !!scene.vars && key in scene.vars,
    toggle: () => {
      lastEdit.current = 0
      edit(s => {
        const vars = { ...s.vars }
        if (key in vars) delete vars[key]
        else vars[key] = now
        return { ...s, vars: Object.keys(vars).length ? vars : undefined }
      })
    },
  })

  // how a block's initial velocity and given acceleration are measured
  const resting = block && (block.surf || block.on)
  const hanging = block && !resting && scene.strings.some(l => l.a === block.id || l.b === block.id)
  const surfAngle = block && resting ? frameAngle(scene, block) : undefined
  const alongName = surfAngle === undefined ? (hanging ? 'up +' : 'right +') : surfAngle > 0 ? 'up-slope +' : surfAngle < 0 ? 'down-slope +' : 'right +'
  const hint = tying && (!tying.a ? `${tying.kind === 'string' ? 'String' : 'Spring'}: click the first block.`
    : tying.kind === 'spring' ? 'Click a second block, a wall, surface or empty space to fix the other end, or a spring at this block to join it in series. Esc cancels.'
    : tying.over ? 'Now click the second block, or a wall to tie the other end.' : 'Click a pulley to pass over it, a second block, or a wall to tie the other end.')

  return (
    <main data-vars={compare ? '' : undefined}>
      <header>
        <a href="#/" className="home" aria-label="Axion home"><b>Axion</b></a>
        <ModuleSelect />
        <button aria-pressed={!scene.smooth} onClick={() => { lastEdit.current = 0; edit(s => ({ ...s, smooth: !s.smooth })) }}>
          Friction {scene.smooth ? 'off' : 'on'}
        </button>
        <label className="restitution" title="Coefficient of restitution between blocks: 0 sticks, 1 is elastic">
          e <input type="number" min={0} max={1} step={0.1} value={scene.e}
            onChange={ev => { const e = ev.target.valueAsNumber; if (e >= 0 && e <= 1) edit(s => ({ ...s, e })) }} />
        </label>
        <button aria-pressed={!!scene.numbered} title="Name blocks 1, 2, 3 or A, B, C" onClick={() => { lastEdit.current = 0; edit(s => ({ ...s, numbered: s.numbered ? undefined : true })) }}>
          {scene.numbered ? 'Names 1 2' : 'Names A B'}
        </button>
        <GraphsToggle />
        <span />
        <button onClick={undo} disabled={!past.length} title="Ctrl+Z">Undo</button>
        <button onClick={redo} disabled={!future.length} title="Ctrl+Y">Redo</button>
        <Select label="Load an example" value="" placeholder="Examples" options={Object.keys(EXAMPLES).map(name => ({ value: name, label: name }))} onChange={name => replace(EXAMPLES[name]())} />
        <button onClick={() => file.current!.click()}>Import</button>
        <input ref={file} type="file" accept=".json,application/json" hidden
          onChange={e => { importScene(e.target.files?.[0]); e.target.value = '' }} />
        <button onClick={exportScene} title="Download this setup as a file">Export</button>
        <button onClick={() => setView(HOME)} title="Scroll to zoom, drag empty space to pan">Reset view</button>
        <button onClick={() => replace(emptyScene())}>Clear</button>
      </header>
      <nav aria-label="Objects">
        {Object.keys(ICONS).map(name => {
          const tool = name.toLowerCase() as Tool
          const joins = tool === 'string' || tool === 'spring'
          return (
            <button key={name} aria-pressed={joins ? tying?.kind === tool : undefined}
              title={joins ? 'Click, then pick what to join' : 'Drag onto the canvas'}
              onPointerDown={toolDown(tool)}
              onClick={e => {
                if (e.detail !== 0) return // keyboard only; the mouse drags
                if (joins) setTying(tying?.kind === tool ? null : { kind: tool as 'string' | 'spring' })
                else add(tool, toWorld(view.x + view.w / 2, view.y + (view.w * H) / W / 2))
              }}>
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{ICONS[name]}</svg>{name}
            </button>
          )
        })}
      </nav>
      <div className="stage">
        <Canvas scene={scene} poses={poses} selected={selected} group={group} ghost={ghost} svgRef={svg} hl={hl}
          bposes={bposes} onBodyDown={bodyDown} onBlockDown={blockDown} onSurfaceDown={surfaceDown} onWallDown={wallDown} onPulleyDown={pulleyDown} onForceDown={forceDown}
          onStringDown={(e, id) => { e.stopPropagation(); setSelected(id) }}
          tie={tying?.a && aim ? { a: tying.a, kind: tying.kind, ...tieTarget(scene, scene.blocks.find(b => b.id === tying.a) ?? scene.bodies!.find(b => b.id === tying.a)!, aim, tying.kind) } : null}
          onSpringDown={(e, id) => {
            e.stopPropagation()
            if (tying?.kind === 'spring' && tying.a) {
              // tying onto a spring that ends at the same block joins them in series
              const old = scene.springs.find(k => k.id === id)!
              const chain = tieSeries(scene, scene.blocks.find(b => b.id === tying.a) ?? scene.bodies!.find(b => b.id === tying.a)!, old)
              if (!chain) { endAt(e); return }
              edit(s => ({ ...s, springs: s.springs.map(k => (k.id === id ? chain : k)) }))
              setTying(null)
            }
            setSelected(id)
          }}
          onEmptyDown={emptyDown} view={view} impacts={run.impacts} t={t} />
        <Trail off={playing || !!ghost} />
        <SelectTag label={rigid ? bodyName(scene, rigid.id) : block ? `${isWedge(block) ? 'Wedge' : 'Block'} ${scene.blocks.length > 1 ? blockName(scene, block.id) : ''}`.trim() : surface ? 'Surface' : wall ? (wall.angle === 0 && wall.side === -1 ? 'Ceiling' : 'Wall') : pulley ? 'Pulley' : spring ? 'Spring' : link ? 'String' : null} />
        <p className="notice" role="status">
          {hint || message || (run.conflict ? 'The given accelerations contradict the strings or contacts.'
            : scene.time && scene.blocks.length > 0 && run.duration < scene.time - 0.1 ? `Ends at ${run.duration.toFixed(1)} s: the blocks leave the scene or reach a pulley.` : '')}
        </p>
        <ul className="legend" aria-label="Legend">
          <li><i style={{ borderColor: COLORS.force }} />Weight, N, f, T, R</li>
          {scene.blocks.flatMap(b => b.forces.map(f => (
            <li key={f.id}><i style={{ borderColor: appliedColor(scene, f.id) }} />
              {symbolOf(scene, b.id, { kind: 'applied', key: f.id }).join('')} applied
            </li>
          )))}
          {(scene.bodies ?? []).flatMap(b => b.forces.map(f => (
            <li key={f.id}><i style={{ borderColor: appliedColor(scene, f.id) }} />
              {f.kind === 'torque' ? (f.at === null ? 'τ' : 'L') : symbolOf(scene, b.id, { kind: 'applied', key: f.id }).join('')} applied
            </li>
          )))}
          {scene.blocks.some(b => b.accel !== null) && <li><i style={{ borderColor: COLORS.drive }} />Force required</li>}
          <li><i style={{ borderColor: COLORS.v }} />Velocity</li>
          <li><i style={{ borderColor: COLORS.a, borderTopStyle: 'dashed' }} />Acceleration</li>
        </ul>
        {(block || rigid || surface || wall || pulley || link || spring) && (
          <aside className="props" key={selected}>
            <h2>{rigid ? bodyName(scene, rigid.id) : block ? `${isWedge(block) ? 'Wedge' : 'Block'} ${scene.blocks.length > 1 ? blockName(scene, block.id) : ''}` : surface ? 'Surface' : wall ? (wall.angle === 0 && wall.side === -1 ? 'Ceiling' : 'Wall') : pulley ? 'Pulley' : spring ? 'Spring' : 'String'}</h2>
            {rigid && (() => {
              const round = isRound(rigid), resting = !!rigid.surf
              const hinge = rigid.hinge !== null
              const key = (f: (typeof rigid.forces)[number]) => symbolOf(scene, rigid.id, { kind: 'applied', key: f.id })
              return <>
                <label className="kind">
                  <span>shape</span>
                  <Select label="Shape" value={rigid.shape} options={[{ value: 'disc', label: 'Disc, I = ½mR²' }, { value: 'ring', label: 'Ring, I = mR²' }, { value: 'sphere', label: 'Solid sphere, I = ⅖mR²' }, { value: 'rod', label: 'Rod, I = mL²/12' }]}
                    onChange={v => {
                      const shape = v as Shape
                      patchBody(rigid.id, shape === 'rod' ? { shape, size: 2, hinge: null } : rigid.shape === 'rod' ? { shape, size: 0.5, hinge: null } : { shape })
                    }} />
                </label>
                <Field label="mass" unit="kg" min={0.1} max={100} step={0.5} variable={variable(`${rigid.id}.mass`, rigid.mass, 'm')} value={rigid.mass} onChange={mass => patchBody(rigid.id, { mass })} />
                <Field label={round ? 'radius R' : 'length L'} unit="m" min={round ? 0.2 : 0.5} max={round ? 1.5 : 6} step={0.1} value={rigid.size} onChange={size => patchBody(rigid.id, { size })} />
                {(round || resting) && <>
                  <Field label={<>μ<sub>s</sub></>} variable={variable(`${rigid.id}.mus`, rigid.mus, 'μ_s')} disabled={scene.smooth} min={0} max={2} step={0.05} value={rigid.mus} onChange={mus => patchBody(rigid.id, { mus, muk: Math.min(mus, rigid.muk) })} />
                  <Field label={<>μ<sub>k</sub></>} variable={variable(`${rigid.id}.muk`, rigid.muk, 'μ_k')} disabled={scene.smooth} min={0} max={2} step={0.05} value={rigid.muk} onChange={muk => patchBody(rigid.id, { muk, mus: Math.max(muk, rigid.mus) })} />
                </>}
                {!round && !resting && <>
                  <label className="check">
                    <input type="checkbox" checked={hinge} onChange={e => patchBody(rigid.id, { hinge: e.target.checked ? -rigid.size / 2 : null })} />
                    <span>Hinged</span>
                  </label>
                  {hinge && <Field label="hinge at" unit="m" min={-rigid.size / 2} max={rigid.size / 2} step={0.1} value={rigid.hinge!} onChange={h => patchBody(rigid.id, { hinge: h })} />}
                </>}
                <h3>Motion</h3>
                {!(hinge && !resting) && <Field label="initial v" unit="m/s" min={-30} max={30} step={0.5} value={rigid.v0} onChange={v0 => patchBody(rigid.id, { v0 })} />}
                {!resting && !hinge && <Field label="initial v↑" unit="m/s" min={-30} max={30} step={0.5} value={rigid.vy0} onChange={vy0 => patchBody(rigid.id, { vy0 })} />}
                {!(resting && !round) && <Field label="initial ω" unit="rad/s" min={-100} max={100} step={0.5} value={rigid.w0} onChange={w0 => patchBody(rigid.id, { w0 })} />}
                {(round || !resting) && <Field label={round ? 'mark angle' : 'angle'} unit="°" min={-360} max={360} step={5} value={rigid.phi} onChange={phi => patchBody(rigid.id, { phi })} />}
                <p>Counter-clockwise is positive. A rolling disc moving right turns clockwise, so ω is negative.</p>
                {rigid.forces.map(f => {
                  const set = (p: Partial<typeof f>) => patchBody(rigid.id, { forces: rigid.forces.map(x => (x.id === f.id ? { ...x, ...p } : x)) })
                  const torque = f.kind === 'torque'
                  const name = torque ? (f.at === null ? 'τ' : 'L') + key(f)[1] : key(f).join('')
                  return (
                    <fieldset key={f.id}>
                      <legend style={{ color: appliedColor(scene, f.id) }}>{name} <button aria-label={`Remove ${name}`} onClick={() => patchBody(rigid.id, { forces: rigid.forces.filter(x => x.id !== f.id) })}><Icon name="close" size={14} /></button></legend>
                      <label className="kind">
                        <span>type</span>
                        <Select label="Force type" value={f.at === null ? 'steady' : 'impulse'} options={[{ value: 'steady', label: 'Steady' }, { value: 'impulse', label: 'Instantaneous' }]} onChange={v => set({ at: v === 'steady' ? null : 0.5 })} />
                      </label>
                      <Field label="size" variable={variable(`${f.id}.mag`, f.mag, torque ? 'τ' : key(f).join('_').replace(/_$/, ''))} unit={torque ? (f.at === null ? 'N·m' : 'N·m·s') : f.at === null ? 'N' : 'N·s'} min={torque ? -1000 : 0} max={1000} step={0.5} value={f.mag} onChange={mag => set({ mag })} />
                      {f.at !== null && <Field label="at time" unit="s" min={0} max={9} step={0.1} value={f.at} onChange={at => set({ at })} />}
                      {!torque && <Field label="angle" unit="°" min={-180} max={180} step={5} value={f.angle} onChange={angle => set({ angle })} />}
                      {!torque && <Field label={round ? 'height' : 'along rod'} unit="m" min={-6} max={6} step={0.05} value={f.d} onChange={d => set({ d })} />}
                    </fieldset>
                  )
                })}
                <button onClick={() => { lastEdit.current = 0; patchBody(rigid.id, { forces: [...rigid.forces, { id: uid(), kind: 'force', mag: 5, angle: 0, at: null, d: rigid.shape === 'rod' ? rigid.size / 2 : rigid.size }] }) }}>Add force</button>
                <button onClick={() => { lastEdit.current = 0; patchBody(rigid.id, { forces: [...rigid.forces, { id: uid(), kind: 'torque', mag: 2, angle: 0, at: null, d: 0 }] }) }}>Add torque</button>
                <p>It rolls, slips, lands and bounces on surfaces, walls, blocks, wedges and other bodies (restitution e, friction μ), and strings and springs can be tied to it. Height is measured from the centre along the surface normal (R is the top), and a rod's offset along the rod. A rod resting on an end can tip over.</p>
              </>
            })()}
            {block && <>
              <Field label="mass" unit="kg" min={0.1} max={100} step={0.5} variable={variable(`${block.id}.mass`, block.mass, massSymbol(scene, block.id))} value={block.mass} onChange={mass => patchBlock(block.id, { mass })} />
              <Field label={isWedge(block) ? 'base' : 'width'} unit="m" min={0.4} max={5} step={0.2} value={block.w} onChange={w => patchBlock(block.id, { w })} />
              {isWedge(block) && <>
                <Field label="face θ" unit="°" min={5} max={80} step={5} value={Math.abs(block.wedge!)} onChange={v => patchBlock(block.id, { wedge: Math.sign(block.wedge!) * v })} />
                <label className="kind">
                  <span>rises to</span>
                  <Select label="Side" value={block.wedge! > 0 ? 'right' : 'left'} options={[{ value: 'right', label: 'the right' }, { value: 'left', label: 'the left' }]}
                    onChange={v => patchBlock(block.id, { wedge: (v === 'right' ? 1 : -1) * Math.abs(block.wedge!) })} />
                </label>
              </>}
              <Field label={<>μ<sub>s</sub></>} variable={variable(`${block.id}.mus`, block.mus, 'μ_s')} disabled={scene.smooth} min={0} max={2} step={0.05} value={block.mus} onChange={mus => patchBlock(block.id, { mus, muk: Math.min(mus, block.muk) })} />
              <Field label={<>μ<sub>k</sub></>} variable={variable(`${block.id}.muk`, block.muk, 'μ_k')} disabled={scene.smooth} min={0} max={2} step={0.05} value={block.muk} onChange={muk => patchBlock(block.id, { muk, mus: Math.max(muk, block.mus) })} />
              <h3>Motion ({alongName})</h3>
              {hanging
                ? <Field label="initial v" unit="m/s" min={-30} max={30} step={0.5} value={block.vy0} onChange={vy0 => patchBlock(block.id, { vy0 })} />
                : <Field label="initial v" unit="m/s" min={-30} max={30} step={0.5} value={block.v0} onChange={v0 => patchBlock(block.id, { v0 })} />}
              {!resting && !hanging && <Field label="initial v↑" unit="m/s" min={-30} max={30} step={0.5} value={block.vy0} onChange={vy0 => patchBlock(block.id, { vy0 })} />}
              <label className="check">
                <input type="checkbox" checked={block.accel !== null} onChange={e => patchBlock(block.id, { accel: e.target.checked ? 0 : null })} />
                <span>Set acceleration</span>
              </label>
              {block.accel !== null && <Field label="a" unit="m/s²" min={-30} max={30} step={0.5} value={block.accel} onChange={accel => patchBlock(block.id, { accel })} />}
              {block.forces.map(f => {
                const set = (p: Partial<typeof f>) => patchBlock(block.id, { forces: block.forces.map(x => (x.id === f.id ? { ...x, ...p } : x)) })
                const name = symbolOf(scene, block.id, { kind: 'applied', key: f.id }).join('')
                return (
                  <fieldset key={f.id}>
                    <legend style={{ color: appliedColor(scene, f.id) }}>{name} <button aria-label={`Remove ${name}`} onClick={() => patchBlock(block.id, { forces: block.forces.filter(x => x.id !== f.id) })}><Icon name="close" size={14} /></button></legend>
                    <label className="kind">
                      <span>type</span>
                      <Select label="Force type" value={f.at === null ? 'steady' : 'impulse'} options={[{ value: 'steady', label: 'Steady' }, { value: 'impulse', label: 'Instantaneous' }]} onChange={v => set({ at: v === 'steady' ? null : 0.5 })} />
                    </label>
                    <Field label="size" variable={variable(`${f.id}.mag`, f.mag, symbolOf(scene, block.id, { kind: 'applied', key: f.id }).join('_').replace(/_$/, ''))} unit={f.at === null ? 'N' : 'N·s'} min={0} max={1000} step={0.5} value={f.mag} onChange={mag => set({ mag })} />
                    {f.at !== null && <Field label="at time" unit="s" min={0} max={9} step={0.1} value={f.at} onChange={at => set({ at })} />}
                    <Field label="angle" unit="°" min={-180} max={180} step={5} value={f.angle} onChange={angle => set({ angle })} />
                  </fieldset>
                )
              })}
              <button onClick={() => addForce(block)}>Add force</button>
              <button onClick={duplicate} title="Ctrl+D">Duplicate</button>
            </>}
            {surface && <>
              <Field label="θ" unit="°" min={-80} max={80} step={5} value={surface.angle} onChange={angle => patchSurface(surface.id, { angle })} />
              <Field label="length" unit="m" min={0.5} max={20} step={0.5} value={surface.len} onChange={len => patchSurface(surface.id, { len })} />
            </>}
 {wall && <>
              <Field label="x" unit="m" min={-50} max={50} step={0.25} value={wall.x} onChange={x => patchWall(wall.id, { x })} />
              <Field label="y" unit="m" min={0} max={50} step={0.25} value={wall.y} onChange={y => patchWall(wall.id, { y })} />
              <Field label="length" unit="m" min={0.5} max={20} step={0.5} value={wall.len} onChange={len => patchWall(wall.id, { len })} />
              <Field label="θ" unit="°" min={-180} max={180} step={5} value={wall.angle} onChange={angle => patchWall(wall.id, { angle })} />
              <button onClick={() => { lastEdit.current = 0; patchWall(wall.id, { side: wall.side === 1 ? -1 : 1 }) }}>Flip side</button>
              <p>Fixed and rigid; the hatching is its solid side. Blocks bounce off it with e, press against it, and rub on it with their own μ. Tie a spring or string to it with the Spring or String tool.</p>
            </>}
            {pulley && <>
              <Field label="mass" unit="kg" min={0} max={100} step={0.5} value={pulley.mass ?? 0}
                onChange={mass => edit(s => ({ ...s, pulleys: s.pulleys.map(p => (p.id === pulley.id ? { ...p, mass: mass >= 0.1 ? mass : undefined } : p)) }))} />
              <p>Fixed axle, no friction. Mass 0 is an ideal pulley; otherwise it is a uniform disc. Drop it near the end of a surface to snap.</p>
            </>}
            {link && <>
              {heldOn(link.a) && <Field label="held at" unit="m" min={-6} max={6} step={0.05} value={link.d ?? 0}
                onChange={d => edit(s => ({ ...s, strings: s.strings.map(l => (l.id === link.id ? { ...l, d } : l)) }))} />}
              {link.over && link.b && !heldOn(link.a) && !heldOn(link.b) && <label className="kind">
                <span>movable</span>
                <Select label="Movable pulley" value={link.movable ? link.a ?? '' : ''} options={[{ value: '', label: 'None' }, ...[link.a, link.b].filter((id): id is string => id !== null).map(id => ({ value: id, label: `Pulley on block ${blockName(scene, id)}` }))]}
                  onChange={id => {
                    // the movable end is stored as end a
                    edit(s => ({ ...s, strings: s.strings.map(l => (l.id !== link.id ? l
                      : { id: l.id, over: l.over, a: id === l.b ? l.b! : l.a, b: id === l.b ? l.a : l.b, ...(id ? { movable: true } : {}) })) }))
                  }} />
              </label>}
              <p>Light and inextensible. A movable pulley is light and hangs the block on two lengths of string; use it on a hanging block.{heldOn(link.a) && ` On a round body, "held at" R winds it on the rim (−R the other side) and 0 ties it to the axle; on a rod it is the distance along it.`}</p>
            </>}
            {spring && (() => {
              const set = (p: Partial<typeof spring>) => edit(s => ({ ...s, springs: s.springs.map(k => (k.id === spring.id ? { ...k, ...p } : k)) }))
              return <>
                <Field label="k" unit="N/m" min={0.1} max={2000} step={5} value={spring.k} onChange={k => set({ k })} />
                <Field label="natural" unit="m" min={0.05} max={20} step={0.1} value={spring.L0} onChange={L0 => set({ L0 })} />
                {heldOn(spring.a) && <Field label="held at" unit="m" min={-6} max={6} step={0.05} value={spring.d ?? 0} onChange={d => set({ d })} />}
                {spring.series
                  ? <>
                    <Field label="k in series" unit="N/m" min={0.1} max={2000} step={5} value={spring.series.k} onChange={k => set({ series: { ...spring.series!, k } })} />
                    <Field label="natural" unit="m" min={0.05} max={20} step={0.1} value={spring.series.L0} onChange={L0 => set({ series: { ...spring.series!, L0 } })} />
                    <p>Two springs in series, joined at a massless knot (the dot): they carry the same tension, so together k = k₁k₂/(k₁ + k₂) = {springEq(spring).k.toFixed(2)} N/m. The first pair of fields is the spring next to the block.</p>
                    <button onClick={() => set({ series: undefined })}>Remove the second spring</button>
                  </>
                  : <button onClick={() => set({ series: { k: spring.k, L0: spring.L0 } })}>Add a spring in series</button>}
                <p>Light and ideal. A natural length different from the drawn one starts it stretched or compressed.</p>
              </>
            })()}
            <button onClick={() => remove(selected!)}>Delete</button>
          </aside>
        )}
      </div>
      <div className="transport">
        <button className="play" onClick={toggle} disabled={!scene.blocks.length && !scene.bodies?.length}>{playing ? <><Icon name="pause" size={14} /> Pause</> : <><Icon name="play" size={14} /> Play</>}</button>
        <button onClick={rewind}><Icon name="reset" size={14} /> Reset</button>
        <input type="range" aria-label="Time" min={0} max={duration} step={0.01} value={t} onChange={e => { setPlaying(false); setT(+e.target.value) }} />
        <output>{t.toFixed(2)} s</output>
        <Pace {...pace} />
        <Select label="Run length" title="How long to simulate" value={scene.time ?? ''} options={[{ value: '', label: 'Auto length' }, ...[10, 20, 30, 60].map(s => ({ value: s, label: `${s} s` }))]}
          onChange={v => { const time = +v; edit(s => ({ ...s, time: time || undefined })) }} />
      </div>
      <div className="graphs">{graphs}</div>
      <div className="equations">
        <h2>Equations</h2>
        {compare && <section className="varnote"><p>Some values are variables. <b>×1.50</b> means 1.5 times the starting value; the dashed graph line is the start. <b>?</b> means it started at zero, so there is no ratio.</p></section>}
        {rigid
          ? bodyEquations(rigid)
          : block
            ? <>
              {equations()}
              {constraintLines(scene, group, poses, !compare).map(([title, math, note]) => (
                <section key={title}>
                  <h3>{title}</h3>
                  {math && <Maths src={math} />}
                  {note && <p className="num">{note}</p>}
                </section>
              ))}
            </>
            : <section><p>Select a block or a rotating body to see its equations.</p></section>}
      </div>
    </main>
  )
}
