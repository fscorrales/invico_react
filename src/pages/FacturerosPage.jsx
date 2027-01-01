import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Users, AlertTriangle, RefreshCw } from 'lucide-react'
import { getFactureros } from '../services/apiSlave.js'
import { sortFactureros } from '../utils/sorters.js'
import DataTable from '../components/DataTable.jsx'
import { formatCuit, formatDateTime } from '../utils/formatters.js'

/** Columnas del padrón (FactureroReport) — CUITs y partidas con fuente monoespaciada. */
const FACTURERO_COLUMNS = [
  {
    field: 'cuit',
    headerName: 'CUIT',
    minWidth: 140,
    cellClass: 'font-mono',
    valueFormatter: (params) => formatCuit(params.value),
  },
  { field: 'nombre_completo', headerName: 'Nombre Completo', minWidth: 240, flex: 1 },
  { field: 'actividad', headerName: 'Actividad', minWidth: 180, flex: 1 },
  { field: 'partida', headerName: 'Partida', minWidth: 110, cellClass: 'font-mono' },
  {
    field: 'updated_at',
    headerName: 'Actualizado',
    minWidth: 150,
    // Oculta por defecto: se muestra desde el botón "Columnas" de DataTable
    hide: true,
    valueFormatter: (params) => formatDateTime(params.value),
  },
]

function FacturerosPage() {
  const [rowData, setRowData] = useState([])
  const [loading, setLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState(null)

  // Fetch inicial/reintento sin setState síncrono en el effect
  // (las actualizaciones ocurren en callbacks de promesa — react-hooks/set-state-in-effect)
  const load = useCallback(() => {
    getFactureros()
      .then((data) => {
        // Orden del desktop: nombre_completo, actividad, partida (asc)
        setRowData(sortFactureros(Array.isArray(data) ? data : []))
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
          <Users size={20} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slave-text">Padrón de Factureros</h1>
          <p className="text-sm text-slave-text/60">
            Monotributistas y factureros ·{' '}
            <code className="font-mono text-slave-link">GET /slave/factureros</code>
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
        columnDefs={FACTURERO_COLUMNS}
        rowData={rowData}
        loading={loading}
        fileName="padron_factureros.csv"
        emptyMessage="No se encontraron factureros."
        height="560px"
      />
    </div>
  )
}

export default FacturerosPage
