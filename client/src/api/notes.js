import { api } from './client.js'
export const getNotes    = ()           => api.get('/api/notes')
export const getNote     = (id)         => api.get(`/api/notes/${id}`)
export const createNote  = (data)       => api.post('/api/notes', data)
export const updateNote  = (id, data)   => api.patch(`/api/notes/${id}`, data)
export const deleteNote  = (id)         => api.delete(`/api/notes/${id}`)
