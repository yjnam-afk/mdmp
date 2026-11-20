// MDMP port of the AURON api client (㈜인피닉 AURON `api/client.ts`).
//
// Same surface (api / apiJson / ApiError / setApiLogCallback) so the copied editor modules stay unchanged,
// but every call goes to the MDMP server:
//   · token = MDMP session token (localStorage 'mdmp.token', shared with src/api.ts)
//   · no 401 → /login redirect (the MDMP app handles auth itself)
//   · AURON paths without the /api prefix (e.g. '/labels/units') are mapped to '/api/...'
//   · endpoints the MDMP server does not provide are answered locally (LOCAL_STUBS) instead of 404-spamming.
import { getToken } from '../../api'

interface RequestLog {
  method: string
  url: string
  status: number
  ms: number
}

type LogCallback = (entry: RequestLog) => void

/** api()/apiJson() 가 던지는 에러 — message = 서버 detail(문자열일 때), status = HTTP 코드. */
export interface ApiError extends Error {
  status?: number
  detail?: unknown
}

let _logCallback: LogCallback | null = null

export function setApiLogCallback(cb: LogCallback | null) {
  _logCallback = cb
}

// Kept for source compatibility with AURON modules that import them.
export const TOKEN_KEY = 'mdmp.token'
export const USER_KEY = 'mdmp.user'

// AURON endpoints the MDMP server does not implement (stage 1). Answered locally with an empty payload.
const LOCAL_STUBS: [RegExp, () => unknown][] = [
  [/^\/api\/symbol-skins\/active/, () => ({ set: null, items: [] })],
  [/^\/api\/roads\/names\/lines/, () => ({ type: 'FeatureCollection', features: [] })],
  [/^\/api\/roads\/names(\?|$)/, () => ({ region: '', names: {} })],
  [/^\/api\/roads\//, () => []],
]

function mapUrl(url: string): string {
  if (/^https?:\/\//.test(url) || url.startsWith('/api/')) return url
  if (url.startsWith('/labels/')) return '/api' + url
  return url
}

const inflight = new Map<string, Promise<unknown>>()

export function api<T>(url: string, options?: RequestInit): Promise<T> {
  const method = options?.method ?? 'GET'
  const mapped = mapUrl(url)
  if (method === 'GET') {
    const stub = LOCAL_STUBS.find(([re]) => re.test(mapped))
    if (stub) return Promise.resolve(stub[1]() as T)
  }
  if (method !== 'GET') return request<T>(mapped, options)
  const hit = inflight.get(mapped)
  if (hit) return hit as Promise<T>
  const p = request<T>(mapped, options).finally(() => { inflight.delete(mapped) })
  inflight.set(mapped, p)
  return p as Promise<T>
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const method = options?.method ?? 'GET'
  const token = getToken()
  const headers: Record<string, string> = { ...((options?.headers as Record<string, string>) ?? {}) }
  if (token && !headers['Authorization']) headers['Authorization'] = `Bearer ${token}`
  const t0 = performance.now()
  const res = await fetch(url, { ...options, headers }).catch((e) => { if (e?.name === 'AbortError') throw e; throw new TypeError('서버에 연결할 수 없습니다. 네트워크를 확인하세요.') }) // 영문 「Failed to fetch」 대신 (Q-04)
  const ms = Math.round(performance.now() - t0)
  _logCallback?.({ method, url, status: res.status, ms })

  const ctype = res.headers.get('content-type') ?? ''
  const isJson = ctype.includes('json')
  if (!res.ok) {
    let detail: unknown
    if (isJson) {
      try {
        const body = await res.json() as { detail?: unknown; error?: unknown }
        detail = body.detail ?? body.error
      } catch { /* ignore */ }
    }
    const err: ApiError = new Error(typeof detail === 'string' ? detail : `${method} ${url} → ${res.status}`)
    err.status = res.status
    err.detail = detail
    throw err
  }
  if (res.status === 204) return undefined as T
  if (!isJson) {
    const text = await res.text().catch(() => '')
    if (!text.trim()) return undefined as T
    const err: ApiError = new Error(`${method} ${url} → 서버가 JSON 이 아닌 응답을 보냈습니다(${ctype || 'content-type 없음'})`)
    err.status = res.status
    throw err
  }
  return res.json() as Promise<T>
}

interface JsonRequestInit extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown
  headers?: HeadersInit
}

export function apiJson<T>(url: string, options: JsonRequestInit): Promise<T> {
  const { body, headers, ...rest } = options
  return api<T>(url, {
    ...rest,
    headers: { 'Content-Type': 'application/json', ...((headers as Record<string, string>) ?? {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
}
