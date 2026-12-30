/**
 * Constantes y estructuras de referencia de SLAVE.
 * Regla SoC (AGENTS.md §1): módulo puro — NO importa React, Axios ni componentes de UI.
 */

/**
 * Diccionario de conversión del campo `tipo` de Honorarios.
 * La API devuelve los textos completos como valores del campo,
 * por lo que se usan como claves tal cual.
 * @type {Readonly<Record<string, string>>}
 */
export const TIPO_MAP = Object.freeze({
  Honorarios: 'Honorarios',
  Comisiones: 'Comisiones',
  Notificaciones: 'Notificaciones',
})

/**
 * Traduce `tipo` a su texto legible.
 * Si llega un valor fuera del diccionario se muestra tal cual (sin ocultar datos).
 * @param {string|null|undefined} tipo
 * @returns {string}
 */
export function mapTipo(tipo) {
  if (tipo === null || tipo === undefined || tipo === '') return ''
  return Object.hasOwn(TIPO_MAP, tipo) ? TIPO_MAP[tipo] : String(tipo)
}

/**
 * Estructura de referencia `FactureroReport` (GET /slave/factureros).
 * @typedef {Object} FactureroReport
 * @property {string|null} cuit
 * @property {string} nombre_completo
 * @property {string} actividad
 * @property {string} partida
 * @property {string} [updated_at] ISO datetime (asignado por el servidor)
 */

/** Instancia vacía de FactureroReport (referencia / futuros formularios). */
export const EMPTY_FACTURERO = Object.freeze({
  cuit: null,
  nombre_completo: '',
  actividad: '',
  partida: '',
  updated_at: '',
})

/**
 * Estructura de referencia `HonorarioReport` (GET /slave/honorarios).
 * @typedef {Object} HonorarioReport
 * @property {number} ejercicio
 * @property {string} mes
 * @property {string} fecha ISO datetime
 * @property {string} nro_comprobante
 * @property {string|null} cta_cte
 * @property {string} tipo clave de TIPO_MAP
 * @property {string|null} cuit
 * @property {string} actividad
 * @property {string} partida
 * @property {number} importe_bruto
 * @property {number} iibb
 * @property {number} lp
 * @property {number} sellos
 * @property {number} seguro
 * @property {number} otras_retenciones
 * @property {number} anticipo
 * @property {number} descuento
 * @property {number} mutual
 * @property {number} embargo
 * @property {string} [updated_at] ISO datetime (asignado por el servidor)
 */

/** Instancia vacía de HonorarioReport (referencia / futuros formularios). */
export const EMPTY_HONORARIO = Object.freeze({
  ejercicio: null,
  mes: '',
  fecha: '',
  nro_comprobante: '',
  cta_cte: null,
  tipo: '',
  cuit: null,
  actividad: '',
  partida: '',
  importe_bruto: 0,
  iibb: 0,
  lp: 0,
  sellos: 0,
  seguro: 0,
  otras_retenciones: 0,
  anticipo: 0,
  descuento: 0,
  mutual: 0,
  embargo: 0,
  updated_at: '',
})

/** Campos numéricos de HonorarioReport que deben formatearse como moneda ARS. */
export const HONORARIO_MONETARY_FIELDS = Object.freeze([
  'importe_bruto',
  'iibb',
  'lp',
  'sellos',
  'seguro',
  'otras_retenciones',
  'anticipo',
  'descuento',
  'mutual',
  'embargo',
])

/** Solo las retenciones (sin importe_bruto) — panel "retenciones por tipo". */
export const RETENCION_FIELDS = Object.freeze([
  'iibb',
  'lp',
  'sellos',
  'seguro',
  'otras_retenciones',
  'anticipo',
  'descuento',
  'mutual',
  'embargo',
])

/**
 * Mapeo campo de retención → código contable de SLAVE
 * (equivalente al script Python `build_retenciones_payload`).
 * El orden de declaración define el orden de presentación en el panel;
 * los campos sin código (otras_retenciones, anticipo, mutual) se muestran
 * después, identificados por su etiqueta.
 * @type {Readonly<Record<string, string>>}
 */
export const RETENCION_CODIGOS = Object.freeze({
  iibb: '101',
  sellos: '102',
  lp: '104',
  embargo: '255',
  descuento: '341',
  seguro: '413',
})

/** Etiquetas legibles de los campos de HonorarioReport (grillas, CSV, formularios). */
export const HONORARIO_FIELD_LABELS = Object.freeze({
  ejercicio: 'Ejercicio',
  mes: 'Mes',
  fecha: 'Fecha',
  nro_comprobante: 'Comprobante',
  cta_cte: 'Cta. Cte.',
  tipo: 'Tipo',
  cuit: 'CUIT',
  actividad: 'Actividad',
  partida: 'Partida',
  importe_bruto: 'Importe Bruto',
  iibb: 'IIBB',
  lp: 'L. Profesionales',
  sellos: 'Sellos',
  seguro: 'Seguro',
  otras_retenciones: 'Otras Ret.',
  anticipo: 'Anticipo',
  descuento: 'Descuento',
  mutual: 'Mutual',
  embargo: 'Embargo',
  updated_at: 'Actualizado',
  lineas: 'Líneas',
})