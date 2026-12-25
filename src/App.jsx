import { useState } from 'react'
import { Toaster } from 'react-hot-toast'
import MainLayout from './layouts/MainLayout.jsx'
import FacturerosPage from './pages/FacturerosPage.jsx'
import HonorariosPage from './pages/HonorariosPage.jsx'

const PAGES = {
  factureros: FacturerosPage,
  honorarios: HonorariosPage,
}

function App() {
  const [activeView, setActiveView] = useState('factureros')

  const ActivePage = PAGES[activeView] ?? FacturerosPage

  return (
    <>
      <MainLayout activeView={activeView} onNavigate={setActiveView}>
        <ActivePage />
      </MainLayout>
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
