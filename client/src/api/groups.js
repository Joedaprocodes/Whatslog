import { api } from './client.js'
export const getGroups   = ()     => api.get('/api/groups')
export const updateGroup = (id)   => api.patch(`/api/groups/${id}`)
