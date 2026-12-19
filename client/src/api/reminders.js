import { api } from './client.js'
export const createReminder = (data) => api.post('/api/reminders', data)
export const deleteReminder = (id)   => api.delete(`/api/reminders/${id}`)
