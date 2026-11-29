import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { inject } from '@vercel/analytics'
import './index.css'
import App from './App.tsx'

// Statistik pengunjung (Vercel Web Analytics): halaman & produk yang dilihat, asal pengunjung.
// Tanpa cookie. Kunjungan admin (Seller Centre) tidak dihitung.
if (import.meta.env.PROD) {
  inject({ beforeSend: (event) => (window.location.hash === '#admin' ? null : event) })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
