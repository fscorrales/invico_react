import { FileText, Table2, Upload } from 'lucide-react'

/**
 * Placeholder de la Fase 1: Carga de Honorarios.
 * La grilla AG Grid, el importador CSV y los campos globales llegarán en la Fase 2/4.
 */
function HonorariosPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-6 flex flex-wrap items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slave-accent/10 text-slave-accent">
          <FileText size={20} />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-slave-text">Honorarios</h1>
          <p className="text-sm text-slave-text/60">
            Carga presupuestaria · <code className="font-mono text-slave-link">GET /slave/honorarios</code>
          </p>
        </div>
        <span className="ml-auto rounded-full border border-slave-accent/40 bg-slave-accent/10 px-3 py-1 text-xs font-semibold text-slave-accent">
          Fase 1 · Placeholder
        </span>
      </header>

      <div className="rounded-lg border border-slave-border bg-slave-surface p-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full border border-slave-border bg-slave-bg text-slave-text/50">
            <Table2 size={26} />
          </div>
          <div>
            <h2 className="text-base font-medium text-slave-text">La grilla aún no está disponible</h2>
            <p className="mt-1 max-w-md text-sm text-slave-text/60">
              En la <strong className="font-semibold text-slave-text">Fase 2</strong> se conectará esta vista con la
              API de Koyeb, aplicando el mapeo de <code className="font-mono text-slave-link">tipo</code> (H, C, L, E)
              y los campos globales obligatorios antes del alta masiva.
            </p>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-slave-text/50">
            <span className="flex items-center gap-1.5 rounded-md border border-slave-border bg-slave-bg px-2.5 py-1.5">
              <Table2 size={14} /> AG Grid Community
            </span>
            <span className="flex items-center gap-1.5 rounded-md border border-slave-border bg-slave-bg px-2.5 py-1.5">
              <Upload size={14} /> Importación CSV + campos globales
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default HonorariosPage
