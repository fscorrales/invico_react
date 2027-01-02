/**
 * Cliente HTTP centralizado de SLAVE (endpoints /slave de Koyeb).
 * Regla SoC (AGENTS.md §1): solo llamadas HTTP — sin JSX, formularios ni widgets.
 * Regla de errores (AGENTS.md §3): NUNCA se silencian fallos; se re-lanzan
 * errores con mensajes claros y descriptivos para que la UI los muestre.
 */
import axios from 'axios'
import { getToken, logout, notifySessionExpired } from './authService.js'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000, // 15 segundos
  headers: {
    Accept: 'application/json',
  },
})

// Request interceptor: inyecta el Bearer token en cada petición /slave
apiClient.interceptors.request.use((config) => {
  const token = getToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Response interceptor: ante un 401, invalida la sesión y notifica a la UI
// para que App.jsx redirija a Login con el toast "Sesión expirada".
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      error.sessionExpired = true
      const hadToken = logout()
      if (hadToken) {
        notifySessionExpired()
      }
    }
    return Promise.reject(error)
  },
)

/**
 * Convierte el `detail` de FastAPI (string u objeto de validación 422)
 * en un mensaje legible.
 * @param {unknown} detail
 * @returns {string|null}
 */
function formatValidationDetail(detail) {
  if (typeof detail === 'string' && detail.trim() !== '') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const location = Array.isArray(item?.loc) ? item.loc.join('.') : ''
        const message = item?.msg ?? 'inválido'
        return location ? `${location}: ${message}` : message
      })
      .join(' | ')
  }
  if (detail && typeof detail === 'object') return JSON.stringify(detail)
  return null
}

/**
 * Construye un mensaje de error claro según el tipo de fallo:
 * - Respuesta HTTP 4xx/5xx (con detalle de validación 422 cuando existe).
 * - Sin respuesta (red caída o servicio de Koyeb inactivo).
 * - Timeout o fallo al preparar la solicitud.
 * @param {import('axios').AxiosError} error
 * @returns {string}
 */
function buildErrorMessage(error) {
  if (error.response) {
    const { status, statusText, data } = error.response
    const detail = formatValidationDetail(data?.detail)

    if (status === 422) {
      return `Error de validación (422) de la API: ${detail ?? 'payload inválido'}`
    }
    if (status === 401) {
      return `No autenticado (401): la API requiere credenciales JWT. ${detail ?? ''}`.trim()
    }
    if (status === 403) {
      return `Acceso denegado (403): ${detail ?? 'sin permisos para este recurso'}`
    }
    if (status === 404) {
      return `Recurso no encontrado (404): ${detail ?? 'endpoint inexistente'}`
    }
    const reason = detail ?? statusText ?? 'sin detalle'
    return `Error HTTP ${status} de la API: ${reason}`
  }

  if (error.request) {
    if (error.code === 'ECONNABORTED') {
      return `Tiempo de espera agotado (15s) al consultar ${API_BASE_URL ?? 'la API'}: el servicio de Koyeb no respondió a tiempo.`
    }
    return `Sin respuesta de la API en ${API_BASE_URL ?? 'Koyeb'}: verificá tu conexión o que el servicio esté activo.`
  }

  return `Error al preparar la solicitud: ${error.message}`
}

/**
 * Ejecuta una petición y re-lanza cualquier fallo como Error con mensaje claro.
 * @param {{ method: string, url: string }} config
 * @returns {Promise<unknown>} data de la respuesta
 */
async function request(config) {
  try {
    const response = await apiClient.request(config)
    return response.data
  } catch (error) {
    // Propagación (AGENTS.md §3): nunca catch vacío — siempre re-lanzar
    // con un mensaje descriptivo para que la UI muestre toast/banner.
    if (error instanceof Error && typeof error.message === 'string' && !error.isAxiosError) {
      throw error
    }
    // preserve-caught-error: se conserva la causa original para debugging
    const wrapped = new Error(buildErrorMessage(error), { cause: error })
    // Metadatos para que la UI pueda mostrar un bloque desplegable con el
    // detalle crudo (ej. listado de validación 422 de Pydantic).
    wrapped.status = error.response?.status ?? null
    const rawDetail = error.response?.data?.detail
    if (rawDetail !== undefined && rawDetail !== null) {
      wrapped.validationDetail = Array.isArray(rawDetail) ? rawDetail : formatValidationDetail(rawDetail)
    }
    if (error.sessionExpired) {
      // Marca para que la UI evite un toast duplicado (ya lo dispara App.jsx)
      wrapped.sessionExpired = true
    }
    throw wrapped
  }
}

