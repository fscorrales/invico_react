import { useEffect, useState } from 'react'
import toast, { Toaster } from 'react-hot-toast'
import MainLayout from './layouts/MainLayout.jsx'
import FacturerosPage from './pages/FacturerosPage.jsx'
import HonorariosPage from './pages/HonorariosPage.jsx'
import LoginPage from './pages/LoginPage.jsx'
import { isAuthenticated, logout, SESSION_EXPIRED_EVENT } from './services/authService.js'

const PAGES = {
  factureros: FacturerosPage,
  honorarios: HonorariosPage,
}

function App() {
  const [authenticated, setAuthenticated] = useState(() => isAuthenticated())
  const [activeView, setActiveView] = useState('factureros')

  // El interceptor de apiSlave dispara SESSION_EXPIRED_EVENT ante un 401:
  // se vuelve a Login y se avisa con toast "Sesión expirada".
  useEffect(() => {
    const handleSessionExpired = () => {
      setAuthenticated(false)
      setActiveView('factureros')
      toast.error('Sesión expirada. Volvé a iniciar sesión.')
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleSessionExpired)
  }, [])

  const handleLoginSuccess = () => {
    setAuthenticated(true)
    setActiveView('factureros')
  }

  const handleLogout = () => {
    logout()
    setAuthenticated(false)
    setActiveView('factureros')
    toast.success('Sesión cerrada.')
  }

  const ActivePage = PAGES[activeView] ?? FacturerosPage

  return (
    <>
      {authenticated ? (
        <MainLayout
          activeView={activeView}
          onNavigate={setActiveView}
          onLogout={handleLogout}
        >
          <ActivePage />
        </MainLayout>
      ) : (
        <LoginPage onSuccess={handleLoginSuccess} />
      )}
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#161b22',
            color: '#f0f6fc',
            border: '1px solid #30363d',
            fontSize: '14px',
          },
          success: { iconTheme: { primary: '#3fb950', secondary: '#161b22' } },
          error: { iconTheme: { primary: '#f85149', secondary: '#161b22' } },
        }}
      />
    </>
  )
}

export default App
