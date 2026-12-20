import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import axios from 'axios'

// Backend address: empty = same site (Vite proxy locally). When the backend is on another host,
// set VITE_API_URL (for example https://my-api.onrender.com) in the frontend environment.
axios.defaults.baseURL = import.meta.env.VITE_API_URL || ''
axios.defaults.withCredentials = true

// Remember the chosen colour theme (dark is the default)
document.documentElement.dataset.theme = localStorage.getItem('ms-theme') || 'matchstack'

// If the login expired (401) on a private page, send the user to the login page
// ("/" is the public home page, so it is allowed to be 401 too)
const PUBLIC_PAGES = ['/', '/login', '/forgot-password']
// "Server is waking up" loader: until the backend has answered once, a request that takes more
// than 2.5 seconds shows the full-screen message (see components/ServerWakeup.jsx)
let serverReady = false
let slowTimer = null
let pending = 0
const serverAnswered = () => {
  pending = Math.max(0, pending - 1)
  if (pending === 0) {
    clearTimeout(slowTimer)
    window.dispatchEvent(new Event('ms-server-ready'))
  }
}
axios.interceptors.request.use((config) => {
  if (!serverReady) {
    pending += 1
    if (pending === 1) slowTimer = setTimeout(() => window.dispatchEvent(new Event('ms-server-slow')), 2500)
  }
  return config
})
axios.interceptors.response.use(
  (response) => {
    if (!serverReady) { serverReady = true; pending = 1; serverAnswered() }
    return response
  },
  (error) => {
    if (!serverReady) {
      // a real answer below 500 means the server is awake; a 5xx or no answer means it is not
      if (error.response && error.response.status < 500) { serverReady = true; pending = 1 }
      serverAnswered()
    }
    const path = window.location.pathname
    const isPublic = PUBLIC_PAGES.includes(path) || path.startsWith('/reset-password/') || path.startsWith('/verify-email/');
    if (error.response?.status === 401 && !isPublic) {
      window.location.assign('/login')
    }
    return Promise.reject(error)
  },
)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
