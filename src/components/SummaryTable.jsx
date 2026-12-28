/**
 * Tabla HTML liviana con estética oscura SLAVE (misma paleta que la grilla
 * principal: header #161b22, bordes #30363d, filas #0d1117, hover púrpura).
 * Para paneles de detalle (actividades/partidas y retenciones).
 */
export default function SummaryTable({ columns, rows, emptyMessage }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slave-border bg-slave-bg">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-slave-surface">
            {columns.map((column) => (
              <th
                key={column.key}
                className={`border-b border-slave-border px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-slave-text/60 ${
                  column.align === 'right' ? 'text-right' : 'text-left'
                }`}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                className="px-4 py-6 text-center text-sm text-slave-text/50"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row, index) => (
              <tr
                key={row.id ?? index}
                className="border-b border-slave-border/60 transition-colors last:border-b-0 hover:bg-slave-accent/10"
              >
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={`px-4 py-2 text-slave-text ${
                      column.align === 'right' ? 'text-right' : 'text-left'
                    } ${column.mono ? 'font-mono' : ''}`}
                  >
                    {row[column.key]}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  )
}