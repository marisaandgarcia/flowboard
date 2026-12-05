import { useEffect, useMemo } from 'react'
import './Confetti.css'

const COLORS = ['#ff7eb6', '#ffc93c', '#4fdc9a', '#6ea8ff', '#b79cff', '#ff9b54', '#4fd6d6']

interface Props {
  onDone: () => void
  message?: string
}

// One-shot confetti burst. Pure CSS animation; skipped for reduced-motion users.
export default function Confetti({ onDone, message = '🎉 One down!' }: Props) {
  const pieces = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.3,
        duration: 1.6 + Math.random() * 1.2,
        drift: (Math.random() - 0.5) * 240,
        spin: 360 + Math.random() * 720,
        color: COLORS[i % COLORS.length],
        size: 6 + Math.random() * 6,
      })),
    [],
  )

  useEffect(() => {
    const t = window.setTimeout(onDone, 3000)
    return () => window.clearTimeout(t)
  }, [onDone])

  return (
    <div className="confetti" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size * 0.5,
            background: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
            ['--drift' as string]: `${p.drift}px`,
            ['--spin' as string]: `${p.spin}deg`,
          }}
        />
      ))}
      <div className="confetti-msg">{message}</div>
    </div>
  )
}
