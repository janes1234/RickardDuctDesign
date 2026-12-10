// Drag handle on the inner edge of a side panel: drag to resize, double-click to reset.
import type { PointerEvent as ReactPointerEvent } from 'react'

const MIN = 180
const MAX = 520
const DEFAULT = { left: 232, right: 288 }

interface Props {
  side: 'left' | 'right'
  width: number
  onWidth: (width: number) => void
}

export function Splitter({ side, width, onWidth }: Props) {
  const start = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget
    el.setPointerCapture(e.pointerId)
    // The resize cursor everywhere while dragging, even where the pointer outruns the handle.
    document.documentElement.classList.add('resizing')
    const x0 = e.clientX
    const w0 = width
    const move = (ev: PointerEvent) => {
      const dx = side === 'left' ? ev.clientX - x0 : x0 - ev.clientX
      onWidth(Math.round(Math.min(MAX, Math.max(MIN, w0 + dx))))
    }
    const up = () => {
      document.documentElement.classList.remove('resizing')
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }
  return (
    <div
      className={`splitter splitter-${side}`}
      role="separator"
      aria-orientation="vertical"
      aria-valuenow={width}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      title="Drag to resize · double-click to reset"
      onPointerDown={start}
      onDoubleClick={() => onWidth(DEFAULT[side])}
    />
  )
}
