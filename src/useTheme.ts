import { useCallback, useEffect, useState } from 'react'

export type Theme = 'auto' | 'light' | 'dark'
const KEY = 'flowboard-theme'
const ORDER: Theme[] = ['auto', 'light', 'dark']

function read(): Theme {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : 'auto'
  } catch {
    return 'auto'
  }
}

/** Auto follows the device; light/dark override it. Saved per browser. */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(read)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    try {
      if (theme === 'auto') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, theme)
    } catch {
      /* storage blocked: the choice just won't be remembered */
    }
  }, [theme])

  const cycle = useCallback(() => {
    setTheme((t) => ORDER[(ORDER.indexOf(t) + 1) % ORDER.length])
  }, [])

  return { theme, cycle }
}
