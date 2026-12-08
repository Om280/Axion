import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import Canvas, { H, pxPerNewton, toWorld, W, type Ghost } from './Canvas.tsx'
import Equations, { groupOf } from './equations.tsx'
import ModuleSelect from './ModuleSelect.tsx'
import Trail from './Trail.tsx'
import { energies,
  alongPath, axisOf, baseOf, BH, centreAt, directionName, frameAngle, pointAt, sampleIndex, sampleTime, senses as sensesOf, simulate,
  type Block, type Sample, type Scene, type Surface, type Pulley, type Vec,
} from './physics.ts'
import { anchorSpring, emptyScene, EXAMPLES, newBlock, parseScene, placeBlock, placePulley, placeSurface, uid } from './scene.ts'
import { appliedColor, blockName, COLORS, symbolOf } from './symbols.ts'

const SAVE_KEY = 'axion-scene'
const round = (v: number, step: number) => Math.round(v / step) * step

type Tool = 'block' | 'surface' | 'incline' | 'force' | 'string' | 'pulley' | 'spring'
const ICONS: Record<string, ReactNode> = {
  Block: <rect x="5" y="7" width="14" height="11" />,
  Surface: <path d="M3 17H21M5 21l3-4M11 21l3-4M17 21l3-4" />,
  Incline: <path d="M3 19H21V7Z" />,
  Force: <path d="M4 20L19 5M11 5h8v8" />,
  String: <path d="M4 6c6 0 10 12 16 12" />,
  Pulley: <><circle cx="12" cy="13" r="6" /><path d="M12 13V3" /></>,
  Spring: <path d="M3 12h3l2-5 3 10 3-10 3 10 2-5h2" />,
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

function Field({ label, value, min, max, step, unit, disabled, onChange }: { label: ReactNode; value: number; min: number; max: number; step: number; unit?: string; disabled?: boolean; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label>
      <span>{label}</span>
      <input type="number" min={min} max={max} step={step} disabled={disabled} value={draft ?? Math.round(value * 100) / 100}
        onChange={e => {
          setDraft(e.target.value)
          const v = e.target.valueAsNumber
          if (v >= min && v <= max) onChange(v)
        }}
        onBlur={() => setDraft(null)} />
      <i>{unit}</i>
    </label>
  )
}

function Graph({ title, values, t, duration, extra = [] }: { title: ReactNode; values: number[]; t: number; duration: number; extra?: { values: number[]; color: string }[] }) {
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
        <polyline fill="none" stroke={COLORS.v} strokeWidth="2" points={path(values)} />
        {extra.map(s => <polyline key={s.color} fill="none" stroke={s.color} strokeWidth="2" points={path(s.values)} />)}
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
  const [selected, setSelected] = useState<string | null>(() => scene.blocks[0]?.id ?? null)
  const [hl, setHl] = useState<string | null>(null)
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [ghost, setGhost] = useState<Ghost | null>(null)
  /** string or spring being tied: the picks made so far */
  const [tying, setTying] = useState<{ kind: 'string' | 'spring'; a?: string; over?: string } | null>(null)
  const [message, setMessage] = useState(initial.problem)
  const svg = useRef<SVGSVGElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const lastEdit = useRef(0)
  const run = useMemo(() => simulate(scene), [scene])
  const energy = useMemo(() => energies(scene, run), [scene, run])
  const senses = useMemo(() => sensesOf(scene, run), [scene, run])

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
    setSelected(next.blocks[0]?.id ?? null)
  }

  const patchBlock = (id: string, p: Partial<Block>) => edit(s => ({ ...s, blocks: s.blocks.map(b => (b.id === id ? { ...b, ...p } : b)) }))
  const patchSurface = (id: string, p: Partial<Surface>) => edit(s => ({
    ...s,
    surfaces: s.surfaces.map(x => (x.id === id ? { ...x, ...p } : x)),
    blocks: s.blocks.map(b => (b.surf === id && p.len ? { ...b, s: Math.min(b.s, p.len) } : b)),
  }))
  const remove = (id: string) => {
    setSelected(null)
    setTying(null)
    lastEdit.current = 0
    edit(s => ({
      ...s,
      surfaces: s.surfaces.filter(x => x.id !== id),
      pulleys: s.pulleys.filter(x => x.id !== id),
      strings: s.strings.filter(l => ![l.id, l.a, l.b, l.over].includes(id)),
      springs: s.springs.filter(k => ![k.id, k.a, k.b].includes(id)),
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
      const dt = Math.max(0, now - last) / 1000
      last = now
      setT(v => Math.min(run.duration, v + dt))
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [playing, run])
  useEffect(() => { if (t >= run.duration) setPlaying(false) }, [t, run])

  const toggle = () => {
    if (!playing && t >= run.duration) setT(0)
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
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const world = (e: { clientX: number; clientY: number }) => { const p = local(e); return toWorld(p.x, p.y) }
  const inside = (e: PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
  }
  const drag = (move: (e: PointerEvent) => void, up?: (e: PointerEvent) => void) => {
    const end = (e: PointerEvent) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', end)
      up?.(e)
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
    } else if (tool === 'block') {
      const b = placeBlock(scene, newBlock(), p)
      edit(s => ({ ...s, blocks: [...s.blocks, b] }))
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
        const [from, to] = [a, id].map(i => {
          const b = scene.blocks.find(b => b.id === i)!
          return centreAt(baseOf(scene, b), frameAngle(scene, b))
        })
        const spring = { id: uid(), a, b: id, x: 0, y: 0, k: 20, L0: Math.min(20, Math.max(0.05, Math.hypot(to.x - from.x, to.y - from.y))) }
        edit(s => ({ ...s, springs: [...s.springs, spring] }))
        setSelected(spring.id)
      }
      setTying(null)
    }
    return true
  }

  /** a press on empty canvas fixes a spring's far end, pans on drag, or deselects */
  const emptyDown = (e: ReactPointerEvent) => {
    if (tying?.kind === 'spring' && tying.a) {
      const spring = anchorSpring(scene, scene.blocks.find(b => b.id === tying.a)!, world(e))
      lastEdit.current = 0
      edit(s => ({ ...s, springs: [...s.springs, spring] }))
      setTying(null)
      return setSelected(spring.id)
    }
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
      else if (tool === 'block') setGhost({ block: placeBlock(scene, newBlock(), world(ev)) })
      else if (tool === 'pulley') setGhost({ pulley: placePulley(scene, 'ghost', world(ev)) })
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
  const surfaceDown = (e: ReactPointerEvent, s: Surface) =>
    dragObject(e, s.id, (dx, dy) => {
      const { x, y } = placeSurface(scene, s, s.x + dx, s.y + dy)
      patchSurface(s.id, { x, y })
    })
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
  const block = scene.blocks.find(b => b.id === selected)
  const surface = scene.surfaces.find(s => s.id === selected)
  const pulley = scene.pulleys.find(p => p.id === selected)
  const link = scene.strings.find(l => l.id === selected)
  const spring = scene.springs.find(k => k.id === selected)
  const group = block ? groupOf(scene, poses, block.id) : []

  let graphs: ReactNode = <p className="empty">Select a block to see its graphs.</p>
  if (block) {
    const samples = run.samples[block.id]
    const d = senses[block.id]
    const { v, x } = alongPath(scene, block.id, samples, d)
    const axis = `${directionName(axisOf(scene, block.id, samples[0]), d)} +`
    const flying = samples.some(s => s.surf === null && s.on === null && axisOf(scene, block.id, s).x === 1)
    graphs = <>
      <Graph title={`Velocity (${axis}), m/s`} t={t} duration={run.duration} values={v} />
      <Graph title={`Displacement (${axis}), m`} t={t} duration={run.duration} values={x} />
      {flying && <Graph title="Vertical velocity (up +), m/s" t={t} duration={run.duration} values={samples.map(s => s.vy)} />}
      <Graph t={t} duration={run.duration} values={energy.K} extra={[{ values: energy.U, color: COLORS.a }, { values: energy.E, color: '#A9C7F5' }]}
        title={<>Energy, J: <span style={{ color: COLORS.v }}>K</span> <span style={{ color: COLORS.a }}>U</span> <span style={{ color: '#A9C7F5' }}>K+U</span></>} />
    </>
  }

  // how a block's initial velocity and given acceleration are measured
  const resting = block && (block.surf || block.on)
  const hanging = block && !resting && scene.strings.some(l => l.a === block.id || l.b === block.id)
  const surfAngle = block && resting ? frameAngle(scene, block) : undefined
  const alongName = surfAngle === undefined ? (hanging ? 'up +' : 'right +') : surfAngle > 0 ? 'up-slope +' : surfAngle < 0 ? 'down-slope +' : 'right +'
  const hint = tying && (!tying.a ? `${tying.kind === 'string' ? 'String' : 'Spring'}: click the first block.`
    : tying.kind === 'spring' ? 'Click a second block, or empty space to fix the other end.'
    : tying.over ? 'Now click the second block.' : 'Click a pulley to pass over it, or the second block.')

  return (
    <main>
      <header>
        <b>Axion</b>
        <ModuleSelect />
        <button aria-pressed={!scene.smooth} onClick={() => { lastEdit.current = 0; edit(s => ({ ...s, smooth: !s.smooth })) }}>
          Friction {scene.smooth ? 'off' : 'on'}
        </button>
        <label className="restitution" title="Coefficient of restitution between blocks: 0 sticks, 1 is elastic">
          e <input type="number" min={0} max={1} step={0.1} value={scene.e}
            onChange={ev => { const e = ev.target.valueAsNumber; if (e >= 0 && e <= 1) edit(s => ({ ...s, e })) }} />
        </label>
        <span />
        <button onClick={undo} disabled={!past.length} title="Ctrl+Z">Undo</button>
        <button onClick={redo} disabled={!future.length} title="Ctrl+Y">Redo</button>
        <select aria-label="Load an example" value="" onChange={e => replace(EXAMPLES[e.target.value]())}>
          <option value="" disabled>Examples</option>
          {Object.keys(EXAMPLES).map(name => <option key={name}>{name}</option>)}
        </select>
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
              <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.4">{ICONS[name]}</svg>{name}
            </button>
          )
        })}
      </nav>
      <div className="stage">
        <Canvas scene={scene} poses={poses} selected={selected} group={group} ghost={ghost} svgRef={svg} hl={hl}
          onBlockDown={blockDown} onSurfaceDown={surfaceDown} onPulleyDown={pulleyDown} onForceDown={forceDown}
          onStringDown={(e, id) => { e.stopPropagation(); setSelected(id) }}
          onSpringDown={(e, id) => { e.stopPropagation(); setSelected(id) }}
          onEmptyDown={emptyDown} view={view} impacts={run.impacts} t={t} />
        <Trail off={playing || !!ghost} />
        <p className="notice" role="status">
          {hint || message || (run.conflict ? 'The given accelerations contradict the strings or contacts.' : '')}
        </p>
        <ul className="legend" aria-label="Legend">
          <li><i style={{ borderColor: COLORS.force }} />Weight, N, f, T, R</li>
          {scene.blocks.flatMap(b => b.forces.map(f => (
            <li key={f.id}><i style={{ borderColor: appliedColor(scene, f.id) }} />
              {symbolOf(scene, b.id, { kind: 'applied', key: f.id }).join('')} applied
            </li>
          )))}
          {scene.blocks.some(b => b.accel !== null) && <li><i style={{ borderColor: COLORS.drive }} />Force required</li>}
          <li><i style={{ borderColor: COLORS.v }} />Velocity</li>
          <li><i style={{ borderColor: COLORS.a, borderTopStyle: 'dashed' }} />Acceleration</li>
        </ul>
        {(block || surface || pulley || link || spring) && (
          <aside className="props" key={selected}>
            <h2>{block ? `Block ${scene.blocks.length > 1 ? blockName(scene, block.id) : ''}` : surface ? 'Surface' : pulley ? 'Pulley' : spring ? 'Spring' : 'String'}</h2>
            {block && <>
              <Field label="mass" unit="kg" min={0.1} max={100} step={0.5} value={block.mass} onChange={mass => patchBlock(block.id, { mass })} />
              <Field label="width" unit="m" min={0.4} max={5} step={0.2} value={block.w} onChange={w => patchBlock(block.id, { w })} />
              <Field label={<>μ<sub>s</sub></>} disabled={scene.smooth} min={0} max={2} step={0.05} value={block.mus} onChange={mus => patchBlock(block.id, { mus, muk: Math.min(mus, block.muk) })} />
              <Field label={<>μ<sub>k</sub></>} disabled={scene.smooth} min={0} max={2} step={0.05} value={block.muk} onChange={muk => patchBlock(block.id, { muk, mus: Math.max(muk, block.mus) })} />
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
                    <legend style={{ color: appliedColor(scene, f.id) }}>{name} <button aria-label={`Remove ${name}`} onClick={() => patchBlock(block.id, { forces: block.forces.filter(x => x.id !== f.id) })}>×</button></legend>
                    <label className="kind">
                      <span>type</span>
                      <select value={f.at === null ? 'steady' : 'impulse'} onChange={e => set({ at: e.target.value === 'steady' ? null : 0.5 })}>
                        <option value="steady">Steady</option>
                        <option value="impulse">Instantaneous</option>
                      </select>
                    </label>
                    <Field label="size" unit={f.at === null ? 'N' : 'N·s'} min={0} max={1000} step={0.5} value={f.mag} onChange={mag => set({ mag })} />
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
            {pulley && <>
              <Field label="mass" unit="kg" min={0} max={100} step={0.5} value={pulley.mass ?? 0}
                onChange={mass => edit(s => ({ ...s, pulleys: s.pulleys.map(p => (p.id === pulley.id ? { ...p, mass: mass >= 0.1 ? mass : undefined } : p)) }))} />
              <p>Fixed axle, no friction. Mass 0 is an ideal pulley; otherwise it is a uniform disc. Drop it near the end of a surface to snap.</p>
            </>}
            {link && <>
              {link.over && <label className="kind">
                <span>movable</span>
                <select value={link.movable ? link.a : ''} onChange={e => {
                  // the movable end is stored as end a
                  const id = e.target.value
                  edit(s => ({ ...s, strings: s.strings.map(l => (l.id !== link.id ? l
                    : { id: l.id, over: l.over, a: id === l.b ? l.b : l.a, b: id === l.b ? l.a : l.b, ...(id ? { movable: true } : {}) })) }))
                }}>
                  <option value="">None</option>
                  {[link.a, link.b].map(id => <option key={id} value={id}>Pulley on block {blockName(scene, id)}</option>)}
                </select>
              </label>}
              <p>Light and inextensible. A movable pulley is light and hangs the block on two lengths of string; use it on a hanging block.</p>
            </>}
            {spring && (() => {
              const set = (p: Partial<typeof spring>) => edit(s => ({ ...s, springs: s.springs.map(k => (k.id === spring.id ? { ...k, ...p } : k)) }))
              return <>
                <Field label="k" unit="N/m" min={0.1} max={2000} step={5} value={spring.k} onChange={k => set({ k })} />
                <Field label="natural" unit="m" min={0.05} max={20} step={0.1} value={spring.L0} onChange={L0 => set({ L0 })} />
                <p>Light and ideal. A natural length different from the drawn one starts it stretched or compressed.</p>
              </>
            })()}
            <button onClick={() => remove(selected!)}>Delete</button>
          </aside>
        )}
      </div>
      <div className="transport">
        <button className="play" onClick={toggle} disabled={!scene.blocks.length}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button onClick={rewind}>Reset</button>
        <input type="range" aria-label="Time" min={0} max={run.duration} step={0.01} value={t} onChange={e => { setPlaying(false); setT(+e.target.value) }} />
        <output>{t.toFixed(2)} s</output>
      </div>
      <div className="graphs">{graphs}</div>
      <div className="equations">
        <h2>Equations</h2>
        {block
          ? <Equations scene={scene} ids={group} poses={poses} senses={senses} hl={hl} setHl={setHl}
              impacts={run.impacts.filter(hit => t === 0 || hit.t <= t)} />
          : <section><p>Select a block to see its equations.</p></section>}
      </div>
    </main>
  )
}
