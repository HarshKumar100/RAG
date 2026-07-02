/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#060a13',
          900: '#0a0f1d',
          800: '#121829',
          700: '#1b233a',
          600: '#273252',
          500: '#3a4b76',
          400: '#5c6f9f',
          300: '#8da0cc',
        },
        gold: {
          50: '#fbf9f4',
          100: '#f5efe0',
          200: '#eadfbe',
          300: '#dac791',
          400: '#c7aa61',
          500: '#c5a880', // Primary Legal Gold
          600: '#a98759',
          700: '#896742',
          800: '#6d4f33',
          900: '#593f2b',
        },
        beige: {
          50: '#faf9f6',
          100: '#f4f1ea', // Light Beige
          200: '#eae5d9',
          300: '#d7cec0',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Outfit', 'Georgia', 'serif'],
      }
    },
  },
  plugins: [],
}
