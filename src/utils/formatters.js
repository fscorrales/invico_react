/**
 * Utilidades de formateo (Plan_Maestro: moneda ARS, fechas y CUITs).
 * Módulo puro — sin React ni llamadas HTTP.
 */

const ARS_FORMATTER = new Intl.NumberFormat('es-AR', {
  style: 'currency',
  currency: 'ARS',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const EMPTY_PLACEHOLDER = '—'

/**
 * Formatea un importe como moneda ARS ($ 1.234,56).
 * @param {number|string|null|undefined} value
 * @returns {string}
 */
export function formatARS(value) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return EMPTY_PLACEHOLDER
  return ARS_FORMATTER.format(amount)
}

/**
 * Formatea un CUIT como XX-XXXXXXXX-XX.
 * Si no hay 11 dígitos, devuelve el valor original sin enmascarar errores de datos.
 * @param {string|number|null|undefined} cuit
 * @returns {string}
 */
export function formatCuit(cuit) {
  if (cuit === null || cuit === undefined || cuit === '') return EMPTY_PLACEHOLDER
  const digits = String(cuit).replace(/\D/g, '')
  if (digits.length !== 11) return String(cuit)
  return `${digits.slice(0, 2)}-${digits.slice(2, 10)}-${digits.slice(10)}`
}

/**
 * Formatea una fecha ISO como dd/mm/aaaa.
 * @param {string|null|undefined} isoDate
 * @returns {string}
 */
export function formatDate(isoDate) {
  if (!isoDate) return EMPTY_PLACEHOLDER
  const date = new Date(isoDate)
  if (Number.isNaN(date.getTime())) return String(isoDate)
  return date.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

/**
 * Deriva el campo `mes` de SLAVE (formato `"MM/YYYY"`) desde una fecha ISO.
 * `"2027-01-02"` -> `"01/2027"` · fecha vacía o inválida -> `""`.
 * @param {string|null|undefined} fecha Fecha en formato `YYYY-MM-DD`.
 * @returns {string}
 */
export function formatMesAnio(fecha) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fecha ?? ''))
  if (!match) return ''
  return `${match[2]}/${match[1]}`
}

/**
 * Deriva el campo `ejercicio` de SLAVE (año) desde una fecha ISO.
 * `"2027-01-02"` -> `"2027"` · fecha vacía o inválida -> `""`.
 * @param {string|null|undefined} fecha Fecha en formato `YYYY-MM-DD`.
 * @returns {string}
 */
export function formatAnio(fecha) {
  const match = /^(\d{4})-\d{2}-\d{2}$/.exec(String(fecha ?? ''))
  return match ? match[1] : ''
}

/**
 * Compone el `nro_comprobante` completo de SLAVE: número base rellenado a
 * 5 dígitos + `"/"` + 2 últimos del año de la fecha.
 * `componerNroComprobante("2333", "2027-01-02")` -> `"02333/27"`.
 * Réplica de `componer_nro_comprobante()` (slave_streamlit).
 *
 * @param {string|number|null|undefined} base Solo dígitos (ej. `"2333"`).
 * @param {string|null|undefined} fecha Fecha en formato `YYYY-MM-DD`.
 * @returns {string} `""` si `base` no es numérica o falta la fecha.
 */
export function componerNroComprobante(base, fecha) {
  const texto = String(base ?? '').trim()
  const match = /^(\d{4})-\d{2}-\d{2}$/.exec(String(fecha ?? ''))
  if (!match || !/^\d+$/.test(texto)) return ''
  return `${texto.padStart(5, '0')}/${match[1].slice(-2)}`
}

/**
 * Formatea un datetime ISO como dd/mm/aaaa hh:mm.
 * @param {string|null|undefined} isoDateTime
 * @returns {string}
 */
export function formatDateTime(isoDateTime) {
  if (!isoDateTime) return EMPTY_PLACEHOLDER
  const date = new Date(isoDateTime)
  if (Number.isNaN(date.getTime())) return String(isoDateTime)
  return date.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
