import { api } from './client.js'

export function uploadFlyer(file) {
  const form = new FormData()
  form.append('image', file)
  return api.postForm('/api/capture/flyer', form)
}

export const confirmFlyer = (data) => api.post('/api/capture/flyer/confirm', data)
