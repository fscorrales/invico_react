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
 * GET /slave/honorarios — Carga presupuestaria de honorarios.
 * `limit: 0` = traer TODOS los registros (por defecto la API devuelve solo 100).
 * @param {number} [ejercicio] Ejercicio a filtrar — se envía como NÚMERO (int);
 *   el OpenAPI lo declara `string`, pero en query string viajan igual
 *   (`?ejercicio=2026`). Si la API devuelve vacío, la vista hace fallback
 *   sin el parámetro y filtra en cliente.
 * @returns {Promise<import('../models/slaveConstants.js').HonorarioReport[]>}
 */
export async function getHonorarios(ejercicio) {
  const params = { limit: 0 }
  if (ejercicio !== undefined && ejercicio !== null) {
    params.ejercicio = ejercicio // int
  }
  return request({ method: 'GET', url: '/slave/honorarios', params })
}
