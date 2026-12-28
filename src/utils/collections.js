/**
 * Utilidades de colecciones (operaciones puras sobre arreglos).
 * Módulo puro — sin React ni llamadas HTTP.
 */

/**
 * Elimina filas duplicadas por `id` (cuando la API lo incluye) o, si no existe,
 * por su serialización JSON. Sirve para combinar las respuestas de dos
 * requests con filtro `ejercicio` sin duplicar registros.
 * @param {Array<Object>} rows
 * @returns {Array} nuevo arreglo sin duplicados (sin mutar el original)
 */
export function dedupeRows(rows) {
  const seen = new Set()
  return rows.filter((row) => {
    const key =
      row !== null && typeof row === 'object' && row.id !== null && row.id !== undefined
        ? `id:${row.id}`
        : JSON.stringify(row)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
