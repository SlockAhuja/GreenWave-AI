import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './context/ThemeContext'
import { CameraProvider } from './context/CameraContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <CameraProvider>
        <App />
      </CameraProvider>
    </ThemeProvider>
  </StrictMode>,
)
