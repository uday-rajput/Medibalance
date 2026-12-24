/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eff4fa',
          100: '#dce6f2',
          200: '#bad0e6',
          600: '#1d4370',
          700: '#173459',
          800: '#0f2544',
          900: '#0a1b33',
        },
        teal: {
          50: '#f0fdfa',
          100: '#ccfbf1',
          500: '#14b8a6',
          600: '#0d9488',
          700: '#0f766e',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 37, 68, 0.06), 0 1px 2px rgba(15, 37, 68, 0.04)',
      },
    },
  },
  plugins: [],
};
