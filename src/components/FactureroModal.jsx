/**
 * Modal "Agregar / Editar FACTURERO" — alta y edición de un registro del
 * padrón de factureros. Equivalente React del `modal_precarizado` de Streamlit.
 *
 * - `mode="edit"`: muestra la línea `Registro ID | Última actualización`
 *   (SOLO LECTURA, el valor viene de la base de datos) y envía ese
 *   `updated_at` como cerrojo optimista a `PUT .../update_one/{id}`.
 * - `mode="add"`: NO muestra id ni fecha — el Back asigna `updated_at`
 *   (`default_factory`) — y usa `POST .../add_one`.
 *
 * Paleta oscura SLAVE: fondo #0d1117 · card #161b22 · bordes #30363d ·
 * acento #a855f7 · error #f85149.
 */
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { AlertTriangle, HelpCircle, Loader2, Save, X } from 'lucide-react'
import {
  addFacturero,
  getActividades,
  getPartidas,
  updateFacturero,
} from '../services/apiSlave.js'
import { FIELD_PATTERNS } from '../models/slaveConstants.js'

/** Ayudas de los campos (mismos textos del modal Streamlit). */
const HELP = Object.freeze({
  nombre: 'Nombre completo del agente tal como figura en el padrón.',
  cuit: '11 dígitos sin guiones. Dejar vacío si el agente no posee CUIT.',
  actividad:
    'Actividad/estructura presupuestaria del agente. Formato requerido: 00-00-00-00 (ej: 01-00-00-04).',
})

/** Ícono de ayuda con tooltip nativo (junto al label del campo). */
function HelpTip({ text }) {
  return (
    <span title={text} className="text-slave-text/30">
      <HelpCircle size={14} />
    </span>
  )
}

