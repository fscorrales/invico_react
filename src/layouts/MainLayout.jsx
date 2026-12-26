import { useState } from 'react'
import Sidebar from '../components/Sidebar.jsx'

/**
 * Layout principal: sidebar colapsable a la izquierda + área de contenido.
 * `activeView` y `onNavigate` se elevan a App.jsx para el estado de navegación.
 */
function MainLayout({ activeView, onNavigate, onLogout, children }) {
  const [collapsed, setCollapsed] = useState(false)

  const handleToggle = () => {
    setCollapsed((previous) => !previous)
  }

  return (
    <div className="flex min-h-screen bg-slave-bg text-slave-text">
      <Sidebar
        collapsed={collapsed}
        onToggle={handleToggle}
        activeView={activeView}
        onNavigate={onNavigate}
        onLogout={onLogout}
      />
      <main className="min-w-0 flex-1 p-6 lg:p-8">{children}</main>
    </div>
  )
}

export default MainLayout
