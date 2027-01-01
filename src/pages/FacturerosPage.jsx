import { useCallback, useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { Users, AlertTriangle, RefreshCw, Save, PenLine, Trash2 } from 'lucide-react'
import { deleteFacturero, getFactureros } from '../services/apiSlave.js'
import { sortFactureros } from '../utils/sorters.js'
import DataTable from '../components/DataTable.jsx'
import ConfirmDialog from '../components/ConfirmDialog.jsx'
import FactureroModal from '../components/FactureroModal.jsx'
import { formatCuit, formatDateTime } from '../utils/formatters.js'

/**
 * Selección de la fila a editar — AG Grid v37 usa `mode` (NO `type`).
 * @type {Readonly<import('ag-grid-community').RowSelectionOptions>}
 */
const ROW_SELECTION = Object.freeze({
  mode: 'singleRow',
  checkboxes: true,
  enableClickSelection: 'enableSelection',
})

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
  const [selectedRow, setSelectedRow] = useState(null)
  /** Modal abierto: `null` | `'add'` | `'edit'`. */
  const [modalMode, setModalMode] = useState(null)
  const [showDelete, setShowDelete] = useState(false)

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

  const handleSelectionChanged = (rows) => {
    setSelectedRow(rows[0] ?? null)
  }

  /** Abre el modal de alta (no requiere selección). */
  const handleAdd = () => {
    setModalMode('add')
  }

  const handleEdit = () => {
    if (!selectedRow) {
      toast.error('Seleccioná un registro en la grilla para editar.')
      return
    }
    setModalMode('edit')
  }

  const handleDelete = () => {
    if (!selectedRow) {
      toast.error('Seleccioná un registro en la grilla para eliminar.')
      return
    }
    if (!selectedRow.id) {
      toast.error('El registro seleccionado no tiene un ID válido.')
      return
    }
    setShowDelete(true)
  }

  /**
   * DELETE /slave/factureros/delete_one/{id} — borra el registro seleccionado
   * y recarga la grilla. Los errores se propagan al ConfirmDialog (AGENTS.md §3).
   */
  const handleConfirmDelete = async () => {
    await deleteFacturero(selectedRow.id)
    toast.success(`${selectedRow.nombre_completo} eliminado del padrón.`)
    setShowDelete(false)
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
        rowSelection={ROW_SELECTION}
        onSelectionChanged={handleSelectionChanged}
      />

      {/* ── Acciones (debajo de la grilla) ──────────────────────────── */}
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
      </div>

      {/* Modal Agregar / Editar FACTURERO */}
      {modalMode && (
        <FactureroModal
          mode={modalMode}
          facturero={modalMode === 'edit' ? selectedRow : null}
          onClose={() => setModalMode(null)}
          onSaved={load}
        />
      )}

      {/* Confirmación de eliminación (reutilizable en toda la APP) */}
      {showDelete && selectedRow && (
        <ConfirmDialog
          recordLabel={selectedRow.nombre_completo}
          onConfirm={handleConfirmDelete}
          onClose={() => setShowDelete(false)}
        />
      )}
    </div>
  )
}

export default FacturerosPage
