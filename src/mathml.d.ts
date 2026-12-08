// React renders MathML, but its types omit the elements
import type { DetailedHTMLProps, HTMLAttributes } from 'react'

type El = DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & { display?: 'block' | 'inline' }

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements { math: El; mrow: El; mi: El; mn: El; mo: El; msub: El; mfrac: El; msup: El; msqrt: El; mspace: El & { width?: string } }
  }
}
