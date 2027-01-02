import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import {
  FileText,
  AlertTriangle,
  RefreshCw,
  Layers,
  Save,
  PenLine,
  Trash2,
  FileSpreadsheet,
} from 'lucide-react'
import {
  deleteHonorariosComprobante,
  getFactureros,
  getHonorariosAgregados,
  postHonorarios,
} from '../services/apiSlave.js'
import { sortHonorarios } from '../utils/sorters.js'
import { dedupeRows } from '../utils/collections.js'
import DataTable from '../components/DataTable.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import ExerciseFilter from '../components/ExerciseFilter.jsx'
import SummaryTable from '../components/SummaryTable.jsx'
import CsvImporterModal from '../components/CsvImporterModal.jsx'
import {
  FIELD_PATTERNS,
  HONORARIO_FIELD_LABELS,
  RETENCION_CODIGOS,
  RETENCION_FIELDS,
  TIPO_MAP,
  mapTipo,
} from '../models/slaveConstants.js'
import {
  construirPayloadHonorarios,
  mergeInformeConFactureros,
  processInformePorDestino,
} from '../utils/informePorDestino.js'
import {
  componerNroComprobante,
  formatAnio,
  formatARS,
  formatDate,
  formatCuit,
  formatMesAnio,
} from '../utils/formatters.js'

/** Opciones del filtro: últimos 10 ejercicios (por defecto, el año en curso y el anterior). */
const YEAR_OPTIONS = Array.from({ length: 10 }, (_, index) => new Date().getFullYear() - index)

/**
 * Selección de filas de la grilla superior — AG Grid v37 usa `mode` (NO `type`):
 * con `{ type: ... }` el grid emite el error de validación 320 y desactiva
 * toda la selección (sin checkboxes, sin click, sin `onSelectionChanged`).
 * `enableClickSelection: 'enableSelection'` permite seleccionar haciendo click
 * en la fila sin deseleccionar la única fila seleccionada.
 * Referencia estable (módulo) para que el efecto de auto-selección de
 * `DataTable` solo se ejecute al cambiar `rowData`, no en cada render.
 * @type {Readonly<import('ag-grid-community').RowSelectionOptions>}
 */
const ROW_SELECTION = Object.freeze({
  mode: 'singleRow',
  checkboxes: true,
  enableClickSelection: 'enableSelection',
})

/**
 * Campos globales (carátula) del comprobante de honorarios.
 *
 * El usuario carga SOLO: fecha, número de comprobante (base, sin formato),
 * cuenta corriente y tipo. `ejercicio`, `mes` y `nro_comprobante` completo
 * son DERIVADOS (`hidden`) y el modal los muestra en una línea de resumen.
 */
const HONORARIO_GLOBAL_FIELDS = [
  {
    name: 'fecha',
    label: 'Fecha del comprobante',
    type: 'date',
    required: true,
    help: 'Se envía como datetime.',
    defaultValue: new Date().toISOString().slice(0, 10),
  },
  {
    name: 'nroBase',
    label: 'Nro. de comprobante',
    type: 'text',
    required: true,
    placeholder: '2333',
    help: 'Solo el número, sin formato (ej. 2333).',
    // Se descarta todo lo que no sea dígito mientras se tipea.
    sanitize: (value) => String(value).replace(/\D/g, ''),
  },
  {
    name: 'ctaCte',
    label: 'Cuenta Corriente',
    type: 'text',
    required: true,
    placeholder: '130832005',
    defaultValue: '130832005',
    help: 'Obligatoria.',
  },
  {
    name: 'tipo',
    label: 'Tipo de comprobante',
    type: 'select',
    required: true,
    options: Object.keys(TIPO_MAP),
    defaultValue: 'Honorarios',
  },
  // ── Autogenerados: se muestran en la línea de resumen del modal ──
  {
    name: 'ejercicio',
    label: 'Ejercicio',
    hidden: true,
    derive: (globals) => formatAnio(globals.fecha),
  },
  {
    name: 'mes',
    label: 'Mes',
    hidden: true,
    derive: (globals) => formatMesAnio(globals.fecha),
  },
  {
    name: 'nroComprobante',
    label: 'Nro. comprobante',
    hidden: true,
    derive: (globals) => componerNroComprobante(globals.nroBase, globals.fecha),
  },
]

