import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type Option = { value: string | number; label: string }

type Props = {
  value: string | number
  options: Option[]
  onChange: (value: string) => void
  label: string
  /** shown while `value` matches no option (e.g. a menu that only runs actions) */
  placeholder?: string
  className?: string
  title?: string
}

/** A listbox that looks like the rest of the app: keyboard driven, opens with a short fade, never clipped by a scrolling parent. */
export default function Select({ value, options, onChange, label, placeholder, className, title }: Props) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [box, setBox] = useState<{ left: number; top: number; width: number; up: boolean } | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const current = options.findIndex(o => String(o.value) === String(value))

  const show = () => {
    setActive(Math.max(0, current))
    setOpen(true)
  }
  const pick = (i: number) => {
    setOpen(false)
    button.current?.focus()
    if (options[i]) onChange(String(options[i].value))
  }

  useLayoutEffect(() => {
    if (!open) return
    const r = button.current!.getBoundingClientRect()
    const room = innerHeight - r.bottom
    const need = Math.min(options.length * 32 + 12, 320)
    setBox({ left: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 200) - 8)), top: room < need && r.top > room ? r.top - 4 : r.bottom + 4, width: Math.max(r.width, 200), up: room < need && r.top > room })
  }, [open, options.length])

  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const t = e.target as Node
      if (!list.current?.contains(t) && !button.current?.contains(t)) setOpen(false)
    }
    const close = () => setOpen(false)
    // the page scrolling moves the button away from the menu; the menu's own scrolling does not
    const scrolled = (e: Event) => { if (!list.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('pointerdown', away)
    addEventListener('resize', close)
    addEventListener('scroll', scrolled, true)
    return () => {
      removeEventListener('pointerdown', away)
      removeEventListener('resize', close)
      removeEventListener('scroll', scrolled, true)
    }
  }, [open])

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  const key = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() }
      return
    }
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false) }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(options.length - 1, i + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(0, i - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1) }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(active) }
    else if (e.key === 'Tab') setOpen(false)
    else if (e.key.length === 1) {
      const from = (active + 1) % options.length
      const at = [...options.slice(from), ...options.slice(0, from)].findIndex(o => o.label.toLowerCase().startsWith(e.key.toLowerCase()))
      if (at >= 0) setActive((from + at) % options.length)
    }
  }

  return (
    <>
      <button ref={button} type="button" className={`select ${className ?? ''}`} aria-label={label} title={title} aria-haspopup="listbox" aria-expanded={open}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span>{current >= 0 ? options[current].label : placeholder ?? ''}</span>
        <svg viewBox="0 0 10 6" width="9" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.4" /></svg>
      </button>
      {open && box && createPortal(
        <ul ref={list} className={`menu ${box.up ? 'up' : ''}`} role="listbox" aria-label={label} style={{ left: box.left, minWidth: box.width, ...(box.up ? { bottom: innerHeight - box.top } : { top: box.top }) }}>
          {options.map((o, i) => (
            <li key={o.value} role="option" aria-selected={i === current} className={`${i === active ? 'active' : ''} ${i === current ? 'chosen' : ''}`}
              onPointerMove={() => setActive(i)} onClick={() => pick(i)}>{o.label}</li>
          ))}
        </ul>,
        document.body,
      )}
    </>
  )
}
