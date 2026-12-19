import { api } from './client.js'
export const login   = (password) => api.post('/api/auth/login', { password })
export const me      = ()         => api.get('/api/auth/me')
export const logout  = ()         => api.post('/api/auth/logout')
