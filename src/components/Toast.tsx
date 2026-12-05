import { useEffect } from 'react'
import './Toast.css'

interface Props {
  message: string
  onDone: () => void
}

export default function Toast({ message, onDone }: Props) {
  useEffect(() => {
    const t = window.setTimeout(onDone, 4000)
    return () => window.clearTimeout(t)
  }, [message, onDone])

  return (
    <div className="toast" role="status">
      {message}
    </div>
  )
}
