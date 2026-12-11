// What the builders share: a saved, undoable document, a playback clock, canvas dragging and the page frame.
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import ModuleSelect from './ModuleSelect.tsx'
import Select from './Select.tsx'
import Trail from './Trail.tsx'
import { GraphsToggle, Pace, SelectTag, step, usePace } from './view.tsx'
import { Icon } from './icons.tsx'

export function useDoc<T>(key: string, initial: () => T, parse: (text: string) => T) {
  const [state, setState] = useState<{ doc: T; past: T[]; future: T[]; problem: string }>(() => {
    const fresh = (problem: string) => ({ doc: initial(), past: [], future: [], problem })
    let saved: string | null = null
    try {
      saved = localStorage.getItem(key)
      return saved ? { ...fresh(''), doc: parse(saved) } : fresh('')
    } catch {
      // keep what could not be read, rather than overwrite it with the example
      try { if (saved) localStorage.setItem(`${key}-backup`, saved) } catch { /* storage unavailable */ }
      return fresh(saved ? 'Your saved setup could not be read. A copy was kept.' : '')
    }
  })
  const tag = useRef({ name: '', at: 0 })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(state.doc)) } catch { /* private window */ }
  }, [key, state.doc])

  const push = (past: T[], doc: T) => [...past.slice(-99), doc]
  return {
    doc: state.doc,
    problem: state.problem,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    /** edits with the same name in quick succession undo together */
    set(doc: T, name = '') {
      const now = performance.now()
      const merge = name !== '' && tag.current.name === name && now - tag.current.at < 800
      tag.current = { name, at: now }
      setState(s => ({ doc, past: merge ? s.past : push(s.past, s.doc), future: [], problem: '' }))
    },
    /** while dragging: show without recording */
    preview: (doc: T) => setState(s => ({ ...s, doc })),
    /** end of a drag that started from `before` */
    commit: (before: T) => setState(s => (s.doc === before ? s : { ...s, past: push(s.past, before), future: [] })),
    undo: () => setState(s => s.past.length ? { doc: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.doc, ...s.future], problem: '' } : s),
    redo: () => setState(s => s.future.length ? { doc: s.future[0], past: push(s.past, s.doc), future: s.future.slice(1), problem: '' } : s),
    report: (problem: string) => setState(s => ({ ...s, problem })),
  }
}
export type Doc<T> = ReturnType<typeof useDoc<T>>

export function useClock(duration: number) {
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const pace = usePace()
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let id = requestAnimationFrame(function tick(now) {
      // read the step now: React runs the updater later, after `last` has moved on
      const seconds = Math.max(0, now - last) / 1000
      last = now
      setT(v => step(v, seconds, duration, pace))
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [playing, duration, pace.speed, pace.loop])
  useEffect(() => { if (playing && t >= duration) setPlaying(false) }, [playing, t, duration])
  return {
    t: Math.min(t, duration), playing, duration, pace,
    toggle: () => { if (!playing && t >= duration) setT(0); setPlaying(!playing) },
    seek: (to: number) => { setPlaying(false); setT(to) },
  }
}
export type Clock = ReturnType<typeof useClock>

export function Transport({ clock }: { clock: Clock }) {
  return (
    <div className="transport">
      <button className="play" onClick={clock.toggle}>{clock.playing ? <><Icon name="pause" size={14} /> Pause</> : <><Icon name="play" size={14} /> Play</>}</button>
      <button onClick={() => clock.seek(0)}><Icon name="reset" size={14} /> Reset</button>
      <input type="range" aria-label="Time" min="0" max={clock.duration} step="any" value={clock.t} onChange={e => clock.seek(+e.target.value)} />
      <Pace {...clock.pace} />
    </div>
  )
}

type Point = { x: number; y: number }

/** follows a pointer in canvas coordinates until it is released */
export function drag(svg: RefObject<SVGSVGElement | null>, e: ReactPointerEvent, move: (p: Point) => void, up?: (p: Point, inside: boolean) => void) {
  e.preventDefault()
  const at = (ev: { clientX: number; clientY: number }): Point => {
    const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse())
    return { x: q.x, y: q.y }
  }
  const onMove = (ev: PointerEvent) => move(at(ev))
  const onUp = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', onMove)
    window.removeEventListener('pointerup', onUp)
    window.removeEventListener('pointercancel', onUp)
    const box = svg.current!.getBoundingClientRect()
    up?.(at(ev), ev.type === 'pointerup' && ev.clientX >= box.left && ev.clientX <= box.right && ev.clientY >= box.top && ev.clientY <= box.bottom)
  }
  window.addEventListener('pointermove', onMove)
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

