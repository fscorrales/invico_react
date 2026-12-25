/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta Oscura SLAVE (AGENTS.md §4 / Plan_Maestro §6)
        slave: {
          bg: '#0d1117', // Fondo principal
          surface: '#161b22', // Fondo secundario (cards/headers/sidebar)
          border: '#30363d', // Bordes
          accent: '#a855f7', // Acento primario
          'accent-hover': '#9333ea', // Acento hover
          text: '#f0f6fc', // Texto principal
          link: '#58a6ff', // Links / secundario
          success: '#3fb950', // Éxito
          error: '#f85149', // Error
          warning: '#d29922', // Advertencia
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
}
