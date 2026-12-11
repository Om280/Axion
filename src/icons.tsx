/** Interface icons: paths from Lucide (ISC licence), one stroke width everywhere. The tool rail keeps its own physics drawings. */
const PATHS = {
  play: <path d="M6 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L7.5 3.64A1 1 0 0 0 6 4.5z" />,
  pause: <><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></>,
  reset: <><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></>,
  close: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  down: <path d="m6 9 6 6 6-6" />,
  right: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
}

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: 14 | 16 | 18 | 20 }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>
  )
}