/** El CSV del informe NO tiene fila de encabezado: son arrays posicionales. */
const HONORARIO_CSV_OPTIONS = { header: false, skipEmptyLines: true }

/** Columnas de la vista previa del importador (formato de salida del POST). */
const HONORARIO_PREVIEW_COLUMNS = [
  { key: 'nombre_completo', label: 'Proveedor' },
  { key: 'cuit', label: 'CUIT', format: formatCuit },
  { key: 'actividad', label: 'Actividad' },
  { key: 'partida', label: 'Partida' },
  { key: 'importe_bruto', label: 'Importe Bruto', format: formatARS },
  { key: 'sellos', label: 'Sellos', format: formatARS },
  { key: 'lp', label: 'L. Pago', format: formatARS },
  { key: 'iibb', label: 'IB', format: formatARS },
  { key: 'seguro', label: 'Seguro', format: formatARS },
  { key: 'descuento', label: 'Descuento', format: formatARS },
]

/**
 * Totales de control que muestra la vista previa del importador, para que
 * quien carga pueda verificar el lote contra el comprobante físico.
 */
const HONORARIO_PREVIEW_TOTALS = Object.freeze([
  { key: 'importe_bruto', label: 'Total importe bruto', format: formatARS },
])

/** Acorta una lista de nombres para los mensajes de la vista previa. */
function resumirNombres(nombres, limite = 8) {
  if (nombres.length <= limite) return nombres.join(', ')
  return `${nombres.slice(0, limite).join(', ')}… (+${nombres.length - limite})`
}

/**
 * Columnas de la grilla principal — filas agregadas `HonorariosAgregado`
 * (carátula + actividad/partida, importes y retenciones sumados, `lineas`).
 */
const HONORARIO_COLUMNS = [
  {
    field: 'ejercicio',
    headerName: 'Ejercicio',
    minWidth: 70,
    flex: 1,
    cellClass: 'font-mono',
  },
  {
    field: 'mes',
    headerName: 'Mes',
    minWidth: 80,
    flex: 1,
    // Oculta por defecto: se muestra desde el botón "Columnas" de DataTable
    hide: true,
  },
  {
    field: 'fecha',
    headerName: 'Fecha',
    minWidth: 100,
    flex: 1,
    valueFormatter: (p) => formatDate(p.value),
  },
  {
    field: 'nro_comprobante',
    headerName: 'Comprobante',
    minWidth: 100,
    flex: 1,
    cellClass: 'font-mono',
    tooltipField: 'nro_comprobante',
  },
  {
    field: 'cta_cte',
    headerName: HONORARIO_FIELD_LABELS.cta_cte,
    minWidth: 90,
    flex: 1,
    // Oculta por defecto: se muestra desde el botón "Columnas" de DataTable
    hide: true,
    cellClass: 'font-mono',
    valueFormatter: (p) => p.value ?? '—',
    tooltipField: 'cta_cte',
  },
  {
    field: 'tipo',
    headerName: 'Tipo',
    minWidth: 110,
    flex: 1,
    valueFormatter: (p) => mapTipo(p.value),
    tooltipValueGetter: (p) => mapTipo(p.value),
  },
  {
    field: 'importe_bruto',
    headerName: 'Importe Bruto',
    type: 'numericColumn',
    minWidth: 120,
    flex: 1,
    cellClass: 'font-mono',
    valueFormatter: (p) => formatARS(p.value),
    tooltipValueGetter: (p) => formatARS(p.value),
  },
]

/**
 * Grilla superior: agrupa por la carátula completa
 * (ejercicio, mes, fecha, nro_comprobante, tipo, cta_cte) sumando importe_bruto.
 * Los paneles de detalle usan `rowData` completo (con actividad/partida).
 * @param {Array} rows filas agregadas de la API
 * @returns {Array} filas agrupadas por carátula (orden preservado)
 */
function groupByCaratula(rows) {
  const groups = new Map()
  for (const row of rows) {
    const key = caratulaOf(row)
    const current = groups.get(key)
    if (current) {
      current.importe_bruto += Number(row.importe_bruto) || 0
    } else {
      groups.set(key, { ...row, importe_bruto: Number(row.importe_bruto) || 0 })
    }
  }
  return [...groups.values()]
}

