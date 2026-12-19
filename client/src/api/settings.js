import { api } from './client.js'
export const getSettings = ()      => api.get('/api/settings')
export const relink      = ()      => api.post('/api/settings/relink', {})
