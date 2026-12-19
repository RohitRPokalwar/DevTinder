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
axios.interceptors.response.use(
  (response) => response,
  (error) => {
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
