# AGENT RULES: Estándares de Calidad y Arquitectura (SLAVE Web)

## 0. Contexto del Proyecto y Stack Tecnológico
- **Objetivo:** Migración del frontend de **SLAVE** (`slave_streamlit`) a una aplicación web estática (SPA) alojada en **Vercel** para uso interno (hasta 5 usuarios).
- **Stack Obligatorio:**
  - **Framework:** React + Vite.
  - **Estilos:** Tailwind CSS.
  - **Tablas/Grillas:** AG Grid Community (`ag-grid-react` + `ag-grid-community`).
  - **Parseo de CSV:** `papaparse`.
  - **Cliente HTTP:** `axios` o `fetch` centralizado.
- **API Remota:** FastAPI + MongoDB en Koyeb.
  - Variable de entorno: `VITE_API_BASE_URL=https://fixed-marita-invico-d13e43fa.koyeb.app` (nunca hardcodear en componentes).

---

## 1. Separación Estricta de Responsabilidades (SoC)
- **Módulos de Datos (`src/models/` o `src/types/`):**
  - Definición pura de tipos/esquemas (`FactureroReport`, `HonorarioReport`) y constantes de mapeo (ej. columna `tipo`: `H` -> `Honorarios`, `C` -> `Comisiones`, `L` -> `Licencia`, `E` -> `Horas Extras`).
  - **Prohibido** importar React, librerías HTTP o componentes de UI.
- **Módulos de Servicio (`src/services/apiSlave.js`):**
  - Contienen exclusivamente las llamadas HTTP a los endpoints `/slave` de Koyeb (`GET`/`POST` `/slave/factureros`, `/slave/honorarios`, `PUT`/`PATCH` `/slave/factureros/{cuit}`).
  - **Restricción:** No deben contener JSX, formularios ni widgets interactivos (botones, inputs, carga de archivos), los cuales pertenecen exclusivamente a `src/components/` y `src/pages/` (o `App.jsx`).
  - *(Opcional)* Se permite usar un interceptor de respuesta en el cliente HTTP para disparar toasts de error de red de forma global y no repetir lógica en cada vista.

---

## 2. Estilo de Código (JavaScript / React)
- **Formateo:** Usar exactamente 2 espacios por nivel de sangría.
- **Nombres:** `PascalCase` para componentes React, clases y tipos; `camelCase` para variables, funciones y hooks; `UPPER_CASE` para constantes globales. **EVITAR** variables de una sola letra.
- **Componentes:** Usar exclusivamente componentes funcionales y Hooks.

---

## 3. Manejo Riguroso de Errores y Excepciones
- **Prohibido Silenciar Errores:** Queda estrictamente prohibido el uso de bloques `try...catch` vacíos o capturas genéricas que oculten la falla.
- **Propagación desde el Cliente HTTP hacia la UI:**
  1. En `src/services/apiSlave.js`, capturar errores HTTP/red (equivalentes a `HTTPStatusError` y `RequestError`) y re-elevarlos o transformarlos en mensajes claros (ej. sin conexión a Koyeb, error de validación `422` de Pydantic).
  2. La UI en React debe capturar estas excepciones y mostrar mensajes explicativos al usuario mediante notificaciones visuales (toasts o banners de error).

---

## 4. Tablas (AG Grid Community) y Tema Visual
- **Grillas:** Todas las tablas (`Factureros`, `Honorarios`) deben usar **AG Grid Community** con ordenamiento, filtros por columna (`floatingFilter`), redimensionamiento, paginación, selector de visibilidad de columnas y exportación a CSV habilitados.
- **Paleta Oscura SLAVE (Tailwind + AG Grid):**
  - Fondo principal: `#0d1117` | Secundario (cards/headers/sidebar): `#161b22` | Bordes: `#30363d`
  - Acento primario: `#a855f7` | Texto: `#f0f6fc` | Links: `#58a6ff`
  - Tipografías: `Inter` (UI) y `JetBrains Mono` (CUITs, importes, códigos)[cite: 4].

---

## 5. Control de Cambios y Git (Límites)
- Queda **prohibido** ejecutar comandos de Git autónomos (`git add`, `git commit`, `git push`) sin la autorización explícita del usuario.