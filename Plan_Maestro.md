# PLAN MAESTRO: Migración de SLAVE (`slave_streamlit`) a Web App (React + Vite + AG Grid + Vercel)

## 1. Contexto y Objetivos
Migrar el frontend de **SLAVE** (actualmente en "C:\IT\Proyectos\Python\slave_streamlit") a una **Single Page Application (SPA)** moderna, rápida y gratuita, diseñada para uso interno de oficina (hasta 5 usuarios simultáneos).

- **Backend / API Remota:** FastAPI + MongoDB ya desplegada en Koyeb (no se modifica).
  - **Base URL:** `https://fixed-marita-invico-d13e43fa.koyeb.app`
  - **Documentación Swagger:** `https://fixed-marita-invico-d13e43fa.koyeb.app/docs`
- **Hosting Frontend:** Vercel (Plan Hobby gratuito, despliegue automático desde GitHub).
- **Repositorio de referencia:** `slave_streamlit` ("C:\IT\Proyectos\Python\slave_streamlit") para consultar la lógica de negocio exacta y los payloads.

---

## 2. Stack Tecnológico y Dependencias
- **Core:** React + Vite (JavaScript moderno ESNext).
- **Estilos:** Tailwind CSS (Dark Mode Developer Palette).
- **Grillas / Tablas:** AG Grid Community (`ag-grid-react` + `ag-grid-community`).
- **Parseo de CSV:** `papaparse` (lectura de archivos `.csv` exportados por el sistema de terceros en el cliente).
- **Cliente HTTP:** `axios` (centralizado en `src/services/apiSlave.js` con baseURL e interceptores).
- **Notificaciones (Toasts):** `sonner` o `react-hot-toast`.
- **Iconos:** `lucide-react`.

### Variables de Entorno (`.env`)
```env
VITE_API_BASE_URL=https://fixed-marita-invico-d13e43fa.koyeb.app
```
*(Nunca hardcodear la URL en los componentes).*

---

## 3. Arquitectura de Carpetas (`slave_web`)
```text
slave_web/
├── .env                       # VITE_API_BASE_URL
├── .env.example               # Plantilla para Git
├── vercel.json                # Configuración SPA rewrite para evitar 404 al recargar
├── AGENTS.md                  # Reglas de calidad y arquitectura para Cline
├── Plan_Maestro.md            # Este documento
├── index.html
├── package.json
└── src/
    ├── main.jsx
    ├── index.css              # Tailwind + estilos base AG Grid dark mode
    ├── App.jsx                # Layout principal (Sidebar/Header + Navegación)
    ├── models/
    │   └── schemas.js         # Constantes, mapeos (ej. TIPO_MAP) y estructuras de datos
    ├── services/
    │   └── apiSlave.js        # Cliente Axios + llamadas HTTP a endpoints /slave
    ├── components/
    │   ├── DataTable.jsx      # Wrapper reutilizable de AG Grid Community
    │   ├── CsvImporter.jsx    # Carga y previsualización de archivos CSV con PapaParse
    │   └── FactureroModal.jsx # Modal para edición manual de `estructura` por CUIT
    ├── pages/
    │   ├── FacturerosPage.jsx # Padrón de Factureros (grilla + importación CSV + edición)
    │   └── HonorariosPage.jsx # Carga de Honorarios (grilla + CSV + campos globales)
    └── utils/
        └── formatters.js      # Formateo de moneda ARS, fechas y CUITs
```

---

## 4. Especificaciones de Datos y Reglas de Negocio

### A. `FactureroReport` (`/slave/factureros`)
- `cuit` (string)
- `nombre` (string)
- `estructura` (string)

### B. `HonorarioReport` (`/slave/honorarios`)
- `ejercicio` (int)
- `mes` (string)
- `fecha` (datetime / ISO string)
- `nro_comprobante` (string)
- `tipo` (string)
- `cuit` (string)
- `actividad` (string)
- `partida` (string)
- `importe_bruto` (float)
- Retenciones: `iibb`, `lp`, `sellos`, `seguro`, `otras_retenciones`, `anticipo`, `descuento`, `mutual`, `embargo` (float, default `0.0`)

### C. Mapeo de Columna `tipo` (Honorarios)
En `src/models/schemas.js` definir el diccionario de conversión para mostrar descripciones legibles en la tabla:
- `H` → `Honorarios`
- `C` → `Comisiones`
- `L` → `Licencia`
- `E` → `Horas Extras`

### D. Endpoints a Consumir (`src/services/apiSlave.js`)
- `GET /slave/factureros` — Listar padrón completo de monotributistas/factureros.
- `POST /slave/factureros` — Alta masiva desde CSV.
- `PUT / PATCH /slave/factureros/{cuit}` — Actualización manual de la `estructura` presupuestaria.
- `GET /slave/honorarios` — Listar carga presupuestaria de honorarios.
- `POST /slave/honorarios` — Alta masiva desde CSV con inyección de campos manuales globales.

