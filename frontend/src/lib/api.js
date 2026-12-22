import axios from 'axios'

// Same-origin '/api' (proxied to Flask by Vite in development). Cookies carry the session.
const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
})

export class ApiError extends Error {
  constructor(message, status, fieldErrors = {}) {
    super(message)
    this.status = status
    this.fieldErrors = fieldErrors
  }
}

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const status = err.response?.status
    const data = err.response?.data
    let message = data?.message
    if (!err.response) message = 'Cannot reach the Talentra server. Check that the backend is running.'
    else if (!message) message = 'Something went wrong. Please try again.'
    if (status === 401 && !err.config?.url?.startsWith('/auth/')) {
      window.dispatchEvent(new Event('auth:expired'))
    }
    return Promise.reject(new ApiError(message, status, data?.errors || {}))
  },
)

export const get = (url, params) => api.get(url, { params }).then((r) => r.data)
export const post = (url, body) => api.post(url, body ?? {}).then((r) => r.data)
export const put = (url, body) => api.put(url, body ?? {}).then((r) => r.data)
export const patch = (url, body) => api.patch(url, body ?? {}).then((r) => r.data)
export const del = (url) => api.delete(url).then((r) => r.data)

export default api
