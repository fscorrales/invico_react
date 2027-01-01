/**
 * Transformación del reporte legado "Resumen de Pagos por Destino" en
 * registros `HonorarioReport` listos para `POST /slave/honorarios/add_many`.
 *
 * Equivalente JS de `process_informe_por_destino()`,
 * `merge_informe_con_precarizados()` y `construir_payload_honorarios()`
 * de `slave_streamlit/services/process_df.py`.
 *
 * Regla SoC (AGENTS.md §1): módulo puro — NO importa React, Axios ni UI.
 */
import {
  INFORME_CAMPOS_SIN_DATO,
  INFORME_COLUMNAS,
  INFORME_TITULO_ESPERADO,
  PARTIDA_HONORARIOS,
  PARTIDA_NOTIFICACIONES,
} from '../models/slaveConstants.js'

/** Textos que pandas trataría como nulo y deben descartarse como nombre. */
const NOMBRE_VACIO = new Set(['', 'nan', 'None', 'null', 'undefined'])

/**
 * Convierte un monto con formato argentino a `number`.
 * `"1,770,025.00"` -> `1770025` · `"TOTALES"` -> `0` · `""` -> `0`.
 * Nunca lanza excepción para no interrumpir filas vecinas válidas.
 * @param {unknown} valor
 * @returns {number}
 */
export function parseMoneda(valor) {
  if (valor === null || valor === undefined) return 0
  const texto = String(valor).trim().replace(/,/g, '')
  if (texto === '' || texto === '-' || texto === 'TOTALES' || texto === 'nan' || texto === 'NaN') {
    return 0
  }
  const numero = Number(texto)
  return Number.isFinite(numero) ? numero : 0
}

/**
 * Normaliza un nombre para matchear entre fuentes heterogéneas
 * (mayúsculas distintas, comas, prefijos `(JUBILADO)` / `[LP]`, etc.).
 * Réplica exacta de `normalize_name_for_match()`.
 * @param {unknown} nombre
 * @returns {string}
 */
export function normalizeNameForMatch(nombre) {
  if (nombre === null || nombre === undefined) return ''
  let texto = String(nombre).toUpperCase().trim()
  // 1. Quitar prefijos opcionales entre paréntesis o corchetes al inicio.
  texto = texto.replace(/^\s*[([][^)\]]*[)\]]\s*/, '')
  // 2. Reemplazar comas y punto y coma por espacios.
  texto = texto.replace(/[,;]/g, ' ')
  // 3. Colapsar espacios múltiples.
  texto = texto.replace(/\s+/g, ' ')
  return texto.trim()
}

/**
 * Normaliza un escalar a `str` (vacío si es nulo).
 * @param {unknown} valor
 * @returns {string}
 */
function normalizarTexto(valor) {
  if (valor === null || valor === undefined) return ''
  if (typeof valor === 'string') return valor.trim()
  const texto = String(valor).trim()
  return NOMBRE_VACIO.has(texto) ? '' : texto
}

/**
 * Valida que las filas crudas correspondan al reporte esperado.
 * @param {unknown[][]} rows Filas crudas (arrays posicionales).
 * @returns {string|null} Mensaje de error o `null` si es válido.
 */
export function validarTituloInforme(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return 'El archivo no contiene filas.'
  }
  const primeraFila = rows[0]
  if (!Array.isArray(primeraFila) || primeraFila.length < 2) {
    return 'Las filas no tienen la estructura esperada (faltan columnas posicionales).'
  }
  const titulo = String(primeraFila[1] ?? '').trim()
  if (!titulo.startsWith(INFORME_TITULO_ESPERADO)) {
    return `Título de reporte inesperado: "${titulo}". Se esperaba "${INFORME_TITULO_ESPERADO}".`
  }
  return null
}

/**
 * Extrae los campos del modelo a partir de las filas crudas del CSV.
 * Replica `process_informe_por_destino()`: valida el título, mapea por
 * posición, convierte montos y filtra las filas sin proveedor.
 *
 * @param {unknown[][]} rows Filas crudas (arrays posicionales, sin header).
 * @returns {{ registros: Array<Object>, error: string|null, advertencias: string[] }}
 */
export function processInformePorDestino(rows) {
  const advertencias = []

  const errorTitulo = validarTituloInforme(rows)
  if (errorTitulo) return { registros: [], error: errorTitulo, advertencias }

  const registros = []
  let descartadas = 0

  for (const fila of rows) {
    const nombre = String(fila?.[INFORME_COLUMNAS.nombre_completo] ?? '').trim()
    if (NOMBRE_VACIO.has(nombre)) {
      descartadas += 1
      continue
    }

    const registro = { nombre_completo: nombre }
    for (const [campo, posicion] of Object.entries(INFORME_COLUMNAS)) {
      if (campo === 'nombre_completo') continue
      registro[campo] = parseMoneda(fila[posicion])
    }
    for (const campo of INFORME_CAMPOS_SIN_DATO) {
      registro[campo] = 0
    }
    registros.push(registro)
  }

  if (registros.length === 0) {
    return {
      registros: [],
      error: 'No se encontraron registros válidos en el reporte (ninguna fila trae Proveedor).',
      advertencias,
    }
  }

  if (descartadas > 0) {
    advertencias.push(
      `${descartadas} fila(s) descartadas por no traer "Proveedor" (totales o pie de página).`,
    )
  }

  return { registros, error: null, advertencias }
}

