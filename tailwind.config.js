/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        rosebrand: {
          50: '#fdf2f6',
          100: '#fce7ef',
          200: '#fad0e1',
          500: '#db2777',
          600: '#be185d',
          700: '#9d174d',
          900: '#500724',
        },
        cream: '#faf8f7',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
