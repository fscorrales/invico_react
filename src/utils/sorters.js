/**
 * Ordenamiento cliente de los reportes SLAVE.
 * Réplica los órdenes del SLAVE de escritorio (pandas `sort_values`).
 * Módulo puro — sin React ni llamadas HTTP.
 *
 * Nota: la API solo soporta `sortBy` de UNA columna, por lo que el orden
 * múltiple se aplica acá sobre el listado completo que llega con `limit=0`.
 */

/** pandas: los valores NaN/na van al final (na_position='last') en ambos sentidos. */
function isMissing(value) {
  return value === null || value === undefined || value === ''
}

function compareNullableLast(a, b, compare) {
  const aMissing = isMissing(a)
  const bMissing = isMissing(b)
  if (aMissing && bMissing) return 0
  if (aMissing) return 1
  if (bMissing) return -1
  return compare(a, b)
}

/** Comparación de strings ascendente por codepoint (igual que pandas). */
function compareTextAsc(a, b) {
  const left = String(a)
  const right = String(b)
  return left < right ? -1 : left > right ? 1 : 0
}

/** Comparación de fechas ISO descendente (más reciente primero). */
function compareFechaDesc(a, b) {
  return compareNullableLast(a, b, (left, right) => {
    const timeA = Date.parse(left)
    const timeB = Date.parse(right)
    if (!Number.isNaN(timeA) && !Number.isNaN(timeB)) return timeB - timeA
    return compareTextAsc(right, left) // fallback descendente si no parsea
  })
}

/**
 * Padrón de Factureros ordenado como el desktop:
 * `df.sort_values(["nombre_completo", "actividad", "partida"], ascending=True)`
 * @param {import('../models/slaveConstants.js').FactureroReport[]} rows
 * @returns {Array} nuevo arreglo ordenado (sin mutar el original)
 */
export function sortFactureros(rows) {
  return [...rows].sort(
    (a, b) =>
      compareNullableLast(a.nombre_completo, b.nombre_completo, compareTextAsc) ||
      compareNullableLast(a.actividad, b.actividad, compareTextAsc) ||
      compareNullableLast(a.partida, b.partida, compareTextAsc),
  )
}

/**
 * Honorarios ordenados como el desktop:
 * `df.sort_values(["ejercicio", "fecha", "nro_comprobante"], ascending=[False, False, True])`
 * (+ tie-breakers `actividad`/`partida` asc para agrupar la carátula).
 * @param {import('../models/slaveConstants.js').HonorarioReport[]} rows
 * @returns {Array} nuevo arreglo ordenado (sin mutar el original)
 */
export function sortHonorarios(rows) {
  return [...rows].sort((a, b) => {
    const byEjercicio =
      (Number.isFinite(Number(b.ejercicio)) ? Number(b.ejercicio) : 0) -
      (Number.isFinite(Number(a.ejercicio)) ? Number(a.ejercicio) : 0)
    if (byEjercicio !== 0) return byEjercicio

    const byFecha = compareFechaDesc(a.fecha, b.fecha)
    if (byFecha !== 0) return byFecha

    const byNro = compareNullableLast(a.nro_comprobante, b.nro_comprobante, compareTextAsc)
    if (byNro !== 0) return byNro

    // Tie-breakers: dejan juntas las filas de la misma carátula y en orden
    // actividad/partida (igual que el panel de detalle del desktop)
    return (
      compareNullableLast(a.actividad, b.actividad, compareTextAsc) ||
      compareNullableLast(a.partida, b.partida, compareTextAsc)
    )
  })
}