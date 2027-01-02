/**
 * Modal reutilizable de importación de CSV (Fase 3).
 *
 * Responsabilidades (SoC AGENTS.md §1 — componente de UI):
 *  - Leer y parsear `.csv` en el cliente con **papaparse** (auto-detección de
 *    encoding UTF-8 / ISO-8859-1: los reportes del sistema legado SLAVE vienen
 *    en ISO-8859-1).
 *  - Renderizar los **campos manuales globales** configurables.
 *  - Mostrar **vista previa** (cantidad de registros + primeras filas +
 *    advertencias/errores de columnas) ANTES de confirmar.
 *  - Enviar el lote vía `submitBatch` y mostrar toast de éxito o un **bloque
 *    desplegable con el detalle** si la API responde `422`.
 *
 * El dominio (mapeo de columnas, merge con padrón, validaciones) vive en las
 * páginas vía `buildBatch`; las llamadas HTTP en `src/services/apiSlave.js`.
 */
import { Fragment, useEffect, useState } from 'react'
import Papa from 'papaparse'
import toast from 'react-hot-toast'
import { AlertTriangle, ChevronDown, FileUp, Loader2, Upload, X } from 'lucide-react'

/** Cantidad de filas mostradas en la grilla de vista previa. */
const PREVIEW_LIMIT = 8

/**
 * Lee un archivo CSV y lo decodifica como texto.
 * Intenta UTF-8 estricto; si falla, cae a ISO-8859-1 (encoding por defecto
 * de `read_csv_file()` en el sistema legado).
 * @param {File} file
 * @returns {Promise<string>}
 */
async function decodeCsvFile(file) {
  const buffer = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    return new TextDecoder('iso-8859-1').decode(buffer)
  }
}

/** Default estable para `globalFields` (evita crear un array nuevo en cada render). */
const EMPTY_GLOBAL_FIELDS = Object.freeze([])

/**
 * Estado inicial de los campos globales: primero los editables y después
 * los derivados (`field.derive`), calculados sobre el resultado.
 * @param {Array<Object>} fields
 * @returns {Record<string, string>}
 */
function buildInitialGlobals(fields) {
  const values = {}
  for (const field of fields) {
    values[field.name] = field.defaultValue ?? ''
  }
  for (const field of fields) {
    if (typeof field.derive === 'function') {
      values[field.name] = field.derive(values)
    }
  }
  return values
}

/** Formatea una celda de la vista previa (soporta `column.format`). */
function renderCell(column, value) {
  if (value === null || value === undefined || value === '') return '—'
  return column.format ? column.format(value) : String(value)
}

