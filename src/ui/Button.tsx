import type { ButtonHTMLAttributes } from 'react'
import './Button.css'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'primary' | 'strong' | 'danger' | 'success' | 'ghost'
  size?: 'default' | 'small'
}

export default function Button({
  variant = 'default',
  size = 'default',
  className,
  type = 'button',
  ...rest
}: Props) {
  const cls = ['btn', `btn--${variant}`, size === 'small' ? 'btn--small' : '', className]
    .filter(Boolean)
    .join(' ')
  return <button type={type} className={cls} {...rest} />
}
