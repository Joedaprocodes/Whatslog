import { api } from './client.js'
export const getPendingPrompts = ()               => api.get('/api/pending-prompts')
export const resolvePrompt     = (id, data)       => api.post(`/api/pending-prompts/${id}/resolve`, data)
