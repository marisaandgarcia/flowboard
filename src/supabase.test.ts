// Tests the REAL src/supabase.ts helpers, with the Supabase client itself replaced by a stub.
import { beforeEach, describe, expect, it, vi } from 'vitest'

const client = vi.hoisted(() => ({
  auth: { signInWithOtp: vi.fn(), getSession: vi.fn() },
  storage: { from: vi.fn() },
}))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => client }))
vi.doUnmock('./supabase') // use the real module here, not the app-wide fake

vi.stubEnv('VITE_SUPABASE_URL', 'https://example-ref.supabase.co')
vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')

const UID = '11111111-1111-4111-8111-111111111111'
const IMG = '22222222-2222-4222-8222-222222222222'

const storage = { upload: vi.fn(), remove: vi.fn(), createSignedUrl: vi.fn() }

async function load() {
  vi.resetModules()
  return await import('./supabase')
}

beforeEach(() => {
  storage.upload.mockResolvedValue({ error: null })
  storage.remove.mockResolvedValue({ error: null })
  storage.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed.example/x' }, error: null })
  client.storage.from.mockReturnValue(storage)
  client.auth.getSession.mockResolvedValue({ data: { session: { user: { id: UID } } } })
  client.auth.signInWithOtp.mockResolvedValue({ error: null })
})

describe('image paths (regression: images are private and namespaced per user)', () => {
  it('accepts only "<uuid>/<uuid>.jpg" paths', async () => {
    const { isValidImagePath } = await load()
    expect(isValidImagePath(`${UID}/${IMG}.jpg`)).toBe(true)
    for (const bad of ['', '../secret.jpg', `${IMG}.jpg`, `${UID}/${IMG}.png`, `${UID}/../${IMG}.jpg`, `https://evil.test/${UID}/${IMG}.jpg`, `${UID}/${IMG}.jpg?x=1`, `/${UID}/${IMG}.jpg`]) {
      expect(isValidImagePath(bad), bad).toBe(false)
    }
  })

  it('uploads into the signed-in user\'s own folder as a JPEG', async () => {
    const { uploadImage } = await load()
    const path = await uploadImage(new Blob(['x']))
    expect(path).toMatch(new RegExp(`^${UID}/[0-9a-f-]{36}\\.jpg$`))
    expect(storage.upload).toHaveBeenCalledWith(path, expect.any(Blob), { contentType: 'image/jpeg' })
  })

  it('refuses to upload when signed out', async () => {
    client.auth.getSession.mockResolvedValue({ data: { session: null } })
    const { uploadImage } = await load()
    await expect(uploadImage(new Blob(['x']))).rejects.toThrow('Not signed in')
    expect(storage.upload).not.toHaveBeenCalled()
  })

  it('only asks storage to delete valid paths', async () => {
    const { removeImages } = await load()
    await removeImages(['../etc/passwd', `${UID}/${IMG}.jpg`])
    expect(storage.remove).toHaveBeenCalledWith([`${UID}/${IMG}.jpg`])
    storage.remove.mockClear()
    await removeImages(['nope'])
    expect(storage.remove).not.toHaveBeenCalled()
  })

  it('creates short-lived signed links, ignores invalid paths, and caches', async () => {
    const { signedImageUrl, cachedImageUrl } = await load()
    expect(await signedImageUrl('../nope.jpg')).toBeNull()
    expect(storage.createSignedUrl).not.toHaveBeenCalled()

    const path = `${UID}/${IMG}.jpg`
    expect(cachedImageUrl(path)).toBeNull()
    expect(await signedImageUrl(path)).toBe('https://signed.example/x')
    expect(storage.createSignedUrl).toHaveBeenCalledWith(path, 3600)
    expect(await signedImageUrl(path)).toBe('https://signed.example/x')
    expect(storage.createSignedUrl).toHaveBeenCalledTimes(1)
    expect(cachedImageUrl(path)).toBe('https://signed.example/x')
  })

  it('returns null when a signed link cannot be made', async () => {
    storage.createSignedUrl.mockResolvedValue({ data: null, error: { message: 'nope' } })
    const { signedImageUrl } = await load()
    expect(await signedImageUrl(`${UID}/${IMG}.jpg`)).toBeNull()
  })
})

describe('sign-in link (regression: sign-in is by email link, and cannot create accounts)', () => {
  it('never creates a new user and returns to this site', async () => {
    const { sendSignInLink } = await load()
    await sendSignInLink('  me@example.test ')
    expect(client.auth.signInWithOtp).toHaveBeenCalledWith({
      email: 'me@example.test',
      options: { shouldCreateUser: false, emailRedirectTo: window.location.origin },
    })
  })

  it('answers "sent" whether or not the email has an account (no account probing)', async () => {
    const { sendSignInLink } = await load()
    expect(await sendSignInLink('known@example.test')).toBe('sent')
    client.auth.signInWithOtp.mockResolvedValue({ error: { status: 400, message: 'Signups not allowed for otp' } })
    expect(await sendSignInLink('stranger@example.test')).toBe('sent')
    client.auth.signInWithOtp.mockResolvedValue({ error: { status: 422, message: 'user not found' } })
    expect(await sendSignInLink('stranger@example.test')).toBe('sent')
  })

  it('reports rate limiting and real failures', async () => {
    const { sendSignInLink } = await load()
    client.auth.signInWithOtp.mockResolvedValue({ error: { status: 429 } })
    expect(await sendSignInLink('a@example.test')).toBe('rate-limited')
    client.auth.signInWithOtp.mockResolvedValue({ error: { status: 500 } })
    expect(await sendSignInLink('a@example.test')).toBe('failed')
  })
})
