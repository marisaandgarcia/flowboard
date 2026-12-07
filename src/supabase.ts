import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

if (!url || !key) {
  throw new Error(
    'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. Copy .env.example to .env.local and fill them in.',
  )
}

export const supabase = createClient(url, key)

const BUCKET = 'card-images'
const SIGNED_URL_SECONDS = 3600

/** Images live at "<user id>/<uuid>.jpg". Anything else read from the database is ignored. */
const IMAGE_PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i
export const isValidImagePath = (path: string): boolean => IMAGE_PATH.test(path)

export type LinkResult = 'sent' | 'rate-limited' | 'failed'

/**
 * Emails a one-time sign-in link. shouldCreateUser is off, so this can never create an account.
 * The result is the same whether or not the email has an account, so the form can't be used to probe for one.
 */
export async function sendSignInLink(email: string): Promise<LinkResult> {
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
  })
  if (error?.status === 429) return 'rate-limited'
  if (error && error.status !== 400 && error.status !== 422) return 'failed'
  return 'sent'
}

export type GuestResult = 'ok' | 'disabled' | 'rate-limited' | 'failed'

/**
 * Gives a visitor their own private board without an email or password (a Supabase anonymous account).
 * Row Level Security treats it like any other user, so it can only ever see its own rows.
 */
export async function signInAsGuest(): Promise<GuestResult> {
  const { error } = await supabase.auth.signInAnonymously()
  if (!error) return 'ok'
  if (error.status === 429) return 'rate-limited'
  if (error.code === 'anonymous_provider_disabled' || error.code === 'signup_disabled') return 'disabled'
  return 'failed'
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut()
}

// The bucket is private, so images are shown through short-lived signed links (cached until near expiry).
const urlCache = new Map<string, { url: string; expires: number }>()

export function cachedImageUrl(path: string): string | null {
  const hit = urlCache.get(path)
  return hit && hit.expires > Date.now() ? hit.url : null
}

export async function signedImageUrl(path: string): Promise<string | null> {
  if (!isValidImagePath(path)) return null
  const cached = cachedImageUrl(path)
  if (cached) return cached
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
  if (error || !data) return null
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + (SIGNED_URL_SECONDS - 300) * 1000 })
  return data.signedUrl
}

export async function uploadImage(blob: Blob): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const uid = data.session?.user.id
  if (!uid) throw new Error('Not signed in')
  const path = `${uid}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw error
  return path
}

export async function removeImages(paths: string[]): Promise<void> {
  const valid = paths.filter(isValidImagePath)
  if (valid.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(valid)
  if (error) console.warn('Failed to remove images', error.message)
}
