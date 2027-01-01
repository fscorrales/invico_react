/**
 * Servicio de autenticación de SLAVE (Login + Token).
 * Regla SoC (AGENTS.md §1): solo lógica HTTP/token — sin JSX ni widgets.
 * El login usa axios directamente (sin los interceptores de apiSlave) para que
 * un 401 por credenciales incorrectas no dispare el evento de "sesión expirada".
 */
import axios from 'axios'

/**
 * Ruta del login en la API de Koyeb.
 * FastAPI expone POST /auth/login con OAuth2-style x-www-form-urlencoded
 * (campos: username, password). Ajustar acá si la ruta cambia.
 */
export const LOGIN_ENDPOINT = '/auth/login'

/** Clave del token de acceso en sessionStorage. */
export const TOKEN_STORAGE_KEY = 'zeus_token'

/** Clave del nombre de usuario logueado en sessionStorage. */
export const USERNAME_STORAGE_KEY = 'zeus_username'

/** Nombre del evento de Browser disparado cuando la sesión queda inválida (401). */
export const SESSION_EXPIRED_EVENT = 'slave:session-expired'

/**
 * @returns {string|null} token guardado o null si no hay sesión
 */
export function getToken() {
  return sessionStorage.getItem(TOKEN_STORAGE_KEY)
}

/**
 * @returns {boolean} true si existe un token guardado
 */
export function isAuthenticated() {
  return Boolean(getToken())
}

/**
 * Lee el payload de un JWT (segmento middle) y lo parsea como JSON.
 * @param {string} token
 * @returns {object|null} payload decodificado o null si el token no es un JWT válido
 */
function decodeJwtPayload(token) {
  try {
    const base64Url = token.split('.')[1]
    if (!base64Url) return null
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((character) => `%${`00${character.charCodeAt(0).toString(16)}`.slice(-2)}`)
        .join(''),
    )
    return JSON.parse(jsonPayload)
  } catch {
    // Token no JWT o payload corrupto: se ignora y se usa el fallback.
    return null
  }
}

/**
 * Nombre del usuario logueado.
 * Prioriza el username guardado en el login; si no existe (p. ej. sesión
 * iniciada antes de este cambio), intenta el claim `sub`/`username` del JWT.
 * @returns {string|null} nombre de usuario o null si no hay sesión identificada
 */
export function getUsername() {
  const stored = sessionStorage.getItem(USERNAME_STORAGE_KEY)
  if (stored) return stored

  const token = getToken()
  if (!token) return null

  const payload = decodeJwtPayload(token)
  const fromToken = payload?.sub ?? payload?.username ?? null
  return typeof fromToken === 'string' && fromToken.trim() ? fromToken : null
}

/**
 * Elimina el token de la sesión.
 * @returns {boolean} true si había un token (para evitar eventos duplicados)
 */
export function logout() {
  const hadToken = Boolean(getToken())
  sessionStorage.removeItem(TOKEN_STORAGE_KEY)
  sessionStorage.removeItem(USERNAME_STORAGE_KEY)
  return hadToken
}

/** Dispara el evento global de sesión expirada (lo escucha App.jsx). */
export function notifySessionExpired() {
  window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT))
}

/**
 * Construye un mensaje claro para fallos de login:
 * 401/404 = credenciales incorrectas (o endpoint mal configurado),
 * 422 = validación de FastAPI, red/sin servicio = problemas de conexión.
 * @param {import('axios').AxiosError} error
 * @returns {string}
 */
function buildLoginErrorMessage(error) {
  if (error.response) {
    const { status, data } = error.response
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : Array.isArray(data?.detail)
          ? data.detail
              .map((item) => {
                const location = Array.isArray(item?.loc) ? item.loc.join('.') : ''
                const message = item?.msg ?? 'inválido'
                return location ? `${location}: ${message}` : message
              })
              .join(' | ')
          : null

    if (status === 422) {
      return `Datos de login inválidos (422): ${detail ?? 'revisá usuario y contraseña'}`
    }
    if (status === 404 && detail === 'Not Found') {
      return `Endpoint de login no encontrado (404): revisá LOGIN_ENDPOINT (${LOGIN_ENDPOINT}).`
    }
    if (status === 401 || status === 404) {
      return `Credenciales incorrectas: ${detail ?? 'usuario o contraseña inválidos'}.`
    }
    if (status === 403) {
      return `Acceso denegado (403): ${detail ?? 'usuario bloqueado o sin permisos'}`
    }
    return `Error HTTP ${status} al iniciar sesión: ${detail ?? 'sin detalle'}`
  }

  if (error.request) {
    if (error.code === 'ECONNABORTED') {
      return 'Tiempo de espera agotado (15s) al iniciar sesión: el servicio de Koyeb no respondió a tiempo.'
    }
    return `Sin respuesta de la API en ${import.meta.env.VITE_API_BASE_URL}: verificá tu conexión o que el servicio esté activo.`
  }

  return `Error al preparar el login: ${error.message}`
}

/**
 * POST /auth/login — Autentica al usuario y guarda el token en sessionStorage.
 * @param {string} username usuario o email
 * @param {string} password contraseña en texto plano
 * @returns {Promise<string>} el token guardado
 */
export async function login(username, password) {
  try {
    const formData = new URLSearchParams()
    formData.append('username', username)
    formData.append('password', password)

    const response = await axios.post(
      `${import.meta.env.VITE_API_BASE_URL}${LOGIN_ENDPOINT}`,
      formData,
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      },
    )

    const token = response.data?.access_token ?? response.data?.token ?? null
    if (!token) {
      throw new Error(
        'El login respondió 200 pero no incluyó "access_token" en el cuerpo de la respuesta.',
      )
    }

    sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
    sessionStorage.setItem(USERNAME_STORAGE_KEY, username)
    return token
  } catch (error) {
    // Propagación de errores (AGENTS.md §3): sin catches vacíos.
    if (error instanceof Error && !error.isAxiosError) {
      throw error
    }
    throw new Error(buildLoginErrorMessage(error), { cause: error })
  }
}