/**
 * GET /slave/factureros — Padrón completo de factureros.
 * `limit: 0` = traer TODOS los registros (por defecto la API devuelve solo 100).
 * @returns {Promise<import('../models/slaveConstants.js').FactureroReport[]>}
 */
export async function getFactureros() {
  return request({ method: 'GET', url: '/slave/factureros', params: { limit: 0 } })
}

/**
 * GET /slave/honorarios/agregados — Vista agregada de SLAVE:
 * filas por carátula de comprobante (ejercicio, mes, fecha, nro_comprobante,
 * tipo, cta_cte) + actividad/partida, con importes y retenciones sumados y
 * `lineas` (cantidad de documentos del grupo). Alimenta la grilla principal
 * y los paneles de detalle (actividades/partidas y retenciones).
 * `limit: 0` = traer TODOS los registros (el default de la API es 100).
 * @param {number} [ejercicio] Ejercicio — se envía como NÚMERO (int);
 *   si la API devuelve vacío, la vista hace fallback sin el parámetro.
 * @returns {Promise<Array<Object>>} filas de tipo HonorariosAgregado
 */
export async function getHonorariosAgregados(ejercicio) {
  const params = { limit: 0 }
  if (ejercicio !== undefined && ejercicio !== null) {
    params.ejercicio = ejercicio // int
  }
  return request({ method: 'GET', url: '/slave/honorarios/agregados', params })
}

/**
 * GET /slave/honorarios — Carga detallada de honorarios (una fila por
 * documento, incluye cuit/nombre_complete). `limit: 0` = TODOS los registros.
 * @param {number} [ejercicio] Ejercicio a filtrar — se envía como NÚMERO (int).
 * @returns {Promise<import('../models/slaveConstants.js').HonorarioReport[]>}
 */
export async function getHonorarios(ejercicio) {
  const params = { limit: 0 }
  if (ejercicio !== undefined && ejercicio !== null) {
    params.ejercicio = ejercicio // int
  }
  return request({ method: 'GET', url: '/slave/honorarios', params })
}

// ─────────────────────────────────────────────────────────────────────────────
// MUTACIONES (Fase 3 — importación masiva y edición manual)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Método HTTP para actualizar la `estructura` de un facturero.
 * Fácil de ajustar: cambiar a `'PATCH'` si el backend lo expone así.
 * @type {'PUT'|'PATCH'}
 */
const FACTURERO_UPDATE_METHOD = 'PUT'

/**
 * Plantilla de path para actualizar un facturero por su `id` de MongoDB.
 * Se resuelve con `encodeURIComponent(id)`; `{id}` se reemplaza tal cual.
 * @type {string}
 */
const FACTURERO_UPDATE_PATH = '/slave/factureros/update_one/{id}'

/**
 * Plantilla de path para el alta masiva de honorarios de UN comprobante.
 * El Back reemplaza únicamente las líneas de ese `nro_comprobante`
 * (`delete_filter` por comprobante), sin tocar el resto del ejercicio.
 * @type {string}
 */
const HONORARIOS_ADD_MANY_PATH = '/slave/honorarios/add_many/{nro_comprobante}'

/**
 * POST /slave/factureros — Alta/reescritura masiva del padrón desde CSV.
 *
 * ⚠️ El Back (`FacturerosService.add_many`) sincroniza con `delete_filter={}`,
 * lo que equivale a **`delete_all()` + inserción**: el lote REEMPLAZA por
 * completo la colección `factureros`. La UI debe advertirlo antes de enviar.
 *
 * @param {import('../models/slaveConstants.js').FacturerosReport[]} data Lote de registros.
 * @returns {Promise<Object>} Resumen `RouteReturnSchema` (added/deleted/errors).
 */
export async function postFactureros(data) {
  return request({ method: 'POST', url: '/slave/factureros', data })
}

