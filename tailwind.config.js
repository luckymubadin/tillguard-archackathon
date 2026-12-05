/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        sans: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
      },
      colors: {
        char: {
          950: '#0e0e10',
          900: '#141416',
          800: '#1b1b1e',
          700: '#242428',
          600: '#32323a',
          500: '#4a4a54',
        },
        ember: {
          300: '#ffb27a',
          400: '#ff9248',
          500: '#ff7a1a',
          600: '#e8650a',
        },
      },
      keyframes: {
        shimmer: {
          '0%': { opacity: '0.4' },
          '50%': { opacity: '0.8' },
          '100%': { opacity: '0.4' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
