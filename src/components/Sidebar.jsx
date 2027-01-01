import {
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  LayoutDashboard,
  LogOut,
  Rocket,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { getUsername } from '../services/authService.js'

const SLAVE_SUBMENU = [
  { id: 'factureros', label: 'Padrón de Factureros', icon: Users },
  { id: 'honorarios', label: 'Honorarios', icon: FileText },
]

/* Tooltip usado únicamente en modo contraído (solo íconos) */
function CollapsedTooltip({ label, children }) {
  return (
    <div className="group relative flex w-full justify-center">
      {children}
      <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-slave-border bg-slave-surface px-2 py-1 text-xs font-medium text-slave-text opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100">
        {label}
      </span>
    </div>
  )
}

function ComingSoonBadge() {
  return (
    <span className="rounded-full border border-slave-warning/40 bg-slave-warning/10 px-1.5 py-0.5 text-[10px] font-semibold text-slave-warning">
      Próx.
    </span>
  )
}

export default function Sidebar({ collapsed, onToggle, activeView, onNavigate, onLogout }) {
  const [slaveOpen, setSlaveOpen] = useState(true)
  const username = getUsername()

  const handleSlaveClick = () => {
    // En modo contraído, el click expande el sidebar y despliega el acordeón
    if (collapsed) {
      onToggle()
      setSlaveOpen(true)
      return
    }
    setSlaveOpen((open) => !open)
  }

  const renderDisabledItem = ({ id, label, icon: Icon }) => {
    if (collapsed) {
      return (
        <CollapsedTooltip key={id} label={`${label} (Próximamente)`}>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="relative flex h-10 w-10 cursor-not-allowed items-center justify-center rounded-md text-slave-text/40 transition-colors"
          >
            <Icon size={18} />
            <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-slave-warning" />
          </button>
        </CollapsedTooltip>
      )
    }

    return (
      <button
        key={id}
        type="button"
        disabled
        aria-disabled="true"
        className="flex w-full cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm text-slave-text/40 transition-colors"
      >
        <Icon size={18} className="shrink-0" />
        <span className="flex-1 truncate text-left">{label}</span>
        <ComingSoonBadge />
      </button>
    )
  }


  const activeSubItemClass =
    'border-l-2 border-slave-accent bg-slave-accent/10 text-slave-accent'
  const idleSubItemClass =
    'border-l-2 border-transparent text-slave-text/70 hover:bg-white/5 hover:text-slave-text'

  const dashboardItem = { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }
  const icaroItem = { id: 'icaro', label: 'Icaro', icon: Rocket }

  return (
    <aside
      className={`sticky top-0 flex h-screen shrink-0 flex-col border-r border-slave-border bg-slave-surface transition-[width] duration-300 ease-in-out ${
        collapsed ? 'w-16' : 'w-64'
      }`}
    >
      {/* Header + botón de toggle (arriba) */}
      <div
        className={`flex h-14 shrink-0 items-center border-b border-slave-border ${
          collapsed ? 'justify-center px-2' : 'justify-between px-4'
        }`}
      >
        {!collapsed && (
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slave-accent text-sm font-bold text-white">
              Z
            </div>
            <span className="truncate text-sm font-semibold tracking-widest text-slave-text">
              ZEUS
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggle}
          title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          aria-label={collapsed ? 'Expandir menú' : 'Colapsar menú'}
          className={`flex h-8 w-8 items-center justify-center rounded-md text-slave-text/70 transition-colors hover:bg-white/5 hover:text-slave-accent ${
            collapsed ? '' : 'mr-1'
          }`}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      {/* Navegación */}
      <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden p-2">
        {/* Dashboard (próximamente) */}
        {renderDisabledItem(dashboardItem)}

        {/* SLAVE (activo, desplegable) */}
        <div>
          {collapsed ? (
            <CollapsedTooltip label="Slave">
              <button
                type="button"
                onClick={handleSlaveClick}
                title="Slave"
                className="flex h-10 w-10 items-center justify-center rounded-md bg-slave-accent/10 text-slave-accent transition-colors hover:bg-slave-accent/20"
              >
                <Briefcase size={18} />
              </button>
            </CollapsedTooltip>
          ) : (
            <button
              type="button"
              onClick={handleSlaveClick}
              aria-expanded={slaveOpen}
              className="flex w-full items-center gap-3 rounded-md bg-slave-accent/10 px-3 py-2 text-sm font-medium text-slave-accent transition-colors hover:bg-slave-accent/20"
            >
              <Briefcase size={18} className="shrink-0" />
              <span className="flex-1 truncate text-left">Slave</span>
              <ChevronDown
                size={16}
                className={`shrink-0 transition-transform duration-200 ${
                  slaveOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          )}

          {/* Submenú acordeón */}
          {slaveOpen && (
            <ul className={`mt-1 space-y-1 overflow-hidden ${collapsed ? 'pl-0' : 'pl-3'}`}>
              {SLAVE_SUBMENU.map(({ id, label, icon: Icon }) => {
                const isActive = activeView === id

                if (collapsed) {
                  return (
                    <CollapsedTooltip key={id} label={label}>
                      <button
                        type="button"
                        onClick={() => onNavigate(id)}
                        title={label}
                        className={`flex h-10 w-10 items-center justify-center rounded-md transition-colors ${
                          isActive
                            ? 'bg-slave-accent/15 text-slave-accent'
                            : 'text-slave-text/70 hover:bg-white/5 hover:text-slave-text'
                        }`}
                      >
                        <Icon size={16} />
                      </button>
                    </CollapsedTooltip>
                  )
                }

                return (
                  <li key={id}>
                    <button
                      type="button"
                      onClick={() => onNavigate(id)}
                      className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                        isActive ? activeSubItemClass : idleSubItemClass
                      }`}
                    >
                      <Icon size={16} className="shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {/* Icaro (próximamente) */}
        {renderDisabledItem(icaroItem)}
      </nav>

      {/* Footer: info + cerrar sesión */}
      <div className="shrink-0 border-t border-slave-border p-2">
        {!collapsed && (
          <p className="truncate px-3 pb-2 pt-1 text-[11px] text-slave-text/40">
            Suite INVICO · {username ?? 'Usuario'}
          </p>
        )}
        {collapsed ? (
          <CollapsedTooltip label="Cerrar sesión">
            <button
              type="button"
              onClick={onLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="flex h-10 w-10 items-center justify-center rounded-md text-slave-error/80 transition-colors hover:bg-slave-error/10 hover:text-slave-error"
            >
              <LogOut size={18} />
            </button>
          </CollapsedTooltip>
        ) : (
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm text-slave-error/80 transition-colors hover:bg-slave-error/10 hover:text-slave-error"
          >
            <LogOut size={18} className="shrink-0" />
            <span className="truncate">Cerrar sesión</span>
          </button>
        )}
      </div>
    </aside>
  )
}
