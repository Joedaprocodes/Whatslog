import { api } from './client.js'
export const getSettings = ()      => api.get('/api/settings')
export const relink      = (token) => fetch('/api/settings/relink', {
  method: 'POST',
  credentials: 'include',
  headers: { Authorization: `Bearer ${token}` },
}).then((r) => r.json())
