import { useEffect, useRef, useState } from 'react'
import { AgGridReact } from 'ag-grid-react'
import { AllCommunityModule, ModuleRegistry, themeQuartz } from 'ag-grid-community'
import { Search, Download, Columns3, ChevronDown } from 'lucide-react'

ModuleRegistry.registerModules([AllCommunityModule])

/**
 * Tema oscuro SLAVE con la Theming API de AG Grid v33+ (instalado: v37).
 * Paleta: fondo #0d1117 · headers/controles #161b22 · bordes #30363d ·
 * texto #f0f6fc · acento/selección/foco #a855f7 · tipografía Inter.
 */
const SLAVE_THEME = themeQuartz.withParams({
  // Fondo de celdas
  backgroundColor: '#0d1117',
  // Texto principal (foreground = base; textColor es alias en quartz)
  foregroundColor: '#f0f6fc',
  textColor: '#f0f6fc',
  // Fondo de headers, paneles y controles (chrome = headers/controles)
  chromeBackgroundColor: '#161b22',
  headerBackgroundColor: '#161b22',
  headerTextColor: '#f0f6fc',
  menuBackgroundColor: '#161b22',
  // Bordes
  borderColor: '#30363d',
  // Acento / selección / foco (el foco de quartz deriva de accentColor)
  accentColor: '#a855f7',
  rowHoverColor: 'rgba(168, 85, 247, 0.12)',
  selectedRowBackgroundColor: 'rgba(168, 85, 247, 0.25)',
  // Tipografía
  fontFamily: ['Inter', 'system-ui', 'sans-serif'],
})

/** Requisitos base de las grillas (Plan_Maestro §5): orden, filtros, redimensión. */
const DEFAULT_COLUMN_DEF = {
  sortable: true,
  filter: true,
  floatingFilter: true,
  resizable: true,
}

const PAGE_SIZE_OPTIONS = [20, 50, 100]

const LOADING_TEMPLATE = `
  <div style="display:flex;align-items:center;justify-content:center;gap:10px;color:#f0f6fc;font-family:Inter,sans-serif;font-size:14px;">
    <span style="width:16px;height:16px;border:2px solid #30363d;border-top-color:#a855f7;border-radius:50%;display:inline-block;animation:slave-spin 0.8s linear infinite;"></span>
    Cargando datos…
  </div>
`

/**
 * Wrapper reutilizable de AG Grid Community con tema oscuro SLAVE.
 * Barra superior: búsqueda global (quickFilter), exportación a CSV
 * y menú para mostrar/ocultar columnas.
 */
