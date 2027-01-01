import { useEffect, useRef, useState } from 'react'
import { ChevronDown, X, Check } from 'lucide-react'

/**
 * Filtro multi-ejercicio estilo SLAVE desktop (chips púrpuras + desplegable).
 * Los ejercicios por defecto los define la página que lo renderiza;
 * no permite quedarse sin selección.
 */
export default function ExerciseFilter({ selected, options, onChange, label }) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef(null)

  // Cerrar el desplegable al hacer click fuera
  useEffect(() => {
    if (!open) return undefined
    const handleDocumentClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleDocumentClick)
    return () => document.removeEventListener('mousedown', handleDocumentClick)
  }, [open])

  const toggleYear = (year) => {
    const isSelected = selected.includes(year)
    if (isSelected && selected.length === 1) return // mínimo un ejercicio
    onChange(isSelected ? selected.filter((value) => value !== year) : [...selected, year])
  }

  return (
    <div className="mb-5" ref={containerRef}>
      <label className="mb-1.5 block text-sm font-medium text-slave-text/80">{label}</label>
      <div className="relative">
        <div className="flex min-h-[42px] w-full flex-wrap items-center gap-2 rounded-md border border-slave-border bg-slave-surface px-3 py-1.5">
          {selected.map((year) => (
            <span
              key={year}
              className="flex items-center gap-1.5 rounded-md bg-slave-accent px-2.5 py-1 text-xs font-semibold text-white"
            >
              {year}
              <button
                type="button"
                onClick={() => toggleYear(year)}
                aria-label={`Quitar ejercicio ${year}`}
                className="rounded p-0.5 transition-colors hover:bg-white/25"
              >
                <X size={12} />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-label="Elegir ejercicios"
            className="ml-auto flex h-7 w-7 items-center justify-center rounded-md text-slave-text/60 transition-colors hover:bg-white/5 hover:text-slave-text"
          >
            <ChevronDown
              size={16}
              className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        </div>

        {open && (
          <ul className="absolute left-0 top-full z-40 mt-1 max-h-56 w-40 overflow-y-auto rounded-md border border-slave-border bg-slave-surface py-1 shadow-xl">
            {options.map((year) => {
              const isSelected = selected.includes(year)
              return (
                <li key={year}>
                  <button
                    type="button"
                    onClick={() => toggleYear(year)}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-sm transition-colors hover:bg-white/5 ${
                      isSelected ? 'text-slave-accent' : 'text-slave-text/80'
                    }`}
                  >
                    <span className="font-mono">{year}</span>
                    {isSelected && <Check size={14} />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
      <p className="mt-1.5 text-xs text-slave-text/40">
        Se consultarán {selected.join(' / ')} de la base de datos.
      </p>
    </div>
  )
}