---

## 5. Requisitos de Tablas (AG Grid Community)
El componente `DataTable.jsx` debe ofrecer de forma estándar en ambas vistas:
- **Ordenamiento** (`sortable: true`) en todas las columnas.
- **Filtros por columna** (`filter: true` + `floatingFilter: true` para filtrado rápido).
- **Redimensionamiento** (`resizable: true`).
- **Paginación** con selector de filas por página (20, 50, 100).
- **Ocultar/Mostrar columnas** mediante un menú/dropdown o panel lateral de columnas.
- **Exportación a CSV** mediante `gridRef.current.api.exportDataAsCsv()`.
- **Edición en celda o modal** para actualizar rápidamente la `estructura` de un CUIT.

---

## 6. Identidad Visual (Dark Mode Developer Palette)
Mantener la estética oscura de SLAVE en Tailwind y AG Grid:
- **Fondo principal:** `#0d1117`
- **Fondo secundario (cards, sidebar, headers):** `#161b22`
- **Bordes:** `#30363d`
- **Acento primario:** `#a855f7` (hover `#9333ea`)
- **Texto principal:** `#f0f6fc` | **Links / secundario:** `#58a6ff`
- **Semánticos:** Éxito `#3fb950` | Error `#f85149` | Advertencia `#d29922`
- **Tipografías:** `Inter` (UI) y `JetBrains Mono` (CUITs, importes, códigos).

---

## 7. Fases de Implementación para Cline

### Fase 1: Setup e Inicialización
1. Inicializar proyecto React con Vite (`npm create vite@latest . -- --template react`).
2. Instalar dependencias: `axios`, `ag-grid-react`, `ag-grid-community`, `papaparse`, `lucide-react`, `sonner` y `tailwindcss`.
3. Configurar Tailwind CSS, Google Fonts (`Inter` y `JetBrains Mono`), `.env` y `vercel.json` (con rewrite `/* -> /index.html`).

### Navegación y Layout Principal (Sidebar Colapsable)
- **Componente:** `src/components/Sidebar.jsx` + `src/layouts/MainLayout.jsx`.
- **Comportamiento:** Barra lateral fija a la izquierda, expandible y colapsable con transición suave.
  - **Estado contraído (`w-16` / ~64px):** Muestra únicamente los íconos centrados con *tooltip* al pasar el mouse.
  - **Estado expandido (`w-64` / ~256px):** Muestra el nombre del módulo, menús desplegables y submenús tipo acordeón.
- **Estructura preparada para la Suite INVICO:**
  - **SLAVE** (Activo - desplegable):
    - Padrón de Factureros
    - Honorarios
  - **Icaro** *(Próximamente / deshabilitado)*
  - **Invico Dashboard** *(Próximamente / deshabilitado)*

### Fase 2: Capa de Datos y Servicios
1. Crear `src/models/schemas.js` con el mapeo `TIPO_MAP` y constantes.
2. Crear `src/services/apiSlave.js` usando `axios` con la `baseURL` desde `import.meta.env.VITE_API_BASE_URL` y manejo riguroso de errores (sin silenciar excepciones).
3. Crear `src/utils/formatters.js` para formateo de moneda ARS y fechas.

### Fase 3: Componentes Base y UI
1. Construir el layout principal en `src/App.jsx` con barra lateral/navegación entre **Honorarios** y **Factureros** respetando la paleta oscura.
2. Construir `src/components/DataTable.jsx` basado en **AG Grid Community** (tema oscuro, filtros flotantes, paginación, selector de columnas y botón de exportar CSV).
3. Construir `src/components/CsvImporter.jsx` usando `papaparse` con vista previa antes de enviar el lote a la API.

### Fase 4: Vistas Principales
1. **Padrón de Factureros (`FacturerosPage.jsx`):**
   - Tabla interactiva con todos los registros desde `GET /slave/factureros`.
   - Importador CSV para alta masiva.
   - Modal/formulario (`FactureroModal.jsx`) para modificar la `estructura` de un CUIT y refrescar la grilla tras éxito.
2. **Carga de Honorarios (`HonorariosPage.jsx`):**
   - Tabla interactiva desde `GET /slave/honorarios` aplicando el mapeo de `tipo`.
   - Importador CSV + formulario de campos globales obligatorios (`ejercicio`, `mes`, `fecha`, `nro_comprobante`) que se inyectan en cada fila antes de hacer el `POST`.

### Fase 5: Verificación y Despliegue en Vercel
1. Probar `npm run build` localmente para asegurar cero errores de compilación.
2. Verificar en Vercel que esté cargada la variable de entorno `VITE_API_BASE_URL` y hacer el despliegue desde GitHub.