export default function FactureroModal({ mode = 'edit', facturero = null, onClose, onSaved }) {
  const esEdicion = mode === 'edit'

  const [nombre, setNombre] = useState(facturero?.nombre_completo ?? '')
  const [cuit, setCuit] = useState(facturero?.cuit ?? '')
  const [actividad, setActividad] = useState(facturero?.actividad ?? '')
  const [partida, setPartida] = useState(facturero?.partida ?? '')

  const [saving, setSaving] = useState(false)
  const [apiError, setApiError] = useState(null)
  const [detailOpen, setDetailOpen] = useState(true)

  // Combos "escriba o elija" (referencias del padrón).
  const [actividades, setActividades] = useState([])
  const [partidas, setPartidas] = useState([])
  const [refWarning, setRefWarning] = useState(null)

  // Se cargan una sola vez al montar (set en callbacks de promesa, nunca
  // sincrónicamente en el effect — react-hooks/set-state-in-effect).
  useEffect(() => {
    let cancelled = false
    Promise.all([getActividades(), getPartidas()])
      .then(([listaActividades, listaPartidas]) => {
        if (cancelled) return
        setActividades(Array.isArray(listaActividades) ? listaActividades : [])
        setPartidas(Array.isArray(listaPartidas) ? listaPartidas : [])
        setRefWarning(null)
      })
      .catch((error) => {
        // No se silencia: se informa y el combo queda en modo escritura libre.
        if (cancelled || error.sessionExpired) return
        setRefWarning(error.message)
      })
    return () => {
      cancelled = true
    }
  }, [])

  // ── Validaciones locales (mismas reglas del modal Streamlit) ──
  const errores = []
  const nombreLimpio = nombre.trim()
  const cuitLimpio = cuit.trim()
  const actividadLimpia = actividad.trim()
  const partidaLimpia = partida.trim()

  if (!nombreLimpio) {
    errores.push('Debe ingresar el Nombre del Agente.')
  }
  if (!actividadLimpia) {
    errores.push('Debe indicar la Actividad.')
  } else if (!FIELD_PATTERNS.actividad.test(actividadLimpia)) {
    errores.push('La Actividad debe tener el formato 00-00-00-00 (4 grupos de 2 dígitos).')
  }
  if (!partidaLimpia) {
    errores.push('Debe indicar la Partida Presupuestaria.')
  } else if (!FIELD_PATTERNS.partida.test(partidaLimpia)) {
    errores.push('La Partida Presupuestaria debe contener exactamente 3 dígitos.')
  }
  if (cuitLimpio && !FIELD_PATTERNS.cuit.test(cuitLimpio)) {
    errores.push('El CUIT debe contener exactamente 11 dígitos (sin guiones).')
  }
  if (esEdicion && !facturero?.id) {
    errores.push('El registro a editar no tiene un ID válido.')
  }

  const sinCambios =
    esEdicion &&
    nombreLimpio === (facturero?.nombre_completo ?? '') &&
    cuitLimpio === (facturero?.cuit ?? '') &&
    actividadLimpia === (facturero?.actividad ?? '') &&
    partidaLimpia === (facturero?.partida ?? '')

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (errores.length > 0 || saving) return

    setSaving(true)
    setApiError(null)
    try {
      const payload = {
        nombre_completo: nombreLimpio,
        cuit: cuitLimpio || null,
        actividad: actividadLimpia,
        partida: partidaLimpia,
      }

      if (esEdicion) {
        // Cerrojo optimista: el `updated_at` viene de la BD y debe coincidir.
        payload.updated_at = facturero.updated_at
        await updateFacturero(facturero.id, payload)
        toast.success(`${nombreLimpio} actualizado (${actividadLimpia} · ${partidaLimpia}).`)
      } else {
        // El Back asigna `updated_at` (default_factory del esquema).
        await addFacturero(payload)
        toast.success(`${nombreLimpio} agregado al padrón.`)
      }

      onSaved()
      onClose()
    } catch (error) {
      // 401: App.jsx ya muestra "Sesión expirada" (sin toast duplicado).
      if (error.sessionExpired) return
      if (error.status === 422 || error.validationDetail) {
        setApiError({ message: error.message, detail: error.validationDetail })
        setDetailOpen(true)
      } else {
        toast.error(error.message, { duration: 6000 })
      }
    } finally {
      setSaving(false)
    }
  }

  const labelStyle =
    'mb-1.5 flex items-center justify-between gap-2 text-sm font-medium text-slave-text/80'
  const inputStyle =
    'w-full rounded-md border border-slave-border bg-slave-bg px-3 py-2 text-sm text-slave-text placeholder:text-slave-text/40 focus:border-slave-accent focus:outline-none'
  const monoInputStyle = `${inputStyle} font-mono`

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="mx-auto my-10 w-full max-w-2xl rounded-lg border border-slave-border bg-slave-surface shadow-2xl">
        {/* ── Encabezado ─────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 border-b border-slave-border px-5 py-4">
          <h2 className="min-w-0 flex-1 text-base font-semibold text-slave-text">
            Agregar / Editar FACTURERO
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-slave-text/50 transition-colors hover:bg-white/5 hover:text-slave-text"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 py-4">
          {/* ── Nombre del Agente ────────────────────────────────────── */}
          <div className="mb-4">
            <label htmlFor="facturero-nombre" className={labelStyle}>
              <span>Nombre del Agente</span>
              <HelpTip text={HELP.nombre} />
            </label>
            <input
              id="facturero-nombre"
              type="text"
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              placeholder="Ej: AYALA ROLANDO ANDRES"
              className={inputStyle}
            />
          </div>

          {/* ── CUIT ─────────────────────────────────────────────────── */}
          <div className="mb-4">
            <label htmlFor="facturero-cuit" className={labelStyle}>
              <span>CUIT</span>
              <HelpTip text={HELP.cuit} />
            </label>
            <input
              id="facturero-cuit"
              type="text"
              inputMode="numeric"
              value={cuit}
              onChange={(event) => setCuit(event.target.value)}
              placeholder="11 dígitos sin guiones"
              className={monoInputStyle}
            />
          </div>

          {/* ── Actividad + Partida Presupuestaria ───────────────────── */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label htmlFor="facturero-actividad" className={labelStyle}>
                <span>Actividad</span>
                <HelpTip text={HELP.actividad} />
              </label>
              <input
                id="facturero-actividad"
                type="text"
                list="facturero-actividades"
                value={actividad}
                onChange={(event) => setActividad(event.target.value)}
                placeholder="Escriba o elija una Actividad."
                className={monoInputStyle}
              />
              <datalist id="facturero-actividades">
                {actividades.map((valor) => (
                  <option key={valor} value={valor} />
                ))}
              </datalist>
            </div>

            <div>
              <label htmlFor="facturero-partida" className={labelStyle}>
                <span>Partida Presupuestaria</span>
              </label>
              <input
                id="facturero-partida"
                type="text"
                list="facturero-partidas"
                value={partida}
                onChange={(event) => setPartida(event.target.value)}
                placeholder="Escriba o elija una Partida."
                className={monoInputStyle}
              />
              <datalist id="facturero-partidas">
                {partidas.map((valor) => (
                  <option key={valor} value={valor} />
                ))}
              </datalist>
            </div>
          </div>

          {/* ── Metadatos (SOLO edición · solo lectura, vienen de la BD) ── */}
          {esEdicion && (
            <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slave-text/50">
              <span>Registro ID:</span>
              <code className="rounded bg-slave-bg px-1.5 py-0.5 font-mono text-slave-text/70">
                {facturero.id}
              </code>
              <span className="text-slave-text/30">|</span>
              <span>Última actualización:</span>
              <code className="rounded bg-slave-bg px-1.5 py-0.5 font-mono text-slave-text/70">
                {facturero.updated_at ?? '—'}
              </code>
            </div>
          )}

          {/* Las referencias no bloquean: el combo acepta escritura libre. */}
          {refWarning && (
            <p className="mt-3 text-xs text-slave-warning">
              No se pudieron cargar las referencias del padrón: {refWarning}
            </p>
          )}

          {/* Errores de validación local */}
          {errores.length > 0 && (
            <ul className="mt-3 space-y-1">
              {errores.map((error) => (
                <li
                  key={error}
                  className="flex items-start gap-2 rounded-md border border-slave-error/40 bg-slave-error/10 px-3 py-2 text-xs text-slave-error"
                >
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  <span className="break-words">{error}</span>
                </li>
              ))}
            </ul>
          )}

          {/* Error 422 de la API (bloque desplegable) */}
          {apiError && (
            <div className="mt-3 rounded-md border border-slave-error/40 bg-slave-error/10">
              <button
                type="button"
                onClick={() => setDetailOpen((open) => !open)}
                aria-expanded={detailOpen}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slave-error"
              >
                <AlertTriangle size={16} className="shrink-0" />
                <span className="min-w-0 flex-1 break-words">{apiError.message}</span>
              </button>
              {detailOpen && apiError.detail && (
                <pre className="border-t border-slave-error/30 whitespace-pre-wrap break-words px-3 py-2.5 font-mono text-xs text-slave-text/80">
                  {typeof apiError.detail === 'string'
                    ? apiError.detail
                    : JSON.stringify(apiError.detail, null, 2)}
                </pre>
              )}
            </div>
          )}

          {/* ── Acciones ─────────────────────────────────────────────── */}
          <div className="mt-5 border-t border-slave-border pt-4">
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="flex items-center gap-2 rounded-md border border-slave-border bg-slave-bg px-5 py-2 text-sm text-slave-text/80 transition-colors hover:border-slave-error hover:text-slave-text disabled:opacity-50"
              >
                <X size={15} className="text-slave-error" />
                Cancelar
              </button>
              <button
                type="submit"
                disabled={errores.length > 0 || saving || sinCambios}
                className="flex min-w-[130px] items-center justify-center gap-2 rounded-md bg-slave-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-slave-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    Guardando…
                  </>
                ) : (
                  <>
                    <Save size={15} />
                    {esEdicion ? 'Editar' : 'Agregar'}
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