export default function DataTable({
  columnDefs = [],
  rowData = [],
  loading = false,
  height = '560px',
  fileName = 'export.csv',
  emptyMessage = 'Sin registros para mostrar.',
  rowSelection = null,
  onSelectionChanged = null,
}) {
  const gridApiRef = useRef(null)
  const columnMenuRef = useRef(null)
  const [quickFilterText, setQuickFilterText] = useState('')
  const [columnMenuOpen, setColumnMenuOpen] = useState(false)
  const [gridReady, setGridReady] = useState(false)
  const [visibleColumns, setVisibleColumns] = useState([])

  // Cerrar el menú de columnas al hacer click fuera
  useEffect(() => {
    if (!columnMenuOpen) return undefined
    const handleDocumentClick = (event) => {
      if (columnMenuRef.current && !columnMenuRef.current.contains(event.target)) {
        setColumnMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleDocumentClick)
    return () => document.removeEventListener('mousedown', handleDocumentClick)
  }, [columnMenuOpen])

  const handleGridReady = (params) => {
    gridApiRef.current = params.api
    setGridReady(true)
    const columns = (params.api.getColumns() ?? []).map((column) => {
      const colDef = column.getColDef()
      return {
        colId: column.getColId(),
        name: colDef.headerName ?? colDef.field ?? column.getColId(),
        visible: column.isVisible(),
      }
    })
    setVisibleColumns(columns)
  }

  const handleToggleColumn = (colId, visible) => {
    const api = gridApiRef.current
    if (!api) return
    api.setColumnsVisible([colId], visible)
    setVisibleColumns((previous) =>
      previous.map((column) => (column.colId === colId ? { ...column, visible } : column)),
    )
  }

  const handleShowAllColumns = () => {
    const api = gridApiRef.current
    if (!api) return
    const colIds = visibleColumns.map((column) => column.colId)
    api.setColumnsVisible(colIds, true)
    setVisibleColumns((previous) => previous.map((column) => ({ ...column, visible: true })))
  }

  const handleExportCsv = () => {
    const api = gridApiRef.current
    if (!api) return
    api.exportDataAsCsv({ fileName })
  }

  // Notifica a la página las filas seleccionadas (paneles de detalle)
  const handleSelectionChanged = (params) => {
    onSelectionChanged?.(params.api.getSelectedRows())
  }

  // Al desplazarse por la tabla (flechas o click) se sincroniza la selección
  // con la fila enfocada — replica el comportamiento del SLAVE desktop.
  const handleCellFocused = (params) => {
    if (params.node) params.node.setSelected(true)
  }

  // Al cargar datos se selecciona la primera fila (como en la imagen de SLAVE)
  useEffect(() => {
    if (!rowSelection) return
    const api = gridApiRef.current
    if (!api) return
    let firstNode = null
    api.forEachNode((node) => {
      if (firstNode === null) firstNode = node
    })
    firstNode?.setSelected(true)
  }, [rowData, rowSelection, gridReady])

  const noRowsTemplate = `
    <div style="display:flex;flex-direction:column;align-items:center;gap:8px;color:#f0f6fc;font-family:Inter,sans-serif;">
      <span style="font-size:14px;">${emptyMessage}</span>
      <span style="font-size:12px;color:rgba(240,246,252,0.5);">Probá con otro texto de búsqueda o revisá los filtros de columna.</span>
    </div>
  `

  return (
    <div>
      {/* Barra superior: búsqueda global, columnas y exportación */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slave-text/40"
          />
          <input
            type="search"
            value={quickFilterText}
            onChange={(event) => setQuickFilterText(event.target.value)}
            placeholder="Buscar en la tabla…"
            aria-label="Búsqueda global"
            className="w-56 rounded-md border border-slave-border bg-slave-surface py-1.5 pl-8 pr-3 text-sm text-slave-text placeholder:text-slave-text/40 focus:border-slave-accent focus:outline-none"
          />
        </div>

        <div className="relative" ref={columnMenuRef}>
          <button
            type="button"
            onClick={() => setColumnMenuOpen((open) => !open)}
            aria-expanded={columnMenuOpen}
            className="flex items-center gap-2 rounded-md border border-slave-border bg-slave-surface px-3 py-1.5 text-sm text-slave-text/80 transition-colors hover:border-slave-accent hover:text-slave-text"
          >
            <Columns3 size={15} />
            Columnas
            <ChevronDown
              size={14}
              className={`transition-transform duration-150 ${columnMenuOpen ? 'rotate-180' : ''}`}
            />
          </button>

          {columnMenuOpen && (
            <div className="absolute right-0 top-full z-40 mt-1 max-h-72 w-60 overflow-y-auto rounded-md border border-slave-border bg-slave-surface shadow-xl">
              <div className="sticky top-0 flex items-center justify-between border-b border-slave-border bg-slave-surface px-3 py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slave-text/50">
                  Mostrar / Ocultar
                </span>
                <button
                  type="button"
                  onClick={handleShowAllColumns}
                  className="text-xs text-slave-link hover:underline"
                >
                  Todas
                </button>
              </div>
              <ul>
                {visibleColumns.map(({ colId, name, visible }) => (
                  <li key={colId}>
                    <label className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm transition-colors hover:bg-white/5">
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(event) => handleToggleColumn(colId, event.target.checked)}
                        className="h-3.5 w-3.5 accent-slave-accent"
                      />
                      <span className="truncate text-slave-text/80">{name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!gridReady}
          className="ml-auto flex items-center gap-2 rounded-md border border-slave-accent/50 bg-slave-accent/10 px-3 py-1.5 text-sm font-medium text-slave-accent transition-colors hover:bg-slave-accent/20 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Download size={15} />
          Exportar CSV
        </button>
      </div>

      {/* Grilla AG Grid Community — tema oscuro SLAVE (Theming API) */}
      <div
        className="slave-grid w-full overflow-hidden rounded-lg border border-slave-border"
        style={{ height }}
      >
        <AgGridReact
          theme={SLAVE_THEME}
          rowData={rowData}
          columnDefs={columnDefs}
          defaultColDef={DEFAULT_COLUMN_DEF}
          animateRows
          pagination
          paginationPageSize={20}
          paginationPageSizeSelector={PAGE_SIZE_OPTIONS}
          quickFilterText={quickFilterText}
          loading={loading}
          overlayLoadingTemplate={LOADING_TEMPLATE}
          overlayNoRowsTemplate={noRowsTemplate}
          onGridReady={handleGridReady}
          rowSelection={rowSelection ?? undefined}
          onSelectionChanged={onSelectionChanged ? handleSelectionChanged : undefined}
          onCellFocused={rowSelection ? handleCellFocused : undefined}
        />
      </div>
    </div>
  )
}

