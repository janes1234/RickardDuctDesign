// A panel floating in a bottom corner of the workspace (Controls, User inputs). Closed,
// it is a pill; opening grows that same pill into the panel, up and away from its corner.
// The header row stays where it was clicked, so a second click closes it again.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronIcon } from './Icons'

interface Props {
  side: 'left' | 'right'
  icon: ReactNode
  title: string
  open: boolean
  onOpen: (open: boolean) => void
  children: ReactNode
}

export function FloatingPanel({ side, icon, title, open, onOpen, children }: Props) {
  const label = useRef<HTMLSpanElement>(null)
  // The closed pill's width (its icon, title and chevron), so the width can grow from it:
  // CSS cannot animate to or from an automatic width.
  const [pill, setPill] = useState<number | null>(null)
  useLayoutEffect(() => {
    const measure = () => label.current && setPill(Math.ceil(label.current.getBoundingClientRect().width))
    measure()
    void document.fonts?.ready.then(measure) // the web font can change the title's width
  }, [title])

  return (
    <section
      className={`floating floating-${side}`}
      data-open={open}
      aria-label={title}
      style={pill ? ({ '--pill-w': `${pill}px` } as React.CSSProperties) : undefined}
    >
      <div className="floating-body" inert={!open}>
        <div className="floating-content">{children}</div>
      </div>
      <button className="floating-head" onClick={() => onOpen(!open)} aria-expanded={open}>
        <span className="floating-label" ref={label}>
          {icon}
          <span>{title}</span>
          <span className="chevron">
            <ChevronIcon />
          </span>
        </span>
      </button>
    </section>
  )
}
