// Thrown when the server returns 401 so AuthGate can react without a page redirect
export class UnauthorizedError extends Error {
  constructor() {
    super('Unauthorized')
    this.name = 'UnauthorizedError'
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    credentials: 'include',
    ...options,
  })

  if (res.status === 401) {
    throw new UnauthorizedError()
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || `HTTP ${res.status}`)
  }

  if (res.status === 204) return null
  return res.json()
}

export const api = {
  get:      (path)       => request(path, { method: 'GET' }),
  post:     (path, data) => request(path, { method: 'POST',  body: JSON.stringify(data) }),
  patch:    (path, data) => request(path, { method: 'PATCH', body: JSON.stringify(data) }),
  delete:   (path)       => request(path, { method: 'DELETE' }),
  postForm: (path, formData) => fetch(path, { method: 'POST', body: formData, credentials: 'include' }).then(async (res) => {
    if (res.status === 401) throw new UnauthorizedError()
    if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || `HTTP ${res.status}`) }
    return res.json()
  }),
}
