/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './src/presentation/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#db2777',
          hover: '#be185d',
          soft: '#f472b6',
          foreground: '#ffffff',
          light: '#fce7f3',
          tint: '#fdf2f8',
          softText: '#9d174d',
        },
        background: '#fdf8fa',
        surface: '#ffffff',
        foreground: '#2a1f26',
        muted: '#75626d',
        border: '#f6e4ec',
        borderStrong: '#f1d4e1',
        secondary: '#f8eaf0',
        hero: {
          DEFAULT: '#3b1d2e',
          foreground: '#ffffff',
          accent: '#f472b6',
        },
        danger: {
          DEFAULT: '#be123c',
          bg: '#fff1f2',
        },
        success: {
          DEFAULT: '#007a55',
          bg: '#ecfdf5',
        },
        warning: {
          DEFAULT: '#b45309',
          bg: '#fffbeb',
        },
      },
      fontFamily: {
        sans: ['Inter', 'System'],
      },
    },
  },
  plugins: [],
};