type ShellProps<T> = {
  doc: Doc<T>
  examples: Record<string, () => T>
  parse: (text: string) => T
  empty: () => T
  file: string
  palette: { id: string; label: string; icon: ReactNode }[]
  grab: (id: string, e: ReactPointerEvent) => void
  place: (id: string) => void
  remove: () => void
  clock?: Clock
  inspector?: ReactNode
  /** name of the selected object, shown on a tag that follows it */
  selection?: string | null
  /** true while some quantity is a variable: graph numbers are hidden */
  marked?: boolean
  graphs: ReactNode
  equations: ReactNode
  children: ReactNode
}

export function Shell<T>({ doc, examples, parse, empty, file, palette, grab, place, remove, clock, inspector, selection, marked, graphs, equations, children }: ShellProps<T>) {
  const input = useRef<HTMLInputElement>(null)
  const keys = useRef({ doc, remove })
  keys.current = { doc, remove }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as Element).closest?.('input, select, textarea')) return
      const k = e.key.toLowerCase()
      if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); keys.current.doc[e.shiftKey ? 'redo' : 'undo']() }
      else if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); keys.current.doc.redo() }
      else if (e.key === 'Delete' || e.key === 'Backspace') keys.current.remove()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const save = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(doc.doc, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = file
    a.click()
    URL.revokeObjectURL(url)
  }
  const load = async (f: File) => {
    try {
      if (f.size > 1e6) throw new Error('too large')
      doc.set(parse(await f.text()))
    } catch (err) {
      doc.report(`Could not import: ${(err as Error).message}`)
    }
  }

  return (
    <main className={clock ? 'builder' : 'builder still'} data-vars={marked ? '' : undefined}>
      <header>
        <a href="#/" className="home" aria-label="Axion home"><b>Axion</b></a>
        <ModuleSelect />
        <GraphsToggle />
        <span />
        <button disabled={!doc.canUndo} onClick={doc.undo}>Undo</button>
        <button disabled={!doc.canRedo} onClick={doc.redo}>Redo</button>
        <Select className="modules" label="Examples" value="" placeholder="Examples" options={Object.keys(examples).map(name => ({ value: name, label: name }))}
          onChange={name => doc.set(examples[name]())} />
        <button onClick={() => input.current!.click()}>Import</button>
        <button onClick={save}>Export</button>
        <button onClick={() => doc.set(empty())}>Clear</button>
        <input ref={input} type="file" accept=".json,application/json" hidden
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) load(f) }} />
      </header>
      <nav aria-label="Objects">
        {palette.map(item => (
          // pointer drags place it where released; the keyboard places it in the middle
          <button key={item.id} onPointerDown={e => grab(item.id, e)} onClick={e => { if (e.detail === 0) place(item.id) }}>
            <svg width="28" height="20" viewBox="0 0 28 20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">{item.icon}</svg>
            {item.label}
          </button>
        ))}
      </nav>
      <div className="stage">
        {children}
        <Trail off={false} />
        <SelectTag label={selection ?? null} />
        {inspector && <aside className="props">{inspector}</aside>}
        {doc.problem && <p className="notice" role="alert">{doc.problem}</p>}
      </div>
      {clock && <Transport clock={clock} />}
      <div className="graphs">{graphs}</div>
      <aside className="equations">
        <h2>Equations</h2>
        {equations}
      </aside>
    </main>
  )
}

/** a number box that only commits values inside its range */
export type Variable = { on: boolean; symbol: ReactNode; toggle: () => void }

export function Num({ label, value, unit, min, max, onChange, variable }: { label: string; value: number; unit?: string; min: number; max: number; onChange: (v: number) => void; variable?: Variable }) {
  const [text, setText] = useState<string | null>(null)
  return (
    <label className={variable ? (variable.on ? 'varies on' : 'varies') : undefined}>
      {label}
      <input type="number" step="any" min={min} max={max} value={text ?? String(+value.toPrecision(6))}
        onChange={e => {
          setText(e.target.value)
          const v = Number(e.target.value)
          if (e.target.value !== '' && v >= min && v <= max) onChange(v)
        }}
        onBlur={() => setText(null)} />
      <i>{unit}</i>
      {variable && <button type="button" className="var" aria-pressed={variable.on} aria-label={`Treat ${label} as a variable`} onClick={variable.toggle}
        title="Treat as a variable: its numbers are hidden, but the value still shows its effect">{variable.symbol}</button>}
    </label>
  )
}
