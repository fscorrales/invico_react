import { useCallback, useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import { FileText, AlertTriangle, RefreshCw, Layers } from 'lucide-react'
import { getHonorariosAgregados } from '../services/apiSlave.js'
import { sortHonorarios } from '../utils/sorters.js'
import { dedupeRows } from '../utils/collections.js'
import DataTable from '../components/DataTable.jsx'
import ExerciseFilter from '../components/ExerciseFilter.jsx'
import SummaryTable from '../components/SummaryTable.jsx'
import {
  HONORARIO_FIELD_LABELS,
  RETENCION_CODIGOS,
  RETENCION_FIELDS,
  mapTipo,
} from '../models/slaveConstants.js'
import { formatARS, formatDate } from '../utils/formatters.js'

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
    </div>
  )
}

export default HonorariosPage