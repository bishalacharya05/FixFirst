export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:8000').replace(/\/$/, '')

const TOKEN_KEY = 'fixfirst.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

export class ApiError extends Error {
  status: number
  /** Parsed JSON body, e.g. {detail: {message, duplicates}} for a 409 duplicate. */
  body: unknown
  constructor(status: number, message: string, body: unknown = null) {
    super(message)
    this.status = status
    this.body = body
  }
}

/** Turns FastAPI error bodies ({detail: string | [{msg}]}) into one readable message. */
function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const d = (body as { detail: unknown }).detail
    if (typeof d === 'string') return d
    if (d && typeof d === 'object' && 'message' in d) return String((d as { message: unknown }).message)
    if (Array.isArray(d) && d.length) {
      return d.map((e: { msg?: string }) => (e.msg ?? '').replace(/^Value error, /, '')).join('. ')
    }
  }
  if (body && typeof body === 'object' && 'error' in body) return String((body as { error: unknown }).error)
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.'
  return `Request failed (${status})`
}

type Options = Omit<RequestInit, 'body'> & { json?: unknown; form?: URLSearchParams | FormData }

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const headers = new Headers(opts.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let body: BodyInit | undefined
  if (opts.json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(opts.json)
  } else if (opts.form) {
    body = opts.form
  }

  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, { ...opts, headers, body })
  } catch {
    throw new ApiError(0, 'Could not reach the server. It may be waking up (free hosting); try again in a moment.')
  }

  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && token) {
      tokenStore.clear()
      window.dispatchEvent(new Event('fixfirst:logout'))
    }
    throw new ApiError(res.status, messageFrom(data, res.status), data)
  }
  return data as T
}
