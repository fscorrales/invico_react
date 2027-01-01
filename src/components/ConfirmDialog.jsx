/**
 * ConfirmDialog — modal de confirmación REUTILIZABLE en toda la APP
 * (borrado de factureros, de comprobantes, etc.).
 *
 * Réplica del `modal_delete_registro_gral` de Streamlit
 * (`slave_streamlit/views/modals.py`), adaptado a React.
 *
 * El `message` es configurable: el padrón de factureros NO tiene
 * retenciones asociadas, así que cada vista aporta su propio texto.
 *
 * Paleta oscura SLAVE: fondo #0d1117 · card #161b22 · bordes #30363d ·
 * acento #a855f7 · advertencia #d29922 · error #f85149.
 */
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, Loader2, Trash2, X } from 'lucide-react'

export default function ConfirmDialog({
  title = 'Confirmar Eliminación PERMANENTE',
  recordLabel,
  message = 'Esta acción es permanente y no se puede deshacer.',
  confirmLabel = 'Si, Eliminar',
  onConfirm,
  onClose,
}) {
  const [deleting, setDeleting] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  // Cerrar con Escape
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !deleting) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose, deleting])

  const handleConfirm = async () => {
    if (deleting) return
    setDeleting(true)
    setErrorMessage(null)
    try {
      await onConfirm()
    } catch (error) {
      // 401: App.jsx ya muestra "Sesión expirada" (sin toast duplicado).
      if (error.sessionExpired) return
      // Nunca se silencia el fallo (AGENTS.md §3): se muestra inline.
      setErrorMessage(error.message)
      toast.error(error.message, { duration: 6000 })
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !deleting) onClose()
      }}
    >
      <div className="mx-auto my-16 w-full max-w-md rounded-lg border border-slave-border bg-slave-surface shadow-2xl">
        {/* ── Encabezado ─────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 border-b border-slave-border px-5 py-4">
          <h2 className="min-w-0 flex-1 text-base font-semibold leading-snug text-slave-text">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            disabled={deleting}
            className="rounded-md p-1.5 text-slave-text/50 transition-colors hover:bg-white/5 hover:text-slave-text disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4">
          {/* ── Advertencia ──────────────────────────────────────────── */}
          <div className="flex items-start gap-2 rounded-md border border-slave-warning/40 bg-slave-warning/10 px-3 py-3 text-sm text-slave-warning">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <span className="break-words">
              ¿Estás seguro de que deseás eliminar el registro{' '}
              <strong className="font-semibold">{recordLabel}</strong>?
            </span>
          </div>

          <p className="mt-3 text-sm text-slave-text/70">{message}</p>

          {errorMessage && (
            <div className="mt-3 flex items-start gap-2 rounded-md border border-slave-error/40 bg-slave-error/10 px-3 py-2.5 text-sm text-slave-error">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span className="break-words">{errorMessage}</span>
            </div>
          )}
        </div>

        {/* ── Acciones ───────────────────────────────────────────────── */}
        <div className="flex items-center justify-center gap-3 border-t border-slave-border px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={deleting}
            className="flex items-center gap-2 rounded-md border border-slave-border bg-slave-bg px-4 py-2 text-sm text-slave-text/80 transition-colors hover:border-slave-error hover:text-slave-text disabled:opacity-50"
          >
            <X size={15} className="text-slave-error" />
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={deleting}
            className="flex min-w-[130px] items-center justify-center gap-2 rounded-md bg-slave-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slave-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleting ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Eliminando…
              </>
            ) : (
              <>
                <Trash2 size={15} />
                {confirmLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
