/**
 * Mapeo del CSV del padrón de factureros a registros `FacturerosReport`
 * (equivalente JS de la validación del modal `modal_precarizado` de Streamlit).
 *
 * Regla SoC (AGENTS.md §1): módulo puro — NO importa React, Axios ni UI.
 */
import { FIELD_PATTERNS } from '../models/slaveConstants.js'
import { formatCuit } from './formatters.js'

/** El CSV del padrón SÍ trae fila de encabezado. */
export const FACTURERO_CSV_OPTIONS = Object.freeze({ header: true, skipEmptyLines: true })

/** Columnas requeridas en el CSV del padrón. */
const FACTURERO_REQUIRED_COLUMNS = ['nombre_completo', 'actividad', 'partida']

/** Alias tolerados para cada columna (el header se normaliza). */
const FACTURERO_ALIASES = Object.freeze({
  nombre_completo: ['nombre_completo', 'nombre', 'nombre_completo_del_agente', 'agente'],
  cuit: ['cuit', 'cuil'],
  actividad: ['actividad', 'estructura'],
  partida: ['partida'],
})

/** Columnas de la vista previa del importador. */
export const FACTURERO_PREVIEW_COLUMNS = Object.freeze([
  { key: 'nombre_completo', label: 'Nombre Completo' },
  { key: 'cuit', label: 'CUIT', format: formatCuit },
  { key: 'actividad', label: 'Actividad' },
  { key: 'partida', label: 'Partida' },
])

/**
 * Normaliza un encabezado: minúsculas, sin acentos y con guiones bajos.
 * @param {unknown} key
 * @returns {string}
 */
function normalizeKey(key) {
  return String(key ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
}

/**
 * Normaliza todos los encabezados de una fila para acceder por nombre.
 * @param {Record<string, unknown>} row
 * @returns {Record<string, unknown>}
 */
function normalizeRow(row) {
  const salida = {}
  for (const [key, value] of Object.entries(row)) {
    salida[normalizeKey(key)] = value
  }
  return salida
}

/** Indica si el archivo trae alguna de las alias de una columna. */
function hasColumn(normalizedName, columnas) {
  const candidatas = FACTURERO_ALIASES[normalizedName] ?? [normalizedName]
  return candidatas.some((alias) => columnas.has(alias))
}

/** Resuelve la columna real presente en el CSV a partir de sus alias. */
function resolveValue(row, normalizedName, columnas) {
  const candidatas = FACTURERO_ALIASES[normalizedName] ?? [normalizedName]
  const encontrada = candidatas.find((alias) => columnas.has(alias))
  return encontrada ? row[encontrada] : undefined
}

/**
 * Construye el lote de `FacturerosReport` a partir del CSV con encabezado.
 *
 * Valida columnas obligatorias y el formato de actividad/partida/cuit.
 * Cualquier fila inválida bloquea el envío, porque
 * `POST /slave/factureros` **reemplaza el padrón completo**.
 *
 * @param {Array<Record<string, unknown>>} rawRows Filas como objetos (header: true).
 * @returns {{records: Array<Object>, preview: Object|null, warnings: string[], errors: string[]}}
 */
export function buildFacturerosBatch(rawRows) {
  const warnings = []
  const errors = []

  const rows = (Array.isArray(rawRows) ? rawRows : []).map((row) =>
    normalizeRow(row && typeof row === 'object' ? row : {}),
  )

  if (rows.length === 0) {
    return {
      records: [],
      preview: null,
      warnings,
      errors: ['El archivo no contiene filas de datos.'],
    }
  }

  // Unión de encabezados normalizados presentes en el archivo.
  const columnas = new Set()
  for (const row of rows) {
    for (const key of Object.keys(row)) columnas.add(key)
  }

  // ── 1. Columnas obligatorias ──
  const faltantes = FACTURERO_REQUIRED_COLUMNS.filter((columna) => !hasColumn(columna, columnas))
  if (faltantes.length > 0) {
    errors.push(
      `Faltan columnas obligatorias en el CSV: ${faltantes.join(', ')}. ` +
        `Encabezados detectados: ${[...columnas].join(', ') || 'ninguno'}.`,
    )
    return { records: [], preview: null, warnings, errors }
  }

  // ── 2. Validación fila por fila ──
  const records = []
  const invalidas = []

  rows.forEach((row, index) => {
    const numeroFila = index + 1
    const nombre = String(resolveValue(row, 'nombre_completo', columnas) ?? '').trim()
    const cuit = String(resolveValue(row, 'cuit', columnas) ?? '').trim()
    const actividad = String(resolveValue(row, 'actividad', columnas) ?? '').trim()
    const partida = String(resolveValue(row, 'partida', columnas) ?? '').trim()

    if (!nombre) {
      invalidas.push(`Fila ${numeroFila}: sin nombre_completo.`)
      return
    }
    if (!FIELD_PATTERNS.actividad.test(actividad)) {
      invalidas.push(
        `Fila ${numeroFila} (${nombre}): actividad "${actividad}" no cumple 00-00-00-00.`,
      )
      return
    }
    if (!FIELD_PATTERNS.partida.test(partida)) {
      invalidas.push(`Fila ${numeroFila} (${nombre}): partida "${partida}" debe tener 3 dígitos.`)
      return
    }
    if (cuit && !FIELD_PATTERNS.cuit.test(cuit)) {
      invalidas.push(`Fila ${numeroFila} (${nombre}): cuit "${cuit}" debe tener 11 dígitos.`)
      return
    }

    records.push({ nombre_completo: nombre, cuit: cuit || null, actividad, partida })
  })

  if (invalidas.length > 0) {
    errors.push(
      `${invalidas.length} fila(s) inválidas bloquean la importación: ` +
        invalidas.slice(0, 6).join(' '),
    )
  }

  const sinCuit = records.filter((record) => record.cuit === null).length
  if (sinCuit > 0) {
    warnings.push(`${sinCuit} registro(s) sin CUIT se guardarán con cuit vacío.`)
  }

  if (errors.length > 0) {
    return { records: [], preview: null, warnings, errors }
  }

  return {
    records,
    preview: { columns: FACTURERO_PREVIEW_COLUMNS, rows: records },
    warnings,
    errors,
  }
}
