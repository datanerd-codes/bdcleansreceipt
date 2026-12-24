export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        navy: {
          50: '#f0f4f9',
          100: '#dce6f2',
          200: '#bacde4',
          600: '#16467d',
          700: '#113a69',
          800: '#0d325c',
          900: '#0a2e57',
          950: '#061e3a',
        },
        gold: {
          50: '#fcf7ef',
          100: '#f7ebd8',
          200: '#eed4ad',
          400: '#cb8c37',
          500: '#af6f1f',
          600: '#8f5815',
        },
      },
    },
  },
  plugins: [],
}
