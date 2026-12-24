export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        brand: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          600: '#334155',
          800: '#1e293b',
          900: '#0f172a',
          950: '#090e1a',
        },
        gold: {
          50: '#fbf8f1',
          100: '#f5ecd9',
          400: '#cfa663',
          500: '#b4833e',
          600: '#986b2d',
        },
      },
    },
  },
  plugins: [],
}
