// An in-memory stand-in for the Supabase client. It implements only what Catchall uses, and records
// calls so tests can assert on what the app tried to save. Nothing here touches the network.
import { vi } from 'vitest'
import type { Session } from '@supabase/supabase-js'

export type Row = Record<string, unknown>

export const OWNER_ID = '00000000-0000-4000-8000-000000000001'

export const db: { cards: Row[]; projects: Row[] } = { cards: [], projects: [] }

export const calls = {
  inserts: [] as { table: string; row: Row }[],
  updates: [] as { table: string; id: unknown; patch: Row }[],
  deletes: [] as { table: string; id: unknown }[],
}

let failure: string | null = null
/** Make the next write (insert, update or delete) fail with this message. */
export function failNextWrite(message: string) {
  failure = message
}

let counter = 0
const stamp = () => new Date(Date.now() + counter++).toISOString()

/** A row as the database would return it for a card. */
export function cardRow(over: Row = {}): Row {
  const now = stamp()
  return {
    id: crypto.randomUUID(),
    title: 'A card',
    column_id: 'next',
    project_id: null,
    energy: null,
    effort: null,
    due_date: null,
    description: '',
    image_paths: [],
    completed_at: null,
    created_at: now,
    updated_at: new Date().toISOString(),
    sort: null,
    user_id: OWNER_ID,
    ...over,
  }
}

export function projectRow(over: Row = {}): Row {
  return {
    id: crypto.randomUUID(),
    name: 'Lane',
    color: 'blue',
    sort: 0,
    created_at: stamp(),
    user_id: OWNER_ID,
    ...over,
  }
}

type Table = 'cards' | 'projects'

function tableBuilder(table: Table) {
  let op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  let payload: Row = {}
  const filters: [string, unknown][] = []
  let ordered = false

  const run = async (): Promise<{ data: Row[] | null; error: { message: string } | null }> => {
    const rows = db[table]
    const match = (r: Row) => filters.every(([k, v]) => r[k] === v)
    if (op === 'select') {
      const out = rows.map((r) => ({ ...r }))
      if (ordered) out.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
      return { data: out, error: null }
    }
    if (failure) {
      const message = failure
      failure = null
      return { data: null, error: { message } }
    }
    if (op === 'insert') {
      for (const row of Array.isArray(payload) ? (payload as Row[]) : [payload]) {
        calls.inserts.push({ table, row: { ...row } })
        const base = table === 'cards' ? cardRow() : projectRow()
        rows.push({ ...base, ...row })
      }
    } else if (op === 'update') {
      for (const r of rows.filter(match)) {
        calls.updates.push({ table, id: r.id, patch: { ...payload } })
        Object.assign(r, payload, { updated_at: new Date().toISOString() })
      }
    } else {
      for (const r of rows.filter(match)) calls.deletes.push({ table, id: r.id })
      db[table] = rows.filter((r) => !match(r))
      // Cards in a deleted lane keep existing; the database moves them to "no lane".
      if (table === 'projects') {
        for (const c of db.cards) if (filters.some(([, v]) => v === c.project_id)) c.project_id = null
      }
    }
    return { data: null, error: null }
  }

  const builder = {
    select: () => ((op = 'select'), builder),
    order: () => ((ordered = true), builder),
    insert: (row: Row) => ((op = 'insert'), (payload = row), builder),
    update: (patch: Row) => ((op = 'update'), (payload = patch), builder),
    delete: () => ((op = 'delete'), builder),
    eq: (col: string, val: unknown) => (filters.push([col, val]), builder),
    then: (resolve: (v: Awaited<ReturnType<typeof run>>) => unknown, reject?: (e: unknown) => unknown) =>
      run().then(resolve, reject),
  }
  return builder
}

// ---- auth -------------------------------------------------------------------------------------
type AuthListener = (event: string, session: Session | null) => void
const listeners = new Set<AuthListener>()
let currentSession: Session | null = null

export function fakeSession(): Session {
  return { user: { id: OWNER_ID, email: 'me@example.test' }, access_token: 'test' } as unknown as Session
}

export function guestSession(): Session {
  return { user: { id: OWNER_ID, is_anonymous: true }, access_token: 'test' } as unknown as Session
}

/** Sign in (a session) or out (null), and tell anything listening. */
export function setSession(session: Session | null) {
  currentSession = session
  listeners.forEach((l) => l(session ? 'SIGNED_IN' : 'SIGNED_OUT', session))
}

// ---- the client ---------------------------------------------------------------------------------
export const storageCalls = {
  uploads: [] as string[],
  removes: [] as string[][],
}

export const fakeClient = {
  from: (table: Table) => tableBuilder(table),
  channel: () => {
    const channel = { on: () => channel, subscribe: () => channel }
    return channel
  },
  removeChannel: vi.fn(),
  auth: {
    getSession: async () => ({ data: { session: currentSession } }),
    onAuthStateChange: (cb: AuthListener) => {
      listeners.add(cb)
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
    },
    signInWithOtp: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => setSession(null)),
  },
  storage: {
    from: () => ({
      upload: async (path: string) => (storageCalls.uploads.push(path), { error: null }),
      remove: async (paths: string[]) => (storageCalls.removes.push(paths), { error: null }),
      createSignedUrl: async (path: string) => ({ data: { signedUrl: `https://signed.test/${path}` }, error: null }),
    }),
  },
}

/** Back to an empty database, a signed-in user, and no recorded calls. */
export function resetFake() {
  db.cards = []
  db.projects = []
  calls.inserts.length = 0
  calls.updates.length = 0
  calls.deletes.length = 0
  storageCalls.uploads.length = 0
  storageCalls.removes.length = 0
  failure = null
  currentSession = fakeSession()
  listeners.clear()
}

// What `import ... from './supabase'` returns while testing.
const isValidImagePath = (p: string) => /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/i.test(p)

export const supabaseModule = {
  supabase: fakeClient,
  isValidImagePath,
  sendSignInLink: vi.fn(async () => 'sent' as 'sent' | 'rate-limited' | 'failed'),
  signInAsGuest: vi.fn(async () => 'ok' as 'ok' | 'disabled' | 'rate-limited' | 'failed'),
  signOut: vi.fn(async () => setSession(null)),
  cachedImageUrl: () => null,
  // Like the real helper: only the app's own "<uuid>/<uuid>.jpg" paths get a link.
  signedImageUrl: async (path: string) => (isValidImagePath(path) ? `https://signed.test/${path}` : null),
  uploadImage: vi.fn(async () => `${OWNER_ID}/${crypto.randomUUID()}.jpg`),
  removeImages: vi.fn(async () => undefined),
}
