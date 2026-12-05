import { useEffect, useState } from 'react'
import { cachedImageUrl, signedImageUrl } from './supabase'

/** Resolves a private storage path to a short-lived image URL (null while loading or if invalid). */
export function useSignedUrl(path: string): string | null {
  const [resolved, setResolved] = useState<{ path: string; url: string | null } | null>(null)
  useEffect(() => {
    if (cachedImageUrl(path)) return
    let live = true
    void signedImageUrl(path).then((url) => {
      if (live) setResolved({ path, url })
    })
    return () => {
      live = false
    }
  }, [path])
  return cachedImageUrl(path) ?? (resolved?.path === path ? resolved.url : null)
}
