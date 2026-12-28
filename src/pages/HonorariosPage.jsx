import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { FileText, AlertTriangle, RefreshCw } from 'lucide-react'
import { getHonorarios } from '../services/apiSlave.js'
import { sortHonorarios } from '../utils/sorters.js'
import { dedupeRows } from '../utils/collections.js'
import DataTable from '../components/DataTable.jsx'
import {
  HONORARIO_FIELD_LABELS,
  HONORARIO_MONETARY_FIELDS,
  mapTipo,
} from '../models/slaveConstants.js'
import { formatARS, formatCuit, formatDate, formatDateTime } from '../utils/formatters.js'

/**
 * Columnas de HonorarioReport:
 * - `tipo` se traduce con TIPO_MAP (mapTipo).
 * - Importes y retenciones se formatean como moneda ARS.
 * - CUIT/partidas/comprobante con fuente JetBrains Mono.
 */
const buildColumnDefs = () => {
  const textColumns = [
    { field: 'ejercicio', headerName: 'Ejercicio', minWidth: 100, cellClass: 'font-mono' },
    { field: 'mes', headerName: 'Mes', minWidth: 110 },
    {
      field: 'fecha',
      headerName: 'Fecha',
      minWidth: 110,
      valueFormatter: (params) => formatDate(params.value),
    },
    {
      field: 'nro_comprobante',
      headerName: 'Comprobante',
      minWidth: 140,
      cellClass: 'font-mono',
    },
    {
      field: 'cta_cte',
      headerName: HONORARIO_FIELD_LABELS.cta_cte,
      minWidth: 130,
      cellClass: 'font-mono',
      valueFormatter: (params) => params.value ?? '—',
    },
    {
      field: 'tipo',
      headerName: 'Tipo',
      minWidth: 150,
      valueFormatter: (params) => mapTipo(params.value),
    },
    {
      field: 'cuit',
      headerName: 'CUIT',
      minWidth: 140,
      cellClass: 'font-mono',
      valueFormatter: (params) => formatCuit(params.value),
    },
    { field: 'actividad', headerName: 'Actividad', minWidth: 180 },
    { field: 'partida', headerName: 'Partida', minWidth: 110, cellClass: 'font-mono' },
  ]

  const moneyColumns = HONORARIO_MONETARY_FIELDS.map((field) => ({
    field,
    headerName: HONORARIO_FIELD_LABELS[field] ?? field,
    type: 'numericColumn',
    minWidth: 130,
    cellClass: 'font-mono',
    valueFormatter: (params) => formatARS(params.value),
  }))

  const updatedAtColumn = {
    field: 'updated_at',
    headerName: HONORARIO_FIELD_LABELS.updated_at,
    minWidth: 150,
    valueFormatter: (params) => formatDateTime(params.value),
  }

  return [...textColumns, ...moneyColumns, updatedAtColumn]
}

const HONORARIO_COLUMNS = buildColumnDefs()

/**
 * Ejercicios que carga esta vista: el año en curso y el anterior.
 * Replica el filtro por defecto del SLAVE de escritorio (filtro de ejercicio
 * = año en curso); acá incluimos también el ejercicio anterior.
 * @returns {number[]}
 */
function getActiveExercises() {
  const currentYear = new Date().getFullYear()
  return [currentYear, currentYear - 1]
}

function HonorariosPage() {
  const [rowData, setRowData] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState(null)
  const activeExercises = getActiveExercises()

  // Fetch inicial/reintento sin setState síncrono en el effect
  // (las actualizaciones ocurren en callbacks de promesa — react-hooks/set-state-in-effect)
  const load = useCallback(() => {
    const exercises = getActiveExercises()

    // Dos requests en paralelo (ejercicio actual y anterior), filtro server-side
    Promise.all(exercises.map((year) => getHonorarios(year)))
      .then((responses) => {
        const merged = dedupeRows(responses.flat())
        if (merged.length > 0) return merged
        // Fallback: si `ejercicio` devolvió vacío (posible desajuste str/int
        // interno de la API), traemos todo sin el parámetro y filtramos abajo.
        return getHonorarios()
      })
      .then((rows) => {
        // Doble seguridad: solo ejercicio actual y anterior
        const visible = (Array.isArray(rows) ? rows : []).filter((row) =>
          exercises.includes(Number(row.ejercicio)),
        )
        // Orden del desktop: ejercicio desc, fecha desc, nro_comprobante asc
        setRowData(sortHonorarios(visible))
        setErrorMessage(null)
      })
      .catch((error) => {
        // La UI captura la excepción del servicio y la muestra (AGENTS.md §3)
        setRowData([])
        setErrorMessage(error.message)
        // Si es 401, App.jsx ya muestra el toast "Sesión expirada" (sin duplicar)
        if (!error.sessionExpired) {
          toast.error(error.message, { duration: 6000 })
        }
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleRetry = () => {
    setLoading(true)
    setErrorMessage(null)
    load()
  }

  return (
    <div>
      <header className="mb-5 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slave-accent/10 text-slave-accent">
          <FileText size={20} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slave-text">Honorarios</h1>
          <p className="text-sm text-slave-text/60">
            Carga presupuestaria ·{' '}
            <code className="font-mono text-slave-link">GET /slave/honorarios</code> · Ejercicios{' '}
            <span className="font-mono text-slave-text/80">{activeExercises.join(' / ')}</span>
          </p>
        </div>
        <span className="ml-auto rounded-full border border-slave-accent/40 bg-slave-accent/10 px-3 py-1 text-xs font-semibold text-slave-accent">
          {loading ? 'Cargando…' : `${rowData.length} registros`}
        </span>
      </header>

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

      <DataTable
        columnDefs={HONORARIO_COLUMNS}
        rowData={rowData}
        loading={loading}
        fileName="honorarios.csv"
        emptyMessage={`No hay honorarios en los ejercicios ${activeExercises.join(' / ')}.`}
        height="560px"
      />
    </div>
  )
}

export default HonorariosPage
