import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import ErroTela from './componentes/ErroTela'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { SessaoProvider } from './sessao.jsx'
import { aplicarTema, temaAtual } from './tema'

aplicarTema(temaAtual())
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <SessaoProvider>
        <ErroTela><App /></ErroTela>
      </SessaoProvider>
    </BrowserRouter>
  </StrictMode>,
)