/**
 * POST /slave/factureros/add_one — Alta individual de UN facturero.
 * A diferencia de {@link postFactureros}, NO toca el resto del padrón.
 *
 * @param {import('../models/slaveConstants.js').FacturerosReport} record
 * @returns {Promise<Object>} El documento creado.
 */
export async function addFacturero(record) {
  return request({ method: 'POST', url: '/slave/factureros/add_one', data: record })
}

/**
 * POST /slave/honorarios/add_many/{nro_comprobante} — Envía el lote de líneas
 * de UN comprobante de honorarios.
 *
 * El path lleva el `nro_comprobante` (se codifica con `encodeURIComponent` para
 * que el `/` de `"00123/26"` viaje seguro); el Back borra sólo las líneas de ese
 * comprobante y las reinserta, dejando intactos los demás comprobantes.
 *
 * @param {string} nroComprobante Comprobante completo `"00000/aa"`.
 * @param {import('../models/slaveConstants.js').HonorariosReport[]} records Lote de líneas.
 * @returns {Promise<Object>} Resumen `RouteReturnSchema`.
 */
export async function postHonorarios(nroComprobante, records) {
  const url = HONORARIOS_ADD_MANY_PATH.replace(
    '{nro_comprobante}',
    encodeURIComponent(nroComprobante),
  )
  return request({ method: 'POST', url, data: records })
}

/**
 * PUT /slave/factureros/update_one/{id} — Actualiza un facturero existente
 * (típicamente la `estructura` presupuestaria: `actividad` / `partida`).
 *
 * El Back aplica un cerrojo optimista: `payload.updated_at` DEBE coincidir con
 * el valor persistido, o la API responde `409`. Por eso el caller debe enviar
 * el `updated_at` tal como lo devolvió el GET.
 *
 * @param {string} id `_id` de MongoDB del registro (NO el CUIT).
 * @param {import('../models/slaveConstants.js').FacturerosReport} payload
 *   Debe incluir `nombre_completo`, `actividad`, `partida` y el `updated_at` original.
 * @returns {Promise<Object>} El documento actualizado.
 */
export async function updateFacturero(id, payload) {
  const url = FACTURERO_UPDATE_PATH.replace('{id}', encodeURIComponent(id))
  return request({ method: FACTURERO_UPDATE_METHOD, url, data: payload })
}

/**
 * DELETE /slave/factureros/delete_one/{id} — Elimina UN facturero del padrón.
 * Operación irreversible (Back: `FacturerosService.delete_one`).
 *
 * @param {string} id `_id` de MongoDB del registro (NO el CUIT).
 * @returns {Promise<Object>} El documento eliminado.
 */
export async function deleteFacturero(id) {
  const url = '/slave/factureros/delete_one/{id}'.replace('{id}', encodeURIComponent(id))
  return request({ method: 'DELETE', url })
}

/**
 * GET /slave/factureros/actividades — Valores únicos de `actividad`,
 * para poblar el combo "Escriba o elija una Actividad" del modal.
 * @returns {Promise<string[]>}
 */
export async function getActividades() {
  return request({ method: 'GET', url: '/slave/factureros/actividades' })
}

/**
 * GET /slave/factureros/partidas — Valores únicos de `partida`,
 * para poblar el combo "Escriba o elija una Partida" del modal.
 * @returns {Promise<string[]>}
 */
export async function getPartidas() {
  return request({ method: 'GET', url: '/slave/factureros/partidas' })
}

/**
 * DELETE /slave/honorarios/delete_many/{nro_comprobante} — Elimina TODAS las
 * líneas de UN comprobante de honorarios (Back:
 * `HonorariosService.delete_many_by_nro_comprobante`).
 *
 * El `nro_comprobante` lleva `/` (`"00123/26"`), por eso se codifica con
 * `encodeURIComponent`; la ruta lo declara como `{nro_comprobante:path}`.
 *
 * @param {string} nroComprobante Comprobante completo `"00000/aa"`.
 * @returns {Promise<Object>} Resumen `RouteReturnSchema`.
 */
export async function deleteHonorariosComprobante(nroComprobante) {
  const url = '/slave/honorarios/delete_many/{nro_comprobante}'.replace(
    '{nro_comprobante}',
    encodeURIComponent(nroComprobante),
  )
  return request({ method: 'DELETE', url })
}