/** Columnas de los paneles de detalle (formato estilo grilla). */
const ACTIVIDAD_COLUMNS = [
  { key: 'actividad', header: 'actividad' },
  { key: 'partida', header: 'partida', mono: true },
  { key: 'importe', header: 'importe', align: 'right', mono: true },
]
const RETENCION_COLUMNS = [
  { key: 'codigo', header: 'codigo' },
  { key: 'importe', header: 'importe', align: 'right', mono: true },
]

/** Clave de carátula del comprobante (grupo de cada fila agregada). */
const caratulaOf = (row) =>
  [row.ejercicio, row.mes, row.fecha, row.nro_comprobante, row.tipo, row.cta_cte ?? ''].join('|')

function HonorariosPage() {
  // Por defecto: año en curso + anterior (ej. 2027 y 2026)
  const [selectedExercises, setSelectedExercises] = useState(() => {
    const currentYear = new Date().getFullYear()
    return [currentYear, currentYear - 1]
  })
  const [rowData, setRowData] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState(null)
  const [selectedRow, setSelectedRow] = useState(null)
  const [showImport, setShowImport] = useState(false)
  const [showDelete, setShowDelete] = useState(false)

  // Padrón de factureros cacheado durante una sesión de importación:
  // el merge se recalcula en cada cambio de los campos globales.
  const padronCacheRef = useRef(null)

  /** Abre el importador CSV (mismo flujo que el botón "Importar CSV"). */
  const handleAdd = () => {
    // Padrón fresco en cada apertura (pudo haberse editado en Factureros).
    padronCacheRef.current = null
    setShowImport(true)
  }

  /** Todavía sin implementar. */
  const handleEdit = () => {
    toast('Próximamente: edición del comprobante seleccionado.', { icon: '🚧' })
  }

  const handleDelete = () => {
    if (!selectedRow) {
      toast.error('Seleccioná un comprobante en la grilla para eliminar.')
      return
    }
    if (!selectedRow.nro_comprobante) {
      toast.error('El comprobante seleccionado no tiene número.')
      return
    }
    setShowDelete(true)
  }

  /** Todavía sin implementar. */
  const handleGenerateXlsx = () => {
    toast('Próximamente: exportación del comprobante a .xlsx.', { icon: '🚧' })
  }

  /**
   * Construye el lote a enviar + la vista previa, validando la carátula,
   * el formato del reporte y el cruce con el padrón de factureros.
   * Si hay errores, NO se arma ningún registro (gate: no se envía nada).
   *
   * @param {unknown[][]} rawRows Filas crudas del CSV (arrays posicionales).
   * @param {Object} globals Valores de los campos manuales globales.
   * @returns {Promise<{records: Array<Object>, preview: Object|null, warnings: string[], errors: string[]}>}
   */
  const buildBatch = useCallback(async (rawRows, globals) => {
    const warnings = []
    const errors = []

    // ── 1. Validación de la carátula ──
    if (!globals.fecha) {
      errors.push('Debe indicar la Fecha del comprobante.')
    } else if (
      !FIELD_PATTERNS.ejercicio.test(String(globals.ejercicio ?? '')) ||
      !FIELD_PATTERNS.mes.test(String(globals.mes ?? ''))
    ) {
      errors.push('No se pudieron derivar Ejercicio y Mes desde la Fecha del comprobante.')
    }

    const nroBase = String(globals.nroBase ?? '').trim()
    if (nroBase === '') {
      errors.push('Debe indicar el Nro. de comprobante.')
    } else if (!/^\d+$/.test(nroBase)) {
      errors.push('El Nro. de comprobante debe contener solo dígitos (ej. 2333).')
    } else if (nroBase.length > 5) {
      errors.push('El Nro. de comprobante no puede superar los 5 dígitos.')
    } else if (!FIELD_PATTERNS.comprobante.test(String(globals.nroComprobante ?? ''))) {
      errors.push('No se pudo componer el Nro. de comprobante (formato 00000/aa).')
    }

    if (!String(globals.ctaCte ?? '').trim()) {
      errors.push('Debe indicar la Cuenta Corriente (obligatoria).')
    }
    if (!globals.tipo) {
      errors.push('Debe indicar el Tipo de comprobante.')
    }

    // ── 2. Parseo del reporte (título + mapeo posicional) ──
    const procesado = processInformePorDestino(rawRows)
    if (procesado.error) {
      errors.push(procesado.error)
    } else {
      warnings.push(...procesado.advertencias)
    }

    if (errors.length > 0) {
      return { records: [], preview: null, warnings, errors }
    }

    // ── 3. Padrón de factureros (cacheado por sesión de importación) ──
    if (padronCacheRef.current === null) {
      const padron = await getFactureros()
      padronCacheRef.current = Array.isArray(padron) ? padron : []
    }

    // ── 4. Cruce por nombre normalizado + gate de agentes faltantes ──
    const { merged, sinMatch, incompletos } = mergeInformeConFactureros(
      procesado.registros,
      padronCacheRef.current,
    )

    if (sinMatch.length > 0) {
      errors.push(
        `${sinMatch.length} agente(s) NO figuran en el padrón de factureros. ` +
          `Deben darse de alta antes de continuar: ${resumirNombres(sinMatch)}`,
      )
    }
    if (incompletos.length > 0) {
      errors.push(
        `${incompletos.length} agente(s) figuran incompletos (falta CUIT, Actividad o Partida). ` +
          `Deben completarse antes de continuar: ${resumirNombres(incompletos)}`,
      )
    }
    if (errors.length > 0) {
      return { records: [], preview: null, warnings, errors }
    }

    // ── 5. Inyección de la carátula en cada línea ──
    const records = construirPayloadHonorarios(merged, {
      ejercicio: globals.ejercicio,
      mes: globals.mes,
      fecha: globals.fecha,
      nroComprobante: globals.nroComprobante,
      tipo: globals.tipo,
      ctaCte: globals.ctaCte,
    })

    return {
      records,
      preview: { columns: HONORARIO_PREVIEW_COLUMNS, rows: records },
      warnings,
      errors,
    }
  }, [])

  // Fetch sin setState síncrono en el effect (react-hooks/set-state-in-effect)
  const load = useCallback(() => {
    const exercises = selectedExercises
    Promise.all(exercises.map((year) => getHonorariosAgregados(year)))
      .then((responses) => {
        const merged = dedupeRows(responses.flat())
        if (merged.length > 0) return merged
        // Fallback: si `ejercicio` vino vacío (desajuste str/int), traer todo
        return getHonorariosAgregados()
      })
      .then((rows) => {
        const visible = (Array.isArray(rows) ? rows : []).filter((row) =>
          exercises.includes(Number(row.ejercicio)),
        )
        setRowData(sortHonorarios(visible))
        setSelectedRow(null)
        setErrorMessage(null)
      })
      .catch((error) => {
        setRowData([])
        setSelectedRow(null)
        setErrorMessage(error.message)
        // Si es 401, App.jsx ya muestra "Sesión expirada" (sin duplicar)
        if (!error.sessionExpired) {
          toast.error(error.message, { duration: 6000 })
        }
      })
      .finally(() => {
        setLoading(false)
      })
  }, [selectedExercises])

  useEffect(() => {
    load()
  }, [load])

  const handleExercisesChange = (nextExercises) => {
    setSelectedExercises(nextExercises)
    setLoading(true)
    setErrorMessage(null)
    setSelectedRow(null)
  }

  const handleRetry = () => {
    setLoading(true)
    setErrorMessage(null)
    load()
  }

  /**
   * Envía el lote al Back y recarga la grilla.
   * `POST /slave/honorarios/add_many/{nro}` reemplaza SOLAMENTE las líneas
   * de ese comprobante.
   *
   * Sin `useCallback` a propósito: React Compiler preserva mejor la
   * memoización de `load` cuando ésta no aparece como dependencia.
   * El modal sólo lo invoca en el click de confirmación (no está en effects).
   */
  const submitBatch = async (records, globals) => {
    await postHonorarios(globals.nroComprobante, records)
    load()
  }

  /**
   * DELETE /slave/honorarios/delete_many/{nro} — borra TODAS las líneas del
   * comprobante seleccionado y recarga la grilla.
   * Los errores se propagan al ConfirmDialog (AGENTS.md §3).
   */
  const handleConfirmDelete = async () => {
    await deleteHonorariosComprobante(selectedRow.nro_comprobante)
    toast.success(`Comprobante ${selectedRow.nro_comprobante} eliminado.`)
    setShowDelete(false)
    load()
  }

  const handleSelectionChanged = (rows) => {
    setSelectedRow(rows[0] ?? null)
  }

// Paneles de detalle según el comprobante seleccionado en la grilla
  const detail = useMemo(() => {
    if (!selectedRow) return { actividades: [], retenciones: [] }
    const comprobante = selectedRow.nro_comprobante
    const group = rowData.filter((row) => row.nro_comprobante === comprobante)

    // Actividades + partidas agrupadas del nro_comprobante seleccionado,
    // con la sumatoria de importe_bruto por agrupamiento.
    const actividadMap = new Map()
    for (const row of group) {
      const mapKey = `${row.actividad}|${row.partida}`
      const current = actividadMap.get(mapKey)
      actividadMap.set(mapKey, {
        actividad: row.actividad,
        partida: row.partida,
        importe:
          (current?.importe ?? 0) + (Number(row.importe_bruto) || 0),
      })
    }
    const actividades = [...actividadMap.values()]
      .sort(
        (a, b) =>
          (a.actividad < b.actividad ? -1 : a.actividad > b.actividad ? 1 : 0) ||
          (a.partida < b.partida ? -1 : a.partida > b.partida ? 1 : 0),
      )
      .map((item) => ({ ...item, importe: formatARS(item.importe) }))

    // Retenciones del comprobante agrupadas por código contable de SLAVE
    // (mapeo del script Python `build_retenciones_payload`): primero las que
    // tienen código (iibb→101, sellos→102, …) y después las que no.
    const orderedFields = [
      ...Object.keys(RETENCION_CODIGOS),
      ...RETENCION_FIELDS.filter((field) => !Object.hasOwn(RETENCION_CODIGOS, field)),
    ]
    const retenciones = orderedFields
      .map((field) => ({
        codigo: RETENCION_CODIGOS[field] ?? HONORARIO_FIELD_LABELS[field] ?? field,
        importe: group.reduce((sum, row) => sum + (Number(row[field]) || 0), 0),
      }))
      .filter((item) => item.importe > 0)
      .map((item) => ({ ...item, importe: formatARS(item.importe) }))

    return { actividades, retenciones }
  }, [rowData, selectedRow])

  // Filas de la grilla superior: agrupadas por carátula con importe sumado
  const gridRows = useMemo(() => groupByCaratula(rowData), [rowData])

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slave-accent/10 text-slave-accent">
          <FileText size={20} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slave-text">Honorarios</h1>
          <p className="text-sm text-slave-text/60">
            Vista agregada ·{' '}
            <code className="font-mono text-slave-link">GET /slave/honorarios/agregados</code>
          </p>
        </div>
        <span className="ml-auto rounded-full border border-slave-accent/40 bg-slave-accent/10 px-3 py-1 text-xs font-semibold text-slave-accent">
          {loading ? 'Cargando…' : `${gridRows.length} comprobantes`}
        </span>
      </header>

      <ExerciseFilter
        label="Elija los ejercicios a consultar"
        selected={selectedExercises}
        options={YEAR_OPTIONS}
        onChange={handleExercisesChange}
      />

      {errorMessage && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-slave-error/40 bg-slave-error/10 px-4 py-3 text-sm text-slave-error">
          <AlertTriangle size={16} className="shrink-0" />
          <span className="min-w-0 flex-1 break-words">{errorMessage}</span>
          <button
            type="button"
            onClick={handleRetry}
            className="flex items-center gap-1.5 rounded-md border border-slave-error/40 px-2.5 py-1 text-xs font-medium transition-colors hover:bg-slave-error/20"
          >
            <RefreshCw size={13} />
            Reintentar
          </button>
        </div>
      )}

      {/* Grilla principal (agregada) con selección de comprobante */}
      <DataTable
        columnDefs={HONORARIO_COLUMNS}
        rowData={gridRows}
        loading={loading}
        fileName="honorarios_agregados.csv"
        emptyMessage={`No hay datos en los ejercicios ${selectedExercises.join(' / ')}.`}
        height="420px"
        rowSelection={ROW_SELECTION}
        onSelectionChanged={handleSelectionChanged}
      />

      {/* ── Acciones (entre la grilla y los paneles de detalle) ─────── */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleAdd}
          className="flex min-w-[140px] items-center justify-center gap-2 rounded-md bg-slave-accent px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-slave-accent-hover"
        >
          <Save size={15} />
          Agregar
        </button>
        <button
          type="button"
          onClick={handleEdit}
          className="flex min-w-[140px] items-center justify-center gap-2 rounded-md border border-slave-border bg-slave-surface px-5 py-2 text-sm text-slave-text/80 transition-colors hover:border-slave-accent hover:text-slave-text"
        >
          <PenLine size={15} className="text-slave-warning" />
          Editar
        </button>
        <button
          type="button"
          onClick={handleDelete}
          className="flex min-w-[140px] items-center justify-center gap-2 rounded-md border border-slave-border bg-slave-surface px-5 py-2 text-sm text-slave-text/80 transition-colors hover:border-slave-error hover:text-slave-error"
        >
          <Trash2 size={15} />
          Eliminar
        </button>
        <button
          type="button"
          onClick={handleGenerateXlsx}
          className="flex min-w-[140px] items-center justify-center gap-2 rounded-md border border-slave-accent/50 bg-slave-accent/10 px-5 py-2 text-sm font-medium text-slave-accent transition-colors hover:bg-slave-accent/20"
        >
          <FileSpreadsheet size={15} />
          Generar .xlsx
        </button>
      </div>

      {/* Paneles de detalle — SIEMPRE lado a lado (grid-cols-2 fijo, sin responsive) */}
      <div className="mt-5 grid grid-cols-2 gap-4">
        <section className="min-w-0">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-medium text-slave-text/70">
            <Layers size={14} className="text-slave-accent" />
            Actividades / Partidas
          </h2>
          <SummaryTable
            columns={ACTIVIDAD_COLUMNS}
            rows={detail.actividades}
            emptyMessage="Seleccioná un comprobante en la grilla principal."
          />
        </section>
        <section className="min-w-0">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-medium text-slave-text/70">
            <Layers size={14} className="text-slave-accent" />
            Retenciones por código
          </h2>
          <SummaryTable
            columns={RETENCION_COLUMNS}
            rows={detail.retenciones}
            emptyMessage={
              selectedRow
                ? 'Este comprobante no tiene retenciones.'
                : 'Seleccioná un comprobante en la grilla principal.'
            }
          />
        </section>
      </div>

      {/* Importador CSV del informe por destino (Fase 3) */}
      {showImport && (
        <CsvImporterModal
          onClose={() => setShowImport(false)}
          title="Importar CSV · Honorarios"
          description="Cargá el CSV del informe “Resumen de Pagos por Destino”. Los campos de la carátula se aplican a todas las líneas."
          endpointLabel="POST /slave/honorarios/add_many/{nro_comprobante}"
          globalFields={HONORARIO_GLOBAL_FIELDS}
          csvOptions={HONORARIO_CSV_OPTIONS}
          fileHint="Exportado del Sistema de Gestión Financiera en el menú “Informes / Por Destino”."
          previewTotals={HONORARIO_PREVIEW_TOTALS}
          buildBatch={buildBatch}
          submitBatch={submitBatch}
          successMessage={(records, globals) =>
            `Comprobante ${globals.nroComprobante}: ${records.length} línea(s) cargada(s).`
          }
          submitLabel="Enviar comprobante"
        />
      )}

      {/* Confirmación de eliminación (reutilizable en toda la APP) */}
      {showDelete && selectedRow && (
        <ConfirmDialog
          recordLabel={selectedRow.nro_comprobante}
          message="Se eliminarán todas las líneas de este comprobante. Esta acción es permanente y no se puede deshacer."
          onConfirm={handleConfirmDelete}
          onClose={() => setShowDelete(false)}
        />
      )}
    </div>
  )
}

export default HonorariosPage