export default function CsvImporterModal({
  onClose,
  title,
  description,
  endpointLabel,
  globalFields = EMPTY_GLOBAL_FIELDS,
  csvOptions = {},
  fileHint,
  destructiveNote,
  previewTotals = [],
  buildBatch,
  submitBatch,
  successMessage,
  submitLabel = 'Importar',
}) {
  const [fileName, setFileName] = useState(null)
  const [rawRows, setRawRows] = useState(null)
  const [meta, setMeta] = useState({ fields: [] })
  const [globals, setGlobals] = useState(() => buildInitialGlobals(globalFields))
  const [batch, setBatch] = useState(null)
  const [building, setBuilding] = useState(false)
  const [parsing, setParsing] = useState(false)
  const [parseError, setParseError] = useState(null)
  const [parseWarnings, setParseWarnings] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [apiError, setApiError] = useState(null)
  const [detailOpen, setDetailOpen] = useState(true)

  // Cerrar con Escape
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])


  // Recalcula el lote (vista previa + validaciones) cuando cambia el archivo
  // o los campos globales. Se debcea 200 ms y se cancela si llega un cambio
  // nuevo, para no pisar resultados fuera de orden.
  useEffect(() => {
    if (rawRows === null) return undefined
    let cancelled = false
    const timer = setTimeout(() => {
      setBuilding(true)
      Promise.resolve()
        .then(() => buildBatch(rawRows, globals, meta))
        .then((resultado) => {
          if (!cancelled) setBatch(resultado)
        })
        .catch((error) => {
          if (!cancelled) {
            setBatch({ records: [], preview: null, warnings: [], errors: [error.message] })
          }
        })
        .finally(() => {
          if (!cancelled) setBuilding(false)
        })
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [rawRows, globals, meta, buildBatch])

  const missingGlobals = globalFields.filter(
    (field) =>
      field.required &&
      // Los campos derivados no se "completan" a mano: los resuelve `derive`.
      typeof field.derive !== 'function' &&
      String(globals[field.name] ?? '').trim() === '',
  )

  // Editables -> grilla de inputs. `hidden` -> línea de resumen autogenerada.
  const visibleFields = globalFields.filter((field) => !field.hidden)
  const summaryFields = globalFields.filter((field) => field.hidden)

  const warnings = [...parseWarnings, ...(batch?.warnings ?? [])]
  const errors = batch?.errors ?? []
  const recordCount = batch?.records?.length ?? 0

  // Totales de control (ej. importe bruto) sobre TODOS los registros del lote.
  const totals = previewTotals.map((field) => ({
    ...field,
    value: (batch?.records ?? []).reduce(
      (sum, record) => sum + (Number(record[field.key]) || 0),
      0,
    ),
  }))
  const canSubmit =
    !building &&
    !parsing &&
    !submitting &&
    batch !== null &&
    errors.length === 0 &&
    recordCount > 0 &&
    missingGlobals.length === 0

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0]
    // Permite re-seleccionar el mismo archivo después de un error.
    event.target.value = ''
    if (!file) return

    setFileName(file.name)
    setParsing(true)
    setParseError(null)
    setParseWarnings([])
    setBatch(null)
    setApiError(null)
    setRawRows(null)

    try {
      const texto = await decodeCsvFile(file)
      const parsed = Papa.parse(texto, { skipEmptyLines: true, ...csvOptions })
      const filas = Array.isArray(parsed.data) ? parsed.data : []
      const erroresPapa = (parsed.errors ?? []).slice(0, 3).map((item) => item.message)

      if (filas.length === 0) {
        setParseError('El archivo no contiene filas parseables.')
        return
      }
      setMeta({ fields: parsed.meta?.fields ?? [] })
      setParseWarnings(erroresPapa)
      setRawRows(filas)
    } catch (error) {
      // Nunca se silencia: se muestra el motivo (AGENTS.md §3).
      setParseError(`No se pudo leer el archivo: ${error.message}`)
    } finally {
      setParsing(false)
    }
  }

  const handleGlobalChange = (name, value) => {
    const definition = globalFields.find((field) => field.name === name)
    // Saneo opcional del valor mientras se tipea (ej. solo dígitos).
    const clean =
      typeof definition?.sanitize === 'function' ? definition.sanitize(value) : value
    setGlobals((previous) => {
      const next = { ...previous, [name]: clean }
      // Los campos derivados se recalculan en el propio handler (sin effects
      // ni memoización → sin riesgo de bucles con React Compiler).
      for (const field of globalFields) {
        if (typeof field.derive === 'function') {
          next[field.name] = field.derive(next)
        }
      }
      return next
    })
  }

  const handleSubmit = async () => {
    if (!canSubmit) return
    setSubmitting(true)
    setApiError(null)
    try {
      await submitBatch(batch.records, globals)
      toast.success(
        successMessage
          ? successMessage(batch.records, globals)
          : `Se importaron ${batch.records.length} registro(s).`,
      )
      onClose()
    } catch (error) {
      // 401: App.jsx ya muestra "Sesión expirada" (sin toast duplicado).
      if (error.sessionExpired) return
      if (error.status === 422 || error.validationDetail) {
        // Bloque desplegable con el detalle de validación de Pydantic.
        setApiError({ message: error.message, detail: error.validationDetail })
        setDetailOpen(true)
      } else {
        toast.error(error.message, { duration: 6000 })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 p-4 backdrop-blur-sm sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="mx-auto my-6 w-full max-w-4xl rounded-lg border border-slave-border bg-slave-surface shadow-2xl">
        {/* ── Encabezado ─────────────────────────────────────────────── */}
        <div className="flex items-start gap-3 border-b border-slave-border px-5 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slave-accent/10 text-slave-accent">
            <FileUp size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold text-slave-text">{title}</h2>
            <p className="mt-0.5 text-sm text-slave-text/60">{description}</p>
            {endpointLabel && (
              <code className="mt-1 inline-block font-mono text-xs text-slave-link">
                {endpointLabel}
              </code>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-md p-1.5 text-slave-text/50 transition-colors hover:bg-white/5 hover:text-slave-text"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          {/* ── Nota destructiva (endpoint que reemplaza datos) ──────── */}
          {destructiveNote && (
            <div className="flex items-start gap-2 rounded-md border border-slave-warning/40 bg-slave-warning/10 px-3 py-2.5 text-sm text-slave-warning">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span className="break-words">{destructiveNote}</span>
            </div>
          )}

          {/* ── Paso 1 · Campos manuales globales ────────────────────── */}
          {(visibleFields.length > 0 || summaryFields.length > 0) && (
            <section>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slave-text/50">
                1 · Campos manuales globales
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {visibleFields.map((field) => {
                  const isMissing = missingGlobals.some((item) => item.name === field.name)
                  const inputId = `csv-global-${field.name}`
                  return (
                    <div key={field.name}>
                      <label
                        htmlFor={inputId}
                        className="mb-1.5 block text-sm font-medium text-slave-text/80"
                      >
                        {field.label}
                        {field.required && <span className="ml-1 text-slave-accent">*</span>}
                      </label>
                      {field.type === 'select' ? (
                        <select
                          id={inputId}
                          value={globals[field.name]}
                          onChange={(event) => handleGlobalChange(field.name, event.target.value)}
                          className="w-full rounded-md border border-slave-border bg-slave-bg px-3 py-2 text-sm text-slave-text focus:border-slave-accent focus:outline-none"
                        >
                          {(field.options ?? []).map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={inputId}
                          type={field.type ?? 'text'}
                          value={globals[field.name]}
                          onChange={(event) => handleGlobalChange(field.name, event.target.value)}
                          placeholder={field.placeholder}
                          readOnly={Boolean(field.readOnly)}
                          title={field.readOnly ? String(globals[field.name] ?? '') : undefined}
                          className={
                            field.readOnly
                              ? 'w-full cursor-default rounded-md border border-slave-border bg-slave-bg px-3 py-2 font-mono text-sm text-slave-text/70'
                              : 'w-full rounded-md border border-slave-border bg-slave-bg px-3 py-2 text-sm text-slave-text placeholder:text-slave-text/40 focus:border-slave-accent focus:outline-none'
                          }
                        />
                      )}
                      {field.help && (
                        <p className="mt-1 text-xs text-slave-text/40">{field.help}</p>
                      )}
                      {isMissing && (
                        <p className="mt-1 text-xs text-slave-warning">Campo obligatorio.</p>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Datos autogenerados (ejercicio · mes · nro completo) */}
              {summaryFields.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-slave-border bg-slave-bg px-3 py-2">
                  {summaryFields.map((field, index) => (
                    <Fragment key={field.name}>
                      {index > 0 && <span className="text-slave-text/30">·</span>}
                      <span className="text-sm text-slave-text/60">{field.label}:</span>
                      <code className="rounded bg-slave-surface px-1.5 py-0.5 font-mono text-xs font-semibold text-slave-accent">
                        {String(globals[field.name] ?? '') || '—'}
                      </code>
                    </Fragment>
                  ))}
                </div>
              )}
            </section>
          )}
          {/* ── Paso 2 · Archivo CSV ─────────────────────────────────── */}
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slave-text/50">
              2 · Archivo CSV
            </h3>
            <label
              htmlFor="csv-importer-file"
              className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-slave-border bg-slave-bg px-4 py-3 transition-colors hover:border-slave-accent"
            >
              <Upload size={18} className="shrink-0 text-slave-accent" />
              <span className="min-w-0 flex-1 truncate text-sm text-slave-text/80">
                {fileName ?? 'Elegí un archivo .csv…'}
              </span>
              {parsing && <Loader2 size={16} className="shrink-0 animate-spin text-slave-accent" />}
            </label>
            <input
              id="csv-importer-file"
              type="file"
              accept=".csv,text/csv"
              onChange={handleFileChange}
              className="hidden"
            />
            {fileHint && <p className="mt-1.5 text-xs text-slave-text/40">{fileHint}</p>}
            {parseError && (
              <div className="mt-2 flex items-start gap-2 rounded-md border border-slave-error/40 bg-slave-error/10 px-3 py-2.5 text-sm text-slave-error">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span className="break-words">{parseError}</span>
              </div>
            )}
          </section>

          {/* ── Paso 3 · Vista previa ────────────────────────────────── */}
          {rawRows !== null && (
            <section>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slave-text/50">
                  3 · Vista previa
                </h3>
                <span className="rounded-full border border-slave-accent/40 bg-slave-accent/10 px-2.5 py-0.5 text-xs font-semibold text-slave-accent">
                  {building ? 'Procesando…' : `${recordCount} registros detectados`}
                </span>
              </div>

              {/* Totales de control para verificar contra el comprobante físico */}
              {totals.length > 0 && recordCount > 0 && !building && (
                <div className="mb-2 flex flex-wrap gap-2">
                  {totals.map((total) => (
                    <div
                      key={total.key}
                      className="flex items-center gap-2.5 rounded-md border border-slave-accent/40 bg-slave-accent/10 px-3 py-2"
                    >
                      <span className="text-xs text-slave-text/60">{total.label}</span>
                      <span className="font-mono text-sm font-semibold text-slave-accent">
                        {total.format ? total.format(total.value) : total.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {warnings.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {warnings.map((warning) => (
                    <li
                      key={warning}
                      className="flex items-start gap-2 rounded-md border border-slave-warning/40 bg-slave-warning/10 px-3 py-2 text-xs text-slave-warning"
                    >
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      <span className="break-words">{warning}</span>
                    </li>
                  ))}
                </ul>
              )}

              {errors.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {errors.map((errorItem) => (
                    <li
                      key={errorItem}
                      className="flex items-start gap-2 rounded-md border border-slave-error/40 bg-slave-error/10 px-3 py-2 text-xs text-slave-error"
                    >
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      <span className="break-words">{errorItem}</span>
                    </li>
                  ))}
                </ul>
              )}

              {batch?.preview && recordCount > 0 && (
                <>
                  <div className="overflow-x-auto rounded-md border border-slave-border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slave-bg">
                          {batch.preview.columns.map((column) => (
                            <th
                              key={column.key}
                              className="whitespace-nowrap border-b border-slave-border px-2.5 py-2 text-left font-semibold text-slave-text/70"
                            >
                              {column.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {batch.preview.rows.slice(0, PREVIEW_LIMIT).map((row, rowIndex) => (
                          <tr
                            key={rowIndex}
                            className="border-b border-slave-border/60 last:border-0"
                          >
                            {batch.preview.columns.map((column) => (
                              <td
                                key={column.key}
                                className="whitespace-nowrap px-2.5 py-1.5 font-mono text-slave-text/80"
                              >
                                {renderCell(column, row[column.key])}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="mt-1.5 text-xs text-slave-text/40">
                    Mostrando {Math.min(PREVIEW_LIMIT, recordCount)} de {recordCount} registro(s).
                  </p>
                </>
              )}
            </section>
          )}


          {/* ── Error de validación 422 (bloque desplegable) ─────────── */}
          {apiError && (
            <div className="rounded-md border border-slave-error/40 bg-slave-error/10">
              <button
                type="button"
                onClick={() => setDetailOpen((open) => !open)}
                aria-expanded={detailOpen}
                className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-slave-error"
              >
                <AlertTriangle size={16} className="shrink-0" />
                <span className="min-w-0 flex-1 break-words">{apiError.message}</span>
                <ChevronDown
                  size={15}
                  className={`shrink-0 transition-transform ${detailOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {detailOpen && apiError.detail && (
                <div className="border-t border-slave-error/30 px-3 py-2.5">
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slave-error/70">
                    Detalle de validación
                  </p>
                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-md bg-slave-bg p-2.5 font-mono text-xs leading-relaxed text-slave-text/80">
                    {typeof apiError.detail === 'string'
                      ? apiError.detail
                      : JSON.stringify(apiError.detail, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Pie: acciones ───────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slave-border px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-md border border-slave-border bg-slave-bg px-4 py-2 text-sm text-slave-text/80 transition-colors hover:border-slave-accent hover:text-slave-text disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="flex items-center gap-2 rounded-md bg-slave-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slave-accent-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <Loader2 size={15} className="animate-spin" />
                Enviando…
              </>
            ) : (
              <>
                <Upload size={15} />
                {submitLabel}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

