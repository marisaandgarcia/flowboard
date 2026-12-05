import type { Effort } from '../types'
import './Tag.css'

interface Props {
  size: Effort
  /** Text to show; defaults to "Effort {size}". */
  label?: string
  /** When provided, renders as a toggle button (used by the card modal's picker). */
  onClick?: () => void
  selected?: boolean
  title?: string
}

export default function EffortTag({ size, label, onClick, selected, title }: Props) {
  const cls = `tag tag--effort effort effort-${size.toLowerCase()}${selected ? ' selected' : ''}`
  const text = label ?? `Effort ${size}`
  if (onClick) {
    return (
      <button
        type="button"
        className={`${cls} tag--button`}
        title={title}
        aria-label={title}
        aria-pressed={!!selected}
        onClick={onClick}
      >
        {text}
      </button>
    )
  }
  return (
    <span className={cls}>
      <span className="sr-only">Effort </span>
      {text}
    </span>
  )
}
