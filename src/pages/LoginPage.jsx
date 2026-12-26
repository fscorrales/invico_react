import { useState } from 'react'
import { LogIn, User, Lock, AlertTriangle, Loader2 } from 'lucide-react'
import { login } from '../services/authService.js'

/**
 * Pantalla de acceso (Fase Auth). Paleta oscura SLAVE:
 * fondo #0d1117 · card #161b22 · bordes #30363d · acento #a855f7.
 */
function LoginPage({ onSuccess }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState(null)

  const handleSubmit = async (event) => {
    event.preventDefault()

    if (!username.trim() || !password) {
      setErrorMessage('Completá el usuario y la contraseña para continuar.')
      return
    }

    setLoading(true)
    setErrorMessage(null)
    try {
      await login(username.trim(), password)
      onSuccess()
    } catch (error) {
      // Errores de credenciales/red: se muestran inline (AGENTS.md §3)
      setErrorMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slave-bg p-4">
      <div className="w-full max-w-md">
        {/* Encabezado */}
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-slave-accent text-xl font-bold text-white">
            S
          </div>
          <div>
            <h1 className="text-xl font-semibold text-slave-text">SLAVE Web</h1>
            <p className="mt-1 text-sm text-slave-text/60">
              Suite INVICO · Iniciá sesión para continuar
            </p>
          </div>
        </div>

        {/* Card de login */}
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-slave-border bg-slave-surface p-6 shadow-2xl"
        >
          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-md border border-slave-error/40 bg-slave-error/10 px-3 py-2.5 text-sm text-slave-error"
            >
              <AlertTriangle size={16} className="mt-0.5 shrink-0" />
              <span className="break-words">{errorMessage}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="login-username"
                className="mb-1.5 block text-sm font-medium text-slave-text/80"
              >
                Usuario / Email
              </label>
              <div className="relative">
                <User
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slave-text/40"
                />
                <input
                  id="login-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  disabled={loading}
                  placeholder="tu.usuario"
                  className="w-full rounded-md border border-slave-border bg-slave-bg py-2 pl-9 pr-3 text-sm text-slave-text placeholder:text-slave-text/40 focus:border-slave-accent focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-sm font-medium text-slave-text/80"
              >
                Contraseña
              </label>
              <div className="relative">
                <Lock
                  size={16}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slave-text/40"
                />
                <input
                  id="login-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={loading}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-slave-border bg-slave-bg py-2 pl-9 pr-3 text-sm text-slave-text placeholder:text-slave-text/40 focus:border-slave-accent focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-md bg-slave-accent px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slave-accent-hover focus:outline-none focus:ring-2 focus:ring-slave-accent focus:ring-offset-2 focus:ring-offset-slave-surface disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Ingresando…
              </>
            ) : (
              <>
                <LogIn size={16} />
                Ingresar
              </>
            )}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slave-text/40">
          Uso interno · hasta 5 usuarios simultáneos
        </p>
      </div>
    </div>
  )
}

export default LoginPage
