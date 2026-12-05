import type { ReactNode } from 'react'
import './FormField.css'

interface Props {
  label: string
  children: ReactNode
  /** Use "div" when the field wraps several controls instead of one input. */
  as?: 'label' | 'div'
}

export default function FormField({ label, children, as: Tag = 'label' }: Props) {
  return (
    <Tag className="form-field">
      <span className="form-field__label">{label}</span>
      {children}
    </Tag>
  )
}
