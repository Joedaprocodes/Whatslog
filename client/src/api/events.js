import { api } from './client.js'
export const getEvents    = ()           => api.get('/api/events')
export const getEvent     = (id)         => api.get(`/api/events/${id}`)
export const createEvent  = (data)       => api.post('/api/events', data)
export const updateEvent  = (id, data)   => api.patch(`/api/events/${id}`, data)
export const deleteEvent  = (id)         => api.delete(`/api/events/${id}`)
