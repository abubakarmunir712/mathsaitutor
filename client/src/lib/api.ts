export class ApiError extends Error {
  statusCode: number
  code: string
  constructor(statusCode: number, code: string, message: string) {
    super(message)
    this.statusCode = statusCode
    this.code = code
  }
}

const NETWORK_MESSAGE = "Can't reach Maths AI Bridge. Check your internet connection and try again."

export async function api<T = unknown>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init
  const headers = new Headers(rest.headers)
  if (json !== undefined) headers.set('content-type', 'application/json')
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      credentials: 'include',
      ...rest,
      headers,
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    })
  } catch {
    throw new ApiError(0, 'network_error', NETWORK_MESSAGE)
  }
  const text = await res.text()
  const data = text ? safeJson(text) : null
  if (!res.ok) {
    const d = (data ?? {}) as { message?: string; code?: string }
    throw new ApiError(res.status, d.code ?? 'error', d.message ?? 'Something went wrong. Please try again.')
  }
  return data as T
}

function safeJson(text: string) {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.')