/**
 * Cruza el informe con el padrón de factureros para completar
 * `cuit` / `actividad` / `partida` (match por nombre normalizado).
 * Réplica de `merge_informe_con_precarizados()`.
 *
 * @param {Array<Object>} informe Salida de {@link processInformePorDestino}.
 * @param {Array<Object>} padron Colección `factureros`.
 * @returns {{ merged: Array<Object>, sinMatch: string[], incompletos: string[] }}
 */
export function mergeInformeConFactureros(informe, padron) {
  if (!Array.isArray(informe) || informe.length === 0) {
    return { merged: [], sinMatch: [], incompletos: [] }
  }

  // Índice del padrón por nombre normalizado (primer valor no vacío gana).
  const indicePadron = new Map()
  for (const fila of Array.isArray(padron) ? padron : []) {
    const clave = normalizeNameForMatch(fila?.nombre_completo)
    if (clave && !indicePadron.has(clave)) indicePadron.set(clave, fila)
  }

  const merged = []
  const sinMatchSet = new Set()
  const incompletosSet = new Set()

  for (const fila of informe) {
    const clave = normalizeNameForMatch(fila.nombre_completo)
    const match = indicePadron.get(clave)

    if (!match) {
      // Sin fila en el padrón: no se puede resolver cuit/actividad/partida.
      sinMatchSet.add(fila.nombre_completo)
      continue
    }

    const cuit = normalizarTexto(match.cuit)
    const actividad = normalizarTexto(match.actividad)
    const partida = normalizarTexto(match.partida)

    if (!cuit || !actividad || !partida) {
      // Incompleto: el flujo de referencia (Streamlit) corta el proceso aquí.
      incompletosSet.add(fila.nombre_completo)
      continue
    }

    merged.push({ ...fila, cuit, actividad, partida })
  }

  return {
    merged,
    sinMatch: [...sinMatchSet].sort(),
    incompletos: [...incompletosSet].sort(),
  }
}

/**
 * Inyecta los campos manuales globales (carátula) en cada línea ya mergeada
 * y arma un registro `HonorarioReport` completo.
 *
 * Réplica de `_montar_registro()` / `construir_payload_honorarios()`.
 *
 * Regla de partida por tipo (la aplica el Back; aquí se replica para que el
 * payload refleje el resultado):
 *  - `"Notificaciones"` -> `315`
 *  - Cualquier otro tipo distinto de `"Honorarios"` -> `399`
 *  - `"Honorarios"` -> la resuelta contra el padrón en el merge.
 *
 * @param {Array<Object>} merged Salida de {@link mergeInformeConFactureros}.
 * @param {Object} globals Carátula del comprobante.
 * @param {number|string} globals.ejercicio
 * @param {string} globals.mes Formato `"MM/YYYY"`.
 * @param {string} globals.fecha Fecha `YYYY-MM-DD` (se envía como datetime).
 * @param {string} globals.nroComprobante Formato `"00000/aa"`.
 * @param {string} globals.tipo
 * @param {string} [globals.ctaCte]
 * @returns {Array<Object>} Lista de registros lista para el POST.
 * @throws {Error} Si falta un campo obligatorio de la carátula.
 */
export function construirPayloadHonorarios(merged, globals) {
  const { ejercicio, mes, fecha, nroComprobante, tipo, ctaCte } = globals

  if (!ejercicio || !mes || !fecha || !nroComprobante || !tipo) {
    throw new Error(
      'Faltan campos obligatorios de la carátula (ejercicio, mes, fecha, nro_comprobante, tipo).',
    )
  }

  const esNotificaciones = tipo === 'Notificaciones'
  const esHonorarios = tipo === 'Honorarios'
  // datetime ISO con hora explícita: el esquema Pydantic exige `date-time`.
  const fechaIso = String(fecha).length === 10 ? `${fecha}T00:00:00` : fecha

  return merged.map((fila) => {
    let partida = fila.partida
    if (esNotificaciones) partida = PARTIDA_NOTIFICACIONES
    else if (!esHonorarios) partida = PARTIDA_HONORARIOS

    return {
      ejercicio: Number(ejercicio),
      mes,
      fecha: fechaIso,
      nro_comprobante: nroComprobante,
      tipo,
      cta_cte: ctaCte && String(ctaCte).trim() !== '' ? String(ctaCte).trim() : null,
      cuit: fila.cuit ?? null,
      nombre_completo: fila.nombre_completo,
      actividad: fila.actividad,
      partida,
      importe_bruto: Number(fila.importe_bruto) || 0,
      iibb: Number(fila.iibb) || 0,
      lp: Number(fila.lp) || 0,
      sellos: Number(fila.sellos) || 0,
      seguro: Number(fila.seguro) || 0,
      otras_retenciones: Number(fila.otras_retenciones) || 0,
      anticipo: Number(fila.anticipo) || 0,
      descuento: Number(fila.descuento) || 0,
      mutual: Number(fila.mutual) || 0,
      embargo: Number(fila.embargo) || 0,
    }
  })
}
